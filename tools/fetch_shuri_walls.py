#!/usr/bin/env python3
"""ボクセル首里城用に、首里城一帯の石垣・塀の線を OSM から取る。

  python3 tools/fetch_shuri_walls.py --out public/data/shuri_walls.json

タイル(public/data/tiles)の walls には城郭の一部しか入っていないので、
barrier=wall / city_wall / retaining_wall を全部取り直す。高さのタグは無いので、
高さは描画側(place_voxel.js)で地形の段差から起こす。
座標は城東小あるきと同じ(原点 26.2233,127.7322、x=東・z=南、m)。
出典: © OpenStreetMap contributors (ODbL)
"""
import argparse
import json
import math
import urllib.parse
import urllib.request

LAT_O, LON_O = 26.2233, 127.7322
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(LAT_O))
BBOX = (26.2120, 127.7140, 26.2215, 127.7240)   # 首里城公園と龍潭・金城町の一部
Q = """[out:json][timeout:90];
(way["barrier"~"^(wall|city_wall|retaining_wall)$"]({b});
 way["historic"="citywalls"]({b}););
out geom tags;"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="public/data/shuri_walls.json")
    ap.add_argument("--input", help="取得済みの Overpass JSON を使う(取り直さない)")
    a = ap.parse_args()
    b = ",".join(str(v) for v in BBOX)
    if a.input:
        with open(a.input, encoding="utf-8") as fi:
            js = json.load(fi)
    else:
        js = fetch(b)
    convert(js, a.out)


def fetch(b):
    req = urllib.request.Request("https://overpass-api.de/api/interpreter",
                                 urllib.parse.urlencode({"data": Q.format(b=b)}).encode(),
                                 headers={"User-Agent": "jouto-walk/1.0"})
    return json.load(urllib.request.urlopen(req, timeout=120))


def convert(js, path):
    out = []
    for e in js["elements"]:
        t = e.get("tags", {})
        f = []
        for p in e.get("geometry", []):
            f += [round((p["lon"] - LON_O) * M_LON, 2), round(-(p["lat"] - LAT_O) * M_LAT, 2)]
        if len(f) < 4:
            continue
        k = "city" if t.get("barrier") == "city_wall" or t.get("historic") == "citywalls" else \
            "retain" if t.get("barrier") == "retaining_wall" else "wall"
        out.append({"k": k, "f": f})
    with open(path, "w", encoding="utf-8") as fo:
        json.dump({"source": "© OpenStreetMap contributors (ODbL)", "walls": out}, fo,
                  ensure_ascii=False, separators=(",", ":"))
    print(f"{len(out)} 本 → {path}")


if __name__ == "__main__":
    main()
