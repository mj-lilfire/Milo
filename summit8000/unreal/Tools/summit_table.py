"""Print the summit each scene uses (s8k_common.summit_km) beside OpenStreetMap's summit node, with the distance and both heights in the built ground.
Usage: summit_table.py   No Unreal needed. OSM nodes read 2026-12-30, (c) OpenStreetMap contributors (ODbL)."""
import json, math, os, sys, types
import numpy as np
U = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.modules.setdefault("unreal", types.ModuleType("unreal")); sys.path.insert(0, U + "/Scripts")
import s8k_common as S
OSM = {"everest": (27.9880614, 86.92521), "k2": (35.8816528, 76.5134668), "kangchenjunga": (27.7030109, 88.1474775), "makalu": (27.8914385, 87.0884403), "cho-oyu": (28.0967465, 86.659634),
       "dhaulagiri": (28.6976088, 83.4894884), "manaslu": (28.5499829, 84.5597284), "nanga-parbat": (35.2384621, 74.5895446), "annapurna-i": (28.5958063, 83.8199199), "gasherbrum-i": (35.7246797, 76.697623),
       "broad-peak": (35.8136914, 76.5655569), "gasherbrum-ii": (35.7577323, 76.6532687), "shishapangma": (28.3517601, 85.7820697)}
EXTRA = [("lhotse", "everest", 27.9619855, 86.9325045, "OSM")]
if len(sys.argv) > 2: EXTRA.append(("dhaulagiri", "dhaulagiri", float(sys.argv[1]), float(sys.argv[2]), "Wikipedia"))


def ground(p):
    m = S.terrain_meta(p); lat0, lon0 = m["lat0"], m["lon0"]; h = np.memmap("%s/Generated/%s_4033.f32" % (U, p), "<f4", "r", shape=(4033, 4033)); half = m["extentKm"] / 2
    km = lambda la, lo: ((lo - lon0) * math.cos(math.radians(lat0)) * 111.32, (la - lat0) * 110.95)
    def at(x, y):
        c, r = (x + half) / (2 * half) * 4032, (half - y) / (2 * half) * 4032; i, j = int(r), int(c); a, b = r - i, c - j
        return float((1 - a) * ((1 - b) * h[i, j] + b * h[i, j + 1]) + a * ((1 - b) * h[i + 1, j] + b * h[i + 1, j + 1]))
    def top(x, y, rad):
        n = int(rad / (2 * half) * 4032) + 1; c, r = round((x + half) / (2 * half) * 4032), round((half - y) / (2 * half) * 4032); w = np.array(h[r - n:r + n + 1, c - n:c + n + 1]); yy, xx = np.mgrid[-n:n + 1, -n:n + 1]; w[np.hypot(xx, yy) > n] = -9
        k = np.unravel_index(w.argmax(), w.shape); return float(w.max()), math.hypot(k[0] - n, k[1] - n) * 2 * half / 4032 * 1000
    return km, at, top


print("mountain        scene summit (km E, N)  height | OSM summit (km E, N)  ground there | apart | highest within 100 m of OSM (and how far)")
def row(name, p, la, lo, tag=""):
    km, at, top = ground(p); x, y = km(la, lo); sx, sy, sz = S.summit_km(p); t, d = top(x, y, .1)
    print("%-15s %7.3f %7.3f  %7.0f m | %7.3f %7.3f  %6.0f m | %4.0f m | %6.0f m (%2.0f m) %s" % (name, sx, sy, sz, x, y, at(x, y), 1000 * math.hypot(x - sx, y - sy), t, d, tag))
for p in ["cho-oyu", "shishapangma", "dhaulagiri", "makalu"] + [q for q in OSM if q not in ("cho-oyu", "shishapangma", "dhaulagiri", "makalu")]: row(p, p, *OSM[p])
for n, p, la, lo, tag in EXTRA: row(n, p, la, lo, tag)
