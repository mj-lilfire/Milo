"""Trace the likely crest (or couloir) above a mapped route line, from the terrain alone. FILMS ONLY, NEVER A ROUTE IN THE APP.

Usage: trace_ridge.py [name ...]      Writes Tools/ridges/<name>.json (and a .png to look at)

The result is the cheapest way over the 8 m ground between fixed points when crests (or gully floors) are cheap and steep
sidewalls dear. It is a guess at a landform, not a climbed line: approximate, not mapped, not for navigation or planning.
Mapped camp points that were not used to steer it are listed with their distance from the trace, as a check.
"""
import json, math, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
HERE = os.path.dirname(os.path.abspath(__file__)); G = os.path.join(HERE, "..", "Generated"); ROOT = os.path.join(HERE, "..", "..")
N, HALF = 4033, 16.0; CELL = 32000.0 / (N - 1)
# route file, sign (+1 follow crests, -1 follow gully floors), waypoint ids passed through (sourced positions or landform points only)
JOBS = {
    "k2-abruzzi": ("k2-abruzzi", 1, []),
    "broad-peak-upper": ("broad-peak-west-face", 1, ["rocky-summit"]),
    # Gasherbrum II: tried and rejected. Unsteered it climbs a different ridge, about 1 km from the listed Camp 2, and no camp
    # above Camp 1 has a sourced position to steer it by.
}

