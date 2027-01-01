"""Where a repair moved the skyline, and what the sources say there: skyline_sources.py <peak> [camera.json frame,frame,...]
Three grounds: 8 m data before the repair, repaired, plain Copernicus 30 m. Columns: place, heights, how far each skyline differs, and whether the 8 m cell was measured."""
import json, math, os, sys
import numpy as np, scipy.ndimage as nd
P = sys.argv[1]; U = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; G = U + "Generated/"; n, c = 4033, 2016; s = json.load(open(U + "../terrain/unreal/%s_unreal.json" % P))["extentKm"] * 1000 / (n - 1)
rd = lambda p: np.fromfile(G + P + p, "<f4").reshape(n, n); old = rd("_4033.f32"); new = rd("_4033_gap.f32"); g = np.load(G + "gapcheck/%s.npz" % P); cop = g["base"]; good = np.unpackbits(g["good"])[:n * n].reshape(n, n).astype(np.float32)
print("summit area: old %.0f, repaired %.0f, Copernicus %.0f m; 8 m data put %.1f m up or down to fit" % (*(z[c - 60:c + 61, c - 60:c + 61].max() for z in (old, new, cop)), g["offset"]))
at = lambda H, x, y, o=1: nd.map_coordinates(H, [np.asarray(y) / s + c, np.asarray(x) / s + c], order=o, mode="nearest")
views = [(a, b, None, None, None) for a, b in ((0, 12600), (9000, 9000), (-13000, 500), (0, -13000))]; names = ["from the south", "from the south-east", "from the west", "from the north"]
if len(sys.argv) > 2:
    F = json.load(open(sys.argv[2]))["frames"]
    for k in map(int, sys.argv[3].split(",")): q = F[k]; views.append((q["pos"][0] / 100, q["pos"][1] / 100, q["pos"][2] / 100, q["yaw"], q["hfov"])); names.append("film frame %d" % k)
for nm, (cx, cy, cz, yaw, fov) in zip(names, views):
    if yaw is None: cz = 6800.0; L = math.hypot(cx, cy); B = math.atan2(-cy, -cx) + np.arcsin(np.linspace(-3500, 3500, 2400) / L)
    else: L = math.hypot(cx, cy); B = np.radians(yaw) + np.arctan(np.linspace(-1, 1, 2400) * math.tan(math.radians(fov / 2)))
    t = np.arange(max(300, L - 9000), L + 9000, 4.0); X = cx + np.outer(np.cos(B), t); Y = cy + np.outer(np.sin(B), t); ins = np.maximum(abs(X), abs(Y)) < (4850 if yaw is None else 15900)
    def sil(H): a = np.where(ins, (at(H, X, Y) - cz) / t, -9); return a.max(1), a.argmax(1)
    (a0, i0), (a1, i1), (a2, i2) = sil(old), sil(new), sil(cop); m = (a1 - a0) * t[i0]; lab, k = nd.label(nd.binary_dilation(abs(m) > 5, iterations=6)); print("\n%s: %d of 2400 directions moved more than 5 m" % (nm, (abs(m) > 5).sum()))
    for r in sorted(range(1, k + 1), key=lambda r: -abs(np.where(lab == r, m, 0)).max())[:7]:
        w = np.nonzero(lab == r)[0]; j = w[abs(m[w]).argmax()]; h = []
        for i, H in ((i0, old), (i1, new), (i2, cop)): x, y = X[j, i[j]], Y[j, i[j]]; h.append("%5.0f m at %5.0f E %5.0f N (8 m there %s)" % (at(H, [x], [y])[0], x, -y, "measured" if at(good, [x], [y])[0] > 0.5 else "FILLED"))
        d = t[i0[j]]; x, y = X[j, i0[j]], Y[j, i0[j]]; print("  %3d dirs, repaired - old %+6.1f m, old - Copernicus %+6.1f, repaired - Copernicus %+6.1f\n      old %s | repaired %s | Cop %s\n      at the old spot: old %.0f, repaired %.0f, Copernicus %.0f" % (len(w), m[j], (a0[j] - a2[j]) * d, (a1[j] - a2[j]) * d, *h, *(at(H, [x], [y])[0] for H in (old, new, cop))))
