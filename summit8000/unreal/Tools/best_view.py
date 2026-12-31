"""Camera, real sun and cloud banks of one chosen view.  python best_view.py <name> <width> <out.json>   Prints shell settings for the sky and the picture (Generated/best_specs.json)."""
import json, math, os, sys
import numpy as np
from scipy.ndimage import map_coordinates as mc
NAME, W, OUT = sys.argv[1], int(sys.argv[2]), sys.argv[3]; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; n, c = 4033, 2016
v = json.load(open(D + "Generated/best_specs.json"))[NAME]; meta = json.load(open(D + "../terrain/unreal/%s_unreal.json" % v["level"])); s = meta["extentKm"] * 1000 / (n - 1)
h = np.fromfile(D + "Generated/%s_4033.f32" % v["level"], "<f4").reshape(n, n); at = lambda x, y: float(mc(h, [[y / s + c], [x / s + c]], order=1)[0])
x0, y0, r = (800, 2940, 300) if NAME == "lhotse" else (0, 0, 120 if NAME == "broad-peak" else 700)
a, b = c + round(y0 / s), c + round(x0 / s); k = int(r / s); w = h[a - k:a + k + 1, b - k:b + k + 1]; i = np.unravel_index(w.argmax(), w.shape); sx, sy, sz = (b - k + i[1] - c) * s, (a - k + i[0] - c) * s, float(w.max())
B, km = v["from"], v["km"]; q = math.radians(B); X, Y, Z = sx + km * 1000 * math.sin(q), sy - km * 1000 * math.cos(q), sz + v["dz"]; assert Z - at(X, Y) > 100, "camera in the ground"
hf = 2 * math.degrees(math.atan(v.get("half", 3.3) / km)); foc = 0.5 / math.tan(math.radians(hf / 2)); top = v.get("top", 0.20)
pitch = math.degrees(math.atan2(sz - Z, km * 1000)) - math.degrees(math.atan((0.5 - top) * 9 / 16 / foc)); lat = math.radians(meta["lat0"]); best = None
for day in range(1, 366, 3):
    dec = math.radians(23.44) * math.sin(2 * math.pi * (284 + day) / 365)
    for hr in np.arange(5.0, 19.01, 0.05):
        H = math.radians(15 * (hr - 12)); el = math.asin(math.sin(lat) * math.sin(dec) + math.cos(lat) * math.cos(dec) * math.cos(H)); e = math.degrees(el)
        if not v["sun"] - 1 <= e <= v["sun"] + 1.5: continue
        az = math.degrees(math.atan2(-math.cos(dec) * math.sin(H), math.sin(dec) * math.cos(lat) - math.cos(dec) * math.sin(lat) * math.cos(H))) % 360
        off = (az - B + 180) % 360 - 180; cost = abs(abs(off) - v.get("side", 68)) + (30 if v.get("sunside") and np.sign(off) != v["sunside"] else 0) + abs(e - v["sun"])
        if best is None or cost < best[0]: best = (cost, day, hr, e, az, off)
_, day, hr, e, az, off = best
json.dump(dict(width=W, height=W * 9 // 16, fps=24, space="unreal", frames=[dict(pos=[X * 100, Y * 100, Z * 100], yaw=(B + 180) % 360 - 90.0 + v.get("turn", 0.0), pitch=pitch, roll=0.0, hfov=hf)], sun=[dict(height=e, azimuth=az)], day=int(day), hour=float(hr)), open(OUT, "w"), indent=1)
print("export S8K_DAY=%d S8K_TIME=%.2f S8K_EXPOSURE=%s S8K_PEAK=%s S8K_CLOUD_LAYERS='%s'" % (day, hr, v["exp"], v["level"], json.dumps(v["cloud"])))
if NAME == "lhotse": print("export S8K_FILM_SUMMIT=%.4f,%.4f,%.1f" % (sx / 1000, -sy / 1000, sz))
sys.stderr.write("%s: camera %.0f m, day %d %.2f h, sun %.1f deg high at %.0f (%+.0f from the camera)\n" % (NAME, Z, day, hr, e, az, off))
