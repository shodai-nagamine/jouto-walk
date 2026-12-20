#!/usr/bin/env python3
"""那覇タイルの中の場所に、タイルに無い OSM の細かいもの(池・砂浜・庭園・競技場・
名前つきの建物)を足すためのデータを作る。

  python3 tools/fetch_place_extra.py --box -6250,150,-5900,480 --out public/data/place_naminoue_x.json

--box は城東小あるきの座標(x0,z0,x1,z1、m)。出力の f は「世界座標」のまま
(place_voxel.js は extra を offset 0 のタイルとして重ねる)。
出典: © OpenStreetMap contributors (ODbL)
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from fetch_place_osm import overpass, to_xz, LAT_O, LON_O, M_LAT, M_LON, FOOT  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--box", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--cache", default="/tmp/place_cache")
    a = ap.parse_args()
    x0, z0, x1, z1 = map(float, a.box.split(","))
    s, n = LAT_O - z1 / M_LAT, LAT_O - z0 / M_LAT
    w, e = LON_O + x0 / M_LON, LON_O + x1 / M_LON
    bb = f"{s:.6f},{w:.6f},{n:.6f},{e:.6f}"
    q = f"""[out:json][timeout:90];(
      way["natural"~"water|beach|sand"]({bb}); relation["natural"="water"]({bb});
      way["water"]({bb}); way["leisure"~"garden|pitch|stadium|track|swimming_pool"]({bb});
      way["highway"~"footway|path|pedestrian|steps"]({bb});
      way["building"]["name"]({bb}); way["amenity"="place_of_worship"]({bb});
      way["man_made"="bridge"]({bb}); way["bridge"]["highway"~"footway|path|pedestrian"]({bb});
    );out geom;"""
    os.makedirs(a.cache, exist_ok=True)
    js = overpass(q, os.path.join(a.cache, f"extra_{bb}.json"))

    def ring(geom):
        return [to_xz(p["lat"], p["lon"]) for p in geom]

    def flat(pts):
        return [round(v, 2) for p in pts for v in p]

    out = {"meta": {"source": "OpenStreetMap (ODbL)", "box": [x0, z0, x1, z1]},
           "water": [], "sand": [], "parks": [], "pitches": [], "footways": [], "named": [], "bridges": []}
    for el in js["elements"]:
        t = el.get("tags", {})
        if el["type"] == "relation":
            for m in el.get("members", []):
                if m.get("role") == "outer" and "geometry" in m:
                    out["water"].append({"name": t.get("name", ""), "f": flat(ring(m["geometry"])[:-1])})
            continue
        if "geometry" not in el:
            continue
        pts = ring(el["geometry"])
        closed = len(pts) > 3 and el["geometry"][0] == el["geometry"][-1]
        nm = t.get("name", "")
        if t.get("highway") in FOOT:
            k = "bridge" if t.get("bridge") else t["highway"]
            out["footways"].append({"k": k, "f": flat(pts), **({"name": nm} if nm else {})})
            continue
        if not closed:
            continue
        body = flat(pts[:-1])
        if t.get("natural") == "water" or "water" in t or t.get("leisure") == "swimming_pool":
            out["water"].append({"name": nm, "f": body})
        elif t.get("natural") in ("beach", "sand"):
            out["sand"].append({"name": nm, "f": body})
        elif t.get("leisure") == "garden":
            out["parks"].append({"name": nm, "k": "garden", "f": body})
        elif t.get("leisure") in ("pitch", "stadium", "track"):
            out["pitches"].append({"name": nm, "k": t["leisure"], "sport": t.get("sport", ""), "surface": t.get("surface", ""), "f": body})
        elif t.get("man_made") == "bridge":
            out["bridges"].append({"name": nm, "f": body})
        if "building" in t and (nm or t.get("amenity") == "place_of_worship"):
            out["named"].append({"name": nm, "b": t.get("building"), "levels": t.get("building:levels", ""),
                                 "height": t.get("height", ""), "roof": t.get("roof:shape", ""),
                                 "rel": t.get("religion", ""), "f": body})
    json.dump(out, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(a.out, {k: len(v) for k, v in out.items() if isinstance(v, list)})


if __name__ == "__main__":
    main()
