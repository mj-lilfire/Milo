"""Camera file for a peak's small proofs: eight bearings, each with a sun that really happens there and lights the face from the side.

  python proofs.py <peak> <level peak> <out.json> [km]      frame k looks from bearing k x 45 degrees"""
import json, math, os, sys
import numpy as np
from scipy.ndimage import map_coordinates as mc
P, LEVEL, OUT = sys.argv[1:4]; KM = float(sys.argv[4]) if len(sys.argv) > 4 else 10.0
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; n, c = 4033, 2016
meta = json.load(open(D + "../terrain/unreal/%s_unreal.json" % LEVEL)); s = meta["extentKm"] * 1000 / (n - 1); half = meta["extentKm"] * 500 - 200
h = np.fromfile(D + "Generated/%s_4033.f32" % LEVEL, "<f4").reshape(n, n); at = lambda x, y: mc(h, [np.atleast_1d(y) / s + c, np.atleast_1d(x) / s + c], order=1, mode="nearest")
x0, y0, r = (800, 2940, 300) if P == "lhotse" else (0, 0, 120 if P == "broad-peak" else 700)          # metres east and south of the level's centre
a, b = c + round(y0 / s), c + round(x0 / s); k = int(r / s); w = h[a - k:a + k + 1, b - k:b + k + 1]; i = np.unravel_index(w.argmax(), w.shape); sx, sy, sz = (b - k + i[1] - c) * s, (a - k + i[0] - c) * s, float(w.max())
lat = math.radians(meta["lat0"]); frames, suns, notes = [], [], []
sky = []
for day in range(1, 366, 10):
    dec = math.radians(23.44) * math.sin(2 * math.pi * (284 + day) / 365)
    for hr in np.arange(5.5, 18.6, 0.25):
        H = math.radians(15 * (hr - 12)); el = math.asin(math.sin(lat) * math.sin(dec) + math.cos(lat) * math.cos(dec) * math.cos(H))
        az = math.degrees(math.atan2(-math.cos(dec) * math.sin(H), math.sin(dec) * math.cos(lat) - math.cos(dec) * math.sin(lat) * math.cos(H))) % 360
        if 9 <= math.degrees(el) <= 32: sky.append((day, hr, math.degrees(el), az))
diff = lambda p, q: abs((p - q + 180) % 360 - 180)
for B in range(0, 360, 45):
    q = math.radians(B); best = None
    for km in np.arange(KM - 2, KM + 3.1, 1.0):
        for dz in (-1500, -1000, -500, 0, 400):
            X, Y, Z = sx + km * 1000 * math.sin(q), sy - km * 1000 * math.cos(q), sz + dz
            if max(abs(X), abs(Y)) > half or at(X, Y)[0] > Z - 150: continue
            f = 0; fr = np.linspace(0.02, 0.97, 300)
            for down in range(0, 2100, 150):          # points down the near face: how far down it can be seen
                d = np.arange(0, 6000, 25.); z = at(sx + d * math.sin(q), sy - d * math.cos(q)); j = np.nonzero(z <= sz - down)[0]
                if not len(j): break
                T = np.array([sx + d[j[0]] * math.sin(q), sy - d[j[0]] * math.cos(q), z[j[0]] + 12]); L = np.array([X, Y, Z]) + (T - [X, Y, Z]) * fr[:, None]
                if (at(L[:, 0], L[:, 1]) > L[:, 2]).any(): break
                f += 1
            score = f - abs(km - KM) * 0.4 - abs(dz + 1000) / 900
            if best is None or score > best[0]: best = (score, km, dz, X, Y, Z, f)
    day, hr, el, az = min(sky, key=lambda v: abs(diff(v[3], B) - 65) + 0.9 * abs(v[2] - 13))
    if best is None: best = (0, KM, 1500, sx + KM * 1000 * math.sin(q), sy - KM * 1000 * math.cos(q), sz + 1500, 0)
    _, km, dz, X, Y, Z, f = best; hf = 2 * math.degrees(math.atan(3.3 / km)); foc = 0.5 / math.tan(math.radians(hf / 2))
    pitch = math.degrees(math.atan2(sz - Z, km * 1000)) - math.degrees(math.atan((0.5 - 0.20) * 9 / 16 / foc))
    frames.append(dict(pos=[X * 100, Y * 100, Z * 100], yaw=(B + 180) % 360 - 90.0, pitch=pitch, roll=0.0, hfov=hf)); suns.append(dict(height=el, azimuth=az))
    notes.append("from %d deg, %.0f km, %.0f m, sees %d m down; day %d at %.2f h, sun %.0f deg high at %.0f" % (B, km, Z, max(f - 1, 0) * 150, day, hr, el, az))
json.dump(dict(width=960, height=540, fps=24, space="unreal", frames=frames, sun=suns, notes=notes), open(OUT, "w"), indent=1); print(P, "top %.0f m at %.0f E %.0f S" % (sz, sx, sy)); print("\n".join(notes))
