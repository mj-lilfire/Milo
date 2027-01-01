"""film_measured.py <peak> <camera.json> [frames 0,400,800]   how much of the mountain's own ground in view (within 5 km of the centre of the map, as the eye sees it) comes from 8 m measurements"""
import json, os, sys
import numpy as np
from scipy.ndimage import map_coordinates as mc
D = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/"; P, cam = sys.argv[1:3]; F = json.load(open(cam))["frames"]; N = len(F); fr = [int(x) for x in sys.argv[3].split(",")] if len(sys.argv) > 3 else [0, N // 4, N // 2, 3 * N // 4, N - 1]
n = 4033; cs = json.load(open(D + "../terrain/unreal/%s_unreal.json" % P))["extentKm"] * 1000 / (n - 1); H = np.fromfile(D + "Generated/%s_4033.f32" % P, "<f4").reshape(n, n); G = np.unpackbits(np.load(D + "Generated/gapcheck/%s.npz" % P)["good"])[:n * n].reshape(n, n)
for f in (D + "Generated/%s_knob.npz" % P, D + "Tools/ground_patches/%s.npz" % P):
    if os.path.exists(f): G.ravel()[np.load(f)["cell"]] = 0
W, K, al = 480, 270, []
for i in fr:
    q = F[i]; p = np.array(q["pos"]) / 100; y, t = np.radians(q["yaw"]), np.radians(q["pitch"]); L = W / 2 / np.tan(np.radians(q["hfov"] / 2)); fw = np.array([np.cos(t) * np.cos(y), np.cos(t) * np.sin(y), np.sin(t)]); r = np.array([-np.sin(y), np.cos(y), 0]); u = np.array([-np.sin(t) * np.cos(y), -np.sin(t) * np.sin(y), np.cos(t)])
    X, Y = np.meshgrid(np.arange(W) + .5 - W / 2, K / 2 - np.arange(K) - .5); V = (fw + (X / L)[..., None] * r + (Y / L)[..., None] * u).reshape(-1, 3); V /= np.linalg.norm(V, axis=1, keepdims=True); d = np.full(len(V), 200.); j = np.arange(len(V)); hit = np.zeros(len(V), bool)
    for _ in range(4000):
        c = p + V[j] * d[j, None]; e = c[:, 2] - mc(H, [c[:, 1] / cs + 2016, c[:, 0] / cs + 2016], order=1, cval=-1e4); k = e <= 0; hit[j[k]] = True; g = ~k & (d[j] < 32000); d[j] += np.clip(e * .35, 5, 200); j = j[g]
        if not len(j): break
    A = p + V * d[:, None]; own = hit & (np.abs(A[:, :2]).max(1) < 5000); a = G[np.rint(A[own, 1] / cs + 2016).astype(int), np.rint(A[own, 0] / cs + 2016).astype(int)]; top = A[own, 2] > A[own, 2].max() - 500; al.append(a.mean()); print("frame %d: measured %.0f%% of the mountain's ground in view, top 500 m %.0f%%" % (i, 100 * a.mean(), 100 * a[top].mean()), flush=True)
print("%s: %.0f%% to %.0f%%" % (P, 100 * min(al), 100 * max(al)))
