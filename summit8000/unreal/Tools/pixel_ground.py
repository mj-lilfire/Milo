"""Which ground does a pixel show, and is it measured?  python pixel_ground.py <level peak> <camera.json> <frame> <x,y> ...   (pixels of the camera file's own size)"""
import json, math, os, sys
import numpy as np
from scipy.ndimage import map_coordinates as mc
P, CAM, K = sys.argv[1], sys.argv[2], int(sys.argv[3]); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; n, c = 4033, 2016
s = json.load(open(D + "../terrain/unreal/%s_unreal.json" % P))["extentKm"] * 1000 / (n - 1); h = np.fromfile(D + "Generated/%s_4033.f32" % P, "<f4").reshape(n, n)
g = np.unpackbits(np.load(D + "Generated/gapcheck/%s.npz" % P)["good"])[:n * n].reshape(n, n); J = json.load(open(CAM)); q = J["frames"][K]; W, H = J["width"], J["height"]
cam = np.array(q["pos"]) / 100; y0, p = math.radians(q["yaw"]), math.radians(q["pitch"]); F = W / 2 / math.tan(math.radians(q["hfov"] / 2))
fw = np.array([math.cos(p) * math.cos(y0), math.cos(p) * math.sin(y0), math.sin(p)]); rt = np.array([-math.sin(y0), math.cos(y0), 0]); up = np.cross(fw, rt); up *= np.sign(up[2])
for a in sys.argv[4:]:
    x, y = (float(v) for v in a.split(",")); v = fw * F + rt * (x - W / 2) + up * (H / 2 - y); v /= np.linalg.norm(v); t = np.arange(50, 25000, 3.0); Q = cam + v * t[:, None]
    z = mc(h, [Q[:, 1] / s + c, Q[:, 0] / s + c], order=1, cval=-1e4); k = np.nonzero(Q[:, 2] < z)[0]
    if not len(k): print(a, "sky or beyond the square"); continue
    X, Y = Q[k[0], 0], Q[k[0], 1]; r, o = int(round(Y / s + c)), int(round(X / s + c)); m = g[max(r - 6, 0):r + 7, max(o - 6, 0):o + 7]
    print("%s: %.0f E %.0f S m, %.0f m high, %.1f km off, %s; measured within 50 m: %.0f%%" % (a, X, Y, z[k[0]], t[k[0]] / 1000, "measured" if g[r, o] else "FILLED", m.mean() * 100))
