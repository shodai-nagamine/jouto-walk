#!/usr/bin/env python3
"""沖縄こどもの国（沖縄市胡屋）を別エリアとして作るための下調べデータを取る。

  ~/dev/tools/blender-mcp/.venv/bin/python tools/fetch_kodomo.py \
      --out public/data/kodomo.json --plan docs/kodomo_plan.png

1. Overpass API で tourism=zoo「沖縄こどもの国」の輪郭を取り、その外接矩形
   ＋50m の全要素（園路・池・建物・柵・動物舎・名前付き地点）を集める
2. 国土地理院の標高タイル dem5a（欠けは dem10b で埋める）で、園の外接矩形
   ＋100m を 5m 格子の標高にする
3. 城東小あるきと同じ座標系（原点 26.2233,127.7322、x=東・z=南、m。換算は
   tools/build_world.py と同じ: m_lat=111320、m_lon=m_lat*cos(原点緯度)）で書く
4. --plan を付けると平面図（等高線・園路・池・建物・名前、北が上、縮尺つき）を描く

出典: © OpenStreetMap contributors (ODbL) / 国土地理院 標高タイル
取得した生データは --cache に置き、2回目からは読み直さない（--refresh で取り直す）。
"""
import argparse
import io
import json
import math
import os
import sys
import time
import urllib.request
import warnings

import numpy as np

LAT_O, LON_O = 26.2233, 127.7322          # 城東小あるきの全体原点
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(LAT_O))
CENTER = (26.333, 127.807)                # こどもの国のおおよその中心
ENDPOINT = "https://overpass-api.de/api/interpreter"
UA = "jouto-walk/1.0 (PLATEAU world builder)"
CELL = 5.0


def to_xz(lat, lon):
    return round((lon - LON_O) * M_LON, 2), round(-(lat - LAT_O) * M_LAT, 2)


def http(url, data=None, timeout=120):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def overpass(query, cache_path, refresh):
    if os.path.exists(cache_path) and not refresh:
        with open(cache_path, encoding="utf-8") as f:
            return json.load(f)
    for attempt in range(4):
        try:
            js = json.loads(http(ENDPOINT, query.encode("utf-8")).decode("utf-8"))
            break
        except Exception as e:  # noqa: BLE001  混雑時は待って取り直す
            print(f"  Overpass 失敗({e})、{5 * 2 ** attempt}秒待って再試行", file=sys.stderr)
            time.sleep(5 * 2 ** attempt)
    else:
        sys.exit("Overpass から取れなかった")
    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(js, f, ensure_ascii=False)
    return js


# ---------------------------------------------------------------- 園の輪郭
def zoo_outline(cache, refresh):
    q = f"""[out:json][timeout:90];
(way["tourism"="zoo"](around:2000,{CENTER[0]},{CENTER[1]});
 relation["tourism"="zoo"](around:2000,{CENTER[0]},{CENTER[1]}););
out geom tags;"""
    js = overpass(q, os.path.join(cache, "zoo_outline.json"), refresh)
    cands = [e for e in js["elements"] if "こどもの国" in e.get("tags", {}).get("name", "")]
    if not cands:
        sys.exit("tourism=zoo「こどもの国」が見つからない: " +
                 ", ".join(e.get("tags", {}).get("name", "?") for e in js["elements"]))
    e = cands[0]
    if e["type"] == "way":
        rings = [[(p["lat"], p["lon"]) for p in e["geometry"]]]
    else:  # relation: outer の way をつなぐ
        rings = [[(p["lat"], p["lon"]) for p in m["geometry"]]
                 for m in e["members"] if m.get("role") == "outer" and "geometry" in m]
    return e, rings


def point_in_ring(x, z, ring):
    inside = False
    n = len(ring)
    for i in range(n):
        x1, z1 = ring[i]
        x2, z2 = ring[(i + 1) % n]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            inside = not inside
    return inside


def polyline_len(pts):
    return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
               for i in range(len(pts) - 1))


def ring_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return abs(a) / 2


