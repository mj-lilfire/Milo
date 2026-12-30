"""Route overlay mesh for a peak level: camp and feature markers, and a line linking them.

  python route_mesh.py <peak>

Reads summit8000/data/routes/*.json (the web tool's route records) and the built heightmap.
Writes ../Generated/<peak>_route.obj and <peak>_route.json.

What this is and is not:
  - Waypoint positions are the latitude and longitude in the route record. Almost all are flagged
    positionVerified: false there, and they are rounded to about 100 m, so a marker can sit beside
    the real camp. The JSON written here lists, for every waypoint, the record's altitude, the built
    terrain height at that position and the difference, so a bad position shows up as a number.
  - The line is a SCHEMATIC LINK between consecutive waypoints, draped on the terrain. It is not the
    climbed line: no route geometry between camps exists in the data.
  - A waypoint whose position puts it more than 150 m above or below its own listed altitude is NOT
    drawn (its position is wrong by more than the terrain can excuse), and no line is drawn to it.
  - The summit marker goes on the highest built ground near the square centre.
  - Everest's level also carries the Lhotse route.

OBJ: right-handed, x east, y north, z up, centimetres, absolute (the actor sits at the origin).
UV0 = (u, v): v 0 = mapped route line, 0.2 = schematic straight link, 0.5 = feature marker, 1 = camp or summit marker;
u = route index / 8 for markers (0 for lines).
One route per run: S8K_ROUTE_ID picks it (default: the peak's first route; Everest: everest-south-col).
"""
import glob, json, math, os, sys
import numpy as np

PEAK = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "Generated")
ROUTES = os.path.join(HERE, "..", "..", "data", "routes")
N = 4033
meta = json.load(open(os.path.join(HERE, "..", "..", "terrain", "unreal", PEAK + "_unreal.json")))
LAT0, LON0, HALF = meta["lat0"], meta["lon0"], meta["extentKm"] / 2.0
H = np.fromfile(os.path.join(GEN, PEAK + "_4033.f32"), dtype="<f4").reshape(N, N)
CELL = 2.0 * HALF / (N - 1)
TUBE_R, LIFT = 11.0, 16.0           # metres: line radius and height above the ground
MARK_R, MARK_UP = 42.0, 95.0       # marker size and height of its centre above the ground
TOL_M = 150.0                      # a waypoint is drawn only if the terrain at its position is within this of its listed altitude


def to_km(lat, lon):
    return (lon - LON0) * math.cos(math.radians(LAT0)) * 111.32, (lat - LAT0) * 110.95


def height(x, y):
    c = np.clip((np.asarray(x) + HALF) / CELL, 0, N - 1.001); r = np.clip((HALF - np.asarray(y)) / CELL, 0, N - 1.001)
    c0, r0 = np.floor(c).astype(int), np.floor(r).astype(int); fc, fr = c - c0, r - r0
    return (H[r0, c0] * (1 - fc) * (1 - fr) + H[r0, c0 + 1] * fc * (1 - fr) + H[r0 + 1, c0] * (1 - fc) * fr + H[r0 + 1, c0 + 1] * fc * fr)


def summit():
    k = 190; c = N // 2
    w = H[c - k:c + k + 1, c - k:c + k + 1]; i = np.unravel_index(np.argmax(w), w.shape)
    return (c - k + i[1]) * CELL - HALF, HALF - (c - k + i[0]) * CELL, float(w[i])


V, VT, F = [], [], []


def add(verts, uv, faces):
    base = len(V)
    V.extend(verts); VT.extend([uv] * len(verts)); F.extend([(a + base, b + base, c + base) for a, b, c in faces])


def tube(pts, u, v=0.0):
    """pts: (n,3) metres, x east, y north, z up."""
    pts = np.asarray(pts, float)
    if len(pts) < 2:
        return
    t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    up = np.array([0.0, 0.0, 1.0])
    a = np.cross(t, up); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
    b = np.cross(a, t)
    S = 6
    verts, faces = [], []
    for i in range(len(pts)):
        for s in range(S):
            ang = 2 * math.pi * s / S
            verts.append(tuple(pts[i] + TUBE_R * (math.cos(ang) * a[i] + math.sin(ang) * b[i])))
    for i in range(len(pts) - 1):
        for s in range(S):
            p, q = i * S + s, i * S + (s + 1) % S
            faces += [(p, q, p + S), (q, q + S, p + S)]
    add(verts, (u, v), faces)


