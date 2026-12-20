#!/usr/bin/env python3
"""ゆいレールと路線バスを「本物の時刻どおり」に走らせるためのデータを作る。

  python3 tools/build_transit.py --gtfs /tmp/gtfs --out public/data/transit.json

- ゆいレール: 公式サイトの駅時刻表 JSON(www.yui-rail.co.jp/common/json/timetable/normal/)
  から、列車番号ごとに各駅の発車時刻を並べ直す。ダイヤの曜日割りは calendar.json。
- バス: OTTOP が公開する GTFS-JP(沖縄バス・東陽バス)。
    curl -L -o /tmp/gtfs/2360001000457.zip https://api3.ottop.org/download/gtfs/ooXuXei4op7y/2360001000457  (沖縄バス)
    curl -L -o /tmp/gtfs/2360001015810.zip https://api3.ottop.org/download/gtfs/ooXuXei4op7y/2360001015810  (東陽バス)
  を展開して --gtfs に置く。那覇の街(corridor.json の範囲)を通る便だけを残す。
  那覇バス・琉球バス交通の GTFS は公開されていない(2026-12 時点)。
座標は城東小あるきと同じ(原点 26.2233,127.7322、x=東・z=南、m)。
"""
import argparse
import csv
import io
import json
import math
import os
import subprocess
import zipfile

LAT_O, LON_O = 26.2233, 127.7322
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(LAT_O))
YUI = "https://www.yui-rail.co.jp/common/json"
YUI_KEYS = ["nahakuko", "akamine", "oroku", "onoyama", "tsubogawa", "asahibashi", "kenchomae", "miebashi", "makishi",
            "asato", "omoromachi", "furujima", "shiritsubyouin", "gibo", "syuri", "ishimine", "kyoduka", "urasoemaeda",
            "tedakouranishi"]
YUI_NAMES = ["那覇空港", "赤嶺", "小禄", "奥武山公園", "壺川", "旭橋", "県庁前", "美栄橋", "牧志", "安里", "おもろまち",
             "古島", "市立病院前", "儀保", "首里", "石嶺", "経塚", "浦添前田", "てだこ浦西"]


def xz(lat, lon):
    return (float(lon) - LON_O) * M_LON, -(float(lat) - LAT_O) * M_LAT


def curl_json(url):
    out = subprocess.run(["curl", "-s", "--compressed", "-m", "60", "-A", "jouto-walk/1.0", url], capture_output=True).stdout
    return json.loads(out)


def build_yui():
    info = curl_json(f"{YUI}/timetable/normal/normal_info.json?t=1")["latest_post"]
    pats = {}
    for slot in info["slots"]:
        d = curl_json(f"{YUI}/timetable/normal/{info['id']}_{slot['pattern_index']}.json")
        trains = {}
        for si, key in enumerate(YUI_KEYS):
            for line, hours in d["stations"][key].items():
                dr = 0 if line == "upLine" else 1          # 0=那覇空港行き 1=てだこ浦西方面
                for h, lst in hours.items():
                    for e in lst:
                        if e.get("is_irregular_train") or not e["minutes"].isdigit():
                            continue      # 臨時列車(金曜深夜など)は省く
                        t = int(h) * 60 + int(e["minutes"])
                        tr = trains.setdefault((dr, e["trainNumber"]), {"n": e["trainNumber"], "dir": dr, "t": [None] * len(YUI_KEYS)})
                        tr["t"][si] = t
        out = []
        for tr in trains.values():
            ts = tr["t"]
            # 深夜 0 時台は前日の続き(24 時以降に直す)
            seq = [t for t in ts if t is not None]
            if seq and max(seq) - min(seq) > 600:
                ts = [t + 1440 if t is not None and t < 300 else t for t in ts]
            out.append([tr["dir"], tr["n"], ts])
        out.sort(key=lambda a: min(t for t in a[2] if t is not None))
        pats[str(slot["pattern_index"])] = {"name": slot["pattern_name"], "days": slot["days"], "trains": out}
    cal = curl_json(f"{YUI}/data/calendar.json")["dates"]
    return {"stations": YUI_NAMES, "patterns": pats,
            "calendar": {k: v["pattern_index"] for k, v in cal.items() if isinstance(v, dict) and "pattern_index" in v and v.get("post_id") == info["id"]},
            "source": "ゆいレール公式サイトの時刻表(" + info["title"] + ")"}


def read(z, name):
    with z.open(name) as f:
        return list(csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig")))


def simplify(pts, tol=2.0):
    if len(pts) < 3:
        return pts
    keep = [pts[0]]
    for i in range(1, len(pts) - 1):
        ax, az = keep[-1]
        bx, bz = pts[i + 1]
        px, pz = pts[i]
        L = math.hypot(bx - ax, bz - az) or 1
        if abs((bx - ax) * (az - pz) - (ax - px) * (bz - az)) / L > tol:
            keep.append(pts[i])
    keep.append(pts[-1])
    return keep


def project(pts, cum, x, z, d_from):
    """点を折れ線に落とした距離(d_from より手前には戻らない)"""
    best, bd = d_from, 1e18
    for i in range(1, len(pts)):
        if cum[i] < d_from:
            continue
        ax, az = pts[i - 1]
        bx, bz = pts[i]
        dx, dz = bx - ax, bz - az
        L2 = dx * dx + dz * dz or 1
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L2))
        e = math.hypot(ax + dx * t - x, az + dz * t - z)
        d = cum[i - 1] + math.sqrt(L2) * t
        if d < d_from:
            continue
        if e < bd - 1e-6:
            bd, best = e, d
        if bd < 15 and cum[i - 1] > best + 400:
            break
    return best


