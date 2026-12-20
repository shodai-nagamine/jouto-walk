#!/usr/bin/env python3
"""ボクセル那覇空港(airport-voxel.html)のデータを OSM から作る。

  python3 tools/build_naha_airport.py --cache /tmp/osm --out public/data/naha_airport.json

--cache のフォルダに Overpass の結果(aero / coast / bld / brel / road / misc .json)が無ければ取りに行く。
那覇空港は城東小あるきの那覇タイル(public/data/tiles)の西の端より外にあるので、タイルは使わず
OSM だけで組む。空港は埋立地でほぼ平らなので、地形は「陸 = 3m・海 = 0m」の 2 段にする。

出力:
  grid  : 3m 角のセルの種類(海・芝・エプロン・滑走路・誘導路・白線・黄線 …)を行ごとの連長圧縮で
  bld   : 建物の輪郭と高さ・種類(ターミナル・立体駐車場・格納庫・管制塔 …)
  rwy   : 滑走路 2 本(中心線の両端・幅)
  gates : 搭乗橋の先(飛行機を止める位置)
  routes: 誘導路をたどる地上走行の道すじ(出発 = ゲート→36R の南端、到着 = 36L の出口→ゲート)
座標は城東小あるきと同じ(原点 26.2233,127.7322、x=東・z=南、m)。
出典: © OpenStreetMap contributors (ODbL)
"""
import argparse
import heapq
import json
import math
import os
import subprocess

from PIL import Image, ImageDraw, ImageFilter

LAT_O, LON_O = 26.2233, 127.7322
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(LAT_O))
X0, Z0, X1, Z1 = -10350, 950, -7650, 5250     # 作る範囲(m)
CELL = 3

QUERIES = {
    "aero": 'way["aeroway"](26.168,127.615,26.222,127.675);',
    "coast": 'way["natural"="coastline"](26.150,127.600,26.235,127.690);',
    "bld": 'way["building"](26.185,127.635,26.212,127.660);',
    "brel": '(relation["building"](26.185,127.635,26.215,127.660);relation["aeroway"](26.185,127.635,26.215,127.660););',
    "road": 'way["highway"~"motorway|trunk|primary|secondary|tertiary"](26.18,127.63,26.215,127.67);',
    "misc": '(way["natural"~"wood|scrub|grassland|beach|water"](26.17,127.615,26.222,127.675);'
            'way["landuse"~"grass|meadow|forest"](26.17,127.615,26.222,127.675);'
            'way["leisure"="park"](26.17,127.615,26.222,127.675););',
}

# セルの種類
SEA, SHALLOW, GRASS, APRON, RWY, TWY, ROAD, WHITE, YELLOW, SAND, WOOD, TOWN, PARK = range(13)


def proj(g):
    return ((g["lon"] - LON_O) * M_LON, -(g["lat"] - LAT_O) * M_LAT)


def load(cache, key):
    path = os.path.join(cache, key + ".json")
    if not os.path.exists(path):
        # overpass-api.de は User-Agent が無いと 406。重い問い合わせは 502/504 が出るので数回やり直す
        os.makedirs(cache, exist_ok=True)
        q = "[out:json][timeout:90];" + QUERIES[key] + "out geom;"
        for _ in range(4):
            r = subprocess.run(["curl", "-s", "--max-time", "120", "-o", path, "-w", "%{http_code}",
                                "-A", "jouto-walk-osm-fetch/1.0", "-H", "Accept: application/json",
                                "--data-urlencode", "data=" + q, "https://overpass-api.de/api/interpreter"],
                               capture_output=True, text=True)
            if r.stdout == "200":
                break
            subprocess.run(["sleep", "20"])
        else:
            raise SystemExit(f"Overpass から {key} を取れなかった")
    with open(path, encoding="utf-8") as f:
        return json.load(f)["elements"]


def px(p):
    """m → 画像の座標(セル)"""
    return ((p[0] - X0) / CELL, (p[1] - Z0) / CELL)


