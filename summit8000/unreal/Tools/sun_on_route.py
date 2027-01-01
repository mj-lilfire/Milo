"""sun_on_route.py <peak> <camera.json> <route id> <days a,b,..> <frames a,b,c> <heights of the sun 3,5,..> [only ground above this height in metres: the top of the cloud sea]   mornings and evenings of every day
How much of the mountain in view, and of the ground around the route in view, the sun reaches: shadows cast by the whole 32 km square, no cloud. For choosing a low light that leaves the route side lit."""
import json, os, sys
import numpy as np
from scipy.ndimage import map_coordinates as mc
U = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P, cam, rid, days, fr, els = sys.argv[1:7]; D = np.radians
S = os.path.dirname(U); J = json.load(open(S + "/terrain/unreal/%s_unreal.json" % P)); n = 4033; c = 2016; s = J["extentKm"] * 1000 / 4032; H = np.fromfile(U + "/Generated/%s_4033%s.f32" % (P, "_gap" * (os.environ.get("S8K_GAP") == "1")), "<f4").reshape(n, n); gy, gx = np.gradient(H, s)
at = lambda G, a: mc(G, [a[:, 1] / s + c, a[:, 0] / s + c], order=1, cval=0, mode="constant"); F = json.load(open(cam))["frames"]
os.chdir(S + "/films"); sys.path.insert(0, "."); import overlay as o
te = o.Terrain(P, False); so, _, tot = (list(o.route(rid, te)) + [0])[:3]; tot = tot if isinstance(tot, (int, float)) else 0; so = [p for p in so if isinstance(p, (list, tuple))]; da = o.approximate(rid, te, tot)[0] if os.path.exists("approx/%s.json" % rid) else []; R = np.concatenate([p[0] for p in list(so) + list(da)]) * 1000; R[:, 1] *= -1                # east, SOUTH, metres
print("route heights %.0f to %.0f m, off the ground by at most %.0f m" % (R[:, 2].min(), R[:, 2].max(), np.abs(at(H, R) - R[:, 2]).max()))
import glob; lat = [q["summit"][0] for q in (json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob("shots/*.json")) if not f.endswith("plan.json")) if q.get("peak") == P and q.get("summit")][0]


def sun(day, t):
    d = D(23.45) * np.sin(2 * np.pi * (284 + day) / 365); h = D(15 * (t - 12)); e = np.arcsin(np.sin(D(lat)) * np.sin(d) + np.cos(D(lat)) * np.cos(d) * np.cos(h))
    return np.degrees(np.arctan2(-np.cos(d) * np.sin(h), np.sin(d) * np.cos(D(lat)) - np.cos(d) * np.sin(D(lat)) * np.cos(h))) % 360, np.degrees(e)


def view(q, W=400, K=225):
    p = np.array(q["pos"]) / 100; y, t = D(q["yaw"]), D(q["pitch"]); fw = np.array([np.cos(t) * np.cos(y), np.cos(t) * np.sin(y), np.sin(t)]); r = np.array([-np.sin(y), np.cos(y), 0]); u = np.array([-np.sin(t) * np.cos(y), -np.sin(t) * np.sin(y), np.cos(t)]); L = W / 2 / np.tan(D(q["hfov"] / 2))
    X, Y = np.meshgrid(np.arange(W) + .5, np.arange(K) + .5); V = (fw + ((X - W / 2) / L)[..., None] * r + ((K / 2 - Y) / L)[..., None] * u).reshape(-1, 3); V /= np.linalg.norm(V, axis=1, keepdims=True); d = np.full(len(V), 200.); j = np.arange(len(V)); hit = np.zeros(len(V), bool)
    for _ in range(3000):
        a = p + V[j] * d[j, None]; e = a[:, 2] - at(H, a); k = e <= 0; hit[j[k]] = True; g = ~k & (d[j] < 24000); d[j] += np.clip(e * .35, 5, 200); j = j[g]
        if not len(j): break
    return (p + V * d[:, None])[hit]


def lit(G, az, el):
    N = np.stack([-at(gx, G), -at(gy, G), np.ones(len(G))], 1); v = np.array([np.sin(D(az)) * np.cos(D(el)), -np.cos(D(az)) * np.cos(D(el)), np.sin(D(el))]); l = N @ v > 0; m = np.nonzero(l)[0]; x = 40.
    while x < 24000 and len(m): a = G[m] + v * x; b = at(H, a) > a[:, 2]; l[m[b]] = False; m = m[~b]; x += max(12, x * .02)
    return l


C = json.load(open(cam)).get("space"); V = []
if C != "unreal": sys.exit("camera is in '%s' space; this needs an Unreal camera file" % C)
top = H[c - 400:c + 400, c - 400:c + 400].max()
for f in map(int, fr.split(",")):
    G = view(F[f]); M = G[(np.hypot(G[:, 0], G[:, 1]) < 9000) & (G[:, 2] > (float(sys.argv[7]) if len(sys.argv) > 7 else top - 3500))]; near = np.zeros(len(M), bool)
    for i in range(0, len(R), 5): near |= ((M - R[i]) ** 2).sum(1) < 350 ** 2
    V.append((M, near)); print("frame %d: %d points of the mountain, %d near the route" % (f, len(M), near.sum()))
for day in map(int, days.split(",")):
    for half, T in (("am", np.arange(4, 12, .01)), ("pm", np.arange(12, 20, .01))):
        E = np.array([sun(day, t) for t in T])
        for e in map(float, els.split(",")):
            i = abs(E[:, 1] - e).argmin(); r = [(100 * l.mean(), 100 * l[k].mean() if k.sum() > 20 else np.nan) for M, k in V for l in [lit(M, *E[i])]]
            print("day %3d %s %5.2f h, sun %4.1f deg from %3.0f: route lit %s %%, mountain %s %%" % (day, half, T[i], E[i, 1], E[i, 0], " ".join("%3.0f" % b for a, b in r), " ".join("%3.0f" % a for a, b in r)), flush=True)