def marker(x, y, z, u, v, r=MARK_R):
    c = np.array([x * 1000.0, y * 1000.0, z + MARK_UP])
    o = [c + d for d in (np.array([r, 0, 0]), np.array([0, r, 0]), np.array([-r, 0, 0]), np.array([0, -r, 0]),
                         np.array([0, 0, r * 1.5]), np.array([0, 0, -r * 1.5]))]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    add([tuple(p) for p in o], (u, v), faces)
    s = 3.0                                                   # thin stem down to the ground
    q = [c + np.array([dx, dy, dz]) for dz in (-r * 1.5, -MARK_UP) for dx, dy in ((s, 0), (0, s), (-s, 0), (0, -s))]
    add([tuple(p) for p in q], (u, v), [(i, (i + 1) % 4, i + 4) for i in range(4)] + [((i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)])


CAMPS = os.path.join(HERE, "..", "..", "..", "research_notes", "8000m peaks simulator research foundation", "camp-positions")
DEFAULT_ROUTE = {"everest": "everest-south-col"}


def researched():
    """Route id -> the web session's camp-position research record (sourced positions, mapped OSM line)."""
    out = {}
    for f in glob.glob(os.path.join(CAMPS, "*.json")):
        for rid, r in (json.load(open(f, encoding="utf-8")).get("routes") or {}).items():
            out[rid] = r
    return out


def main():
    want = [PEAK] + (["lhotse"] if PEAK == "everest" else [])
    only = os.environ.get("S8K_ROUTE_ID") or DEFAULT_ROUTE.get(PEAK)
    res = researched()
    sx, sy, sz = summit()
    out = {"peak": PEAK, "routes": [], "note": "One route per picture. Camp positions are OpenStreetMap nodes where the research found one "
           "(marked sourced), otherwise the route record's own unverified position. Where OpenStreetMap maps the route, the line is "
           "that mapped line draped on the terrain: approximate, traced by volunteers, not for navigation. Elsewhere a dim straight "
           "link joins consecutive camps and is schematic, not the climbed line.",
           "credit": "Route lines and camp positions (c) OpenStreetMap contributors, ODbL",
           "lineRadiusM": TUBE_R, "markerRadiusM": MARK_R}
    ri = 0
    for f in sorted(glob.glob(os.path.join(ROUTES, "*.json"))):
        d = json.load(open(f, encoding="utf-8"))
        if d.get("peakId") not in want or (only and d["id"] != only) or (not only and ri >= 1):
            continue
        rr = res.get(d["id"]) or {}
        prop = {w["id"]: w.get("proposal") or {} for w in rr.get("waypoints", [])}
        line = [(to_km(la, lo)) for la, lo in ((rr.get("routeLine") or {}).get("points") or [])]
        wps, rec = {}, {"id": d["id"], "name": d["name"], "waypoints": [], "outsideSquare": [], "mappedLinePoints": len(line),
                        "mappedLineSource": (rr.get("routeLine") or {}).get("source"), "mappedLineNote": (rr.get("routeLine") or {}).get("note")}
        for w in d["waypoints"]:
            pr = prop.get(w["id"], {})
            status = pr.get("status") or "no research record"
            sourced = status in ("sourced", "derived") and pr.get("lat") is not None
            lat, lon = (pr["lat"], pr["lon"]) if sourced else (w.get("lat"), w.get("lon"))
            if lat is None or lon is None:
                continue
            x, y = to_km(lat, lon)
            listed = (w.get("altM") or {}).get("typical")
            if w["kind"] == "summit" and d["peakId"] == PEAK:
                x, y = sx, sy
            if max(abs(x), abs(y)) > HALF - 0.05:
                rec["outsideSquare"].append(w["id"]); continue
            z = float(height(x, y))
            # Drawn only if the research found or derived the position (or it is this peak's summit, which sits on
            # the built terrain's top) AND the terrain there is within TOL_M of the listed altitude. The height test
            # alone passed camps whose positions the research marks inconsistent or not found.
            own_summit = w["kind"] == "summit" and d["peakId"] == PEAK
            agrees = (sourced or own_summit) and (listed is None or abs(z - listed) <= TOL_M)
            if agrees:
                wps[w["id"]] = (x, y, z)
            rec["waypoints"].append({"id": w["id"], "name": w["name"], "kind": w["kind"], "xKm": round(x, 3), "yKm": round(y, 3),
                                     "listedAltM": listed, "terrainAltM": round(z, 1),
                                     "terrainMinusListedM": None if listed is None else round(z - listed, 1),
                                     "researchStatus": status,
                                     "positionSource": ("research: " + status) if sourced else "route record (unverified)",
                                     "positionVerified": bool(w.get("positionVerified")), "drawn": agrees})
            if not agrees:
                continue
            small = w["kind"] == "feature" or status == "derived"
            marker(x, y, z, (ri + 0.5) / 8.0, 0.5 if small else 1.0, MARK_R * (0.6 if small else 1.0))
        if line:
            # the mapped line, split wherever the map itself has a gap (never bridged here)
            # Vertices can be hundreds of metres apart on coarsely mapped lines, so spacing does not show a gap.
            # Only a gap the research notes record is honoured (the North Col line's): split at the longest step.
            runs = [line]
            if " gap " in ((rr.get("routeLine") or {}).get("note") or ""):
                steps = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(line[:-1], line[1:])]
                j = steps.index(max(steps)) + 1
                runs = [line[:j], line[j:]]
            rec["mappedLineRuns"] = len(runs)
            for run in runs:
                run = [p for p in run if max(abs(p[0]), abs(p[1])) < HALF - 0.05]
                if len(run) < 2:
                    continue
                xs, ys = [run[0][0]], [run[0][1]]
                for a, b in zip(run[:-1], run[1:]):                   # resample to about 12 m so the line follows the ground
                    n = max(int(math.hypot(b[0] - a[0], b[1] - a[1]) * 1000.0 / 12.0), 1)
                    xs += list(np.linspace(a[0], b[0], n + 1)[1:]); ys += list(np.linspace(a[1], b[1], n + 1)[1:])
                xs, ys = np.array(xs), np.array(ys)
                zs = height(xs, ys)
                k = np.ones(9) / 9.0
                zs = np.maximum(zs, np.convolve(np.pad(zs, 4, mode="edge"), k, mode="valid")) + LIFT
                tube(np.stack([xs * 1000.0, ys * 1000.0, zs], 1), 0.0, 0.0)
        else:
            for s in d.get("sections", []):
                if s.get("from") not in wps or s.get("to") not in wps:
                    continue
                a, b = wps[s["from"]], wps[s["to"]]
                n = max(int(math.hypot(b[0] - a[0], b[1] - a[1]) * 1000.0 / 16.0), 2)
                xs, ys = np.linspace(a[0], b[0], n), np.linspace(a[1], b[1], n)
                zs = height(xs, ys)
                k = np.ones(9) / 9.0
                zs = np.maximum(zs, np.convolve(np.pad(zs, 4, mode="edge"), k, mode="valid")) + LIFT
                tube(np.stack([xs * 1000.0, ys * 1000.0, zs], 1), 0.0, 0.2)      # v 0.2: schematic link, drawn dim
        out["routes"].append(rec); ri += 1
    if not F:
        sys.exit("no route with waypoints inside the square for " + PEAK)
    with open(os.path.join(GEN, PEAK + "_route.obj"), "w") as f:
        f.write("# Summit 8000 route overlay: OpenStreetMap mapped lines where they exist, schematic links elsewhere\n")
        for v in V:
            f.write("v %.0f %.0f %.0f\n" % (v[0] * 100.0, v[1] * 100.0, v[2] * 100.0))
        for t in VT:
            f.write("vt %.4f %.4f\n" % t)
        for a, b, c in F:
            f.write("f %d/%d %d/%d %d/%d\n" % (a + 1, a + 1, b + 1, b + 1, c + 1, c + 1))
    json.dump(out, open(os.path.join(GEN, PEAK + "_route.json"), "w", encoding="utf-8"), indent=1)
    for r in out["routes"]:
        bad = [(w["id"], w["terrainMinusListedM"]) for w in r["waypoints"] if not w["drawn"]]
        print("%s: drew %d of %d waypoints (%d with researched positions); mapped line %d points in %s run(s); not drawn: %s" % (
            r["id"], sum(w["drawn"] for w in r["waypoints"]), len(r["waypoints"]),
            sum(w["researchStatus"] in ("sourced", "derived") for w in r["waypoints"]), r["mappedLinePoints"], r.get("mappedLineRuns", 0), bad))


main()
