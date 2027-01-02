"""Draw route lines, camp labels, captions and credits over clean film frames.

    python overlay.py --camera cam.json --plan plan.json --out out/            transparent PNGs
    python overlay.py --camera cam.json --plan plan.json --plates 'plates/*.png' --out out/ --mp4 film.mp4

Needs Python 3, numpy and Pillow (ffmpeg only for --mp4). See README.md for both file formats.

Rules built in, so a film cannot break them by accident:
  * a solid line is always a mapped OpenStreetMap line; it stops where the mapping stops, and known gaps stay open
  * anything else is dashed, comes from approx/, and carries the label "Approximate, not mapped" by itself
  * camps whose position is missing, or disagrees with the ground, are never drawn
  * camps placed by calculation get a hollow marker and the word "estimated"
  * parts of a line hidden by the mountain are not drawn, unless the plan's route has "hidden": then they are faint, without a dark edge,
    and the caption "Faint line: behind the mountain" shows while there are any; solid still means mapped and dashed still means not mapped
  * at most four labels on wide films and three on tall ones, never overlapping; text faces the viewer and stays inside the safe area
"""
import argparse, glob, json, math, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CAMPS = os.path.join(os.path.dirname(ROOT), "research_notes", "8000m peaks simulator research foundation", "camp-positions")
OK, DERIVED = "sourced", "derived"
KNOWN_GAPS = {"everest-north-col": [(372, 118)]}   # index of the point before the gap, metres; see camp-positions/everest-lhotse.md
MAX_LABELS = {"wide": 4, "tall": 3}
R_KM = 6371.0
FAINT = "Faint line: behind the mountain"


class Terrain:
    repaired = os.environ.get("S8K_REPAIRED", "0") not in ("", "0")          # True: the ground of the new films, with gaps filled better (unreal/Tools/ground_repair); set by --repaired-ground. The app and the older films keep the old ground

    def __init__(self, peak, repaired=None):
        for d in ("terrain/hma/", "terrain/"):
            p = os.path.join(ROOT, d + peak)
            if os.path.exists(p + ".json") and os.path.exists(p + ".bin"):
                break
        else:
            sys.exit(f"no terrain for {peak}")
        m = self.meta = json.load(open(p + ".json", encoding="utf-8"))
        self.n, self.hw = m["cols"], m["x1Km"]
        self.h = np.fromfile(p + ".bin", "<u2", self.n * self.n).reshape(self.n, self.n) / m["elevScale"] / 1000.0
        self.lat0, self.lon0 = m["lat0"], m["lon0"]; self.change = None
        if self.repaired if repaired is None else repaired:
            f = os.path.join(ROOT, "unreal", "Tools", "ground_repair", peak + ".npz")
            if os.path.exists(f):
                d = np.load(f); g = np.zeros(4033 * 4033, "f4"); g[d["cell"]] = d["change_dm"] / 1e4; self.change = g.reshape(4033, 4033)
                self.half = json.load(open(os.path.join(ROOT, "terrain", "unreal", peak + "_unreal.json"), encoding="utf-8"))["extentKm"] / 2
            else: sys.exit(f"the repaired ground of {peak} is not in unreal/Tools/ground_repair")

    def local(self, lat, lon):
        """km east, km north of the terrain centre"""
        return ((np.asarray(lon) - self.lon0) * 111.320 * math.cos(math.radians(self.lat0)),
                (np.asarray(lat) - self.lat0) * 110.8)

    def at(self, x, y):
        """height in km; -9 outside the square"""
        x, y = np.asarray(x, float), np.asarray(y, float)
        c, r = (x + self.hw) / (2 * self.hw) * (self.n - 1), (self.hw - y) / (2 * self.hw) * (self.n - 1)
        inside = (c >= 0) & (r >= 0) & (c < self.n - 1) & (r < self.n - 1)
        c, r = np.where(inside, c, 0), np.where(inside, r, 0)
        j, i = c.astype(int), r.astype(int); a, b = r - i, c - j; h = self.h
        v = (h[i, j] * (1 - b) + h[i, j + 1] * b) * (1 - a) + (h[i + 1, j] * (1 - b) + h[i + 1, j + 1] * b) * a
        return np.where(inside, v if self.change is None else v + self.added(x, y), -9.0)

    def added(self, x, y):
        """km added by the repair; it fades out towards the edge of the finer area (fine_patch.py)"""
        x, y = np.asarray(x, float), np.asarray(y, float); c, r = (x + self.half) / (2 * self.half) * 4032, (self.half - y) / (2 * self.half) * 4032; ok = (c >= 0) & (r >= 0) & (c < 4032) & (r < 4032); c, r = np.where(ok, c, 0), np.where(ok, r, 0); j, i = c.astype(int), r.astype(int); b, a = c - j, r - i; h = self.change
        return np.where(ok, (h[i, j] * (1 - b) + h[i, j + 1] * b) * (1 - a) + (h[i + 1, j] * (1 - b) + h[i + 1, j + 1] * b) * a, 0) * np.clip((4.89 - np.maximum(abs(x), abs(y))) / .25, 0, 1)


def route(route_id, ter):
    """-> list of continuous pieces (N x 3 km, evenly spaced, on the ground), distance along each, camps"""
    for f in sorted(glob.glob(os.path.join(CAMPS, "*.json"))):
        d = json.load(open(f, encoding="utf-8"))["routes"]
        if route_id in d:
            break
    else:
        sys.exit(f"unknown route {route_id}")
    d = d[route_id]
    pieces, start = [], 0.0
    if d.get("routeLine"):
        p = np.array(d["routeLine"]["points"], float); x, y = ter.local(p[:, 0], p[:, 1])
        cuts = [g[0] + 1 for g in KNOWN_GAPS.get(route_id, [])]
        for a, b in zip([0] + cuts, cuts + [len(p)]):
            seg = np.r_[0, np.cumsum(np.hypot(np.diff(x[a:b]), np.diff(y[a:b])))]
            s = np.linspace(0, seg[-1], max(2, int(seg[-1] / 0.02)))
            X, Y = np.interp(s, seg, x[a:b]), np.interp(s, seg, y[a:b]); Z = ter.at(X, Y)
            k = Z > -5
            pieces.append((np.c_[X, Y, Z][k], s[k] + start)); start += seg[-1]
    camps = []
    for w in d["waypoints"]:
        q = w.get("proposal") or {}
        if q.get("status") not in (OK, DERIVED):
            continue
        x, y = ter.local(q["lat"], q["lon"]); z = float(ter.at(x, y))
        if w["id"] == "summit":                                  # catalogue positions are rounded: put the dot on the terrain's own top
            g = np.linspace(-.35, .35, 141); X, Y = np.meshgrid(x + g, y + g); Z = ter.at(X, Y); k = np.unravel_index(Z.argmax(), Z.shape); x, y, z = X[k], Y[k], float(Z[k])
        if z > -5:
            L = w.get("listedAltM") or {}; far = w["id"] != "summit" and L.get("typical") and not (L.get("min", L["typical"]) - 100 <= z * 1000 <= L.get("max", L["typical"]) + 100)     # our ground disagrees: name only, no height
            camps.append(dict(id=w["id"], name=w["name"].split(" (")[0], alt=None if far else L.get("typical"),
                              estimated=q["status"] == DERIVED, p=np.array([float(x), float(y), z])))
    f = os.path.join(HERE, "approx", route_id + ".json")          # where our ground is wrong at the top, the summit dot goes to the verified position instead
    if os.path.exists(f):
        A = json.load(open(f, encoding="utf-8")); q = A.get("summit_at")
        if A.get("follow_map") and pieces:                         # the route goes on along another mapped route for a while (Lhotse shares Everest's line to the Yellow Band)
            P = np.concatenate([p for p, _ in route(A["follow_map"]["route"], ter)[0]]); e = pieces[-1][0][-1]; to = np.array([float(v) for v in ter.local(*A["follow_map"]["to"])]); i, j = (int(np.hypot(*(P[:, :2] - v[:2]).T).argmin()) for v in (e, to)); assert j > i and np.hypot(*(P[i, :2] - e[:2])) < .03, route_id
            Q = np.r_[pieces[-1][0], P[i + 1:j + 1]]; s0 = pieces[-1][1][0]; q_ = s0 + np.r_[0, np.cumsum(np.hypot(*np.diff(Q[:, :2], axis=0).T))]; pieces[-1] = (Q, q_); start = float(q_[-1])
        for m in A.get("marks", []):                               # named passes that OpenStreetMap does map: may be labelled, never as a camp
            x, y = ter.local(m["lat"], m["lon"]); camps.append(dict(id=m["id"], name=m["name"], alt=None, estimated=bool(m.get("say")), say=m.get("say"), p=np.array([float(x), float(y), float(ter.at(x, y))])))
        if q and not any(c["id"] == "summit" for c in camps):
            w = next(w for w in d["waypoints"] if w["id"] == "summit"); camps.append(dict(id="summit", name=w["name"], alt=(w.get("listedAltM") or {}).get("typical"), estimated=False, p=np.zeros(3)))
        for c in camps:
            if q and c["id"] == "summit":
                x, y = (float(v) for v in ter.local(*q)); z = float(ter.at(x, y))
                if A.get("summit_decided"): g = np.linspace(-.12, .12, 49); X, Y = np.meshgrid(x + g, y + g); z = float(ter.at(X, Y).max())     # a published point beside our highest ground: keep the point, take the height of the top next to it
                if A.get("summit_drawn"): x, y = (float(v) for v in ter.local(*A["summit_drawn"]["at"])); z = A["summit_drawn"]["m"] / 1000     # where the top stands in the ground the film is rendered from, when that differs from our copy: the marker must touch the mountain
                c["p"] = np.array([x, y, z])
    top = next((c["p"] for c in camps if c["id"] == "summit"), None)
    if top is not None and pieces and np.linalg.norm((pieces[0][0][0] - top)[:2]) < np.linalg.norm((pieces[-1][0][-1] - top)[:2]): pieces = [(P[::-1], start - q[::-1]) for P, q in pieces[::-1]]     # some mapped lines are stored downhill: always draw up
    return pieces, start, camps