def area(p):
    return abs(sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))) / 2


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="/tmp/osm")
    ap.add_argument("--out", default="public/data/naha_airport.json")
    ap.add_argument("--png", help="確認用にセルの種類を色で塗った画像を書く")
    a = ap.parse_args()
    E = {k: load(a.cache, k) for k in QUERIES}
    nx, nz = (X1 - X0) // CELL, (Z1 - Z0) // CELL

    # ------------------------------------------------ 陸と海: 海岸線を壁にして、海の点から塗りつぶす
    land = Image.new("L", (nx, nz), 0)
    d = ImageDraw.Draw(land)
    for e in E["coast"]:
        d.line([px(proj(g)) for g in e["geometry"]], fill=255, width=2)
    for seed in [(-10340, 960), (-10340, 5240), (-9300, 3900)]:
        s = (int((seed[0] - X0) / CELL), int((seed[1] - Z0) / CELL))
        if land.getpixel(s) == 0:
            ImageDraw.floodfill(land, s, 128)
    lm = land.load()
    cls = Image.new("L", (nx, nz), TOWN)
    for k in range(nz):
        for i in range(nx):
            if lm[i, k] == 128:
                cls.putpixel((i, k), SEA)
    D = ImageDraw.Draw(cls)
    landmask = cls.point(lambda v: 0 if v == SEA else 255)

    def poly(e, c):
        D.polygon([px(proj(g)) for g in e["geometry"]], fill=c)

    def line(pts, c, w):
        D.line([px(p) for p in pts], fill=c, width=max(1, round(w / CELL)), joint="curve")

    # 空港の敷地は芝、公園・緑地
    for e in E["aero"]:
        if e["tags"].get("aeroway") == "aerodrome":
            poly(e, GRASS)
    for e in E["misc"]:
        t = e["tags"]
        if len(e["geometry"]) < 3:
            continue
        if t.get("natural") == "beach":
            poly(e, SAND)
        elif t.get("natural") in ("wood", "scrub") or t.get("landuse") == "forest":
            poly(e, WOOD)
        elif t.get("leisure") == "park":
            poly(e, PARK)
        elif t.get("natural") == "water":
            poly(e, SHALLOW)
        else:
            poly(e, GRASS)
    # 道路(空港の外)
    RW = {"motorway": 20, "trunk": 16, "primary": 13, "secondary": 11, "tertiary": 8}
    for e in E["road"]:
        hw = e["tags"].get("highway", "").replace("_link", "")
        if e["tags"].get("bridge") == "yes" or e["tags"].get("tunnel") == "yes":
            continue
        line([proj(g) for g in e["geometry"]], ROAD, RW.get(hw, 8) * (0.6 if "_link" in e["tags"]["highway"] else 1))
    # エプロン → 誘導路 → 滑走路の順に上書き
    for e in E["aero"]:
        if e["tags"].get("aeroway") == "apron":
            poly(e, APRON)
    twys = [e for e in E["aero"] if e["tags"].get("aeroway") == "taxiway"]
    for e in twys:
        line([proj(g) for g in e["geometry"]], TWY, float(e["tags"].get("width", 23)))
    for e in twys:
        line([proj(g) for g in e["geometry"]], YELLOW, CELL)

    # ------------------------------------------------ 滑走路: 中心線の両端と幅から帯を作り、白線を描く
    rw_ways = {}
    for e in E["aero"]:
        t = e["tags"]
        if t.get("aeroway") == "runway":
            rw_ways.setdefault(t.get("ref"), []).append(e)
    runways = []
    for ref, ways in rw_ways.items():
        pts = [proj(g) for e in ways for g in e["geometry"]]
        # 南北に長いので z の最小・最大を両端に
        n = min(pts, key=lambda p: p[1])
        s = max(pts, key=lambda p: p[1])
        w = max(float(e["tags"].get("width", 0) or 0) for e in ways) or 45
        runways.append({"ref": ref, "n": [round(n[0], 1), round(n[1], 1)], "s": [round(s[0], 1), round(s[1], 1)], "w": w})
    px_cls = cls.load()
    for r in runways:
        paint_runway(px_cls, nx, nz, r)

    # 陸でないところは海に戻す(エプロンなどの多角形がはみ出した分)
    lmk = landmask.load()
    # 岸から 150m までは浅い海(サンゴ礁の色)
    grow = landmask
    for _ in range(5):
        grow = grow.filter(ImageFilter.MaxFilter(21))   # 1 回で 30m ずつ広げる
    gk = grow.load()
    for k in range(nz):
        for i in range(nx):
            if lmk[i, k] == 0:
                if px_cls[i, k] not in (SHALLOW,):
                    px_cls[i, k] = SHALLOW if gk[i, k] else SEA

    # ------------------------------------------------ 建物
    blds = []

    def add_bld(rings, t, kind=None):
        outer = rings[0]
        if len(outer) < 3:
            return
        cx = sum(p[0] for p in outer) / len(outer)
        cz = sum(p[1] for p in outer) / len(outer)
        if not (X0 < cx < X1 and Z0 < cz < Z1):
            return
        name = t.get("name", "")
        b = t.get("building", "yes")
        lv = t.get("building:levels")
        if kind is None:
            kind = ("tower" if "管制塔" in name else "parking" if b == "parking" else
                    "hangar" if b == "hangar" or t.get("aeroway") == "hangar" else
                    "station" if b == "train_station" else "house" if b in ("house", "residential") else "yes")
        h = float(lv) * 3.4 if lv else {"hangar": 18, "parking": 11, "tower": 14, "house": 7, "station": 12}.get(kind, 9)
        if kind == "yes" and area(outer) > 2500:
            h = max(h, 14)
        blds.append({"k": kind, "n": name, "h": round(h, 1),
                     "p": [[round(x, 1), round(z, 1)] for x, z in outer],
                     **({"holes": [[[round(x, 1), round(z, 1)] for x, z in r] for r in rings[1:]]} if len(rings) > 1 else {})})

    for e in E["bld"]:
        add_bld([[proj(g) for g in e["geometry"]]], e["tags"])
    for e in E["aero"]:
        if e["tags"].get("aeroway") == "hangar" and "building" not in e["tags"]:
            add_bld([[proj(g) for g in e["geometry"]]], e["tags"], "hangar")
    for e in E["brel"]:
        t = e["tags"]
        if t.get("aeroway") != "terminal" and t.get("building") is None:
            continue
        outers = join_rings([m for m in e.get("members", []) if m.get("role") == "outer" and "geometry" in m])
        inners = join_rings([m for m in e.get("members", []) if m.get("role") == "inner" and "geometry" in m])
        for o in outers:
            hs = [r for r in inners if inpoly(o, *r[0])]
            add_bld([o] + hs, t, "terminal")
    # ターミナルの上に重なる「那覇空港ビルディング」は外す(同じ建物の別の描き方)
    blds = [b for b in blds if not b["n"].startswith("那覇空港ビル")]
    for b in blds:
        if b["k"] == "terminal" and b["n"].startswith("那覇空港"):
            b["h"] = 20.0    # 4 階建てくらい(写真から推定)

    # ------------------------------------------------ ゲート(搭乗橋の先)
    bridges, bridge_lines = [], []
    for e in E["aero"]:
        if e["tags"].get("aeroway") == "jet_bridge":
            pts = [proj(g) for g in e["geometry"]]
            bridge_lines.append([[round(x, 1), round(z, 1)] for x, z in pts])
            bridges.append(min(pts, key=lambda p: p[0]))   # 西(エプロン側)の端
    gates = []
    for p in sorted(bridges, key=lambda p: p[1]):
        if gates and math.hypot(p[0] - gates[-1][0], p[1] - gates[-1][1]) < 30:
            continue
        gates.append([round(p[0], 1), round(p[1], 1)])

    # ------------------------------------------------ 地上走行の道すじ(誘導路のグラフを最短路でたどる)
    G = {}

    def node(p):
        return (round(p[0], 1), round(p[1], 1))

    def edge(a, b, k=1.0):
        w = math.hypot(a[0] - b[0], a[1] - b[1]) * k
        G.setdefault(a, []).append((b, w))
        G.setdefault(b, []).append((a, w))

    for e in twys:
        pts = [node(proj(g)) for g in e["geometry"]]
        for i in range(1, len(pts)):
            edge(pts[i - 1], pts[i])
    for ref, ways in rw_ways.items():
        for e in ways:
            pts = [node(proj(g)) for g in e["geometry"]]
            for i in range(1, len(pts)):
                edge(pts[i - 1], pts[i], 6.0)   # 滑走路の上はなるべく走らない
    nodes = list(G)

    def nearest(p, pred=lambda q: True):
        return min((q for q in nodes if pred(q)), key=lambda q: (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2)

    def path(a, b):
        dist, prev, pq = {a: 0}, {}, [(0, a)]
        while pq:
            dd, u = heapq.heappop(pq)
            if u == b:
                break
            if dd > dist[u]:
                continue
            for v, w in G[u]:
                if dd + w < dist.get(v, 1e18):
                    dist[v] = dd + w
                    prev[v] = u
                    heapq.heappush(pq, (dd + w, v))
        out = [b]
        while out[-1] != a:
            out.append(prev[out[-1]])
        return [list(p) for p in reversed(out)]

    east = next(r for r in runways if r["ref"] == "18L/36R")
    west = next(r for r in runways if r["ref"] == "18R/36L")
    # 出発: 36R(東の滑走路)の南端から北へ。到着: 36L(西の滑走路)に南から降りて北へ転がり、北の出口から
    dep_end = nearest(east["s"])
    arr_exit = nearest([west["n"][0], west["n"][1] + 180], lambda q: q[0] > west["n"][0] + 60)
    routes = []
    for g in gates:
        push = [g[0] - 55, g[1]]
        hold = nearest(push, lambda q: q[0] < g[0] - 30 and abs(q[1] - g[1]) < 80) if any(
            q[0] < g[0] - 30 and abs(q[1] - g[1]) < 80 for q in nodes) else nearest(push)
        routes.append({"gate": g, "push": [round(push[0], 1), round(push[1], 1)],
                       "dep": simplify(path(hold, dep_end)), "arr": simplify(path(arr_exit, hold))})

    # ------------------------------------------------ 書き出し(行ごとの連長圧縮)
    rows = []
    for k in range(nz):
        row, cur, n = [], px_cls[0, k], 0
        for i in range(nx):
            v = px_cls[i, k]
            if v == cur:
                n += 1
            else:
                row += [cur, n]
                cur, n = v, 1
        row += [cur, n]
        rows.append(row)
    out = {"meta": {"x0": X0, "z0": Z0, "cell": CELL, "nx": nx, "nz": nz,
                    "src": "© OpenStreetMap contributors (ODbL)"},
           "grid": rows, "bld": blds, "rwy": runways, "gates": gates, "bridges": bridge_lines, "routes": routes}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(a.out, os.path.getsize(a.out), "bytes", len(blds), "buildings", len(gates), "gates",
          sum(len(r) for r in rows) // 2, "runs")
    if a.png:
        pal = [(20, 70, 120), (60, 170, 180), (120, 170, 90), (200, 200, 195), (60, 60, 64), (90, 90, 92), (110, 110, 110),
               (255, 255, 255), (240, 200, 40), (230, 215, 170), (50, 110, 60), (190, 180, 165), (100, 160, 90)]
        im = Image.new("RGB", (nx, nz))
        im.putdata([pal[v] for v in cls.getdata()])
        dr = ImageDraw.Draw(im)
        for r in routes[:3]:
            dr.line([px(p) for p in r["dep"]], fill=(255, 0, 0), width=2)
            dr.line([px(p) for p in r["arr"]], fill=(0, 0, 255), width=2)
        im.save(a.png)


def paint_runway(c, nx, nz, r):
    """滑走路の帯と白線(中心線・縁・端のしま・接地点・番号)をセルに描く"""
    (ax, az), (bx, bz), w = r["n"], r["s"], r["w"]
    L = math.hypot(bx - ax, bz - az)
    ux, uz = (bx - ax) / L, (bz - az) / L      # 北端 → 南端
    vx, vz = -uz, ux
    num_n, num_s = r["ref"].split("/")[0][:2], r["ref"].split("/")[1][:2]   # 北端に書くのは 18、南端は 36
    side_n, side_s = r["ref"].split("/")[0][2:], r["ref"].split("/")[1][2:]
    lo_i = int((min(ax, bx) - w - X0) / CELL) - 2
    hi_i = int((max(ax, bx) + w - X0) / CELL) + 2
    lo_k = int((min(az, bz) - X0 * 0 - Z0) / CELL) - 2
    hi_k = int((max(az, bz) - Z0) / CELL) + 2
    for k in range(max(0, lo_k), min(nz, hi_k)):
        for i in range(max(0, lo_i), min(nx, hi_i)):
            x, z = X0 + (i + 0.5) * CELL, Z0 + (k + 0.5) * CELL
            u = (x - ax) * ux + (z - az) * uz
            v = (x - ax) * vx + (z - az) * vz
            if u < 0 or u > L or abs(v) > w / 2 + 7:
                continue
            col = RWY
            if abs(v) > w / 2:
                col = GRASS if c[i, k] == GRASS else c[i, k]
                if c[i, k] in (GRASS, TOWN):
                    col = APRON   # 肩
            elif abs(v) > w / 2 - CELL:
                col = WHITE    # 縁
            else:
                d = min(u, L - u)            # 近いほうの端からの距離
                end_n = u < L / 2
                if 6 < d < 50 and abs(v) < w / 2 - 4 and int((abs(v) - 1) / CELL) % 2 == 0 and abs(v) > 2:
                    col = WHITE    # 端のしま(ピアノ鍵盤)
                elif 60 < d < 96 and digit_at(num_n if end_n else num_s, side_n if end_n else side_s, d - 60, v if end_n else -v):
                    col = WHITE
                elif 300 < d < 360 and w / 2 - 16 < abs(v) < w / 2 - 5:
                    col = WHITE    # 接地点の目印
                elif d > 110 and abs(v) < CELL * 0.6 and int(u / 50) % 5 < 3 and int(u / 20) % 5 < 3:
                    col = WHITE    # 中心線(破線)
            c[i, k] = col


# 3×5 の数字(番号標識用)
DIG = {"0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111",
       "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001001001001",
       "8": "111101111101111", "9": "111101111001111", "L": "100100100100111", "R": "110101110101101"}


def digit_at(num, side, t, v):
    """端から t m・中心から v m の位置が番号の白か(飛行機から読める向き)。1 マス = 6m"""
    S = 6.0
    rows = 5
    rr = rows - 1 - int(t / S)
    if rr < 0 or rr >= rows:
        return False
    col = int((v + 21) / S)            # 2 桁 × 3 列 + 間 1 列 = 7 列 = 42m
    if col < 0 or col >= 7 or col == 3:
        return False
    ch = num[0] if col < 3 else num[1]
    cc = col if col < 3 else col - 4
    return DIG[ch][rr * 3 + cc] == "1"


def join_rings(members):
    """多角形の部品(線)をつないで輪にする"""
    segs = [[proj(g) for g in m["geometry"]] for m in members]
    rings = []
    while segs:
        r = segs.pop(0)
        changed = True
        while changed and math.hypot(r[0][0] - r[-1][0], r[0][1] - r[-1][1]) > 0.01:
            changed = False
            for i, s in enumerate(segs):
                if math.hypot(s[0][0] - r[-1][0], s[0][1] - r[-1][1]) < 0.01:
                    r += s[1:]
                elif math.hypot(s[-1][0] - r[-1][0], s[-1][1] - r[-1][1]) < 0.01:
                    r += s[::-1][1:]
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        rings.append(r)
    return rings


def inpoly(pts, x, z):
    inside = False
    j = len(pts) - 1
    for i in range(len(pts)):
        (ax, az), (bx, bz) = pts[i], pts[j]
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
            inside = not inside
        j = i
    return inside


def simplify(pts, tol=1.5):
    """ほぼ一直線の点を間引く(道すじを軽くする)"""
    if len(pts) < 3:
        return [[round(p[0], 1), round(p[1], 1)] for p in pts]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = out[-1], pts[i], pts[i + 1]
        L = math.hypot(c[0] - a[0], c[1] - a[1]) or 1
        dev = abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L
        if dev > tol:
            out.append(b)
    out.append(pts[-1])
    return [[round(p[0], 1), round(p[1], 1)] for p in out]


if __name__ == "__main__":
    main()