# ---------------------------------------------------------------- 標高
def dem_tile(kind, z, tx, ty, cache, refresh):
    """標高 PNG タイル 1 枚を (256,256) の float 配列（欠測は NaN）で返す。"""
    from PIL import Image
    path = os.path.join(cache, f"{kind}_{z}_{tx}_{ty}.png")
    if not os.path.exists(path) or refresh:
        url = f"https://cyberjapandata.gsi.go.jp/xyz/{kind}_png/{z}/{tx}/{ty}.png"
        try:
            data = http(url, timeout=60)
        except Exception:  # noqa: BLE001  タイルが無い(海・範囲外)
            data = b""
        with open(path, "wb") as f:
            f.write(data)
        time.sleep(0.2)
    with open(path, "rb") as f:
        data = f.read()
    if not data:
        return np.full((256, 256), np.nan)
    a = np.asarray(Image.open(io.BytesIO(data)).convert("RGB")).astype(np.int64)
    v = a[..., 0] * 65536 + a[..., 1] * 256 + a[..., 2]
    h = np.where(v < 2 ** 23, v, v - 2 ** 24).astype(float) * 0.01
    h[v == 2 ** 23] = np.nan
    return h


def sample_dem(kind, z, lats, lons, cache, refresh):
    """緯度経度の配列を双一次補間で標高にする。"""
    fx, fy = tile_xy_arr(lats, lons, z)
    px, py = fx * 256 - 0.5, fy * 256 - 0.5
    x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int)
    tiles = {}

    def get(ix, iy):
        tx, ty = ix // 256, iy // 256
        out = np.empty(ix.shape)
        for key in set(zip(tx.ravel().tolist(), ty.ravel().tolist())):
            if key not in tiles:
                tiles[key] = dem_tile(kind, z, key[0], key[1], cache, refresh)
            m = (tx == key[0]) & (ty == key[1])
            out[m] = tiles[key][iy[m] - key[1] * 256, ix[m] - key[0] * 256]
        return out

    wx, wy = px - x0, py - y0
    h = (get(x0, y0) * (1 - wx) * (1 - wy) + get(x0 + 1, y0) * wx * (1 - wy)
         + get(x0, y0 + 1) * (1 - wx) * wy + get(x0 + 1, y0 + 1) * wx * wy)
    return h, len(tiles)


def tile_xy_arr(lats, lons, z):
    n = 2 ** z
    x = (lons + 180) / 360 * n
    y = (1 - np.arcsinh(np.tan(np.radians(lats))) / np.pi) / 2 * n
    return x, y


def terrain(x0, z0, x1, z1, cache, refresh):
    nx = int(math.ceil((x1 - x0) / CELL)) + 1
    nz = int(math.ceil((z1 - z0) / CELL)) + 1
    xs = x0 + np.arange(nx) * CELL
    zs = z0 + np.arange(nz) * CELL
    X, Z = np.meshgrid(xs, zs)
    lons = X / M_LON + LON_O
    lats = -Z / M_LAT + LAT_O
    h5, t5 = sample_dem("dem5a", 15, lats, lons, cache, refresh)
    miss5 = int(np.isnan(h5).sum())
    h = h5
    src = "dem5a"
    if miss5:
        h10, _ = sample_dem("dem10b", 14, lats, lons, cache, refresh)
        h = np.where(np.isnan(h5), h10, h5)
        src = "dem5a+dem10b" if miss5 < h.size else "dem10b"
    if np.isnan(h).any():  # 両方欠けた所は近傍の平均で埋める
        for _ in range(200):
            m = np.isnan(h)
            if not m.any():
                break
            p = np.pad(h, 1, mode="edge")
            nb = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                fill = np.nanmean(nb, axis=0)
            h[m] = fill[m]
    print(f"  標高 {nx}×{nz} 格子 / dem5a タイル {t5} 枚 / dem5a の欠け {miss5} 点 → {src}",
          file=sys.stderr)
    return {"x0": round(float(x0), 2), "z0": round(float(z0), 2), "cell": CELL,
            "n": [nx, nz], "source": src,
            "h": [round(float(v), 1) for v in h.ravel()]}


# ---------------------------------------------------------------- OSM の中身
PATH_HW = {"footway", "path", "steps", "pedestrian", "service", "track", "cycleway",
           "living_street", "residential", "unclassified", "tertiary", "secondary",
           "primary", "corridor", "bridleway"}