def approximate(route_id, ter, start):
    """dashed sections from approx/ROUTE.json, continuing the distance count; see approx.py"""
    f = os.path.join(HERE, "approx", route_id + ".json")
    if not os.path.exists(f): sys.exit(f"{route_id}: no approximate line prepared")
    out = []
    for q in json.load(open(f, encoding="utf-8"))["sections"]:
        p = np.array(q["points"], float); x, y = ter.local(p[:, 0], p[:, 1]); z = ter.at(x, y); d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]; k = z > -5
        out.append((np.c_[x, y, z][k], d[k] + start)); start += d[-1]
    if out and json.load(open(f, encoding="utf-8")).get("summit_decided"):     # rise to the decided summit over the last stretch, as the marker does
        P, s = out[-1]; top = next(c["p"][2] for c in route(route_id, ter)[2] if c["id"] == "summit"); P[:, 2] = np.maximum(P[:, 2], top - .9 * (s[-1] - s))
    approximate.sure = [q["sure"] for q in json.load(open(f, encoding="utf-8"))["sections"]]
    return out, start


class Camera:
    """One frame. space "local": km east, km north, km up, with look_at or yaw/pitch.
    space "unreal": centimetres and degrees exactly as Unreal reports them (+X east, +Y south)."""
    def __init__(self, f, space, W, H):
        p = np.array(f["pos"], float)
        if space == "unreal":
            self.p = np.array([p[0], -p[1], p[2]]) / 1e5
            yaw, pitch, roll = -f["yaw"], f["pitch"], f.get("roll", 0.0)
        else:
            self.p = p
            if "look_at" in f:
                v = np.array(f["look_at"], float) - p
                yaw, pitch = math.degrees(math.atan2(v[1], v[0])), math.degrees(math.atan2(v[2], math.hypot(v[0], v[1])))
            else:
                yaw, pitch = f["yaw"], f["pitch"]
            roll = f.get("roll", 0.0)
        a, b, c = map(math.radians, (yaw, pitch, roll))
        fw = np.array([math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)])
        rt = np.array([math.sin(a), -math.cos(a), 0.0]); up = np.cross(rt, fw)
        self.rt, self.up, self.fw = rt * math.cos(c) - up * math.sin(c), up * math.cos(c) + rt * math.sin(c), fw
        self.f, self.W, self.H = W / 2 / math.tan(math.radians(f["hfov"]) / 2), W, H
        self.curve = space == "local"      # the Unreal terrain square is flat; the preview renderer curves it

    def project(self, P):
        v = np.atleast_2d(P) - self.p
        if self.curve:
            v = v.copy(); v[:, 2] -= (v[:, 0] ** 2 + v[:, 1] ** 2) / (2 * R_KM)
        z = v @ self.fw; zz = np.where(z > .01, z, .01)
        return self.W / 2 + self.f * (v @ self.rt) / zz, self.H / 2 - self.f * (v @ self.up) / zz, z > .01

    def visible(self, P, ter, lift=.012):
        P = np.atleast_2d(P).copy(); P[:, 2] += lift
        d = np.linalg.norm(P[:, :2] - self.p[:2], axis=1); out = np.ones(len(P), bool)
        for t in np.linspace(.004, .996, 500):
            q = P + (self.p - P) * t
            sag = ((d * (1 - t)) ** 2 - (1 - t) * d ** 2) / (2 * R_KM) if self.curve else 0
            out &= q[:, 2] + sag > ter.at(q[:, 0], q[:, 1])
        return out


def horizon(c, ter, n=2400, far=45.0, jump=.5):
    """For n directions across the frame: elevation angle of the skyline (radians), and nearer ridge crests as (direction, angle, km).
    Works on the terrain square only: mountains outside it, and cloud, are not seen."""
    corners = [c.fw + c.rt * (u * c.W / 2 / c.f) + c.up * (v * c.H / 2 / c.f) for u in (-1, 1) for v in (-1, 1)]
    a0 = math.atan2(c.fw[1], c.fw[0]); off = [(math.atan2(v[1], v[0]) - a0 + math.pi) % (2 * math.pi) - math.pi for v in corners]
    az = a0 + np.linspace(min(off) * 1.02, max(off) * 1.02, n); d = np.concatenate([np.arange(.4, 12, .012), np.arange(12, far, .03)])
    el = np.full(n, -math.pi / 2); ridges = []
    for i in range(0, n, 200):
        A = az[i:i + 200, None]; z = ter.at(c.p[0] + np.cos(A) * d, c.p[1] + np.sin(A) * d)
        e = np.where(z > -5, np.arctan2(z - c.p[2] - (d ** 2 / (2 * R_KM) if c.curve else 0), d), -math.pi / 2); m = np.maximum.accumulate(e, axis=1)
        el[i:i + 200] = m[:, -1]; seen = e >= m - 1e-12
        for q in range(len(A)):
            k = np.flatnonzero(seen[q] & (z[q] > -5)); g = np.flatnonzero(np.diff(d[k]) > jump)
            ridges += [(A[q, 0], e[q, k[j]], d[k[j]]) for j in g]
    return az, el, np.array(ridges).reshape(-1, 3)


def direction_to_pixel(c, az, el):
    v = np.c_[np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)]; z = v @ c.fw
    return c.W / 2 + c.f * (v @ c.rt) / z, c.H / 2 - c.f * (v @ c.up) / z


def sky_matte(c, ter, W, H):
    """1 where a pixel looks over the mountains, 0 where it hits them"""
    az, el, _ = horizon(c, ter); x, y = np.meshgrid(np.arange(W) + .5, np.arange(H) + .5); k = c.W / W
    v = c.fw + ((x * k - c.W / 2) / c.f)[..., None] * c.rt + ((c.H / 2 - y * k) / c.f)[..., None] * c.up
    a = (np.arctan2(v[..., 1], v[..., 0]) - az[0] + math.pi) % (2 * math.pi) - math.pi + az[0]; e = np.arctan2(v[..., 2], np.hypot(v[..., 0], v[..., 1]))
    return np.clip((e - np.interp(a, az, el)) * c.f / k + .5, 0, 1)


def font(size, wght=600, wdth=100, file="Archivo.ttf"):
    p = os.path.join(HERE, "fonts", file)
    f = ImageFont.truetype(p, max(8, int(round(size))))
    try: f.set_variation_by_axes([wght, wdth])
    except OSError: pass
    return f


def tracked(d, xy, text, f, tr, fill, anchor="l"):
    w = sum(d.textlength(c, font=f) for c in text) + tr * f.size * (len(text) - 1); x, y = xy
    x -= {"l": 0, "m": w / 2, "r": w}[anchor]
    for c in text:
        d.text((x, y), c, font=f, fill=fill, anchor="ls"); x += d.textlength(c, font=f) + tr * f.size
    return w


LETTERING = "tall"                                              # used when a plan names no style
TITLE = {"wide": dict(file="Archivo.ttf", wght=700, wdth=125, tr=.17), "tall": dict(file="Anton.ttf", tr=.16)}
LIGHT = {"sunset": ((255, 244, 226), (226, 184, 178)), "day": ((255, 253, 248), (206, 219, 242))}                       # colour at the top, colour at the foot


def fade(t, a, b, up=.5, down=.5):
    return max(0.0, min(1.0, (t - a) / up, (b - t) / down))


def safe_box(W, H):
    if H > W:      # vertical: inside both the Shorts and Reels zones, see report.md section 4
        return .112 * W, .25 * H, .888 * W, .65 * H
    return .05 * W, .06 * H, .95 * W, .94 * H


