"""Filled ground that stands too high, put right at one spot: a smooth surface between the heights round it.

  python knob_fix.py <peak> <km east> <km south> <reach m> <out.npz>
Only filled cells inside the reach change, and only downward; measured 8 m cells stay as they are. Needs Generated/gapcheck/<peak>.npz."""
import sys, json, os
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
P, E, S, R, OUT = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), sys.argv[5]
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); N = 4033
st = json.load(open(D + "/../terrain/unreal/%s_unreal.json" % P))["extentKm"] * 1000 / (N - 1)
h = np.fromfile(D + "/Generated/%s_4033.f32" % P, "<f4").reshape(N, N)
good = np.unpackbits(np.load(D + "/Generated/gapcheck/%s.npz" % P)["good"])[:N * N].reshape(N, N).astype(bool)
r0, c0 = N // 2 + round(S * 1000 / st), N // 2 + round(E * 1000 / st); k = int(R / st) + 3
w = (slice(r0 - k, r0 + k + 1), slice(c0 - k, c0 + k + 1)); a = h[w].astype(float); g = good[w]
yy, xx = np.mgrid[-k:k + 1, -k:k + 1]; free = (np.hypot(yy, xx) * st < R) & ~g
idx = -np.ones(a.shape, int); idx[free] = np.arange(free.sum()); rows, cols, v = [], [], []; b = np.zeros(free.sum())
for y, x in zip(*np.nonzero(free)):
    i = idx[y, x]; rows.append(i); cols.append(i); v.append(4.0)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        j = idx[y + dy, x + dx]
        if j >= 0:
            rows.append(i); cols.append(j); v.append(-1.0)
        else:
            b[i] += a[y + dy, x + dx]
f = a.copy(); f[free] = np.minimum(a[free], spsolve(sparse.csr_matrix((v, (rows, cols))), b)); ch = np.abs(f - a) > 0.05
rr, cc = np.nonzero(ch); cell = np.uint32((rr + r0 - k) * N + cc + c0 - k); np.savez_compressed(OUT, cell=cell, height=np.float32(f[ch]))
print("filled cells in reach %d, measured %d; changed %d, lowered at most %.0f m, middle %.0f -> %.0f m" % (free.sum(), (g & (np.hypot(yy, xx) * st < R)).sum(), ch.sum(), (a - f).max(), a[k, k], f[k, k]))
