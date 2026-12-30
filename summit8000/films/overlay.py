"""Draw route lines, camp labels, captions and credits over clean film frames.

    python overlay.py --camera cam.json --plan plan.json --out out/            transparent PNGs
    python overlay.py --camera cam.json --plan plan.json --plates 'plates/*.png' --out out/ --mp4 film.mp4

Needs Python 3, numpy and Pillow (ffmpeg only for --mp4). See README.md for both file formats.

Rules built in, so a film cannot break them by accident:
  * only a mapped OpenStreetMap line is drawn; it stops where the mapping stops, and known gaps stay open
  * camps whose position is missing, or disagrees with the ground, are never drawn
  * camps placed by calculation get a hollow marker and the word "estimated"
  * parts of a line hidden by the mountain are not drawn
  * at most three labels, never overlapping; text faces the viewer and stays inside the safe area
"""
import argparse, glob, json, math, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CAMPS = os.path.join(os.path.dirname(ROOT), "research_notes", "8000m peaks simulator research foundation", "camp-positions")
OK, DERIVED = "sourced", "derived"
KNOWN_GAPS = {"everest-north-col": [(372, 118)]}   # index of the point before the gap, metres; see camp-positions/everest-lhotse.md
MAX_LABELS = 3
R_KM = 6371.0


class Terrain:
    def __init__(self, peak):
        for d in ("terrain/hma/", "terrain/"):
            p = os.path.join(ROOT, d + peak)
            if os.path.exists(p + ".json") and os.path.exists(p + ".bin"):
                break
        else:
            sys.exit(f"no terrain for {peak}")
        m = self.meta = json.load(open(p + ".json", encoding="utf-8"))
        self.n, self.hw = m["cols"], m["x1Km"]
        self.h = np.fromfile(p + ".bin", "<u2", self.n * self.n).reshape(self.n, self.n) / m["elevScale"] / 1000.0
        self.lat0, self.lon0 = m["lat0"], m["lon0"]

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
        return np.where(inside, v, -9.0)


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
        if z > -5:
            camps.append(dict(id=w["id"], name=w["name"].split(" (")[0], alt=(w.get("listedAltM") or {}).get("typical"),
                              estimated=q["status"] == DERIVED, p=np.array([float(x), float(y), z])))
    return pieces, start, camps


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


