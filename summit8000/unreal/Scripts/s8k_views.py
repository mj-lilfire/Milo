"""Camera viewpoints per peak.

Each peak has a main bearing (the side it is best known from, chosen so the afternoon or morning sun
lights the face) and a second bearing. Bearings are compass directions FROM the summit TO the camera.
These are my choices from the research notes, not surveyed photo positions. Cameras are lifted until
they clear the terrain and have a clear line of sight to the upper mountain.
"""
import json, math, os, struct
import s8k_common as c

# peak: (main bearing, second bearing, solar time for the stills, note). Kept for the default time of day.
# SHOTS gives each still: (bearing, distance km, lowest camera altitude m, focal length mm).
# Positions follow the well-known viewpoints named in research/peaks_*.md where one exists; the sun time
# is chosen so the light crosses the face from the side. They are my choices, not surveyed photo positions.
VIEWS = {
    "k2":            (180.0, 315.0, 17.0, "south face on the Concordia line; north-west side"),
    "broad-peak":    (265.0, 180.0, 16.5, "west face from the Godwin-Austen Glacier side; from the south with K2 behind"),
    "gasherbrum-i":  (230.0, 282.0, 16.5, "from the base camp side to the south-west; north-west side"),
    "gasherbrum-ii": (185.0, 140.0, 16.0, "south face; south-east"),
    "nanga-parbat":  (170.0, 358.0, 9.0,  "Rupal face from the south; Raikot side on the Fairy Meadows line"),
    "kangchenjunga": (210.0, 320.0, 9.0,  "south-west face along the Yalung Glacier; north-west face"),
    "makalu":        (265.0, 160.0, 17.0, "west face; from the south-south-east"),
    "cho-oyu":       (195.0, 320.0, 8.5,  "south side on the Gokyo line; north-west side"),
    "dhaulagiri":    (150.0, 50.0, 7.5,   "south-east side on the Poon Hill line; north-east ridge side"),
    "manaslu":       (62.0, 25.0, 7.5,    "east side on the Lho and Samagaon line; north-east face"),
    "annapurna-i":   (142.0, 95.0, 7.5,   "south face from the Sanctuary; from the east"),
    "shishapangma":  (200.0, 10.0, 16.8,  "south-west face; north side"),
}
SHOTS = {
    "k2":            ((180.0, 13.0, 5000.0, 50.0), (315.0, 11.0, 5600.0, 35.0)),
    "broad-peak":    ((265.0, 7.0, 5300.0, 35.0),  (180.0, 11.0, 5600.0, 35.0)),
    "gasherbrum-i":  ((230.0, 7.0, 5800.0, 35.0),  (282.0, 5.5, 6200.0, 35.0)),
    "gasherbrum-ii": ((185.0, 6.5, 6200.0, 40.0),  (140.0, 9.0, 6000.0, 40.0)),
    "nanga-parbat":  ((170.0, 12.0, 4600.0, 40.0), (358.0, 15.0, 4000.0, 50.0)),
    "kangchenjunga": ((210.0, 14.0, 5600.0, 50.0), (320.0, 11.0, 6600.0, 35.0)),
    "makalu":        ((265.0, 13.0, 6200.0, 50.0), (160.0, 11.0, 5600.0, 35.0)),
    "cho-oyu":       ((195.0, 15.0, 5400.0, 50.0), (320.0, 11.0, 5800.0, 35.0)),
    "dhaulagiri":    ((150.0, 13.5, 5300.0, 50.0), (50.0, 9.0, 6000.0, 35.0)),
    "manaslu":       ((62.0, 11.5, 5600.0, 50.0),  (25.0, 8.0, 6000.0, 35.0)),
    "annapurna-i":   ((142.0, 9.5, 4800.0, 40.0),  (95.0, 12.0, 5800.0, 50.0)),
    "shishapangma":  ((200.0, 12.0, 5600.0, 50.0), (10.0, 15.0, 5800.0, 60.0)),
}

_h = {}


def _grid():
    if not _h:
        gen = os.path.join(c.UNREAL_DIR, "Generated")
        _h["f"] = open(os.path.join(gen, c.PEAK + "_4033.f32"), "rb")
        _h["half"] = c.terrain_meta()["extentKm"] / 2.0
        _h["sx"], _h["sy"], _h["top"] = c.summit_km()
    return _h