def collect(js, zoo_rings_xz):
    nodes = {e["id"]: e for e in js["elements"] if e["type"] == "node"}
    out = {"paths": [], "water": [], "waterways": [], "buildings": [], "enclosures": [],
           "barriers": [], "areas": [], "pois": []}

    def inside(x, z):
        return any(point_in_ring(x, z, r) for r in zoo_rings_xz)

    def geom(e):
        return [to_xz(p["lat"], p["lon"]) for p in e.get("geometry", []) if p]

    for e in js["elements"]:
        t = e.get("tags", {})
        name = t.get("name")
        if e["type"] == "node":
            if name or t.get("zoo") or t.get("attraction") or t.get("tourism"):
                x, z = to_xz(e["lat"], e["lon"])
                out["pois"].append({"name": name, "x": x, "z": z, "inside": inside(x, z),
                                    "tags": {k: v for k, v in t.items()
                                             if not k.startswith("name:")}})
            continue
        if e["type"] != "way":
            continue
        pts = geom(e)
        if len(pts) < 2:
            continue
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        rec = {"id": e["id"], "inside": inside(cx, cz)}
        if name:
            rec["name"] = name
        closed = pts[0] == pts[-1] and len(pts) > 3
        if "highway" in t and t["highway"] in PATH_HW:
            rec.update(kind=t["highway"], pts=pts, len=round(polyline_len(pts), 1))
            for k in ("surface", "incline", "bridge", "tunnel", "step_count"):
                if k in t:
                    rec[k] = t[k]
            out["paths"].append(rec)
        elif t.get("natural") == "water" or t.get("water") or t.get("landuse") in ("reservoir", "basin"):
            rec.update(kind=t.get("water", t.get("natural", t.get("landuse"))), pts=pts,
                       area=round(ring_area(pts), 1) if closed else 0)
            out["water"].append(rec)
        elif "waterway" in t:
            rec.update(kind=t["waterway"], pts=pts)
            out["waterways"].append(rec)
        elif "building" in t:
            rec.update(kind=t["building"], pts=pts, area=round(ring_area(pts), 1))
            for k in ("building:levels", "height", "amenity", "shop", "zoo", "attraction"):
                if k in t:
                    rec[k] = t[k]
            out["buildings"].append(rec)
        elif t.get("zoo") or t.get("attraction") or t.get("animal"):
            rec.update(kind=t.get("zoo") or t.get("attraction") or "animal", pts=pts,
                       tags={k: v for k, v in t.items() if not k.startswith("name:")})
            out["enclosures"].append(rec)
        elif "barrier" in t:
            rec.update(kind=t["barrier"], pts=pts)
            out["barriers"].append(rec)
        elif closed and (t.get("leisure") or t.get("landuse") or t.get("natural")
                         or t.get("amenity") or t.get("tourism")):
            rec.update(kind=t.get("leisure") or t.get("landuse") or t.get("natural")
                       or t.get("amenity") or t.get("tourism"), pts=pts,
                       area=round(ring_area(pts), 1))
            out["areas"].append(rec)
        if name and not any(k in t for k in ("highway",)):
            out["pois"].append({"name": name, "x": round(cx, 2), "z": round(cz, 2),
                                "inside": rec["inside"], "from": "way",
                                "tags": {k: v for k, v in t.items() if not k.startswith("name:")}})
    return out


