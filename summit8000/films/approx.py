"""Place APPROXIMATE route sections where no open map exists, for films only.   python approx.py ROUTE   (reads approx/ROUTE.anchors.json, writes approx/ROUTE.json)

These lines are not surveyed, not traced from anyone's map, and must not be copied to data/routes or the app.
Method: anchors in order (positions with a source first, then named features found on the terrain), joined by the easiest way over
the ground: steepness, side slope and going downhill cost extra; a "ridge" section is drawn to the crest, a "gully" to the hollow.
Each section keeps its basis, its sources and how sure it is: "fair" (named feature found where descriptions say it is) or
"weak" (general side of the mountain only). Neither is confirmation: a matching height, or a match with one mapper's estimate,
supports a line and proves nothing. There is deliberately no higher grade.
"""
import json, math, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
import overlay as o

HERE = os.path.dirname(os.path.abspath(__file__))

def way(ter, a, b, kind, via_alt=None, cell=.03):
    """least-cost path in km coordinates between a and b"""
    pad = max(.6, .35 * math.hypot(b[0] - a[0], b[1] - a[1])); x0, x1 = min(a[0], b[0]) - pad, max(a[0], b[0]) + pad; y0, y1 = min(a[1], b[1]) - pad, max(a[1], b[1]) + pad
    nx, ny = int((x1 - x0) / cell) + 1, int((y1 - y0) / cell) + 1; X, Y = np.meshgrid(x0 + np.arange(nx) * cell, y0 + np.arange(ny) * cell); Z = ter.at(X, Y); bad = Z < -5; Z = np.where(bad, Z[~bad].min(), Z)
    rel = Z - gaussian_filter(Z, .15 / cell); rel /= rel.std() + 1e-9; shape = {"ridge": -rel, "gully": rel, "face": np.zeros_like(rel), "glacier": .5 * rel}[kind]; pull = {"ridge": 1.6, "gully": 1.2, "face": 0, "glacier": .8}[kind]
    I, J, C = [], [], []; idx = np.arange(nx * ny).reshape(ny, nx)
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1), (1, 2), (2, 1), (1, -2), (2, -1)):
        s0 = np.s_[0:ny - dy, max(0, -dx):nx - max(0, dx)]; s1 = np.s_[dy:ny, max(0, dx):nx - max(0, -dx)]; L = cell * math.hypot(dx, dy); dz = Z[s1] - Z[s0]; g = np.abs(dz) / L; ln = np.hypot(L, dz)
        base = ln * (1 + (g / .8) ** 2) * (1 + pull * np.clip(.8 + .5 * (shape[s0] + shape[s1]), 0, 3)) + 50 * (bad[s0] | bad[s1])
        for up, i, j in ((dz, idx[s0], idx[s1]), (-dz, idx[s1], idx[s0])): I.append(i.ravel()); J.append(j.ravel()); C.append((base + 6 * np.clip(-up, 0, None)).ravel())
    G = csr_matrix((np.concatenate(C), (np.concatenate(I), np.concatenate(J))), shape=(nx * ny,) * 2); n = lambda p: idx[int(round((p[1] - y0) / cell)), int(round((p[0] - x0) / cell))]
    _, pr = dijkstra(G, indices=n(a), return_predecessors=True); k = n(b); out = []
    while k >= 0: out.append((X.flat[k], Y.flat[k])); k = pr[k] if k != n(a) else -1
    p = np.array(out[::-1]); p[0], p[-1] = a[:2], b[:2]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.arange(0, s[-1], .015); r = np.c_[np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])]
    if len(r) > 12: r = np.c_[gaussian_filter(r[:, 0], 3, mode="nearest"), gaussian_filter(r[:, 1], 3, mode="nearest")]; r[0], r[-1] = a[:2], b[:2]
    return r

def build(rid):
    A = json.load(open(os.path.join(HERE, "approx", rid + ".anchors.json"), encoding="utf-8")); old = os.path.join(HERE, "approx", rid + ".json")
    if os.path.exists(old):                                        # overlay.route() reads the summit from the last build: bring it up to date first
        q = json.load(open(old, encoding="utf-8"))
        T = ("summit_at", "summit_decided", "summit_drawn", "follow_map")
        if any(q.get(k) != A.get(k) for k in T): [q.pop(k, None) for k in T]; q.update({k: A[k] for k in T if k in A}); json.dump(q, open(old, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    ter = o.Terrain(A["peak"]); pieces, L, _ = o.route(rid, ter); out = []; prev = None
    for k in A["anchors"]:
        if k.get("at") == "line_end": p = np.array(pieces[-1][0][-1][:2])
        elif k.get("at") == "line_start": p = np.array(pieces[0][0][0][:2])
        elif k.get("at") == "summit" and "summit_at" in A: p = np.array([float(q) for q in ter.local(*(A["summit_drawn"]["at"] if "summit_drawn" in A else A["summit_at"]))])
        elif k.get("at") == "summit": p = next(q["p"] for q in o.route(rid, ter)[2] if q["id"] == "summit")[:2]
        else: p = np.array([float(q) for q in ter.local(k["lat"], k["lon"])])
        z = float(ter.at(*p)) * 1000; lo, hi = k.get("alt", [None, None])
        fits = lo is None or lo - 150 <= z <= hi + 150
        print(f"  {k['name']:34s} ground {z:5.0f} m" + (f"  described {lo}-{hi} m  {'fits' if fits else 'DOES NOT FIT'}" if lo else ""))
        if not fits: sys.exit("an anchor disagrees with the ground: move it or leave a gap")
        if prev is not None and not k.get("gap_before"):
            if k["kind"] == "trace":                              # a piece of a ridge trace made by the PC session on the same terrain
                q = np.array(json.load(open(os.path.join(o.ROOT, "unreal", "Tools", "ridges", k["trace"] + ".json"), encoding="utf-8"))["points"], float); tx, ty = ter.local(q[:, 0], q[:, 1]); i, j = (int(np.hypot(tx - v[0], ty - v[1]).argmin()) for v in (prev, p)); r = np.r_[[prev], np.c_[tx, ty][i:j + 1], [p]]
            elif k.get("through"):                                # along points found on the crest of our own ground, where the way-finder would cut across
                r = np.array([prev] + [[float(v) for v in ter.local(*w)] for w in k["through"]] + [p]); d_ = np.r_[0, np.cumsum(np.hypot(*np.diff(r, axis=0).T))]; e_ = np.r_[np.arange(0, d_[-1], .015), d_[-1]]; r = np.c_[np.interp(e_, d_, r[:, 0]), np.interp(e_, d_, r[:, 1])]
            else: r = way(ter, prev, p, k["kind"])
            la, lo_ = ter.lat0 + r[:, 1] / 110.8, ter.lon0 + r[:, 0] / (111.32 * math.cos(math.radians(ter.lat0)))
            out.append(dict(to=k["name"], basis=k["basis"], sources=k["sources"], sure=k["sure"], points=[[round(float(a), 6), round(float(b), 6)] for a, b in zip(la, lo_)]))
        prev = p
    json.dump(dict(WARNING="APPROXIMATE. For films only. Not surveyed, not mapped, not for navigation. Do not copy to data/routes or the app.", route=rid, peak=A["peak"], **{k: A[k] for k in ("summit_at", "summit_decided", "summit_drawn", "follow_map", "marks") if k in A}, left_out=A.get("left_out", []), sections=out), open(os.path.join(HERE, "approx", rid + ".json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print("  wrote", len(out), "sections")

if __name__ == "__main__":
    for r in sys.argv[1:]: print(r); build(r)