def height_m(x_km, y_km):
    """Terrain height at local km (x east, y north); None outside the 32 km square. Row 0 is north."""
    g = _grid(); n = 4033
    col = int(round((x_km + g["half"]) / (2 * g["half"]) * (n - 1)))
    row = int(round((g["half"] - y_km) / (2 * g["half"]) * (n - 1)))
    if not (0 <= col < n and 0 <= row < n):
        return None
    g["f"].seek((row * n + col) * 4)
    return struct.unpack("<f", g["f"].read(4))[0]


def _clear(cam, tgt, margin, upto=68):
    """True if the straight line from cam to tgt stays at least `margin` metres above the terrain."""
    for i in range(1, upto):                      # stop short of the target, which sits inside the mountain
        t = i / 80.0
        h = height_m(cam[0] + (tgt[0] - cam[0]) * t, cam[1] + (tgt[1] - cam[1]) * t)
        z = cam[2] + (tgt[2] - cam[2]) * t
        if h is not None and z < h + margin * (1.0 - t):
            return False
    return True


def _framed(cam, tgt):
    """Clear line of sight to the upper mountain and to points either side of it lower down, so a near
    slope does not fill a corner of the frame."""
    if not _clear(cam, tgt, 150.0):
        return False
    dx, dy = tgt[0] - cam[0], tgt[1] - cam[1]
    d = math.hypot(dx, dy) or 1.0
    px, py = -dy / d, dx / d
    for side in (-1.0, 1.0):
        if not _clear(cam, (tgt[0] + side * 2.0 * px, tgt[1] + side * 2.0 * py, tgt[2] - 900.0), 40.0, 44):
            return False
    return True


def _place(bearing, dist_km, z_min, tgt, z_cap=None):
    """Camera near (bearing, distance): lowest framed position, never above z_cap (1,500 m below the
    summit). If the view is blocked, slide the bearing and back off instead of climbing above the mountain."""
    z_cap = z_cap if z_cap is not None else tgt[2] - 300.0
    best = None
    for dd in (0.0, 1.0, 2.0, 3.0, 4.5, 6.0, -1.0, -2.0):
        for db in (0.0, -6.0, 6.0, -12.0, 12.0, -18.0, 18.0, -25.0, 25.0):
            b = math.radians(bearing + db)
            d = dist_km + dd
            x, y = _h["sx"] + d * math.sin(b), _h["sy"] + d * math.cos(b)
            g = height_m(x, y)
            if g is None:
                continue
            z = max(z_min, g + 200.0)
            while not _framed((x, y, z), tgt) and z < z_cap:
                z += 100.0
            if z <= z_cap and _framed((x, y, z), tgt):
                cost = abs(db) / 6.0 + abs(dd) / 1.0 + (z - z_min) / 300.0
                if best is None or cost < best[0]:
                    best = (cost, (x, y, z))
    if best:
        return best[1]
    b = math.radians(bearing)                    # nothing clear: fall back to the capped height
    _h.setdefault("fallback", []).append(bearing)
    return (_h["sx"] + dist_km * math.sin(b), _h["sy"] + dist_km * math.cos(b), z_cap)