def build_bus(gdir, bbox, margin=300):
    x0, z0, x1, z1 = bbox[0] - margin, bbox[1] - margin, bbox[2] + margin, bbox[3] + margin
    inside = lambda x, z: x0 <= x <= x1 and z0 <= z <= z1
    routes, shapes, trips, services = [], [], [], []
    for fn in sorted(os.listdir(gdir)):
        if not fn.endswith(".zip"):
            continue
        z = zipfile.ZipFile(os.path.join(gdir, fn))
        agency = read(z, "agency.txt")[0]["agency_name"].replace("（株）", "")
        stops = {s["stop_id"]: (xz(s["stop_lat"], s["stop_lon"]), s["stop_name"]) for s in read(z, "stops.txt")}
        rmap = {}
        for r in read(z, "routes.txt"):
            rmap[r["route_id"]] = r
        shp = {}
        for s in read(z, "shapes.txt"):
            shp.setdefault(s["shape_id"], []).append((int(s["shape_pt_sequence"]), xz(s["shape_pt_lat"], s["shape_pt_lon"])))
        cal = {c["service_id"]: c for c in read(z, "calendar.txt")}
        cdates = {}
        for c in (read(z, "calendar_dates.txt") if "calendar_dates.txt" in z.namelist() else []):
            cdates.setdefault(c["service_id"], []).append((c["date"], c["exception_type"]))
        st = {}
        for s in read(z, "stop_times.txt"):
            st.setdefault(s["trip_id"], []).append(s)
        sidx, shidx, ridx = {}, {}, {}
        for t in read(z, "trips.txt"):
            seq = sorted(st.get(t["trip_id"], []), key=lambda s: int(s["stop_sequence"]))
            pos = [stops[s["stop_id"]][0] for s in seq]
            ins = [i for i, p in enumerate(pos) if inside(*p)]
            if len(ins) < 2 or not t.get("shape_id") or t["shape_id"] not in shp:
                continue
            # 範囲の中のバス停の前後 1 停留所まで
            a, b = max(0, ins[0] - 1), min(len(seq) - 1, ins[-1] + 1)
            key = (fn, t["shape_id"])
            if key not in shidx:
                pts = [p for _, p in sorted(shp[t["shape_id"]])]
                shidx[key] = len(shapes)
                shapes.append({"pts": pts})
            sh = shapes[shidx[key]]
            if "cum" not in sh:
                cum = [0.0]
                for i in range(1, len(sh["pts"])):
                    cum.append(cum[-1] + math.hypot(sh["pts"][i][0] - sh["pts"][i - 1][0], sh["pts"][i][1] - sh["pts"][i - 1][1]))
                sh["cum"] = cum
                sh["use"] = [1e18, -1e18]
            d, row = 0.0, []
            for i, s in enumerate(seq):
                d = project(sh["pts"], sh["cum"], *pos[i], d)
                if a <= i <= b:
                    h1, m1, s1 = map(int, s["arrival_time"].split(":"))
                    h2, m2, s2 = map(int, s["departure_time"].split(":"))
                    row.append([round(d, 1), h1 * 3600 + m1 * 60 + s1, h2 * 3600 + m2 * 60 + s2])
            sh["use"] = [min(sh["use"][0], row[0][0]), max(sh["use"][1], row[-1][0])]
            r = rmap[t["route_id"]]
            rk = (fn, t["route_id"])
            if rk not in ridx:
                ridx[rk] = len(routes)
                routes.append({"op": agency, "ref": r.get("route_short_name") or "", "name": r.get("route_long_name") or "",
                               "color": r.get("route_color") or ""})
            sk = (fn, t["service_id"])
            if sk not in sidx:
                c = cal.get(t["service_id"])
                sidx[sk] = len(services)
                services.append({
                    "days": [int(c[k]) for k in ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]] if c else [0] * 7,
                    "from": c["start_date"] if c else "", "to": c["end_date"] if c else "",
                    "add": [dd for dd, e in cdates.get(t["service_id"], []) if e == "1"],
                    "rm": [dd for dd, e in cdates.get(t["service_id"], []) if e == "2"]})
            trips.append({"r": ridx[rk], "s": shidx[key], "c": sidx[sk], "h": t.get("trip_headsign", ""), "st": row})
    # 形は使う区間(+50m)だけに切って間引く。便の距離は切った始点からに直す
    out_shapes = []
    for sh in shapes:
        lo, hi = sh["use"][0] - 50, sh["use"][1] + 50
        pts = [p for p, c in zip(sh["pts"], sh["cum"]) if lo <= c <= hi]
        sh["off"] = next((c for c in sh["cum"] if c >= lo), 0)
        pts = simplify(pts)
        out_shapes.append([round(v, 1) for p in pts for v in p])
    for t in trips:
        off = shapes[t["s"]]["off"]
        t["st"] = [[round(d - off, 1), a, b] for d, a, b in t["st"]]
    return {"routes": routes, "shapes": out_shapes, "services": services, "trips": trips,
            "source": "GTFS-JP 沖縄バス・東陽バス(特定非営利活動法人OTTOP 公開)"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gtfs", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--corridor", default="public/data/corridor.json")
    a = ap.parse_args()
    bbox = json.load(open(a.corridor))["meta"]["bbox"]
    out = {"yui": build_yui(), "bus": build_bus(a.gtfs, bbox)}
    json.dump(out, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    b = out["bus"]
    print(a.out, os.path.getsize(a.out), "bytes / ゆいレール",
          {k: len(v["trains"]) for k, v in out["yui"]["patterns"].items()}, "本 / バス",
          len(b["routes"]), "系統", len(b["trips"]), "便", len(b["shapes"]), "形")


if __name__ == "__main__":
    main()