def font(size, wght=600, wdth=100):
    p = os.environ.get("S8K_FONT") or os.path.join(HERE, "fonts", "Archivo.ttf")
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
        self.u = min(self.W, self.H) / 1080.0; self.side = {}; self.drawn = []

    def frame(self, i):
        t = i / self.fps; S = 2; W, H, u = self.W, self.H, self.u
        c = Camera(self.cam["frames"][i], self.cam.get("space", "local"), W, H)
        im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); self.drawn = []
        r = self.plan.get("route")
        if r:
            a = fade(t, r["start"], r["end"]); f = min(max((t - r["start"]) / r["draw_seconds"], 0), 1); f = f * f * (3 - 2 * f)
            if a > 0: self._route(d, c, a, f * self.total, S)
        for k in self.plan.get("captions", []):
            a = fade(t, k["start"], k["end"])
            if a > 0: self._caption(im, k, a, S)
        return im.resize((W, H), Image.LANCZOS)

    def _route(self, d, c, a, upto, S):
        rgb = tuple(self.plan["route"].get("colour", [255, 158, 44])); w = 7.5 * self.u * S; head = None
        for layer in (0, 1):                                     # dark edge first, colour on top
            for P, s in self.pieces:
                k = s <= upto + 1e-9
                if k.sum() < 2: continue
                Q = P[k]; x, y, front = c.project(Q + [0, 0, .012])
                vis = self._vis(c, P, s)[k] & front
                run = []
                for q in range(len(Q) + 1):
                    if q < len(Q) and vis[q]: run.append((x[q] * S, y[q] * S)); continue
                    if len(run) > 1:
                        d.line(run, fill=(12, 16, 26, int(150 * a)) if layer == 0 else rgb + (int(255 * a),), width=int(w * (1.75 if layer == 0 else 1)), joint="curve")
                    run = []
                if vis[-1]: head = (x[-1] * S, y[-1] * S)
        if head and upto < self.total - 1e-6:
            q = w * 1.0; d.ellipse([head[0] - q, head[1] - q, head[0] + q, head[1] + q], fill=(255, 244, 226, int(255 * a)))
        self._labels(d, c, a, upto, S, rgb)

    def _vis(self, c, P, s):
        key = (id(P), tuple(np.round(c.p, 6)))
        if getattr(self, "_vk", {}).get(key) is None:
            self._vk = {k: v for k, v in getattr(self, "_vk", {}).items() if k[1] == key[1]}; self._vk[key] = c.visible(P, self.ter)
        return self._vk[key]

    def _reached(self, camp, upto):
        """distance along the line at which the line passes this camp, or None if the line never comes within 400 m"""
        best = None
        for P, s in self.pieces:
            q = np.hypot(P[:, 0] - camp["p"][0], P[:, 1] - camp["p"][1]); j = int(q.argmin())
            if q[j] < .40 and (best is None or q[j] < best[0]): best = (q[j], s[j])
        return None if best is None else best[1]

    def _labels(self, d, c, a, upto, S, rgb):
        r = self.plan["route"]; want = r.get("camps"); x0, y0, x1, y1 = [v * S for v in safe_box(self.W, self.H)]
        cand = []
        for cp in self.camps:
            if not (cp["id"] in want if want is not None else re.fullmatch(r"bc|abc|interim|c\d+|summit", cp["id"])): continue
            s = self._reached(cp, upto)
            if s is None:                                        # off the mapped line: only when asked for by name
                if want is None or upto < self.total: continue
                s = self.total + 1e-3
            if s > upto + 1e-6 and s <= self.total: continue
            x, y, ok = c.project(cp["p"] + [0, 0, .012])
            if ok[0] and x0 < x[0] * S < x1 and y0 < y[0] * S < y1 and c.visible(cp["p"], self.ter)[0]: cand.append((s, cp, x[0] * S, y[0] * S))
        cand.sort(key=lambda q: q[0]); boxes = []; line = [[v * S for v in c.project(P[::4])[:2]] for P, _ in self.pieces]
        f1, f2 = font(33 * self.u * S, 700, 100), font(30 * self.u * S, 500, 100); m = 10 * self.u * S
        for s, cp, x, y in cand[-min(MAX_LABELS, r.get("max_labels", MAX_LABELS)):][::-1]:   # newest first: it wins the space
            alt = f"{cp['alt']:,.0f} m" if cp["alt"] else ""
            if cp["estimated"]: alt = (alt + "  estimated").strip()
            w = max(d.textlength(cp["name"], font=f1), d.textlength(alt, font=f2)); h = 74 * self.u * S; g = 46 * self.u * S
            order = [1, -1] if self.side.get(cp["id"], 1) == 1 else [-1, 1]
            best = None                                          # fewest covered points of the line, then nearest, then same side as before
            for n1, sd in enumerate(order):
                for n2, dy in enumerate((0, -.9, .9, -1.8, 1.8)):
                    bx = x + g if sd == 1 else x - g - w; by = y - h * .62 + dy * h
                    B = (bx - m, by - m, bx + w + m, by + h + m)
                    if B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1: continue
                    if any(B[0] < o[2] and o[0] < B[2] and B[1] < o[3] and o[1] < B[3] for o in boxes): continue
                    hit = sum(int(((lx > B[0]) & (lx < B[2]) & (ly > B[1]) & (ly < B[3])).sum()) for lx, ly in line)
                    score = hit + 6 * n1 + 2 * n2
                    if best is None or score < best[0]: best = (score, sd, bx, by, B)
            if best is None: continue
            _, sd, bx, by, B = best
            self.side[cp["id"]] = sd; boxes.append(B); self.drawn.append((cp["id"], tuple(v / S for v in B)))
            A = int(255 * a); d.rounded_rectangle(B, radius=8 * self.u * S, fill=(12, 16, 26, int(118 * a)))
            d.line([(x, y), (bx - m if sd == 1 else bx + w + m, by + h * .5)], fill=(255, 255, 255, int(190 * a)), width=max(1, int(2.2 * self.u * S)))
            q = 9 * self.u * S; ring = max(1, int(4 * self.u * S))
            if cp["estimated"]: d.ellipse([x - q, y - q, x + q, y + q], outline=(255, 255, 255, A), width=ring)
            else: d.ellipse([x - q, y - q, x + q, y + q], fill=(255, 255, 255, A), outline=(12, 16, 26, A), width=max(1, ring // 2))
            d.text((bx, by + h * .40), cp["name"], font=f1, fill=(255, 255, 255, A), anchor="ls")
            d.text((bx, by + h * .92), alt, font=f2, fill=(255, 222, 184, A), anchor="ls")

    def _caption(self, im, k, a, S):
        """kinds: height (number + unit), note (one honest line), credit (small, several lines)"""
        d = ImageDraw.Draw(im); x0, y0, x1, y1 = [v * S for v in safe_box(self.W, self.H)]; mid = self.W * S / 2; A = int(255 * a); u = self.u * S
        kind = k.get("kind", "note"); size = {"height": 46, "note": 28, "credit": 22}[kind] * u; lines = k["text"].split("\n")
        y = k["y"] * self.H * S if "y" in k else y1 - size * .4 - (len(lines) - 1) * size * 1.4
        f = font(size, 700 if kind == "height" else 500, 125 if kind == "height" else 100); tr = .10 if kind == "height" else .02
        while max(sum(d.textlength(c, font=f) for c in l) + tr * f.size * len(l) for l in lines) > x1 - x0: f = font(f.size - 1, 500, 100)
        w = max(sum(d.textlength(c, font=f) for c in l) + tr * f.size * (len(l) - 1) for l in lines); p = .55 * f.size
        if kind != "height":
            d.rounded_rectangle([mid - w / 2 - p, y - f.size - p * .6, mid + w / 2 + p, y + (len(lines) - 1) * f.size * 1.4 + p], radius=8 * u, fill=(12, 16, 26, int(130 * a)))
        for l in lines: tracked(d, (mid, y), l, f, tr, (255, 250, 242, A), "m"); y += f.size * 1.4


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--camera", required=True); ap.add_argument("--plan", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--plates"); ap.add_argument("--mp4"); ap.add_argument("--frames", help="first:last, for a quick look")
    z = ap.parse_args(); cam, plan = (json.load(open(p, encoding="utf-8")) for p in (z.camera, z.plan))
    o = Overlay(cam, plan); n = len(cam["frames"]); a, b = map(int, z.frames.split(":")) if z.frames else (0, n)
    plates = sorted(glob.glob(z.plates)) if z.plates else None
    if plates is not None and len(plates) != n: sys.exit(f"{len(plates)} plates but {n} camera frames: they must match one to one")
    if z.mp4 and not plates: sys.exit("--mp4 needs --plates")
    os.makedirs(z.out, exist_ok=True)
    for i in range(a, b):
        im = o.frame(i)
        if plates:
            p = Image.open(plates[i]).convert("RGBA")
            if p.size != im.size: sys.exit(f"plate {plates[i]} is {p.size}, camera file says {im.size}")
            im = Image.alpha_composite(p, im).convert("RGB")
        im.save(os.path.join(z.out, f"{i:05d}.png"))
    if z.mp4:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(cam["fps"]), "-start_number", str(a), "-i", os.path.join(z.out, "%05d.png"),
                        "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", z.mp4], check=True)


if __name__ == "__main__":
    main()