class Overlay:
    def __init__(self, cam, plan):
        self.cam, self.plan = cam, plan; self.W, self.H, self.fps = cam["width"], cam["height"], cam["fps"]
        self.ter = Terrain(plan["peak"]); r = plan.get("route")
        self.pieces, self.total, self.camps = route(r["id"], self.ter) if r else ([], 0, [])
        self.solid = len(self.pieces); self.mapped = self.total
        for c in self.camps:                                       # "on_line": a mapped camp a little off the mapped line is shown at the nearest point of it
            if r and c["id"] in r.get("on_line", []): P = np.concatenate([p for p, _ in self.pieces]); j = int(np.hypot(*(P[:, :2] - c["p"][:2]).T).argmin()); assert np.hypot(*(P[j, :2] - c["p"][:2])) < .11, c["id"]; c["p"] = P[j].copy()
        for c in self.camps:                                       # "heights" in the plan: the height an open source gives, or null to show the name only
            if r and c["id"] in r.get("heights", {}):
                c["alt"] = r["heights"][c["id"]]
                if c["estimated"] and c["alt"] and self.pieces: L = np.concatenate([p for p, _ in self.pieces]); up = np.flatnonzero(L[:, 2] * 1000 >= c["alt"]); c["p"] = L[up[0]].copy() if len(up) else c["p"]     # an estimated camp sits where the line reaches that height
        if r and r.get("approximate"): q, self.total = approximate(r["id"], self.ter, self.total); self.pieces = self.pieces + q; self.sure = approximate.sure
        self._ours = {}
        if r and self.ter.change is not None: self._true_heights(r["id"])
        self.u = min(self.W, self.H) / 1080.0; self.side = dict((plan.get("route") or {}).get("side", {})); self.drawn = []          # "side": -1 asks for a camp's label on the left
        if r and r.get("hidden") and not any(k["kind"] == "faint" and k["text"].replace("\n", " ") == FAINT for k in plan.get("captions", [])): raise ValueError(f"a plan that shows hidden parts needs a caption of kind 'faint' saying '{FAINT}'")

    def _true_heights(self, rid):
        """our copy of the ground is coarser than the one the film is rendered from: where the PC session found a route more than 15 m off (unreal/line_heights.json), the line takes the height of the real one at every point.
        What hides the line is still judged from our own ground, so for that the line's own old points are kept. It makes the line sit on the picture, not the route more certain"""
        f = os.path.join(ROOT, "unreal", "line_heights.json")
        if not os.path.exists(f): return
        L = next((q["line"] for q in json.load(open(f, encoding="utf-8")).values() if q.get("route") == rid and q.get("line")), None)
        if not L: return
        A = np.array([[q[1], -q[2], q[3]] for q in L]) / 1000; new = []
        for P, s in self.pieces:
            d = np.hypot(P[:, None, 0] - A[None, :, 0], P[:, None, 1] - A[None, :, 1]); j = d.argmin(1)
            if d.min(1).max() > .004: sys.exit(f"{rid}: the route has changed since unreal/line_heights.json was made; run unreal/Tools/line_heights.py again on the PC")
            Q = P.copy(); Q[:, 2] = A[j, 2]; self._ours[id(Q)] = P; new.append((Q, s))
        self.pieces = new

    def _seen(self, c, P):
        """which points of a piece of the line the ground leaves in view"""
        return c.visible(self._ours.get(id(P), P), self.ter)

    def frame(self, i):
        t = i / self.fps; S = 2; W, H, u = self.W, self.H, self.u
        c = Camera(self.cam["frames"][i], self.cam.get("space", "local"), W, H)
        c.t = t; self._cl = self._cloud_mask(i); im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); self.drawn = []; self._dot = None
        r = self.plan.get("route"); q = self.plan.get("summit_label"); self.held = []; self.extra = 0          # extra: neighbours' names, which do not use up one of the four places
        for k in (self.plan.get("neighbours", []) if r else []): self._neighbour(d, c, k, t, S)          # first, so that every other label keeps off it
        if q and r and r["start"] < t <= q["start"]: k_ = len(self.drawn), len(self.held); self._labels(ImageDraw.Draw(Image.new("RGBA", im.size)), c, 0, self.total, S, None, summit=q["text"]); del self.drawn[k_[0]:]; self.extra += len(self.held) - k_[1]          # the summit's name is still to come: keep its place free, so that nothing has to move for it
        if q and q["start"] < t < q["end"]: self._labels(d, c, fade(t, q["start"], q["end"], .5, .3), self.total, S, None, summit=q["text"])
        if r:
            a = fade(t, r["start"], r["end"]); f = min(max((t - r["start"]) / r["draw_seconds"], 0), 1); f = f * f * (3 - 2 * f)
            if a > 0: self._route(d, c, a, f * self.total, S)
            if getattr(self, "_dot", None): x, y, z, A, w_ = self._dot; d.ellipse([x - z, y - z, x + z, y + z], fill=(255, 255, 255, A), outline=(12, 16, 26, A), width=w_)          # the summit's dot lies on top of the line, not under its last dash
        k = self.plan.get("title")
        if k and k["start"] < t < k["end"]: self._title(im, c, k, fade(t, k["start"], k["end"], k.get("reveal", 2.5), 1.3), i, S)
        for k in self.plan.get("captions", []):
            a = fade(t, k["start"], k["end"])
            if k.get("with_line") and r: w = self.line_start(); a = fade(t, max(k["start"], w), k["end"]) if w is not None else 0     # no word about the line before there is one
            if k["kind"] == "faint": w = self.faint_window(); a = fade(t, w[0], min(w[1], r["end"])) if w and r.get("hidden") else 0
            if a > 0: self._caption(im, k, a, S)
        return im.resize((W, H), Image.LANCZOS)

    def _neighbour_time(self, q):
        """(first, last) second at which a neighbour's name is up: once title and height have gone and its top is in the picture, until the route goes"""
        if not hasattr(self, "_nt"): self._nt, self._beside = {}, {}
        if q["name"] not in self._nt:
            z_ = q.get("drawn", q); x, y = (float(v) for v in self.ter.local(z_["lat"], z_["lon"])); g = np.linspace(-.15, .15, 31); X, Y = np.meshgrid(x + g, y + g); Z = self.ter.at(X, Y); j = int(Z.argmax()); top = np.array([X.flat[j], Y.flat[j], Z.flat[j]]) if q.get("m") is None else np.array([x, y, z_["m"] / 1000 - (x * x + y * y) / (2 * R_KM)]); T, runs = [], []; _f, w_, m_, h_ = self._small(q, 1); high = []; need = self._name_top() + h_ + 24 * self.u;          # "m": a mountain outside the detailed square; "drawn": its top as the PC scene draws it; lowered by the curve of the Earth as in the PC scene
            x0, y0, x1, y1 = safe_box(self.W, self.H); r = self.plan["route"]; own = next((k["p"] for k in self.camps if k["id"] == "summit"), None)
            for t in np.arange((self.plan.get("title") or {}).get("end", 0), r["end"], .25):
                c = Camera(self.cam["frames"][min(int(t * self.fps), len(self.cam["frames"]) - 1)], self.cam.get("space", "local"), self.W, self.H); u, v, ok = c.project(top + [0, 0, .012])
                if ok[0] and .02 * self.W < u[0] < .98 * self.W and (.03 * self.H if q.get("passing") else y0 + .03 * self.H) < v[0] < y1 and (v[0] >= need or u[0] + 38.4 * self.u + w_ + 2 * m_ < x1) and c.visible(top, self.ter)[0]  and (own is None or abs(u[0] - c.project(own)[0][0]) > (.10 if T and not q.get("passing") else q.get("apart", .15) if self.W < self.H else .15) * self.W): T.append(float(t)); high.append((float(t), v[0]))          # not while it only peeps out beside the subject: the name would seem to be the subject's
                elif T: runs.append(T); T = []
            if not T and q.get("passing"): T = max(runs, key=len, default=[])          # "passing": named only while it stands clearly apart, then gone again
            self._beside[q["name"]] = any(y_ < need for t_, y_ in high if t_ in T)
            self._nt[q["name"]] = (top, T[0], r["end"] if T[-1] > r["end"] - .4 else T[-1]) if len(T) > (12 if q.get("passing") else 0) else (top, 1e9, 1e9)
        return self._nt[q["name"]]

    def _name_top(self): return .03 * self.H if self.W > self.H else safe_box(self.W, self.H)[1]          # small names may stand a little higher than the title-safe line

    def _small(self, q, S):
        """font, text width, margin and box height of a small name"""
        f = font((23 if self.W > self.H else 28) * self.u * S, 500, 100); m = 7 * self.u * S; return f, ImageDraw.Draw(Image.new("L", (1, 1))).textlength(q["name"], font=f), m, f.size + 2 * m

    def _neighbour(self, d, c, q, t, S):
        """a higher or better known mountain beside the subject: its name only, smaller and quieter than the subject's label"""
        top, a0, a1 = self._neighbour_time(q); a = fade(t, a0, a1)
        if a <= 0: return
        u, v, ok = c.project(top + [0, 0, .012]); x0, _y, x1, _z = [k * S for k in safe_box(self.W, self.H)]
        if not ok[0]: return
        f, w, m, h = self._small(q, S); x, y = u[0] * S, v[0] * S; top_ = self._name_top() * S; gap = 24 * self.u * S
        if self._beside[q["name"]]: B = (x + 1.6 * gap, top_, x + 1.6 * gap + w + 2 * m, top_ + h); foot = (B[0], (B[1] + B[3]) / 2)          # no room above it in the picture: in the sky to its right, level with the top of the picture's safe part
        else: mid = min(max(x, x0 + w / 2 + m), x1 - w / 2 - m); B = (mid - w / 2 - m, y - gap - h, mid + w / 2 + m, y - gap); foot = (min(max(x, B[0]), B[2]), B[3])
        k_ = 7 * self.u * S; L = math.hypot(foot[0] - x, foot[1] - y); d.line([foot, (x + (foot[0] - x) * k_ / L, y + (foot[1] - y) * k_ / L)], fill=(255, 255, 255, int(150 * a)), width=max(1, int(1.6 * self.u * S)))          # a short line that stops just short of the summit
        self.extra += 1; self.held.append(B); self.drawn.append((q["name"], tuple(k / S for k in B))); d.rounded_rectangle(B, radius=6 * self.u * S, fill=(8, 10, 16, int(105 * a))); d.text(((B[0] + B[2]) / 2, (B[1] + B[3]) / 2), q["name"], font=f, fill=(255, 255, 255, int(205 * a)), anchor="mm")

    def _even(self, n):
        """dash count along dashed piece n, by its length on screen at the moment the line is complete: whole number + .0 is where a dash starts.
        It runs on from one piece to the next, so that a join never leaves a wider gap; only after a declared gap does it start afresh, with a dash"""
        if not hasattr(self, "_ev"):
            r = self.plan["route"]; i = min(int((r["start"] + r["draw_seconds"]) * self.cam.get("fps", 24)), len(self.cam["frames"]) - 1); c = Camera(self.cam["frames"][i], self.cam.get("space", "local"), 1000, 1000 * self.cam["height"] / self.cam["width"]); self._ev = {}; at = 0.; was = None
            for m, (P, _) in enumerate(self.pieces):
                if m < self.solid: continue
                x, y, _f = c.project(P); q = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))] / 1000 / (self.u / self.W) / (40 if self.sure[m - self.solid] == "weak" else 34); at = at if was is not None and np.hypot(*(P[0, :2] - was)) < .03 else np.ceil(at); self._ev[m] = q + at; at = self._ev[m][-1]; was = P[-1, :2]
        return self._ev[n]

    def _route(self, d, c, a, upto, S):
        rgb = tuple(self.plan["route"].get("colour", [255, 158, 44])); w = 7.5 * self.u * S; head = None
        faint = self._faint(c.t) if hasattr(c, "t") else 0
        for layer in ((-1, 0, 1) if faint else (0, 1)):          # hidden parts, then dark edge, then colour on top
            for n, (P, s) in enumerate(self.pieces):
                dash = n >= self.solid; k = s <= upto + 1e-9
                if k.sum() < 2: continue
                Q = P[k]; x, y, front = c.project(Q + [0, 0, getattr(self, "lift", .012)])
                clear = self._clear(x, y); vis = self._vis(c, P, s)[k] & front & clear; seen = vis[-1]
                if layer == -1: gone = ~self._vis(c, P, s)[k]; vis = (gone | np.r_[gone[1:], False] | np.r_[False, gone[:-1]]) & front & clear     # one step into the visible part, so the two meet
                if layer != -1 and seen: head = (x[-1] * S, y[-1] * S)
                if dash:                                         # evenly spaced on screen as the line finishes drawing, then fixed to the ground so they never crawl
                    weak = self.sure[n - self.solid] == "weak"; u = self._even(n)[k]; on = .42 if weak else .6          # least certain: shorter dashes, wider gaps
                    j = np.arange(np.floor(u[0]), np.ceil(u[-1]) + 1); e = np.concatenate([j, j + on, j + on + 1e-4]); w_ = np.unique(np.concatenate([u, e[(e > u[0]) & (e < u[-1])]])); g = np.interp(w_, u, np.arange(len(u))); lo, hi = np.floor(g).astype(int), np.ceil(g).astype(int); vis = vis[lo] & vis[hi] & (w_ % 1 <= on + 5e-5); x, y, Q = np.interp(g, np.arange(len(u)), x), np.interp(g, np.arange(len(u)), y), w_     # every dash from its true start to its true end, however far apart the line's own points are
                run = []
                for q in range(len(Q) + 1):
                    if q < len(Q) and vis[q]: run.append((x[q] * S, y[q] * S)); continue
                    if len(run) > 1 and (getattr(self, "_cl", None) is None or sum(math.hypot(b[0] - a_[0], b[1] - a_[1]) for a_, b in zip(run, run[1:])) > 6 * self.u * S):          # no crumbs at the edge of a cloud
                        d.line(run, fill=(12, 16, 26, int(150 * a)) if layer == 0 else rgb + (int(255 * a * (faint if layer == -1 else 1)),), width=int(w * (1.75 if layer == 0 else 1) * (.92 if dash else 1)), joint="curve")
                    run = []
        if head and upto < self.total - 1e-6:
            q = w * 1.0; d.ellipse([head[0] - q, head[1] - q, head[0] + q, head[1] + q], fill=(255, 244, 226, int(255 * a)))
        self.approx_label = None
        if any(s[0] < upto for P, s in self.pieces[self.solid:]): self._approx_label(d, c, a, upto, S)
        self._labels(d, c, a, upto, S, rgb)

    def _faint(self, t):
        """strength of the hidden parts at time t; 0 when the plan does not ask for them. "hidden": {"strength": 0.3, "start": seconds}"""
        h = self.plan["route"].get("hidden")
        if not h: return 0
        h = h if isinstance(h, dict) else {}; return h.get("strength", .3) * min(max(t - h.get("start", 0), 0) / 1.2, 1)

    def faint_window(self):
        """(first, last) second at which a hidden part of at least 0.2% of the frame is on screen: the caption stays up from the first such moment to the last, or None"""
        if not hasattr(self, "_fw"):
            r = self.plan["route"]; T = []
            for t in np.arange(r["start"], r["end"], .25):
                if self._faint(t) <= 0: continue
                c = Camera(self.cam["frames"][min(int(t * self.fps), len(self.cam["frames"]) - 1)], self.cam.get("space", "local"), 1000, 1000 * self.H / self.W); f = min(max((t - r["start"]) / r["draw_seconds"], 0), 1); up = f * f * (3 - 2 * f) * self.total; long = 0; was, self._cl = getattr(self, "_cl", None), self._cloud_mask(int(t * self.fps))
                for P, s in self.pieces:
                    x, y, ok = c.project(P); g = ~self._bridge(self._seen(c, P), s) & (self._cloudy(x * self.W / 1000, y * self.W / 1000) < .4) & ok & (s <= up) & (x > 0) & (x < 1000) & (y > 0) & (y < c.H); long += (np.hypot(np.diff(x), np.diff(y)) * (g[1:] & g[:-1])).sum()
                self._cl = was
                if long > 2: T.append(t)
            self._fw = (max(T[0] - .4, r["start"]), T[-1] + .6) if T else None
        return self._fw

    def _at(self, t):
        """camera and distance drawn at time t, on a small frame"""
        r = self.plan["route"]; f = min(max((t - r["start"]) / r["draw_seconds"], 0), 1); c = Camera(self.cam["frames"][min(int(t * self.fps), len(self.cam["frames"]) - 1)], self.cam.get("space", "local"), 1000, 1000 * self.H / self.W); return c, f * f * (3 - 2 * f) * self.total

    def line_start(self):
        """second at which the route line first enters the picture"""
        if not hasattr(self, "_ls"):
            r = self.plan["route"]; self._ls = None
            for t in np.arange(r["start"], r["end"], .25):
                c, up = self._at(t); long = 0
                for P, s in self.pieces: x, y, ok = c.project(P); g = (self._bridge(self._seen(c, P), s) | (self._faint(t) > 0)) & ok & (s <= up) & (x > 0) & (x < 1000) & (y > 0) & (y < c.H); long += (np.hypot(np.diff(x), np.diff(y)) * (g[1:] & g[:-1])).sum()
                if long > 4: self._ls = max(float(t) - .2, r["start"]); break
        return self._ls

    def camp_start(self):
        """with "climbing_order" in the plan: second from which each camp may be labelled. A higher camp waits up to 5 s for a lower one that is about to come into view. A place counts as in view once it stays so for two seconds: a name never blinks"""
        if not hasattr(self, "_cs"):
            r = self.plan["route"]; x0, y0, x1, y1 = (v * 1000 / self.W for v in safe_box(self.W, self.H)); C = sorted((q for q in ((self._reached(c, self.total), c) for c in self.camps if c["id"] in (r.get("camps") or []) and c["id"] != "summit") if q[0] is not None), key=lambda q: q[0]); T = {}; seen = {}
            for t in np.arange(r["start"], r["end"], .25):
                c, up = self._at(t)
                for s, cp in C:
                    if s > up: continue
                    x, y, ok = c.project(cp["p"] + [0, 0, .012])
                    if ok[0] and x0 < x[0] < x1 and y0 < y[0] < y1 and c.visible(cp["p"], self.ter)[0]: seen.setdefault(cp["id"], []).append(float(t))
            for k, L in seen.items():
                last = max(L); T[k] = next((t for t in L if all(any(abs(q - t - e) < .01 for q in L) for e in np.arange(.25, min(2, last - t) + .01, .25))), L[0])
            O = [cp["id"] for _, cp in C if cp["id"] in T]
            for i, a in enumerate(O):
                for b in O[:i]:
                    if 0 < T[b] - T[a] <= 5: T[a] = T[b]
            self._cs = T
        return self._cs

    GAPS, RISES = (60, 110, 170, 240, 320), (0, -1.2, 1.2, -2.6, 2.6, -4, 4)          # how far the label may stand from the line, and how many of its own heights higher or lower
    plan_label = True                                                  # single pictures choose by the one moment they show

    def _mass(self, c, D, nx=96, far=False):
        """nx wide map of the picture: True where the mountain itself (ground nearer than 3 km behind distance D) lies under it, False over sky and far country. far=True: also a second map, True over country further back that no cloud hides"""
        ny = round(nx * self.H / self.W); x, y = np.meshgrid((np.arange(nx) + .5) * self.W / nx, (np.arange(ny) + .5) * self.H / ny); v = c.fw + ((x - self.W / 2) / c.f)[..., None] * c.rt + ((self.H / 2 - y) / c.f)[..., None] * c.up; v = v / np.hypot(v[..., 0], v[..., 1])[..., None]; hit = np.zeros(x.shape, bool)
        for s in np.arange(.5, D + 3, .12): q = ~hit; hit[q] = self.ter.at(c.p[0] + v[q][:, 0] * s, c.p[1] + v[q][:, 1] * s) > c.p[2] + v[q][:, 2] * s
        if not far: return hit
        back = np.zeros(x.shape, bool)
        for s in np.arange(D + 3, D + 24, .25): q = ~(hit | back); back[q] = self.ter.at(c.p[0] + v[q][:, 0] * s, c.p[1] + v[q][:, 1] * s) > c.p[2] + v[q][:, 2] * s
        return hit, back & (self._cloudy(x.ravel(), y.ravel()).reshape(x.shape) < .5)

    def _plan_label(self, lines, f, S):
        """one place for "Approximate, not mapped" for the whole time it is up: beside the ridge in the sky or over far country if there is such a place, on the mountain itself last. Sets the spot on the line, the side, the gap and the rise, which then stay"""
        d = ImageDraw.Draw(Image.new("RGBA", (self.W * S, self.H * S))); r = self.plan["route"]; x0, y0, x1, y1 = [v * S for v in safe_box(self.W, self.H)]; m = 10 * self.u * S; w, h = max(d.textlength(q, font=f) for q in lines), f.size * 1.25 * len(lines); keep = self.drawn, self.held, self.extra, getattr(self, "_cl", None); M, M_ = [], []; q = self.plan.get("summit_label")
        for t in np.linspace(r["start"] + .45 * r["draw_seconds"], r["end"] - .3, 21):
            i = min(int(t * self.fps), len(self.cam["frames"]) - 1); c = Camera(self.cam["frames"][i], self.cam.get("space", "local"), self.W, self.H); c.t = t; self._cl = self._cloud_mask(i); self.drawn, self.held, self.extra = [], [], 0; k = min((t - r["start"]) / r["draw_seconds"], 1); up = k * k * (3 - 2 * k) * self.total
            for n in self.plan.get("neighbours", []): self._neighbour(d, c, n, t, S)
            if q: self._labels(d, c, 0, self.total, S, None, summit=q["text"])
            held = self.held + [tuple(v * S for v in self._caption(Image.new("L", (1, 1)), k_, 1, S, measure=True)) for k_ in self.plan.get("captions", []) if k_["kind"] in ("note", "faint") and "x" in k_ and k_["start"] < t < k_["end"]]; P, far, ink = [], [], []; lines_ = []
            for n, (Q, s) in enumerate(self.pieces):
                x, y, ok = c.project(Q); on = (self._vis(c, Q, s) | bool(r.get("hidden"))) & ok & (x * S > x0) & (x * S < x1) & (y * S > y0) & (y * S < y1) & self._clear(x, y); ink.append(np.c_[x, y][ok] * S); lines_.append((n, x * S, y * S, on, s))
                if n >= self.solid: P.append(np.c_[x, y][on] * S); far.append(s[on])
            P, far = np.concatenate(P), np.concatenate(far)
            if len(P): e = self.pieces[-1][0][len(self.pieces[-1][0]) // 2]; M.append((P, far, np.concatenate(ink), held, *self._mass(c, float(np.hypot(*(e - c.p)[:2])), far=True), up)); M_.append(lines_)
        self.drawn, self.held, self.extra, self._cl = keep; best = None
        if not M: return
        far = np.concatenate([k[1] for k in M]); a, b = np.percentile(far, (0, 100))
        for z in (.5, .35, .65, .2, .8):
            pin = a + z * (b - a)
            for sd in ((-1, 1) if not r.get("approx_side") else (r["approx_side"],)):
                for gap in self.GAPS:
                    for dy in self.RISES:
                        cost, up_, hits = 0, 0, False
                        for P, fr, ink, held, mass, back, up in M:
                            if up < pin: continue
                            up_ += 1; j = int(np.abs(fr - pin).argmin())
                            if abs(fr[j] - pin) > .15: cost += 25; continue
                            bx = P[j, 0] + sd * gap * self.u * S - (w if sd < 0 else 0); by = P[j, 1] + dy * h - h / 2; B = (bx - m, by - m, bx + w + m, by + h + m)
                            if B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1 or any(B[0] < k[2] and k[0] < B[2] and B[1] < k[3] and k[1] < B[3] for k in held): cost += 25; continue
                            g = mass.shape[1] / (self.W * S); z_ = slice(int(B[1] * g), int(B[3] * g) + 1), slice(int(B[0] * g), int(B[2] * g) + 1); under = mass[z_].mean() + .2 * back[z_].mean();          # a little: a summit further back is better left free too, if sky or cloud is as near
                            e = 9 * self.u * S; hit = ((ink[:, 0] > B[0] - e) & (ink[:, 0] < B[2] + e) & (ink[:, 1] > B[1] - e) & (ink[:, 1] < B[3] + e)).any()          # touching the route even once costs more than lying on the mountain all the time
                            z_ = np.linspace(.02, .98, 30); lx, ly = P[j, 0] + ((B[0] if sd > 0 else B[2]) - P[j, 0]) * z_, P[j, 1] + ((B[1] + B[3]) / 2 - P[j, 1]) * z_; through = any(((lx > k[0]) & (lx < k[2]) & (ly > k[1]) & (ly < k[3])).any() for k in held)          # its thin line must not run through another name
                            cost += 12 * under + 25 * through; hits |= bool(hit)
                        if not up_: continue
                        cost = cost / up_ + 40 * hits + gap / 60 + abs(dy) * .4 + abs(z - .5) * 4 + 6 * max(0, .7 - up_ / len(M))
                        if best is None or cost < best[0]: best = (cost, pin, sd, gap, dy)
        if best: self._pin, self._al = float(best[1]), (-1, *best[2:]); self._tip = self._leader_tip(M, M_, best, w, h, m, S); self._planned = self._pin, self._al, self._tip

    def _leader_tip(self, M, lines, best, w, h, m, S):
        """the dash to which the label's thin line leads, as (piece, distance along the route): the nearest one that it reaches without crossing the route at any moment; then it stays at this dash"""
        _, pin, sd, gap, dy = best; C = []; A = []
        for n in range(self.solid, len(self.pieces)):
            s = self.pieces[n][1]; u = self._even(n); on = .42 if self.sure[n - self.solid] == "weak" else .6
            for j in range(int(np.floor(u[0])), int(np.ceil(u[-1])) + 1):
                if u[0] <= j + on / 2 <= u[-1]: C.append((n, float(np.interp(j + on / 2, u, s))))
        if not C: return None
        cost = np.zeros(len(C)); used = 0
        for (P, fr, ink, held, mass, back, up), L in zip(M, lines):
            j = int(np.abs(fr - pin).argmin())
            if up < pin or abs(fr[j] - pin) > .15: continue
            used += 1; ax = P[j, 0] + sd * gap * self.u * S - sd * m; ay = P[j, 1] + dy * h; seg = [(x[:-1], y[:-1], x[1:], y[1:], on[1:] & on[:-1]) for _n, x, y, on, _s in L]; X0, Y0, X1, Y1, G = (np.concatenate(k) for k in zip(*seg)); X0, Y0, X1, Y1 = X0[G], Y0[G], X1[G], Y1[G]
            for i, (n, s_) in enumerate(C):
                _n, x, y, on, s = next(k for k in L if k[0] == n); tx, ty = np.interp(s_, s, x), np.interp(s_, s, y)
                if s_ > up or not on[int(np.abs(s - s_).argmin())]: cost[i] += 2000; continue
                D = math.hypot(tx - ax, ty - ay); k = 1 - min(.5, 7 * self.u * S / max(D, 1)); bx, by = ax + (tx - ax) * k, ay + (ty - ay) * k          # up to just short of the dash itself
                o1, o2 = ((bx - ax) * (Y - ay) - (by - ay) * (X - ax) for X, Y in ((X0, Y0), (X1, Y1))); o3, o4 = ((X1 - X0) * (Y - Y0) - (Y1 - Y0) * (X - X0) for X, Y in ((ax, ay), (bx, by))); cost[i] += D / (self.u * S) + 1000 * bool(((o1 * o2 < 0) & (o3 * o4 < 0)).any())
        return C[int(cost.argmin())] if used else None

    def _approx_label(self, d, c, a, upto, S):
        """No dashed line without its label: this is drawn by the overlay itself, not by the plan. Its place is kept free from the start, but it appears only once the line has reached the spot it points to"""
        x0, y0, x1, y1 = [v * S for v in safe_box(self.W, self.H)]; L = []; allp = []; far = []
        for n, (P, s) in enumerate(self.pieces):
            x, y, ok = c.project(P); v = (self._vis(c, P, s) | (bool(self.plan["route"].get("hidden")) and not getattr(self, "label_seen_only", False))) & ok & (x * S > x0) & (x * S < x1) & (y * S > y0) & (y * S < y1) & self._clear(x, y); allp.append(np.c_[x, y][ok][::3] * S)
            if n >= self.solid: L.append(np.c_[x, y][v] * S); far.append(s[v])
        L = np.concatenate(L); far = np.concatenate(far); allp = np.concatenate(allp); f = font((26 if self.W > self.H else 30) * self.u * S, 600, 100); lines = ["Approximate, not mapped"] if self.W > self.H else ["Approximate,", "not mapped"]; m = 10 * self.u * S
        if not len(L): return
        w, lh = max(d.textlength(q, font=f) for q in lines), f.size * 1.25; h = lh * len(lines); best = None
        if self.plan_label and hasattr(c, "t") and getattr(self, "_al", None) is None: self._plan_label(lines, f, S)
        caps = [tuple(v * S for v in self._caption(Image.new("L", (1, 1)), k, 1, S, measure=True)) for k in self.plan.get("captions", []) if k["kind"] in ("note", "faint") and "x" in k and k["start"] < c.t < k["end"]] if hasattr(c, "t") else []     # whatever was drawn before, keep off these
        if getattr(self, "_planned", None):
            self._pin, self._al, self._tip = self._planned                       # a moment in which the spot is hidden does not change the plan
            self.approx_at = max(self._pin, self._tip[1] if self._tip else 0)
            if upto < self.approx_at: return                               # the line is not there yet: nothing to place, nothing to keep free
        pin = getattr(self, "_pin", None)                             # once chosen, the label keeps to one place on the mountain, not to a share of the visible line, which jumps when a ridge hides a part
        for t in ((-1,) if pin is not None else ()) + (.5, .35, .65, .2, .8):
            at = int(np.abs(far - pin).argmin()) if t < 0 else int(t * (len(L) - 1)); px, py = L[at]
            if t < 0 and abs(far[at] - pin) > .15: continue
            for sd in ((-1, 1) if not self.plan["route"].get("approx_side") else (self.plan["route"]["approx_side"],)):          # "approx_side": 1 keeps it right of the line where the left will run out of room
                for gap in self.GAPS:
                    for dy in self.RISES:
                        bx = px + sd * gap * self.u * S - (w if sd < 0 else 0); by = py + dy * h - h / 2; B = (bx - m, by - m, bx + w + m, by + h + m)
                        if B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1 or any(B[0] < q[2] and q[0] < B[2] and B[1] < q[3] and q[1] < B[3] for q in self.held): continue
                        hit = ((allp[:, 0] > B[0]) & (allp[:, 0] < B[2]) & (allp[:, 1] > B[1]) & (allp[:, 1] < B[3])).sum(); last = getattr(self, "_al", (t, sd, gap, dy)); sc = 500 * any(B[0] < q[2] and q[0] < B[2] and B[1] < q[3] and q[1] < B[3] for q in caps) + 5 * hit + gap / 60 + abs(dy) * .4 + (0 if t < 0 else abs(t - .5) * 2) + (0 if last[1:] == (sd, gap, dy) and (t < 0 or pin is None) else 14)
                        if best is None or sc < best[0]: best = (sc, t, sd, gap, dy, B, px, py, at)
        if best is None: raise RuntimeError("no room for the 'Approximate, not mapped' label: change the camera")
        _, *self._al, B, px, py, at = best; self._al = tuple(self._al); A = int(255 * a); self.held.append(B)
        self._pin = pin if self._al[0] < 0 else float(far[at]); self.approx_at = self._pin          # distance along the line of the spot it points to
        if getattr(self, "_planned", None) and self._tip:
            n, s_ = self._tip; P, s = self.pieces[n]; x, y, ok = c.project(P); i = int(np.abs(s - s_).argmin()); self.approx_at = max(self._pin, s_)
            if (self._vis(c, P, s)[i] or self.plan["route"].get("hidden")) and ok[i] and self._clear(x, y)[i]: px, py = float(np.interp(s_, s, x)) * S, float(np.interp(s_, s, y)) * S
        if upto < self.approx_at: return
        if hasattr(c, "t") and upto < self.total:                 # half a second to appear, counted from the moment the line gets there
            q = self.plan["route"]; k = self.approx_at / self.total; g = .5 - math.sin(math.asin(1 - 2 * k) / 3); w_ = min(max((c.t - q["start"] - g * q["draw_seconds"]) / .5, 0), 1); a *= w_; A = int(255 * a)
        self.approx_label = tuple(v / S for v in B); self.drawn.append(("approximate", self.approx_label))
        d.rounded_rectangle(B, radius=8 * self.u * S, fill=(8, 10, 16, int(175 * a))); self.leader = (px / S, py / S, (B[0] if self._al[1] > 0 else B[2]) / S, (B[1] + B[3]) / 2 / S); d.line([(px, py), (B[0] if self._al[1] > 0 else B[2], (B[1] + B[3]) / 2)], fill=(255, 255, 255, int(200 * a)), width=max(1, int(2.2 * self.u * S)))
        for n, q in enumerate(lines): d.text((B[0] + m, B[1] + m + lh * n), q, font=f, fill=(255, 214, 150, A), anchor="la")

    def _cloud_mask(self, i):
        """how much cloud hides the ground at frame i, 0 to 1, from self.clouds (a list of grey pictures, white = hidden): one per frame, or evenly spread over the film and blended between"""
        L = getattr(self, "clouds", None)
        if not L: return None
        q = min(i, len(self.cam["frames"]) - 1) / max(1, len(self.cam["frames"]) - 1) * (len(L) - 1); a, b = int(q), min(int(q) + 1, len(L) - 1); C = getattr(self, "_cc", {})
        self._cc = {k: C[k] if k in C else np.asarray(Image.open(L[k]).convert("L"), np.float32) / 255 for k in {a, b}}; return self._cc[a] + (self._cc[b] - self._cc[a]) * (q - a) if b > a else self._cc[a]

    def _cloudy(self, x, y):
        """share of the ground hidden by cloud at picture points x, y (0 where no mask is given)"""
        x, y = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float))
        if getattr(self, "_cl", None) is None: return np.zeros(len(x))
        h, w = self._cl.shape; return self._cl[np.clip((y / self.H * h).astype(int), 0, h - 1), np.clip((x / self.W * w).astype(int), 0, w - 1)]

    def _clear(self, x, y):
        """True where the line may be drawn: cloud hides less than 40% there. Judged over a short stretch, so that thin wisps do not chop the line"""
        v = self._cloudy(x, y)
        if not v.any() or len(v) < 3: return v < .4
        d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))] / self.u; w = 14.; n = 1 + int(d[-1] / 4); g = np.linspace(0, d[-1], n); q = np.interp(g, d, v); k = max(1, int(w / 4)); q = np.convolve(np.pad(q, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), "valid"); return np.interp(d, g, q) < .4

    def _vis(self, c, P, s):
        key = (id(P), tuple(np.round(c.p, 6)))
        if getattr(self, "_vk", {}).get(key) is None:
            self._vk = {k: v for k, v in getattr(self, "_vk", {}).items() if k[1] == key[1]}; self._vk[key] = self._bridge(self._seen(c, P), s)
        return self._vk[key]

    @staticmethod
    def _bridge(v, s, km=.16):
        """Breaks shorter than 160 m are bumps in the ground, not a ridge in the way. Left in, they make a mapped line look dashed."""
        v = v.copy(); e = np.flatnonzero(np.diff(np.r_[0, v.astype(int), 0])); on, off = e[::2], e[1::2]
        for a, b in zip(off[:-1], on[1:]):
            if s[b] - s[a - 1] < km: v[a:b] = True
        if len(on) and s[on[0]] - s[0] < km: v[:on[0]] = True
        if len(off) and s[-1] - s[off[-1] - 1] < km: v[off[-1]:] = True
        return v

    def _reached(self, camp, upto):
        """distance along the line at which the line passes this camp, or None if the line never comes within 400 m"""
        best = None
        for P, s in self.pieces:
            q = np.hypot(P[:, 0] - camp["p"][0], P[:, 1] - camp["p"][1]); j = int(q.argmin())
            if q[j] < .40 and (best is None or q[j] < best[0]): best = (q[j], s[j])
        return None if best is None else best[1]

    def _ahead(self, cp, w, h, x_, y_):
        """"steady" in the plan: the one place beside its marker (side, height step) where this name covers least of the line over the whole time it is up, never outside the safe area"""
        self._spots = getattr(self, "_spots", {}); k = cp["id"]
        if k not in self._spots:
            r = self.plan["route"]; S = 2; x0, y0, x1, y1 = [v * S for v in safe_box(self.W, self.H)]; g, m = 46 * self.u * S, 10 * self.u * S; cost = {(sd, dy): 6 * n1 + 2 * n2 for n1, sd in enumerate((1, -1) if self.side.get(k, 1) == 1 else (-1, 1)) for n2, dy in enumerate((0, -.9, .9, -1.8, 1.8, -2.7))}; T = np.arange(max(r["start"], self.camp_start().get(k, r["start"]) if r.get("climbing_order") else r["start"]), r["end"], .5)
            q = self.plan.get("summit_label"); top = next((z for z in self.camps if z["id"] == "summit"), None)
            for t in T:
                c = Camera(self.cam["frames"][min(int(t * self.fps), len(self.cam["frames"]) - 1)], self.cam.get("space", "local"), self.W, self.H); x, y, ok = c.project(cp["p"] + [0, 0, .012]); x, y = x[0] * S, y[0] * S
                if not (x0 < x < x1 and y0 < y < y1): continue
                L = np.concatenate([np.c_[c.project(P[::2])[:2]] for P, _ in self.pieces]) * S; dots = [np.array(c.project(z["p"])[:2]).ravel() * S for z in self.camps if z["id"] != k and z["id"] in (r.get("camps") or []) + ["summit"]]
                for (sd, dy) in cost:
                    bx = x + g if sd == 1 else x - g - w; by = y - h * .62 + dy * h; B = (bx - m, by - m, bx + w + m, by + h + m); out = B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1
                    cost[(sd, dy)] += (400 if out else 0) / len(T) * 4 + 6 * ((L[:, 0] > B[0]) & (L[:, 0] < B[2]) & (L[:, 1] > B[1]) & (L[:, 1] < B[3])).sum() / len(T) + 60 * any(B[0] - 2 * m < e[0] < B[2] + 2 * m and B[1] - 2 * m < e[1] < B[3] + 2 * m for e in dots) / len(T)
            for (sd, dy) in cost:                                      # nor on a name that already has its place, the summit's above all
                bx = x_ + g if sd == 1 else x_ - g - w; by = y_ - h * .62 + dy * h; cost[(sd, dy)] += 400 * any(bx - m < q[2] and q[0] < bx + w + m and by - m < q[3] and q[1] < by + h + m for q in self.held)
            self._spots[k] = min(cost, key=cost.get)
        return self._spots[k]

    def _labels(self, d, c, a, upto, S, rgb, summit=None):
        r = self.plan["route"]; want = r.get("camps"); x0, y0, x1, y1 = [v * S for v in safe_box(self.W, self.H)]
        cand = []
        for cp in self.camps:
            if (cp["id"] == "summit") != (summit is not None) and (summit is not None or self.plan.get("summit_label")): continue
            if summit is not None: cp = dict(cp, name=summit)
            if summit is None and not (cp["id"] in want if want is not None else re.fullmatch(r"bc|abc|interim|c\d+|summit", cp["id"])): continue
            s = self._reached(cp, upto)
            if s is None:                                        # off the mapped line: only when asked for by name
                if want is None or upto < self.total: continue
                s = self.total + 1e-3
            if s > upto + 1e-6 and s <= self.total: continue
            if summit is None and r.get("climbing_order") and getattr(c, "t", 1e9) < self.camp_start().get(cp["id"], 0): continue
            x, y, ok = c.project(cp["p"] + [0, 0, .012])
            if ok[0] and x0 < x[0] * S < x1 and y0 < y[0] * S < y1 and c.visible(cp["p"], self.ter)[0] and (summit is not None or self._cloudy(x, y)[0] < .5): cand.append((s, cp, x[0] * S, y[0] * S))
        cand.sort(key=lambda q: q[0]); boxes = list(self.held); line = [[v * S for v in c.project(P[::4])[:2]] for P, _ in self.pieces]; fine = [[v * S for v in c.project(P)[:2]] for P, _ in self.pieces] if {"above", "above right", "inside"} & {str(q) for q in self.side.values()} else []
        if cand: az, el, _ = horizon(c, self.ter, 400); hx, hy = direction_to_pixel(c, az, el); q = np.argsort(hx); hx, hy = hx[q] * S, hy[q] * S
        f1, f2 = font(33 * self.u * S, 700, 100), font(30 * self.u * S, 500, 100); m = 10 * self.u * S

        for s, cp, x, y in cand[-max(1, min(MAX_LABELS["wide" if self.W > self.H else "tall"] + (r.get("one_more", 0) if self.W > self.H else 0), r.get("max_labels", 9)) - len(self.held) + self.extra):][::-1]:   # newest first: it wins the space
            alt = f"{cp['alt']:,.0f} m" if cp["alt"] and (cp["id"] == "summit" or s <= self.mapped + 1e-6) else ""     # beside a dashed line: name only
            if cp.get("say"): alt = cp["say"]                       # a described camp on our own dashed line: "about", and a hollow ring
            elif cp["estimated"]: alt = (alt + "  estimated").strip()
            w = max(d.textlength(cp["name"], font=f1), d.textlength(alt, font=f2)); h = (74 if alt else 46) * self.u * S; g = 46 * self.u * S     # one line when there is no height to show
            spot = self.side.get(cp["id"]); spot = spot if spot in ("above", "above right", "inside") else None; order = [0] if spot else [1, -1] if self.side.get(cp["id"], 1) == 1 else [-1, 1]
            # for a point where the line turns back on itself. "above": over the marker and to its left, just clear of the line; "above right": the same to its right; "inside": to the right, where the two arms have opened wide enough
            best = None                                          # fewest covered points of the line, then nearest, then same side as before
            for n1, sd in enumerate(order):
                for n2, dy in enumerate((0, -.9, .9, -1.8, 1.8, -2.7)):
                    bx = x + g if sd == 1 else x - g - w; by = y - h * .62 + dy * h
                    if spot in ("above", "above right"):
                        if n2: break
                        bx = max(x - w + .3 * g, x0 + m) if spot == "above" else x + .8 * g; near = [ly[(lx > bx - 2 * m) & (lx < bx + w + 2 * m) & (ly > y - 6 * h) & (ly < y + h)] for lx, ly in fine]; by = min([y - .8 * g] + [q.min() - 2 * m for q in near if len(q)]) - m - h
                    if spot == "inside":
                        if n2: break
                        bx = x + 3 * g; by = min(y - h * .5, y1 - h - m - 1)
                    B = (bx - m, by - m, bx + w + m, by + h + m)
                    if B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1: continue
                    if any(B[0] < o[2] and o[0] < B[2] and B[1] < o[3] and o[1] < B[3] for o in boxes): continue
                    hit = sum(int(((lx > B[0]) & (lx < B[2]) & (ly > B[1]) & (ly < B[3])).sum()) for lx, ly in line)
                    ys = np.interp(np.linspace(B[0], B[2], 9), hx, hy); rock = float(np.clip((B[3] - ys) / (B[3] - B[1]), 0, 1).mean())   # share of the box in front of mountains
                    kept = self._ahead(cp, w, h, x, y) if r.get("steady") and summit is None else getattr(self, "_kept", {}).get(cp["id"]); score = 3 * hit + 6 * n1 + 2 * n2 + 14 * rock + (0 if kept is None or kept == (sd, dy) else 16 if not r.get("steady") else 60)          # a name keeps its side unless it would cover the line
                    if best is None or score < best[0]: best = (score, sd, bx, by, B, dy)
            if best is None: continue
            _, sd, bx, by, B, dy = best; self._kept = getattr(self, "_kept", {}); self._kept[cp["id"]] = (sd, dy)
            self.side[cp["id"]] = spot or sd; boxes.append(B); self.held += [B] if summit is not None else []; self.drawn.append((cp["id"], tuple(v / S for v in B)))
            A = int(255 * a); d.rounded_rectangle(B, radius=8 * self.u * S, fill=(8, 10, 16, int(165 * a)))
            d.line([(x, y), ((x, by + h + m) if spot == "above" else (bx - m, by + h * .5)) if spot in ("above", "above right") else (bx - m if sd == 1 or spot else bx + w + m, by + h * .5)], fill=(255, 255, 255, int(190 * a)), width=max(1, int(2.2 * self.u * S)))
            q = 9 * self.u * S; ring = max(1, int(4 * self.u * S))
            if summit is not None and a > 0 and not cp["estimated"]: self._dot = (x, y, q, A, max(1, ring // 2))
            if cp["estimated"]: d.ellipse([x - q, y - q, x + q, y + q], outline=(255, 255, 255, A), width=ring)
            else: d.ellipse([x - q, y - q, x + q, y + q], fill=(255, 255, 255, A), outline=(12, 16, 26, A), width=max(1, ring // 2))
            d.text((bx, by + (h if not alt else h * .98) * (.72 if not alt else .40)), cp["name"], font=f1, fill=(255, 255, 255, A), anchor="ls")
            if alt: d.text((bx, by + h * .92), alt, font=f2, fill=(255, 222, 184, A), anchor="ls")

    def _title(self, im, c, k, a, i, S):
        """The name in the sky behind the mountain. The matte comes from --mattes (white = sky) when given, otherwise from the terrain."""
        W, H = im.size; st = TITLE[k.get("style") or LETTERING]; tr = k.get("tracking", st["tr"]); ax = {q: st[q] for q in ("wght", "wdth") if q in st}
        f = font(400, file=st["file"], **ax); L = ImageDraw.Draw(im); n = len(k["text"])
        size = 400 * k["width"] * W / (sum(L.textlength(q, font=f) for q in k["text"]) + tr * 400 * (n - 1)); f = font(size, file=st["file"], **ax)
        m = Image.new("L", (W, H), 0); y = k["foot"] * H; tracked(ImageDraw.Draw(m), (k.get("x", .5) * W, y), k["text"], f, tr, 255, "m"); m = np.asarray(m, np.float32) / 255
        rows = np.flatnonzero(m.max(1) > .5); v = np.clip((np.arange(H) - rows[0]) / max(1, rows[-1] - rows[0]), 0, 1)[:, None]
        if getattr(self, "mattes", None): sky = np.asarray(Image.open(self.mattes[i]).convert("L").resize((W, H), Image.BILINEAR), np.float32) / 255
        else: sky = np.asarray(Image.fromarray((sky_matte(c, self.ter, W // S, H // S) * 255).astype("uint8")).resize((W, H), Image.BILINEAR), np.float32) / 255
        clear = np.clip(a * 1.6 - .6 * v, 0, 1)                      # haze clears from the top down
        al = m * sky * clear * (1 - .45 * v ** 3); top, foot = (np.array(q, np.float32) for q in LIGHT[k.get("light", "sunset")])
        rgb = top + (foot - top) * (v ** 1.7)[..., None] * np.ones((H, W, 1), np.float32)
        sun = self.cam.get("sun")
        if sun:                                                   # slightly warmer and brighter toward the sun, slightly cooler away from it
            q = math.radians(sun[min(i, len(sun) - 1)]["azimuth"]); side = float(np.dot([math.sin(q), math.cos(q), 0], c.rt)); u = (np.linspace(-1, 1, W, dtype=np.float32) * side)[None, :, None]
            rgb = np.clip(rgb * (1 + u * np.array([.035, .005, -.05], np.float32)), 0, 255)
        hid = m * (1 - sky)
        self.title_hidden = float(hid.sum() / m.sum())
        im.alpha_composite(Image.fromarray(np.dstack([rgb, al * 255]).astype("uint8"), "RGBA"))

    def find_quiet(self, plates, which):
        """For captions with "y": "auto": the darkest, calmest strip in the lower part of the safe area, judged over the whole time the caption is up"""
        self.quiet = {}
        for k in self.plan.get("captions", []):
            if k.get("y") != "auto": continue
            js = [j for j, i in enumerate(which) if k["start"] <= i / self.fps <= k["end"]]
            if not js: continue
            x0, y0, x1, y1 = safe_box(self.W, self.H); w, h = 240, int(round(240 * self.H / self.W)); half = .17 if self.W > self.H else .30; best = None
            g = np.mean([np.asarray(Image.open(plates[j]).convert("L").resize((w, h), Image.BILINEAR), np.float32) for j in js[::max(1, len(js) // 5)]], axis=0) / 255; b = g[:, int(w * (.5 - half)):int(w * (.5 + half))]; t = max(2, int(.045 * min(self.W, self.H) / self.H * h))
            lo = .60 if self.W > self.H else .47
            for y in range(int(max(lo * h, y0 / self.H * h)) + t, int(y1 / self.H * h)):
                q = b[y - t:y + 1]; score = q.mean() + 1.2 * q.std() + .5 * np.percentile(q, 90)
                if best is None or score < best[0]: best = (score, y)
            if best: self.quiet[id(k)] = (best[1] - .15 * t) / h

    def _caption(self, im, k, a, S, measure=False):
        """kinds: height (number + unit), note (one honest line), faint (the key for hidden parts, shown only while there are any), credit (small, several lines)"""
        d = ImageDraw.Draw(im); x0, y0, x1, y1 = [v * S for v in safe_box(self.W, self.H)]; mid = self.W * S / 2; A = int(255 * a); u = self.u * S
        kind = k.get("kind", "note"); size = ({"height": 32, "note": 36, "faint": 28, "credit": 25} if self.H > self.W else {"height": 28, "note": 28, "faint": 22, "credit": 22})[kind]; size = k.get("size", size) * u; lines = k["text"].split("\n")
        y = k["y"] * self.H * S if isinstance(k.get("y"), (int, float)) else self.quiet[id(k)] * self.H * S if id(k) in getattr(self, "quiet", {}) else y1 - size * .4 - (len(lines) - 1) * size * 1.4
        f = font(size, 700 if kind == "height" else 500, 125 if kind == "height" else 100); tr = .10 if kind == "height" else .02
        while max(sum(d.textlength(c, font=f) for c in l) + tr * f.size * len(l) for l in lines) > x1 - x0: f = font(f.size - 1, 500, 100)
        w = max(sum(d.textlength(c, font=f) for c in l) + tr * f.size * (len(l) - 1) for l in lines); p = .55 * f.size
        if "x" in k: mid = min(max(k["x"] * self.W * S + (w / 2 if k.get("align") == "left" else 0), x0 + w / 2 + p), x1 - w / 2 - p)     # x: 0 left, 1 right
        self.boxes = getattr(self, "boxes", {}); self.boxes[kind] = tuple(v / S for v in (mid - w / 2 - p, y - f.size - p * .6, mid + w / 2 + p, y + (len(lines) - 1) * f.size * 1.4 + p))
        if measure: return self.boxes.pop(kind)
        ink = tuple(k["ink"]) if "ink" in k else (255, 250, 242) if kind == "height" else (255, 255, 255)
        if kind == "height" and k.get("shade") == "letters":        # on sky or cloud: only a close shadow in the shape of the letters, never a patch
            m = Image.new("L", im.size, 0); e = ImageDraw.Draw(m); tracked(e, (mid, y), lines[0], f, tr, int(190 * a), "m"); 
            for blur, up in ((.55, 2.0), (1 / 12, 1.0)): z = m.filter(ImageFilter.GaussianBlur(f.size * blur)).point(lambda v: min(int(170 * a) if up > 1 else 255, int(v * up))); im.alpha_composite(Image.merge("RGBA", [Image.new("L", im.size, q) for q in (10, 14, 26)] + [z]))          # wide and soft, then close: readable on sunlit cloud too
        elif kind == "height" and "ink" not in k:                  # a soft shade so white numbers read over snow
            m = Image.new("L", (im.width // 4, im.height // 4), 0); e = ImageDraw.Draw(m); e.rounded_rectangle([(mid - w / 2 - p) / 4, (y - f.size) / 4, (mid + w / 2 + p) / 4, (y + p * .5) / 4], radius=int(f.size / 8), fill=int(105 * a))
            m = m.filter(ImageFilter.GaussianBlur(f.size / 7)).resize(im.size, Image.BILINEAR); im.alpha_composite(Image.merge("RGBA", [Image.new("L", im.size, q) for q in (10, 14, 26)] + [m]))
        if kind != "height":
            d.rounded_rectangle([mid - w / 2 - p, y - f.size - p * .6, mid + w / 2 + p, y + (len(lines) - 1) * f.size * 1.4 + p], radius=8 * u, fill=(8, 10, 16, int((180 if kind == "credit" else 160) * a)))
        for l in lines: tracked(d, (mid, y), l, f, tr, ink + (A,), "m"); y += f.size * 1.4


def load_plates(spec, tmp):
    if os.path.splitext(spec)[1].lower() in (".mp4", ".mov", ".webm", ".mkv"):
        os.makedirs(tmp, exist_ok=True)
        for q in glob.glob(os.path.join(tmp, "p_*.png")): os.remove(q)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-i", spec, "-vsync", "0", os.path.join(tmp, "p_%05d.png")], check=True); spec = os.path.join(tmp, "p_*.png")
    p = sorted(glob.glob(spec))
    if not p: sys.exit(f"no plates found: {spec}")
    return p


def fit(im, W, H, name):
    """Resize a plate to the camera size. Refuses a different shape: that means the tool cropped or stretched the picture."""
    if im.size == (W, H): return im
    if abs(im.width / im.height - W / H) > .006 * W / H: sys.exit(f"{name} is {im.width}x{im.height}; the camera is {W}x{H}. The shape changed, so nothing would line up.")
    return im.resize((W, H), Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--camera", required=True); ap.add_argument("--plan", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--plates", help="clean Unreal frames or an AI-finished version: a 'folder/*.png' pattern or a video file")
    ap.add_argument("--plate-fps", type=float, help="if the plates run at another frame rate than the camera"); ap.add_argument("--plate-start", type=float, default=0, help="camera time in seconds of the first plate")
    ap.add_argument("--no-matte", action="store_true", help="draw a title without mattes although the plan has a plume: for tests only"); ap.add_argument("--clouds", help="'folder/*.png', white = cloud hides the ground, black = none: one per frame, or fewer, spread evenly from the first frame to the last. The line stops at cloud"); ap.add_argument("--mattes", help="'folder/*.png', white = sky, one per camera frame: exact edges for the title"); ap.add_argument("--mp4"); ap.add_argument("--frames", help="first:last"); ap.add_argument("--repaired-ground", action="store_true", help="the frames were rendered on the repaired ground (new films from January 2027, not K2's first one): lay the line on it")
    z = ap.parse_args(); Terrain.repaired = Terrain.repaired or z.repaired_ground; cam, plan = (json.load(open(p, encoding="utf-8")) for p in (z.camera, z.plan)); N = len(cam["frames"])
    os.makedirs(z.out, exist_ok=True); o = Overlay(cam, plan); fps = z.plate_fps or cam["fps"]
    if (plan.get("title") or {}).get("plume") and z.plates and not (z.mattes or z.no_matte): sys.exit("this film has a plume beside its title: give --mattes, so the letters go behind the snow (see README)")
    if z.mattes:
        o.mattes = sorted(glob.glob(z.mattes))
        if len(o.mattes) != N: sys.exit(f"{len(o.mattes)} mattes but {N} camera frames")
    if z.clouds:
        o.clouds = sorted(glob.glob(z.clouds))
        if not o.clouds: sys.exit(f"no cloud masks at {z.clouds}")
    plates = load_plates(z.plates, os.path.join(z.out, "plates")) if z.plates else None
    if z.mp4 and not plates: sys.exit("--mp4 needs --plates")
    which = [int(round((z.plate_start + j / fps) * cam["fps"])) for j in range(len(plates))] if plates else list(range(N))
    if plates and which[-1] > N: sys.exit(f"the plates run to camera frame {which[-1]} but the camera has {N}: check --plate-fps and --plate-start")
    if plates and fps == cam["fps"] and not z.plate_start and len(plates) != N: print(f"note: {len(plates)} plates for {N} camera frames; matched from the first frame")
    if plates: o.find_quiet(plates, which)
    a, b = map(int, z.frames.split(":")) if z.frames else (0, len(which))
    for j in range(a, min(b, len(which))):
        im = o.frame(min(which[j], N - 1))
        if plates: im = Image.alpha_composite(fit(Image.open(plates[j]).convert("RGBA"), o.W, o.H, plates[j]), im).convert("RGB")
        im.save(os.path.join(z.out, f"{j:05d}.png"))
    if z.mp4:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-start_number", str(a), "-i", os.path.join(z.out, "%05d.png"),
                        "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", z.mp4], check=True)


if __name__ == "__main__":
    main()
