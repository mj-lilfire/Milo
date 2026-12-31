"""Which summits can be seen in a picture: every free-standing top of the level, and all fourteen 8000ers, projected into the camera and tested for a clear line of sight.
  python names.py <level peak> <camera.json> [lowest metres, default 6500]      Positions are for 3840 x 2160. Names are to be given by hand from the coordinates."""
import json, math, sys, os
import numpy as np
from scipy.ndimage import map_coordinates as mc, maximum_filter
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; L, CAM = sys.argv[1:3]; low = float(sys.argv[3]) if len(sys.argv) > 3 else 6500
n, c = 4033, 2016; m = json.load(open(D + "../terrain/unreal/%s_unreal.json" % L)); s = m["extentKm"] * 1000 / 4032; h = np.fromfile(D + "Generated/%s_4033.f32" % L, "<f4").reshape(n, n)
q = json.load(open(CAM))["frames"][0]; cam = np.array(q["pos"]) / 100; y0, p = math.radians(q["yaw"]), math.radians(q["pitch"]); W, H = 3840, 2160; F = W / 2 / math.tan(math.radians(q["hfov"] / 2))
fw = np.array([math.cos(p) * math.cos(y0), math.cos(p) * math.sin(y0), math.sin(p)]); rt = np.array([-math.sin(y0), math.cos(y0), 0]); up = np.array([-math.sin(p) * math.cos(y0), -math.sin(p) * math.sin(y0), math.cos(p)])
kx = 111320 * math.cos(math.radians(m["lat0"]))


def show(x, y, z, tag=""):
    d = np.array([x, y, z]) - cam; f = d @ fw
    if f < 500: return
    u, v = W / 2 + F * (d @ rt) / f, H / 2 - F * (d @ up) / f
    if not (0 < u < W and 0 < v < H): return
    t = np.linspace(0.01, 0.985, 2500); g = mc(h, [(cam[1] + (y - cam[1]) * t) / s + c, (cam[0] + (x - cam[0]) * t) / s + c], order=1, cval=-1e4)
    if (g < cam[2] + (z + 15 - cam[2]) * t).all(): print("pix %4d,%4d %5.0f m lat %.4f lon %.4f %5.1f km %s" % (u, v, z, m["lat0"] - y / 110950, m["lon0"] + x / kx, f / 1000, tag))


mx = maximum_filter(h, size=91)
for i, j in np.argwhere((h == mx) & (h > low)): show((j - c) * s, (i - c) * s, h[i, j])
for f in sorted(os.listdir(D + "../terrain/unreal")):
    if f.endswith("_unreal.json") and not f.startswith(L + "_"):
        o = json.load(open(D + "../terrain/unreal/" + f)); x, y = (o["lon0"] - m["lon0"]) * kx, -(o["lat0"] - m["lat0"]) * 110950; z = json.load(open(D + "Generated/%s_hma.json" % f[:-12])).get("maxM") if os.path.exists(D + "Generated/%s_hma.json" % f[:-12]) else None
        r2 = x * x + y * y; show(x, y, 8000 - r2 / (2 * 6371000 / 0.87) * 0, "== " + f[:-12] + " (height taken as 8000; not checked against ground outside this level)")