def main(name):
    route, sign, via = JOBS[name]
    d = json.load(open(os.path.join(ROOT, "data", "routes", route + ".json"), encoding="utf-8")); peak = d["peakId"]
    m = json.load(open(os.path.join(ROOT, "terrain", "unreal", peak + "_unreal.json"))); la0, lo0 = m["lat0"], m["lon0"]
    kx, ky = 111320.0 * math.cos(math.radians(la0)), 110950.0
    H = np.fromfile(os.path.join(G, peak + "_hma_4033.f32"), dtype="<f4").reshape(N, N)
    ij = lambda la, lo: ((HALF * 1000 - (la - la0) * ky) / CELL, ((lo - lo0) * kx + HALF * 1000) / CELL)
    ll = lambda r, c: (la0 + (HALF * 1000 - r * CELL) / ky, lo0 + (c * CELL - HALF * 1000) / kx)
    wp = {w["id"]: w for w in d["waypoints"]}
    line = [ij(*p) for p in d["routeLine"]["points"]]
    s = ij(wp["summit"]["lat"], wp["summit"]["lon"])                       # snap the summit to the highest cell within 150 m
    r, c = int(s[0]), int(s[1]); k = 19; w = H[r-k:r+k+1, c-k:c+k+1]; q = np.unravel_index(np.argmax(w), w.shape); top = (r-k+q[0], c-k+q[1])
    if math.hypot(top[0] - s[0], top[1] - s[1]) * CELL > 60: top = s          # a different bump: keep the published summit point
    end = max((line[0], line[-1]), key=lambda p: H[int(p[0]), int(p[1])])  # the map's higher end
    pts = [end] + [ij(wp[v]["lat"], wp[v]["lon"]) for v in via] + [top]
    a = np.array(pts); r0, c0 = (a.min(0) - 160).astype(int); r1, c1 = (a.max(0) + 160).astype(int); h = H[r0:r1, c0:c1].astype(float)
    tpi = sum((h - gaussian_filter(h, x / CELL)) / x for x in (60, 150, 350)) * sign      # above its surroundings: a crest
    cost = np.exp(-np.clip(tpi / (tpi.std() + 1e-9), -2.5, 2.5) * 1.1)
    R, C = h.shape; idx = np.arange(R * C).reshape(R, C); I, J, V = [], [], []
    for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
        A = (slice(0, R - dr), slice(max(0, -dc), C - max(0, dc))); B = (slice(dr, R), slice(max(0, dc), C + min(0, dc)))
        run = CELL * math.hypot(dr, dc); L = np.hypot(run, h[B] - h[A]); v = L * (cost[A] + cost[B]) / 2 + 0.15 * L
        I += [idx[A].ravel(), idx[B].ravel()]; J += [idx[B].ravel(), idx[A].ravel()]; V += [v.ravel()] * 2
    g = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (R * C,) * 2).tocsr(); path = []
    node = lambda p: int(round(p[0] - r0)) * C + int(round(p[1] - c0))
    for p, q in zip(pts[:-1], pts[1:]):
        _, pre = dijkstra(g, indices=node(p), return_predecessors=True); x = node(q); seg = [x]
        while x != node(p): x = pre[x]; seg.append(x)
        path += seg[::-1][1 if path else 0:]
    P = np.array([(x // C + r0, x % C + c0) for x in path], float)
    S = P.copy()
    for _ in range(6): S[1:-1] = (S[:-2] + 2 * S[1:-1] + S[2:]) / 4
    z = map_coordinates(H, S.T, order=1); keep = list(range(0, len(S), 3)) + ([len(S) - 1] if (len(S) - 1) % 3 else [])
    drop = np.diff(z); checks = []
    for i, w in wp.items():
        if i in ("summit", *via): continue
        p = ij(w["lat"], w["lon"]); dist = np.hypot(*(S - p).T) * CELL; n = int(dist.argmin())
        checks.append({"id": i, "sourceKind": (w.get("positionSource") or {}).get("kind"), "metresFromTrace": round(float(dist[n])), "traceAltitudeThere": round(float(z[n])), "groundAtPoint": round(float(H[int(p[0]), int(p[1])])), "listedAltitude": (w.get("altM") or {}).get("typical")})
    out = {"name": name, "route": route, "label": "Approximate, not mapped", "use": "Films only. Not a climbed line; never show in the app as a route; needs checking by someone who knows the route before any planning use.",
           "method": "least-cost %s trace on the merged 8 m terrain" % ("crest" if sign > 0 else "gully"), "passesThrough": via, "startsAt": "higher end of the mapped OpenStreetMap line",
           "lengthM": round(float(np.hypot(np.hypot(*np.diff(S, axis=0).T) * CELL, drop).sum())), "descentM": round(float(-drop[drop < 0].sum())), "campChecks": checks,
           "points": [[round(ll(*S[i])[0], 6), round(ll(*S[i])[1], 6), round(float(z[i]), 1)] for i in keep]}
    os.makedirs(os.path.join(HERE, "ridges"), exist_ok=True); json.dump(out, open(os.path.join(HERE, "ridges", name + ".json"), "w"), indent=1)
    print("%s: %d m long, %.0f to %.0f m, loses %d m on the way, summit snapped %.0f m" % (name, out["lengthM"], z[0], z[-1], out["descentM"], math.hypot(top[0]-s[0], top[1]-s[1]) * CELL))
    for x in checks: print("   %-20s %5d m away; trace %d m there, ground %d, listed %s (%s)" % (x["id"], x["metresFromTrace"], x["traceAltitudeThere"], x["groundAtPoint"], x["listedAltitude"], x["sourceKind"]))
    # plan picture, for looking at
    from PIL import Image, ImageDraw
    gy, gx = np.gradient(h, CELL); sh = np.clip((gx * .6 + gy * .5 + .7) / np.sqrt(gx * gx + gy * gy + 1) * 200, 0, 255).astype("uint8")
    im = Image.fromarray(sh).convert("RGB").resize((C * 2, R * 2)); dr = ImageDraw.Draw(im); f = lambda p: (2 * (p[1] - c0), 2 * (p[0] - r0))
    dr.line([f(p) for p in line], fill=(255, 150, 0), width=3); dr.line([f(p) for p in S], fill=(0, 200, 255), width=3)
    for i, w in wp.items():
        x, y = f(ij(w["lat"], w["lon"])); dr.ellipse((x-5, y-5, x+5, y+5), outline=(255, 0, 0), width=2); dr.text((x+8, y-5), i, fill=(255, 0, 0))
    im.save(os.path.join(HERE, "ridges", name + ".png"))

for n in sys.argv[1:] or JOBS: main(n)
