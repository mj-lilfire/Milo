"""How far the finer ground of fine_patch.py moves the skyline, seen from four sides. python skyline_check.py <peak>"""
import json, math, os, sys
import numpy as np
from scipy.ndimage import map_coordinates as mc
P = sys.argv[1]; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; n, c = 4033, 2016
s = json.load(open(D + "../terrain/unreal/%s_unreal.json" % P))["extentKm"] * 1000 / (n - 1)
f = np.fromfile(D + "Generated/%s_4033.f32" % P, "<f4").reshape(n, n); k = D + "Generated/%s_knob.npz" % P
if os.path.exists(k):
    d = np.load(k); f.ravel()[d["cell"]] = d["height"]
p = np.fromfile(D + "Generated/%s_patch.f32" % P, "<f4").reshape(n, n); u = np.linspace(-3500, 3500, 2400); bad = 0
for nm, cx, cy in (("south", 0, 12600), ("south-east", 9000, 9000), ("west", -13000, 500), ("north", 0, -13000)):
    L = math.hypot(cx, cy); B = math.atan2(-cx, -cy) + np.arcsin(u / L); t = np.arange(L - 4900, L + 4900, 2.0); X = cx + np.outer(np.sin(B), t); Y = cy + np.outer(np.cos(B), t); ins = np.maximum(abs(X), abs(Y)) < 4850; cz = 6800.0
    sil = lambda H, st: (lambda a: (a.max(1), a.argmax(1)))(np.where(ins, (mc(H, [Y / st + c, X / st + c], order=1) - cz) / t, -9))
    (a0, i0), (a1, _) = sil(f, s), sil(p, 2.5); m = (a1 - a0) * t[i0]; j = abs(m).argmax(); bad |= abs(m).max() > 5
    print("from the %s: 95%% within %.1f m, most %.1f m at %.0f E %.0f S" % (nm, np.percentile(abs(m), 95), abs(m).max(), X[j, i0[j]], Y[j, i0[j]]))
sys.exit(int(bad))
