"""Fill the gaps of the 8 m data so that the filled ground meets the measured edge without a step: gap_fill.py <peak>
Reads Generated/<peak>_4033.f32, writes Generated/<peak>_4033_gap.f32 (for test levels). Measured cells never change.
In a gap the 30 m surface keeps its shape and is shifted; the shift equals the measured difference at the edge and runs smoothly between the edges, fading over
about 300 m (screened Laplace equation). No filled cell ends above the highest measured cell beside its gap, unless the 30 m surface itself stands higher there."""
import json, os, sys
import numpy as np, scipy.ndimage as nd
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg
P = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); G = HERE + "/../Generated/"; n = 4033
f = np.fromfile(G + P + "_4033.f32", "<f4").reshape(n, n); good = np.unpackbits(np.load(G + "gapcheck/%s.npz" % P)["good"])[:n * n].reshape(n, n).astype(bool)
SRC = os.environ.get("S8K_SRC") or HERE + "/../SourceData/"; meta = json.load(open(SRC + P + "_unreal.json")); n0 = meta["size"][0]; s = meta["extentKm"] * 1000 / (n - 1)
raw = np.fromfile(SRC + meta["heightmap"], "<u2").reshape(n0, n0); b30 = meta["zMinM"] + raw / 65536.0 * (meta["zMaxM"] - meta["zMinM"])
base = nd.zoom(b30, n / n0, order=3, mode="nearest", grid_mode=False)[:n, :n].astype(np.float32); d = f - base
fixed = good.copy(); pf = HERE + "/ground_patches/%s.npz" % P
if os.path.exists(pf): fixed.ravel()[np.load(pf)["cell"]] = True                    # heights settled by hand stay
kf = G + P + "_knob.npz"
if os.path.exists(kf): kz = np.load(kf); f.ravel()[kz["cell"]] = kz["height"]; fixed.ravel()[kz["cell"]] = True; d = f - base      # and lumps put right by knob_fix.py
ext = nd.distance_transform_edt(~fixed) ; todo = ~fixed & (ext < 110)                # about 1 km: beyond that the shift is nothing
c = slice(1, n - 1); m = np.zeros_like(todo); m[c, c] = todo[c, c]; idx = -np.ones((n, n), int); k = int(m.sum()); idx[m] = np.arange(k); I, J = np.nonzero(m)
rhs = np.zeros(k); R, C = [], []
for di, dj in ((0, 1), (0, -1), (1, 0), (-1, 0)):
    q = idx[I + di, J + dj]; u = q >= 0; R.append(np.nonzero(u)[0]); C.append(q[u]); e = ~u & fixed[I + di, J + dj]; rhs[e] += d[I + di, J + dj][e]
A = diags(np.full(k, 4 + (s / 300.0) ** 2)) - coo_matrix((np.ones(sum(map(len, R))), (np.concatenate(R), np.concatenate(C))), (k, k)); u, info = cg(A.tocsr(), rhs, rtol=1e-6, maxiter=4000)
out = f.copy(); far = ~fixed & ~m; out[far] = base[far]; out[m] = base[m] + u
lab, cnt = nd.label(~fixed, np.ones((3, 3))); rim = fixed & nd.binary_dilation(~fixed, np.ones((3, 3))); top = nd.maximum(np.where(rim, f, -1e9), nd.grey_dilation(lab, size=3), np.arange(cnt + 1))
cap = np.maximum(top[lab], base); hit = ~fixed & (out > cap); out[hit] = cap[hit]
if P in ("manaslu", "gasherbrum-ii", "broad-peak"):                                   # here the highest ground is itself filled, or lies beside a gap: the summit must not move, so the old ground stays round it
    Y, X = np.ogrid[:n, :n]; near = np.hypot(X - n // 2, Y - n // 2) * s < 1500; z = np.where(near, f, 0); tops = list(zip(*np.nonzero((z == nd.maximum_filter(z, 37)) & (z > z.max() - (250 if P == "broad-peak" else 1)))))
    r = np.min([np.hypot(X - j, Y - i) * s for i, j in tops], 0); k_ = np.clip((r - 80) / 170, 0, 1); k_ = k_ * k_ * (3 - 2 * k_); out = np.where(fixed, f, f + (out - f) * k_).astype(np.float32); print("old ground kept round %d tops" % len(tops))
if P != "nanga-parbat":                                                                # Nanga Parbat's film was rendered before this step, and its skyline needs none
    # Low measured cells at a gap's edge pull the filled ground down with them, high ones up. Inside the gap the ground must not leave the range of its two sources (the first filling and the
    # 30 m surface): K2's Shoulder had sunk 65 m below both. (Deep in a wide gap the two are nearly the same source, so a height there stays uncertain: K2's Shoulder by about 60 m.) Nothing changes at the measured edge; the correction is whole from about 60 m in.
    t = np.clip((nd.distance_transform_edt(~fixed) * s - 4) / 60, 0, 1); t = t * t * (3 - 2 * t); lo, hi = np.minimum(f, base), np.maximum(f, base)
    for _ in range(4):
        up, dn = (np.where(fixed, 0, np.clip(q, 0, None)) for q in (lo - out, out - hi)); out = np.where(fixed, out, out + (nd.gaussian_filter(nd.maximum_filter(up, 3), 3) - nd.gaussian_filter(nd.maximum_filter(dn, 3), 3)) * t).astype(np.float32)
assert (out[fixed] == f[fixed]).all(); out.astype("<f4").tofile(G + P + "_4033_gap.f32")
def steps(z): return sum(int((np.abs(x - (np.roll(x, 2, a) + np.roll(x, -2, a)) / 2)[np.diff(good.astype(int), axis=a) != 0] > 20).sum()) for a in (0, 1) for x in [np.diff(z, axis=a)])
ch = np.abs(out - f)[~fixed]; print("%s: solver %d, measured %.0f%%, steps over 20 m at gap edges %d > %d; filled ground moved: median %.1f m, 99%% %.0f m, most %.0f m; held at the edge's height: %d cells" % (P, info, good.mean() * 100, steps(f), steps(out), np.median(ch), np.percentile(ch, 99), ch.max(), hit.sum()))
