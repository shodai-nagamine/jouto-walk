#!/usr/bin/env python3
"""那覇タイルの外の場所(美ら海の海洋博公園など)を、ボクセルの街用のデータにする。

  python3 tools/fetch_place_osm.py --bbox 26.6880,127.8700,26.7010,127.8840 \
      --out public/data/place_churaumi.json

那覇タイル(public/data/tiles/t_*.json)と同じ形で書くので、place_voxel.js が
そのまま読める(1 枚の大きなタイルとして扱う)。
  - terrain: 国土地理院 標高タイル dem5a(欠けは dem10b、海は -2m)を 5m 格子に
  - buildings: OSM の建物。高さは height → building:levels×3.5m → 6m の順
  - roads: OSM の車道の線を幅つきの四角形の並びにしたもの
  - footways / parks / water / sand(砂浜) / names(名前つきの地点)
座標は城東小あるきと同じ(原点 26.2233,127.7322、x=東・z=南、m)。
ネットワークは curl で取る(このクラウド環境では Python の urllib がプロキシで切れることがある)。
出典: © OpenStreetMap contributors (ODbL) / 国土地理院 標高タイル
"""
import argparse
import io
import json
import math
import os
import subprocess
import sys
import time

import numpy as np
from PIL import Image

LAT_O, LON_O = 26.2233, 127.7322
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(LAT_O))
CELL = 5.0
HALF = 500.0
ROAD_W = {"motorway": 12, "trunk": 11, "primary": 10, "secondary": 8, "tertiary": 7,
          "unclassified": 5.5, "residential": 5.5, "service": 4.5, "living_street": 5}
FOOT = {"footway", "path", "pedestrian", "steps", "cycleway", "track", "bridleway"}


def curl(url, data=None, timeout=120):
    cmd = ["curl", "-s", "-m", str(timeout), "-A", "jouto-walk/1.0", "-w", "\n%{http_code}"]
    if data is not None:
        cmd += ["--data-urlencode", "data=" + data]
    out = subprocess.run(cmd + [url], capture_output=True).stdout
    body, _, code = out.rpartition(b"\n")
    return body, code.decode()


def overpass(q, cache):
    if os.path.exists(cache):
        return json.load(open(cache, encoding="utf-8"))
    for i in range(6):
        body, code = curl("https://overpass-api.de/api/interpreter", q, 180)
        if code == "200":
            open(cache, "wb").write(body)
            return json.loads(body)
        print(f"  Overpass {code}、{15 * (i + 1)}秒待って再試行", file=sys.stderr)
        time.sleep(15 * (i + 1))
    sys.exit("Overpass から取れなかった")


def to_xz(lat, lon):
    return (lon - LON_O) * M_LON, -(lat - LAT_O) * M_LAT