def cloud_base_km():
    """Cloud layer base so its top (1.6 km higher) sits near the valley floors of this square: the lower
    quarter of the terrain. Everest keeps the tuned 3.6 km."""
    if c.PEAK == "everest":
        return 3.6
    _grid()
    hs = sorted(height_m(-15.5 + 31.0 * i / 39.0, -15.5 + 31.0 * j / 39.0) for i in range(40) for j in range(40))
    return max(1.0, min(3.6, hs[len(hs) // 4] / 1000.0 - 1.9))


def shots():
    """[(id, camera, target, focal mm)] in local km / metres."""
    g = _grid()
    top, sx, sy = g["top"], g["sx"], g["sy"]
    hero, second = SHOTS[c.PEAK]
    upper = (sx, sy, top - 900.0)
    b = math.radians(hero[0])
    far = (sx - 10.0 * math.sin(b), sy - 10.0 * math.cos(b), top - 3600.0)          # beyond the summit, lower: looks slightly down
    extra = []
    if c.PEAK == "k2":            # the proving view: up the Godwin-Austen Glacier from near Concordia
        extra = [("K2_photo", (0.8, -15.2, height_m(0.8, -15.2) + 14.0), (0.1, -1.0, 6650.0), 60.0)]
    return [
        (c.PASCAL + "_wide", (sx + 17.0 * math.sin(b), sy + 17.0 * math.cos(b), top + 900.0), far, 30.0),
        (c.PASCAL + "_hero", _place(hero[0], hero[1], hero[2], upper), upper, hero[3]),
        (c.PASCAL + "_second", _place(second[0], second[1], second[2], upper), upper, second[3]),
    ] + extra


def route_view():
    """Where to stand to see the peak's drawn route: (camera x km, y km, altitude m, target (x, y, alt)) or None.
    The camera faces the side the drawn waypoints lie on, 8 km from the summit and 1,650 m above it, which
    looks down the route instead of across a foreground ridge. Everest uses bearing 255 at 10,500 m, where
    the web terrain shows the whole South Col line in view. Camera choice only; nothing here is route data."""
    import json
    f = os.path.join(c.UNREAL_DIR, "Generated", c.PEAK + "_route.json")
    if not os.path.exists(f):
        return None
    pts = [(w["xKm"], w["yKm"], w["terrainAltM"]) for r in json.load(open(f, encoding="utf-8"))["routes"][:1]
           for w in r["waypoints"] if w["drawn"]]
    if len(pts) < 3:
        return None
    g = _grid(); top, sx, sy = g["top"], g["sx"], g["sy"]
    cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts); cz = sum(p[2] for p in pts) / len(pts)
    if c.PEAK == "everest":
        b, alt = math.radians(255.0), 10500.0
    else:
        b, alt = math.atan2(cx - sx, cy - sy), top + 1650.0
    tgt = (0.5 * (cx + sx), 0.5 * (cy + sy), 0.5 * (cz + top) - 300.0)
    return (sx + 8.0 * math.sin(b), sy + 8.0 * math.cos(b), alt, tgt)


# Films as key frames: (share of the running time, camera x km, y km, altitude m, target x, y, altitude, focal mm).
# K2 starts on the proving view near Concordia, climbs the Godwin-Austen Glacier and swings east into the morning sun.
FILM = {
    "k2": [(0.00, 0.80, -15.20, 4625.0, 0.10, -1.00, 6650.0, 60.0),
           (0.12, 0.80, -14.90, 4660.0, 0.10, -1.00, 6650.0, 58.0),
           (0.45, 1.10, -11.00, 6500.0, 0.05, -0.60, 7000.0, 44.0),
           (0.75, 3.30, -8.20, 8900.0, 0.00, -0.20, 7300.0, 36.0),
           (1.00, 6.60, -5.20, 9250.0, 0.00, 0.00, 7600.0, 38.0)],
}


def film_path(n):
    """n + 1 frames of (x km, y km, alt m, target (x, y, alt), focal mm), smooth through the key frames, or None."""
    k = FILM.get(c.PEAK)
    if not k:
        return None
    ts = [q[0] for q in k]
    cols = list(zip(*[q[1:] for q in k]))
    def hermite(v, t):                                     # monotone cubic: no overshoot into the ground
        i = max(0, min(len(ts) - 2, sum(1 for a in ts[1:-1] if a <= t)))
        d = [(v[j + 1] - v[j]) / (ts[j + 1] - ts[j]) for j in range(len(ts) - 1)]
        m = [0.0] + [0.0 if d[j - 1] * d[j] <= 0 else 2 * d[j - 1] * d[j] / (d[j - 1] + d[j]) for j in range(1, len(d))] + [0.0]
        h = ts[i + 1] - ts[i]; u = (t - ts[i]) / h
        return ((2 * u ** 3 - 3 * u * u + 1) * v[i] + (u ** 3 - 2 * u * u + u) * h * m[i]
                + (-2 * u ** 3 + 3 * u * u) * v[i + 1] + (u ** 3 - u * u) * h * m[i + 1])
    out = []
    for f in range(n + 1):
        q = [hermite(v, f / float(n)) for v in cols]
        g = height_m(q[0], q[1]) or 0.0
        out.append((q[0], q[1], max(q[2], g + 12.0), tuple(q[3:6]), q[6]))
    return out
