"""Rasterise OpenStreetMap glacier outlines onto a peak's terrain grid.

Source: OpenStreetMap (natural=glacier) through the public Overpass API. Licence: Open Database
License; credit "(c) OpenStreetMap contributors", https://www.openstreetmap.org/copyright.
Many Himalayan and Karakoram outlines in OSM were imported from glacier inventories; they are
outlines of glacier extent, not of crevasses or ice cliffs.

Writes Generated/<peak>_glacier.png (8-bit, 4096 x 4096, row 0 = north, 255 = glacier) and
<peak>_glacier.json. Same grid as summit8000/tools/build_terrain.py.
Usage: python glaciers.py <peak>
"""
import json, math, os, sys, time
import requests
from PIL import Image, ImageDraw

PEAK = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "Generated")
META = os.path.join(HERE, "..", "..", "terrain", "unreal", PEAK + "_unreal.json")
N = 4096
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]


def main():
    meta = json.load(open(META, encoding="utf-8"))
    lat0, lon0, half = meta["lat0"], meta["lon0"], meta["extentKm"] / 2.0
    kx = math.cos(math.radians(lat0)) * 111.32
    s, n_ = lat0 - half / 110.95, lat0 + half / 110.95
    w, e = lon0 - half / kx, lon0 + half / kx
    q = '[out:json][timeout:120];(way["natural"="glacier"](%f,%f,%f,%f);relation["natural"="glacier"](%f,%f,%f,%f););out geom;' % (s, w, n_, e, s, w, n_, e)
    data = None
    for attempt in range(6):
        try:
            r = requests.post(ENDPOINTS[attempt % len(ENDPOINTS)], data={"data": q}, timeout=180,
                              headers={"User-Agent": "terrain-research-script/1.0"})
            if r.status_code == 200:
                data = r.json(); break
        except Exception:
            pass
        time.sleep(10 + 10 * attempt)
    if data is None:
        raise SystemExit("Overpass did not answer")

    def px(pt):
        x = (pt["lon"] - lon0) * kx; y = (pt["lat"] - lat0) * 110.95
        return ((x + half) / (2 * half) * (N - 1), (half - y) / (2 * half) * (N - 1))

    def rings(parts):
        """Join way fragments into closed rings."""
        parts = [list(p) for p in parts if len(p) >= 2]
        out = []
        while parts:
            ring = parts.pop(0)
            changed = True
            while ring[0] != ring[-1] and changed:
                changed = False
                for i, p in enumerate(parts):
                    if p[0] == ring[-1]:
                        ring += p[1:]; parts.pop(i); changed = True; break
                    if p[-1] == ring[-1]:
                        ring += p[::-1][1:]; parts.pop(i); changed = True; break
            if len(ring) >= 3:
                out.append(ring)
        return out

    img = Image.new("L", (N, N), 0)
    draw = ImageDraw.Draw(img)
    holes, count = [], 0
    for el in data.get("elements", []):
        if el["type"] == "way" and "geometry" in el:
            draw.polygon([px(p) for p in el["geometry"]], fill=255); count += 1
        elif el["type"] == "relation":
            outer = [[(p["lat"], p["lon"]) for p in m["geometry"]] for m in el.get("members", []) if m.get("role") != "inner" and "geometry" in m]
            inner = [[(p["lat"], p["lon"]) for p in m["geometry"]] for m in el.get("members", []) if m.get("role") == "inner" and "geometry" in m]
            for ring in rings(outer):
                draw.polygon([px({"lat": a, "lon": b}) for a, b in ring], fill=255)
            holes += rings(inner); count += 1
    for ring in holes:                                   # rock islands inside a glacier
        draw.polygon([px({"lat": a, "lon": b}) for a, b in ring], fill=0)
    img.save(os.path.join(GEN, PEAK + "_glacier.png"))
    share = sum(img.histogram()[128:]) / float(N * N)
    json.dump({"source": "OpenStreetMap natural=glacier via Overpass API", "licence": "ODbL",
               "credit": "(c) OpenStreetMap contributors", "features": count,
               "glacierSharePercent": round(share * 100, 1)},
              open(os.path.join(GEN, PEAK + "_glacier.json"), "w"), indent=1)
    print("%s: %d glacier features, %.1f%% of the square" % (PEAK, count, share * 100))


main()