def dem(kind, z, lats, lons, cache):
    n = 2 ** z
    fx = (lons + 180) / 360 * n * 256 - 0.5
    fy = (1 - np.arcsinh(np.tan(np.radians(lats))) / np.pi) / 2 * n * 256 - 0.5
    x0, y0 = np.floor(fx).astype(int), np.floor(fy).astype(int)
    tiles = {}

    def tile(tx, ty):
        p = os.path.join(cache, f"{kind}_{z}_{tx}_{ty}.png")
        if not os.path.exists(p):
            body, code = curl(f"https://cyberjapandata.gsi.go.jp/xyz/{kind}_png/{z}/{tx}/{ty}.png", timeout=60)
            open(p, "wb").write(body if code == "200" else b"")
            time.sleep(0.2)
        d = open(p, "rb").read()
        if not d:
            return np.full((256, 256), np.nan)
        a = np.asarray(Image.open(io.BytesIO(d)).convert("RGB")).astype(np.int64)
        v = a[..., 0] * 65536 + a[..., 1] * 256 + a[..., 2]
        h = np.where(v < 2 ** 23, v, v - 2 ** 24).astype(float) * 0.01
        h[v == 2 ** 23] = np.nan
        return h

    def get(ix, iy):
        out = np.empty(ix.shape)
        tx, ty = ix // 256, iy // 256
        for key in set(zip(tx.ravel().tolist(), ty.ravel().tolist())):
            if key not in tiles:
                tiles[key] = tile(*key)
            m = (tx == key[0]) & (ty == key[1])
            out[m] = tiles[key][iy[m] - key[1] * 256, ix[m] - key[0] * 256]
        return out

    wx, wy = fx - x0, fy - y0
    return (get(x0, y0) * (1 - wx) * (1 - wy) + get(x0 + 1, y0) * wx * (1 - wy)
            + get(x0, y0 + 1) * (1 - wx) * wy + get(x0 + 1, y0 + 1) * wx * wy)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bbox", required=True, help="南,西,北,東(緯度経度)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--cache", default="/tmp/place_cache")
    a = ap.parse_args()
    s, w, n, e = map(float, a.bbox.split(","))
    os.makedirs(a.cache, exist_ok=True)
    xa, zb = to_xz(s, w)
    xb, za = to_xz(n, e)
    off = (math.floor(xa / CELL) * CELL + HALF, math.floor(za / CELL) * CELL + HALF)   # local = world - off + HALF
    nx = int(math.ceil((xb - xa) / CELL)) + 2
    nz = int(math.ceil((zb - za) / CELL)) + 2
    N = max(nx, nz)

    # 標高(格子は terrain[ix * N + iz]、那覇タイルと同じ並び)
    ix, iz = np.meshgrid(np.arange(N), np.arange(N), indexing="ij")
    X = off[0] - HALF + ix * CELL
    Z = off[1] - HALF + iz * CELL
    lons, lats = X / M_LON + LON_O, -Z / M_LAT + LAT_O
    h = dem("dem5a", 15, lats, lons, a.cache)
    if np.isnan(h).any():
        h10 = dem("dem10b", 14, lats, lons, a.cache)
        h = np.where(np.isnan(h), h10, h)
    h = np.where(np.isnan(h), -2.0, h)          # どちらにも無い所は海
    print(f"標高 {N}×{N}(5m)  {np.nanmin(h):.1f}〜{np.nanmax(h):.1f}m", file=sys.stderr)

    js = overpass(f"[out:json][timeout:150];(way({s},{w},{n},{e});relation[\"type\"=\"multipolygon\"]({s},{w},{n},{e}););out geom tags;",
                  os.path.join(a.cache, f"osm_{a.bbox}.json"))

    def loc(lat, lon):
        x, z = to_xz(lat, lon)
        return [round(x - off[0] + HALF, 2), round(z - off[1] + HALF, 2)]

    def flat(pts):
        return [v for p in pts for v in p]

    out = {"meta": {"offset": [off[0], off[1]], "cell": CELL, "n": N, "source": "© OpenStreetMap contributors (ODbL) / 国土地理院 標高タイル"},
           "terrain": [round(float(v), 2) for v in h.ravel()],
           "buildings": [], "roads": [], "footways": [], "parks": [], "water": [], "sand": [], "names": []}
    for el in js["elements"]:
        t = el.get("tags", {})
        rings = []
        if el["type"] == "way" and "geometry" in el:
            rings = [[loc(p["lat"], p["lon"]) for p in el["geometry"]]]
        elif el["type"] == "relation":
            rings = [[loc(p["lat"], p["lon"]) for p in m["geometry"]] for m in el.get("members", [])
                     if m.get("role") == "outer" and "geometry" in m]
        for pts in rings:
            if len(pts) < 2:
                continue
            closed = len(pts) > 3 and pts[0] == pts[-1]
            if "building" in t and closed:
                hgt = None
                try:
                    hgt = float(str(t.get("height", "")).replace("m", "")) if "height" in t else None
                except ValueError:
                    pass
                if hgt is None and "building:levels" in t:
                    try:
                        hgt = float(t["building:levels"]) * 3.5
                    except ValueError:
                        pass
                b = {"h": round(hgt or 6.0, 1), "f": flat(pts[:-1])}
                if t.get("name"):
                    b["name"] = t["name"]
                out["buildings"].append(b)
            elif t.get("highway") in ROAD_W:
                wd = ROAD_W[t["highway"]] / 2
                for i in range(1, len(pts)):
                    (ax, az), (bx, bz) = pts[i - 1], pts[i]
                    L = math.hypot(bx - ax, bz - az)
                    if L < 0.1:
                        continue
                    px, pz = -(bz - az) / L * wd, (bx - ax) / L * wd
                    ex, ez = (bx - ax) / L * wd, (bz - az) / L * wd    # つなぎ目を埋めるよう少し延ばす
                    out["roads"].append({"f": [round(v, 2) for v in [ax - ex + px, az - ez + pz, bx + ex + px, bz + ez + pz,
                                                                      bx + ex - px, bz + ez - pz, ax - ex - px, az - ez - pz]]})
            elif t.get("highway") in FOOT:
                out["footways"].append({"k": t["highway"], "f": flat(pts)})
            elif closed and (t.get("natural") == "water" or t.get("leisure") == "swimming_pool"):
                out["water"].append({"name": t.get("name", ""), "k": "water", "f": flat(pts[:-1])})
            elif closed and t.get("natural") in ("beach", "sand"):
                out["sand"].append({"name": t.get("name", ""), "f": flat(pts[:-1])})
            elif closed and (t.get("leisure") in ("park", "garden", "playground") or t.get("landuse") in ("grass", "recreation_ground")):
                out["parks"].append({"name": t.get("name", ""), "k": "park", "f": flat(pts[:-1])})
        if t.get("name") and rings and rings[0]:
            r = rings[0]
            out["names"].append({"name": t["name"], "x": round(sum(p[0] for p in r) / len(r), 1),
                                 "z": round(sum(p[1] for p in r) / len(r), 1),
                                 "k": t.get("building") or t.get("tourism") or t.get("leisure") or t.get("natural") or t.get("highway") or ""})
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"建物 {len(out['buildings'])} / 車道片 {len(out['roads'])} / 歩道 {len(out['footways'])} / 公園 {len(out['parks'])} "
          f"/ 砂浜 {len(out['sand'])} → {a.out} ({os.path.getsize(a.out) // 1024} KB)", file=sys.stderr)


if __name__ == "__main__":
    main()