# ---------------------------------------------------------------- 平面図
def draw_plan(data, path):
    from PIL import Image, ImageDraw, ImageFont
    T = data["terrain"]
    nx, nz = T["n"]
    H = np.array(T["h"]).reshape(nz, nx)
    S = 1.6  # 1m = 1.6px
    W, Hh = int((nx - 1) * CELL * S), int((nz - 1) * CELL * S)
    pad_t, pad_b = 60, 70
    img = Image.new("RGB", (W, Hh + pad_t + pad_b), (250, 248, 240))
    d = ImageDraw.Draw(img)
    fpath = "/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc"
    font = ImageFont.truetype(fpath, 13)
    fbig = ImageFont.truetype(fpath, 20)
    fsm = ImageFont.truetype(fpath, 11)

    def P(x, z):
        return ((x - T["x0"]) * S, (z - T["z0"]) * S + pad_t)

    # 標高の陰影（低い=淡い緑、高い=淡い茶）
    lo, hi = float(np.nanmin(H)), float(np.nanmax(H))
    t = (H - lo) / max(hi - lo, 1e-6)
    rgb = np.stack([200 + 40 * t, 225 - 10 * t, 190 - 40 * t], -1).astype(np.uint8)
    shade = Image.fromarray(rgb).resize((W, Hh), Image.BILINEAR)
    img.paste(shade, (0, pad_t))

    # 等高線（マーチングスクエア、1m 間隔・5m ごとに太線）
    for lev in np.arange(math.ceil(lo), math.floor(hi) + 1, 1.0):
        thick = int(lev) % 5 == 0
        col = (140, 110, 80) if thick else (185, 160, 130)
        for j in range(nz - 1):
            for i in range(nx - 1):
                c = [H[j, i], H[j, i + 1], H[j + 1, i + 1], H[j + 1, i]]
                xy = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                segs = []
                for k in range(4):
                    a, b = c[k], c[(k + 1) % 4]
                    if (a < lev) != (b < lev):
                        f = (lev - a) / (b - a)
                        ax, az = xy[k]
                        bx, bz = xy[(k + 1) % 4]
                        segs.append((ax + (bx - ax) * f, az + (bz - az) * f))
                for k in range(0, len(segs) - 1, 2):
                    (ax, az), (bx, bz) = segs[k], segs[k + 1]
                    d.line([P(T["x0"] + ax * CELL, T["z0"] + az * CELL),
                            P(T["x0"] + bx * CELL, T["z0"] + bz * CELL)],
                           fill=col, width=2 if thick else 1)
        if thick:  # 等高線の数字を1か所だけ
            ys, xs = np.where(np.abs(H - lev) < 0.3)
            if len(xs):
                k = len(xs) // 2
                px, py = P(T["x0"] + xs[k] * CELL, T["z0"] + ys[k] * CELL)
                d.text((px, py), f"{int(lev)}", fill=(120, 90, 60), font=fsm)

    for a in data["areas"]:
        if a["kind"] in ("grass", "park", "garden", "playground", "pitch"):
            d.polygon([P(*p) for p in a["pts"]], outline=(120, 160, 100))
    for r in data["zoo"]["rings"]:
        d.line([P(*p) for p in r] + [P(*r[0])], fill=(210, 60, 60), width=3)
    for w in data["water"]:
        if len(w["pts"]) > 2:
            d.polygon([P(*p) for p in w["pts"]], fill=(150, 195, 235), outline=(70, 130, 200))
    for w in data["waterways"]:
        d.line([P(*p) for p in w["pts"]], fill=(70, 130, 200), width=2)
    for b in data["buildings"]:
        d.polygon([P(*p) for p in b["pts"]], fill=(170, 165, 160), outline=(90, 85, 80))
    for e in data["enclosures"]:
        if len(e["pts"]) > 2:
            d.polygon([P(*p) for p in e["pts"]], outline=(200, 120, 0))
    for p in data["paths"]:
        col, wd = (255, 255, 255), 3
        if p["kind"] == "steps":
            col, wd = (230, 90, 40), 3
        elif p["kind"] in ("service", "residential", "unclassified", "tertiary",
                           "secondary", "primary"):
            col, wd = (255, 235, 170), 5
        d.line([P(*q) for q in p["pts"]], fill=(110, 110, 110), width=wd + 2)
        d.line([P(*q) for q in p["pts"]], fill=col, width=wd)
    placed = []
    for q in data["pois"]:
        if not q.get("name") or not q.get("inside"):
            continue
        px, py = P(q["x"], q["z"])
        if any(abs(px - a) < 60 and abs(py - b) < 14 for a, b in placed):
            continue
        placed.append((px, py))
        d.ellipse([px - 3, py - 3, px + 3, py + 3], fill=(30, 30, 30))
        d.text((px + 5, py - 8), q["name"], fill=(20, 20, 20), font=font,
               stroke_width=2, stroke_fill=(255, 255, 255))

    # 題・方位・縮尺・凡例・出典
    d.rectangle([0, 0, W, pad_t], fill=(250, 248, 240))
    d.rectangle([0, pad_t + Hh, W, pad_t + Hh + pad_b], fill=(250, 248, 240))
    d.text((12, 10), "沖縄こどもの国 下調べ平面図（等高線 1m・太線 5m）", fill=(20, 20, 20), font=fbig)
    d.text((12, 36), f"標高 {lo:.1f}〜{hi:.1f}m（高低差 {hi - lo:.1f}m）  ・赤線=園の輪郭  白=園路  橙=階段  灰=建物  青=池",
           fill=(60, 60, 60), font=fsm)
    nxp, nyp = W - 40, pad_t + 50
    d.polygon([(nxp, nyp - 28), (nxp - 9, nyp), (nxp + 9, nyp)], fill=(30, 30, 30))
    d.text((nxp - 5, nyp + 2), "N", fill=(30, 30, 30), font=font)
    by = pad_t + Hh + 22
    d.rectangle([12, by, 12 + 100 * S, by + 6], fill=(30, 30, 30))
    d.rectangle([12 + 50 * S, by, 12 + 100 * S, by + 6], fill=(250, 248, 240), outline=(30, 30, 30))
    d.text((12, by + 9), "0", fill=(30, 30, 30), font=fsm)
    d.text((12 + 100 * S - 22, by + 9), "100m", fill=(30, 30, 30), font=fsm)
    d.text((12 + 100 * S + 30, by - 2), "© OpenStreetMap contributors / 国土地理院 標高タイル（"
           + T["source"] + "）", fill=(60, 60, 60), font=fsm)
    img.save(path)
    print(f"  平面図 {img.size[0]}×{img.size[1]}px → {path}", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="public/data/kodomo.json")
    ap.add_argument("--plan", default=None)
    ap.add_argument("--cache", default=os.path.expanduser("~/dev/tools/blender-mcp/data/kodomo"))
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()
    os.makedirs(args.cache, exist_ok=True)

    zoo, rings = zoo_outline(args.cache, args.refresh)
    rings_xz = [[to_xz(la, lo) for la, lo in r] for r in rings]
    lats = [la for r in rings for la, _ in r]
    lons = [lo for r in rings for _, lo in r]
    s, n, w, e = min(lats), max(lats), min(lons), max(lons)
    print(f"園の輪郭: {zoo['type']}/{zoo['id']} {zoo['tags'].get('name')} "
          f"面積 {sum(ring_area(r) for r in rings_xz) / 1e4:.1f}ha", file=sys.stderr)

    m50 = 50.0
    q = f"""[out:json][timeout:120];
nwr({s - m50 / M_LAT},{w - m50 / M_LON},{n + m50 / M_LAT},{e + m50 / M_LON});
out geom tags;"""
    js = overpass(q, os.path.join(args.cache, "zoo_inner.json"), args.refresh)
    data = collect(js, rings_xz)

    xs = [p[0] for r in rings_xz for p in r]
    zs = [p[1] for r in rings_xz for p in r]
    x0 = math.floor((min(xs) - 100) / CELL) * CELL
    z0 = math.floor((min(zs) - 100) / CELL) * CELL
    x1 = math.ceil((max(xs) + 100) / CELL) * CELL
    z1 = math.ceil((max(zs) + 100) / CELL) * CELL
    T = terrain(x0, z0, x1, z1, args.cache, args.refresh)

    out = {
        "name": zoo["tags"].get("name"),
        "source": "© OpenStreetMap contributors (ODbL) / 国土地理院 標高タイル",
        "origin": {"lat": LAT_O, "lon": LON_O, "m_lat": M_LAT, "m_lon": round(M_LON, 4),
                   "note": "x=東, z=南 (m)。tools/build_world.py と同じ換算"},
        "zoo": {"osm": f"{zoo['type']}/{zoo['id']}", "rings": rings_xz,
                "area_m2": round(sum(ring_area(r) for r in rings_xz), 1),
                "center": [round((min(xs) + max(xs)) / 2, 2), round((min(zs) + max(zs)) / 2, 2)],
                "tags": {k: v for k, v in zoo["tags"].items() if not k.startswith("name:")}},
        "terrain": T,
        **data,
    }
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"→ {args.out} ({os.path.getsize(args.out) / 1024:.0f} KB)", file=sys.stderr)
    if args.plan:
        os.makedirs(os.path.dirname(args.plan) or ".", exist_ok=True)
        draw_plan(out, args.plan)


if __name__ == "__main__":
    main()
