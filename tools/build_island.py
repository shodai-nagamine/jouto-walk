#!/usr/bin/env python3
"""のんびり島ゲーム(public/shima.html)の島の形を、本物の島の標高から作る。

  python3 tools/build_island.py --bbox 26.6375,127.8060,26.6530,127.8260 --w 96 \
      --out public/data/shima_minna.json

国土地理院 標高タイル(dem5a、欠けは dem10b、海は無し)を W×H のマスに縮め、
マスごとに 0=海 1=浅瀬 2=砂浜 3=平地 4=高台 に分ける。ゲームの1マス=1m(縮尺は meta.scale)。
出典: 国土地理院 標高タイル
"""
import argparse, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from fetch_place_osm import dem

ap = argparse.ArgumentParser()
ap.add_argument("--bbox", required=True)
ap.add_argument("--w", type=int, default=96)
ap.add_argument("--out", required=True)
ap.add_argument("--name", default="水納島")
ap.add_argument("--cache", default="/tmp/place_cache")
a = ap.parse_args()
os.makedirs(a.cache, exist_ok=True)
s, w, n, e = map(float, a.bbox.split(","))
mlat = 111320.0; mlon = mlat * math.cos(math.radians((s + n) / 2))
ew, ns = (e - w) * mlon, (n - s) * mlat
W = a.w; H = max(8, round(W * ns / ew)); cell = ew / W
# 1マスにつき 3×3 点を取って平均
k = 3
xs = (np.arange(W * k) + .5) / (W * k); zs = (np.arange(H * k) + .5) / (H * k)
X, Z = np.meshgrid(xs, zs)
lons = w + X * (e - w); lats = n - Z * (n - s)
h = dem("dem5a", 15, lats, lons, a.cache)
if np.isnan(h).any():
    h10 = dem("dem10b", 14, lats, lons, a.cache)
    h = np.where(np.isnan(h), h10, h)
land = ~np.isnan(h)
h = np.where(land, h, -1.0)
hm = h.reshape(H, k, W, k).mean(axis=(1, 3))
lf = land.reshape(H, k, W, k).mean(axis=(1, 3))
print(f"{W}x{H} マス(1マス≈{cell:.1f}m) 標高 {np.nanmax(hm):.1f}m 陸 {int((lf>.5).sum())}マス", file=sys.stderr)
g = np.zeros((H, W), int)
hi = np.percentile(hm[lf > .5], 85) if (lf > .5).any() else 99
for z in range(H):
    for x in range(W):
        if lf[z, x] > .5:
            g[z, x] = 4 if hm[z, x] >= hi and hm[z, x] > 6 else (2 if hm[z, x] < 3 else 3)
        elif lf[z, x] > .05:
            g[z, x] = 2
# 浅瀬 = 陸から3マス以内の海
m = g > 0
for _ in range(3):
    d = m.copy(); d[1:] |= m[:-1]; d[:-1] |= m[1:]; d[:, 1:] |= m[:, :-1]; d[:, :-1] |= m[:, 1:]; m = d
sh = m & (g == 0)
g[sh] = 1
json.dump({"meta": {"name": a.name, "bbox": a.bbox, "w": W, "h": H, "scale": round(cell, 2),
                    "source": "国土地理院 標高タイル"},
           "grid": "".join(str(v) for v in g.ravel())}, open(a.out, "w"), ensure_ascii=False)
for z in range(0, H, 2):
    print("".join(" .:#^"[v] for v in g[z, ::1]), file=sys.stderr)
