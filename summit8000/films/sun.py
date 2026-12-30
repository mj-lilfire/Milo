"""Where is the sun, and how far down the mountain does it reach?

    python sun.py k2 2025-09-25 05:30 06:30        local time from, to, every 5 minutes

Sun position: standard low-precision formulae (good to about 0.02 degrees), no refraction. Shadows: this peak's terrain square
only, with Earth curvature. Mountains outside the square can delay the light, so check the first frame in Unreal.
"""
import datetime as dt, math, sys
import numpy as np
import overlay as o

ZONE = {"k2": 5.0, "broad-peak": 5.0, "gasherbrum-i": 5.0, "gasherbrum-ii": 5.0, "nanga-parbat": 5.0, "cho-oyu": 8.0, "shishapangma": 8.0}     # hours ahead of UTC; Nepal otherwise


def position(when_utc, lat, lon):
    """-> azimuth (0 north, 90 east), height above the horizon, degrees"""
    d = (when_utc - dt.datetime(2000, 1, 1, 12)).total_seconds() / 86400; g = math.radians(357.529 + .98560028 * d); q = 280.459 + .98564736 * d
    L = math.radians(q + 1.915 * math.sin(g) + .020 * math.sin(2 * g)); e = math.radians(23.439 - 3.6e-7 * d); ra = math.atan2(math.cos(e) * math.sin(L), math.cos(L)); dec = math.asin(math.sin(e) * math.sin(L))
    h = math.radians((280.46061837 + 360.98564736629 * d + lon) % 360) - ra; la = math.radians(lat); el = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(h))
    az = math.atan2(-math.cos(dec) * math.sin(h), math.sin(dec) * math.cos(la) - math.cos(dec) * math.cos(h) * math.sin(la)); return math.degrees(az) % 360, math.degrees(el)


def lit(ter, P, az, el):
    a, t = math.radians(az), math.tan(math.radians(el)); s = np.concatenate([np.arange(.06, 3, .05), np.arange(3, 34, .15)]); ok = np.ones(len(P), bool)
    for d in s: ok &= P[:, 2] + .012 + d * t + d * d / (2 * o.R_KM) > ter.at(P[:, 0] + d * math.sin(a), P[:, 1] + d * math.cos(a))
    return ok


def seen(ter, summit, bearing, km, alt, step=.12, radius=5.0):
    """ground points around the summit that this camera sees, with their surface directions"""
    b = math.radians(bearing); cx, cy = summit; g = np.arange(-radius, radius, step); X, Y = [q.ravel() for q in np.meshgrid(cx + g, cy + g)]; Z = ter.at(X, Y); P = np.c_[X, Y, Z]
    c = o.Camera(dict(pos=[cx + km * math.sin(b), cy + km * math.cos(b), alt], look_at=[cx, cy, 7.6], hfov=30), "local", 1920, 1080)
    n = np.c_[-(ter.at(X + .03, Y) - ter.at(X - .03, Y)) / .06, -(ter.at(X, Y + .03) - ter.at(X, Y - .03)) / .06, np.ones(len(X))]; n /= np.linalg.norm(n, axis=1)[:, None]; v = c.p - P; v /= np.linalg.norm(v, axis=1)[:, None]
    k = c.visible(P, ter) & (Z > 5) & ((n * v).sum(1) > 0); return P[k], n[k], (n * v).sum(1)[k]


def bands(ter, view, az, el):
    """share of the visible ground in each height band that is in direct sun, weighted by how large it looks"""
    P, n, w = view; a, e = math.radians(az), math.radians(el); S = np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)]); L = lit(ter, P, az, el) & (n @ S > .03); w = w / n[:, 2]
    return [float((w * L)[(P[:, 2] >= lo) & (P[:, 2] < hi)].sum() / max(1e-9, w[(P[:, 2] >= lo) & (P[:, 2] < hi)].sum())) for lo, hi in ((5, 6), (6, 6.8), (6.8, 7.6), (7.6, 9))]


if __name__ == "__main__":
    peak, day, t0, t1 = sys.argv[1:5]; br, km, alt = (float(q) for q in (sys.argv[5:8] or (180, 13, 7.25))); ter = o.Terrain(peak); g = np.linspace(-.4, .4, 81); X, Y = np.meshgrid(g, g); k = np.unravel_index(ter.at(X, Y).argmax(), X.shape); v = seen(ter, (X[k], Y[k]), br, km, alt)
    t = dt.datetime.fromisoformat(f"{day} {t0}"); end = dt.datetime.fromisoformat(f"{day} {t1}"); print("local time  azimuth  height   sunlit share of visible ground: 5-6 km  6-6.8  6.8-7.6  above 7.6")
    while t <= end:
        az, el = position(t - dt.timedelta(hours=ZONE.get(peak, 5.75)), ter.lat0, ter.lon0); print(f"   {t:%H:%M}    {az:6.1f}  {el:6.2f}                                 " + "".join(f"{q * 100:8.0f}%" for q in bands(ter, v, az, el))); t += dt.timedelta(minutes=5)
