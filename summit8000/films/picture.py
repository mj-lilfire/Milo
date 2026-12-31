"""Title, names, route and credits on ONE still picture, in the films' style.   python picture.py PEAK --camera CAMERA.json --picture IN.png --out OUT.png --matte SKY.png --clouds CLOUD.png

PEAK is a folder name in terrain (k2, everest, annapurna-i ...). CAMERA.json: a film camera with one frame; "level" says which scene it was rendered in, if not the peak's own.
SKY.png: white = sky, black = ground. CLOUD.png: white = cloud hides the ground, black = none. Both any size, same shape as the picture.
Everything is placed by itself: the title behind the summit, the height beside it, names clear of each other and of the route, captions and credits where nothing lies under them.
The route follows the films' rules: solid = mapped, dashed = our estimate, faint = behind the mountain; it stops at cloud. If this side of the mountain shows none of it, no line is drawn and the caption says so.
Without --picture it writes the overlay alone, on a clear ground. --json FILE writes what was drawn and where, for checking."""
import argparse, copy, json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
import overlay as o, films, title_check as tc

FILM = {"k2": "k2-clear", "everest": "everest-south-col", "lhotse": "lhotse", "makalu": "makalu", "nanga-parbat": "nanga-parbat", "annapurna-i": "annapurna", "cho-oyu": "cho-oyu", "manaslu": "manaslu", "dhaulagiri": "dhaulagiri", "gasherbrum-i": "gasherbrum-i", "broad-peak": "broad-peak", "gasherbrum-ii": "gasherbrum-ii", "shishapangma": "shishapangma", "kangchenjunga": "kangchenjunga"}
OTHER_SIDE, CLOUD_GAP = "The usual route is on the other side.", "No line where cloud covers it."
I = 29                                                            # the one moment looked at, in a "film" of 48 equal frames in which everything is already up

def load_camera(path, peak):
    """the camera as a short film of equal frames, on the peak's own map"""
    d = json.load(open(path, encoding="utf-8")); f = dict(d["frames"][0]); level = d.get("level", peak)
    if level != peak:                                             # rendered in another mountain's scene (Lhotse in Everest's): back onto this map
        a, b = o.Terrain(peak), o.Terrain(level); x, y = (float(v) for v in a.local(b.lat0, b.lon0)); f["pos"] = [f["pos"][0] + x * 1e5, f["pos"][1] - y * 1e5, f["pos"][2]]
    s = d.get("sun"); s = (s[0] if isinstance(s, list) and s else s) or f.get("sun")
    return dict(d, fps=24, frames=[f] * 48, **({"sun": [s] * 48} if s else {"sun": None}))

def overlap(a, b, m=0): return a[0] < b[2] + m and b[0] < a[2] + m and a[1] < b[3] + m and b[1] < a[3] + m

class Picture(o.Overlay):
    def __init__(self, cam, peak, names=(), clouds=None, matte=None):
        q = self.q = films.FILMS[FILM[peak]]; self.peak = peak; R = dict(id=q["route"], start=0, draw_seconds=.2, end=2.4, camps=list(q["camps"]), hidden={"strength": .35}); [R.update({k: q[k]}) for k in ("heights", "on_line") if q.get(k)]
        if q["approx"]: R["approximate"] = True
        self.label_seen_only = True; super().__init__(cam, dict(peak=peak, route=R, captions=[dict(kind="faint", start=0, end=0, text=o.FAINT)])); self.names = list(names); self.report = {}
        if clouds: self.clouds = [clouds]
        if peak == "broad-peak" and self.pieces[self.solid:]:      # on hold: two published summits. The line ends below them, and no point is marked as the summit
            self.pieces = self.pieces[:self.solid]; self.sure = []; self.total = self.pieces[-1][1][-1]; self.plan["route"].pop("approximate", None)          # and with it goes the dashed part, which leads to a fore-summit
        self.c = o.Camera(cam["frames"][0], cam.get("space", "local"), self.W, self.H); self.c.t = I / 24; self._cl = self._cloud_mask(I)
        self.wide = tc.Wide(peak); self.az, self.far = tc.first(self.c, self.wide, 1200)
        P = json.load(open(os.path.join(o.ROOT, "data", "peaks.json"), encoding="utf-8")); P = P if isinstance(P, list) else P["peaks"]; self.height = next(p for p in P if p["id"] == peak)["elevationM"]; self.osm_summit = next(p for p in P if p["id"] == peak)["summit"]["kind"] == "osm-node"
        self.top = next(k["p"] for k in self.camps if k["id"] == "summit") if any(k["id"] == "summit" for k in self.camps) else self.pieces[-1][0][-1]
        if peak == "broad-peak": x, y = self.top[:2]; g = np.linspace(-1.2, 1.2, 241); X, Y = np.meshgrid(x + g, y + g); Z = self.ter.at(X, Y); j = int(Z.argmax()); self.top = np.array([X.flat[j], Y.flat[j], Z.flat[j]])      # for placing the title only
        self.sky = np.asarray(Image.open(matte).convert("L").resize((self.W, self.H), Image.BILINEAR), np.float32) / 255 if matte else self._model_sky()
        self.mattes = [matte] * 48 if matte else None

    def _angles(self, x, y):
        v = self.c.fw + ((np.asarray(x, float) - self.W / 2) / self.c.f)[..., None] * self.c.rt + ((self.H / 2 - np.asarray(y, float)) / self.c.f)[..., None] * self.c.up
        a = (np.arctan2(v[..., 1], v[..., 0]) - self.az[0] + math.pi) % (2 * math.pi) - math.pi; return np.clip(np.round(a / (self.az[1] - self.az[0])).astype(int), 0, len(self.az) - 1), np.arctan2(v[..., 2], np.hypot(v[..., 0], v[..., 1]))

    def _model_sky(self):
        k = 4; x, y = np.meshgrid(np.arange(0, self.W, k) + k / 2, np.arange(0, self.H, k) + k / 2); i, e = self._angles(x, y); return np.asarray(Image.fromarray(((self.far[i, -1] < e) * 255).astype("uint8")).resize((self.W, self.H), Image.BILINEAR), np.float32) / 255

    def _own(self, x, y):
        """does the ground seen at these points belong to this mountain (within 5 km of its summit)?"""
        i, e = self._angles(x, y); k = np.array([np.searchsorted(self.far[a], b) for a, b in zip(i, e)]); d = tc.D[np.minimum(k, len(tc.D) - 1)]; return np.hypot(self.c.p[0] + np.cos(self.az[i]) * d - self.top[0], self.c.p[1] + np.sin(self.az[i]) * d - self.top[1]) < 5

    def place_title(self):
        """as large as the films' title, its foot just behind the summit, the summit in a gap between two letters: at most 35% hidden, and nothing by other mountains"""
        name = self.q["title"]; n = len(name); full = {2: .19}.get(n, min(.60, .068 * n)); (sx,), (sy,), _ = self.c.project(self.top); sx, sy = sx / self.W, sy / self.H; best = None; x0, y0, x1, y1 = o.safe_box(self.W, self.H)
        st = o.TITLE[o.LETTERING]; f = o.font(400, file=st["file"]); w = [f.getlength(k) for k in name]; tr = st["tr"] * 400; tot = sum(w) + tr * (n - 1); at, gaps = 0, []
        for k in w[:-1]: at += k; gaps.append((at + tr / 2) / tot - .5); at += tr
        W, H = self.W // 4, self.H // 4; small = np.asarray(Image.fromarray((self.sky * 255).astype("uint8")).resize((W, H), Image.BOX), float) / 255
        for scale in (1, .9, .8, .7, .6, .5):
            wd = full * scale
            for g in gaps:
                x = sx - g * wd
                if x - wd / 2 < x0 / self.W or x + wd / 2 > x1 / self.W: continue
                for down in (.038, .025, .012, 0, -.015, -.03):
                    foot = sy + down; k = dict(text=name, x=x, foot=foot, width=wd); m = self._letters(k, W, H); yy, xx = np.nonzero(m)
                    if not len(yy) or yy.min() < y0 / 4 or foot > .8: continue
                    gone = small[yy, xx] < .5; hid = gone.mean(); other = 0.
                    if gone.any(): j = np.flatnonzero(gone)[::7]; other = hid * (1 - self._own(xx[j] * 4 + 2, yy[j] * 4 + 2).mean())
                    if hid > .35 or other > .005: continue
                    cost = 6 * (1 - scale) + 2.5 * abs(x - .5) + 8 * (.038 - down) + 1.5 * hid
                    if best is None or cost < best[0]: best = (cost, k, hid, other, (4 * xx.min(), 4 * yy.min(), 4 * xx.max() + 4, 4 * yy.max() + 4))
        if best is None: return None
        _, k, hid, other, box = best; sun = self.cam.get("sun"); k.update(light="sunset" if sun and sun[0]["height"] < 14 else "day"); self.report["title"] = dict(width=round(k["width"], 3), x=round(k["x"], 3), foot=round(k["foot"], 3), hidden=round(100 * hid, 1), by_others=round(100 * other, 1)); return k, box

    def _letters(self, k, W, H):
        st = o.TITLE[o.LETTERING]; im = Image.new("L", (W, H)); d = ImageDraw.Draw(im); f = o.font(400, file=st["file"]); size = 400 * k["width"] * W / (sum(f.getlength(q) for q in k["text"]) + st["tr"] * 400 * (len(k["text"]) - 1)); o.tracked(d, (k["x"] * W, k["foot"] * H), k["text"], o.font(size, file=st["file"]), st["tr"], 255, "m"); return np.asarray(im) > 127

    def place_height(self, title):
        text = f"{self.q.get('height', self.height):,.0f} METRES"; t, B = title; x0, y0, x1, y1 = o.safe_box(self.W, self.H); im = Image.new("L", (1, 1))
        for size in (28, 24, 21):
            for where in ("right", "left", "above"):
                k = dict(kind="height", text=text, size=size, shade="letters", start=0, end=2.4, y=t["foot"] if where != "above" else (B[1] - 24 * self.u) / self.H); w = self._caption(im, dict(k, y=.5), 1, 1, measure=True); w = w[2] - w[0]
                k["x"] = {"right": (B[2] + .03 * self.W + w / 2), "left": (B[0] - .03 * self.W - w / 2), "above": (B[0] + B[2]) / 2}[where] / self.W; b = self._caption(im, k, 1, 1, measure=True)
                if where == "right" and B[2] + .02 * self.W + w > x1 or where == "left" and B[0] - .02 * self.W - w < x0 or b[1] < .02 * self.H or overlap(b, B): continue
                if self.sky[int(b[1]):int(b[3]), int(b[0]):int(b[2])].mean() > .97: return k, b
        return None

    def draw_name(self, d, q, S):
        """a neighbour's name, small and quiet, clear above its summit or beside it, with a short line; only where the summit is really in view"""
        name, u, v = q[0], *[k * self.W / 3840 for k in q[1:3]]          # where the PC session found it in this very picture, in clear view
        if not (.02 * self.W < u < .98 * self.W and .03 * self.H < v < .95 * self.H): return "outside the picture"
        if self._cloudy(u, v)[0] > .5: return "in cloud"
        f, w, m, h = self._small(dict(name=name), S); bw = w + 2 * m; x0, _, x1, y1 = [k * S for k in o.safe_box(self.W, self.H)]; top = self._name_top() * S; u, v = u * S, v * S; e = self.u * S
        best = None
        for gap in (24, 44, 70, 100, 140, 190):
            for n1, (B, foot) in enumerate((((u - bw / 2, v - gap * e - h, u + bw / 2, v - gap * e), (u, v - gap * e)), ((u + gap * e, v - gap * e - h, u + gap * e + bw, v - gap * e), (u + gap * e, v - gap * e - h / 2)), ((u - gap * e - bw, v - gap * e - h, u - gap * e, v - gap * e), (u - gap * e, v - gap * e - h / 2)), ((u - bw / 2, v + (gap + 16) * e, u + bw / 2, v + (gap + 16) * e + h), (u, v + (gap + 16) * e)))):          # above, above to a side, and only then on its own face well below the top
                if B[0] < x0 * .4 or B[2] > self.W * S - x0 * .4 or B[1] < top or any(overlap(B, k, 4 * e) for k in self.held) or self._on_line(B, S) or any(math.hypot(max(B[0] - a * S, 0, a * S - B[2]), max(B[1] - b * S, 0, b * S - B[3])) < 14 * e for a, b in self.tops): continue
                z = np.linspace(0, 1, 40)[1:-3]; lx, ly = foot[0] + (u - foot[0]) * z, foot[1] + (v - foot[1]) * z
                if any(((lx > k[0]) & (lx < k[2]) & (ly > k[1]) & (ly < k[3])).any() for k in self.held[self.nt:]): continue          # its line must not run through another box
                cross = any(((lx > k[0]) & (lx < k[2]) & (ly > k[1]) & (ly < k[3])).mean() for k in self.held[:self.nt]); cost = gap + (0, 12, 12, 70)[n1] + (160 if cross else 0)
                if best is None or cost < best[0]: best = (cost, B, foot)
        if best:
            _, B, foot = best; L = math.hypot(foot[0] - u, foot[1] - v); s = 7 * e / L; d.line([foot, (u + (foot[0] - u) * s, v + (foot[1] - v) * s)], fill=(255, 255, 255, 150), width=max(1, int(1.6 * e))); self.held.append(B); self.extra += 1; self.drawn.append((name, tuple(k / S for k in B)))
            d.rounded_rectangle(B, radius=6 * e, fill=(8, 10, 16, 105)); d.text(((B[0] + B[2]) / 2, (B[1] + B[3]) / 2), name, font=f, fill=(255, 255, 255, 205), anchor="mm"); self.report.setdefault("summits", {})[name] = [round(float(u / S)), round(float(v / S))]; return "drawn"
        return "no room"

    def _labels(self, d, c, a, upto, S, rgb, summit=None):
        """camps and passes in clear view, in the films' look; each name in the nearest place that is clear of the route, of other texts and of every marker"""
        x0, y0, x1, y1 = [v * S for v in o.safe_box(self.W, self.H)]; e = self.u * S; f1, f2 = o.font(33 * e, 700, 100), o.font(30 * e, 500, 100); m = 10 * e; C = []
        for k in self.camps:
            s = self._reached(k, self.total)
            if k["id"] not in self.q["camps"] or s is None: continue
            (x,), (y,), (ok,) = c.project(k["p"] + [0, 0, .012])
            if ok and .02 * self.W < x < .98 * self.W and .03 * self.H < y < .97 * self.H and c.visible(k["p"], self.ter)[0] and self._cloudy(x, y)[0] < .5: C.append((s, k, x * S, y * S))
        spots = [(q[2], q[3]) for q in C] + [(a * S, b * S) for a, b in self.tops]
        for s, k, x, y in sorted(C, key=lambda q: -q[0])[:5]:
            alt = f"{k['alt']:,.0f} m" if k["alt"] and s <= self.mapped + 1e-6 else ""; alt = k["say"] if k.get("say") else (alt + "  estimated").strip() if k["estimated"] else alt; w = max(d.textlength(k["name"], font=f1), d.textlength(alt, font=f2)); h = (74 if alt else 46) * e; best = None
            for gap in (46, 80, 120, 170, 230):
                for n1, sd in enumerate((1, -1)):
                    for n2, dy in enumerate((0, -.6, .6, -1.2, 1.2, -1.8, -2.6)):
                        bx = x + gap * e if sd == 1 else x - gap * e - w; by = y - h * .5 + dy * h; B = (bx - m, by - m, bx + w + m, by + h + m)
                        if B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1 or any(overlap(B, q, 4 * e) for q in self.held) or self._on_line(B, S) or any(B[0] - 12 * e < q[0] < B[2] + 12 * e and B[1] - 12 * e < q[1] < B[3] + 12 * e for q in spots): continue
                        q = gap + 10 * n1 + 14 * n2
                        if best is None or q < best[0]: best = (q, sd, bx, by, B)
            if best is None: self.report.setdefault("camps_without_room", []).append(k["name"]); continue
            _, sd, bx, by, B = best; self.held.append(B); self.drawn.append((k["id"], tuple(v / S for v in B))); q, ring = 9 * e, max(1, int(4 * e)); d.rounded_rectangle(B, radius=8 * e, fill=(8, 10, 16, 165)); d.line([(x, y), (B[0] if sd == 1 else B[2], (B[1] + B[3]) / 2)], fill=(255, 255, 255, 190), width=max(1, int(2.2 * e)))
            if k["estimated"]: d.ellipse([x - q, y - q, x + q, y + q], outline=(255, 255, 255, 255), width=ring)
            else: d.ellipse([x - q, y - q, x + q, y + q], fill=(255, 255, 255, 255), outline=(12, 16, 26, 255), width=max(1, ring // 2))
            d.text((bx, by + (h if not alt else h * .98) * (.72 if not alt else .40)), k["name"], font=f1, fill=(255, 255, 255, 255), anchor="ls")
            if alt: d.text((bx, by + h * .92), alt, font=f2, fill=(255, 222, 184, 255), anchor="ls")

    def _on_line(self, B, S, m=6): return any(((L[:, 0] * S > B[0] - m * S) & (L[:, 0] * S < B[2] + m * S) & (L[:, 1] * S > B[1] - m * S) & (L[:, 1] * S < B[3] + m * S)).any() for L in self.ink)

    def measure_route(self):
        """what of the route this picture shows, as length on screen: seen / behind the mountain / under cloud, and which kinds are seen"""
        r = dict(seen=0., behind=0., cloud=0., solid=0., dashed=0., solid_behind=0., dashed_behind=0.); self.ink = []
        for n, (P, s) in enumerate(self.pieces):
            x, y, ok = self.c.project(P + [0, 0, .012]); on = ok & (x > 0) & (x < self.W) & (y > 0) & (y < self.H); vis = self._vis(self.c, P, s); clear = self._clear(x, y); L = np.r_[0, np.hypot(np.diff(x), np.diff(y))] / self.u; a = L[on & vis & clear].sum(); r["seen"] += a; r["solid" if n < self.solid else "dashed"] += a; b = L[on & ~vis].sum(); r["behind"] += b; r["solid_behind" if n < self.solid else "dashed_behind"] += b; r["cloud"] += L[on & vis & ~clear].sum(); self.ink.append(np.c_[x, y][on & clear])
        self.report["route_px"] = {k: round(float(v)) for k, v in r.items()}; return r

    def words(self, r):
        """caption and credits that are true for exactly what is drawn here"""
        q = self.q; line = r is not None; solid, dash = (line and (r[k] > 8 or (r["behind"] > 25 and r[k + "_behind"] > 8)) for k in ("solid", "dashed")); T = (q.get("note_next_redraw") or q["note"])[0].replace("\n", " ")
        if not line: note = OTHER_SIDE
        elif self.peak == "broad-peak": note = "Solid: from OpenStreetMap, coarse." + (" Dashed: approximate, not mapped." if dash else "") + " Line ends below the summits: sources disagree which is highest. Not for navigation."
        else:
            out, kind = [], None
            for s in [k.strip(" .;") for k in T.replace("; ", ";; ").split(". ")]:
                kind = "solid" if s.startswith("Solid") else "dash" if s.startswith("Dashed") else "all" if s.startswith("Not for") else kind
                if kind == "all" or (kind == "solid" and solid) or (kind == "dash" and dash): out.append(s.replace(";; ", "; ") + ".")
            note = " ".join(out)
            if r["cloud"] > 25: note = note.replace("Not for navigation.", CLOUD_GAP + " Not for navigation.")
        if len(note) > 104:                                       # in two lines, broken after a sentence where that leaves both short enough
            cut = [k + 1 for k in range(len(note)) if note[k:k + 2] in (". ", "; ")]; good = [k for k in cut if k <= 104 and len(note) - k <= 105]; mid = len(note) / 2; k = min(good or [q for q in range(len(note)) if note[q] == " "], key=lambda q: abs(q - mid)); note = note[:k].rstrip() + "\n" + note[k:].lstrip()
        named = bool(self.dot); src = "Summit position: © OpenStreetMap contributors." if named and self.osm_summit else ""
        if solid: src = "Route: © OpenStreetMap contributors." + (" Dashed line: our approximation." if dash else "")
        elif dash: p = q["from_map"] if "from_map" in q else "Summit position" if self.osm_summit and named else ""; src = "Dashed route: our approximation, not mapped." + (f" {p}: © OpenStreetMap contributors." if p else "")
        return note, films.SRC + "\n" + (src + " " if src else "") + "3D visualisation.\n" + ("Fine rock and snow detail, smoothing of the snow surface, and cloud are illustrative." if q.get("smoothed") else films.HON) + (" " + q["summit_shape"] if q.get("summit_shape") else "")

    def place_text(self, im, k, S):
        """the lowest clear place, nearest a lower corner or the middle; in shorter lines where a route up the middle leaves no wide space"""
        x0, y0, x1, y1 = o.safe_box(self.W, self.H); probe = Image.new("L", (1, 1)); best = None; T = [k["text"]]
        if k["kind"] == "credit":
            for most in (62, 48):
                L = []
                for p in k["text"].split("\n"):
                    row = ""
                    for w in p.split(" "):
                        if row and len(row) + 1 + len(w) > most: L.append(row); row = w
                        else: row = (row + " " + w).strip()
                    L.append(row)
                T.append("\n".join(L))
        for n, text in enumerate(T):
            b = self._caption(probe, dict(k, text=text, x=.5, y=.5), 1, 1, measure=True); w, h, up = b[2] - b[0], b[3] - b[1], .5 * self.H - b[1]
            for Y in np.linspace(y1 - h, y0, 46):
                for X in np.linspace(x0, x1 - w, 25):
                    B = (X, Y, X + w, Y + h)
                    if any(overlap(B, [v / S for v in q], 10 * self.u) for q in self.held) or self._on_line([v * S for v in B], S, 10 * self.u) or any(X - 14 * self.u < a < X + w + 14 * self.u and Y - 14 * self.u < q < Y + h + 14 * self.u for a, q in self.tops): continue
                    c = (y1 - h - Y) / self.H + .10 * min(abs(X - x0), abs(X - (x1 - w)), abs(X + w / 2 - self.W / 2) + .3 * self.W) / self.W + .07 * n
                    if best is None or c < best[0]: best = (c, X, Y, B, text, w, up)
        if best is None: raise RuntimeError("no clear place for: " + k["text"])
        _, X, Y, B, text, w, up = best; k = dict(k, text=text, x=(X + w / 2) / self.W, y=(Y + up) / self.H); self._caption(im, k, 1, S); self.held.append([v * S for v in B]); self.report.setdefault("texts", {})[k["kind"]] = [round(float(v)) for v in B]

    def draw(self):
        S = 2; W, H = self.W, self.H; im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); self.drawn, self.held, self.extra = [], [], 0; c = self.c
        r = self.measure_route(); show = r["seen"] > 45 and r["seen"] > .12 * (r["seen"] + r["behind"] + r["cloud"]); self.report["line"] = show = bool(show)
        if not show: self.ink = []
        T = self.place_title(); hgt = self.place_height(T) if T else None
        if T: self.held.append([v * S for v in T[1]]); self.extra += 1
        if hgt: self.held.append([v * S for v in hgt[1]]); self.extra += 1
        self.report["title_placed"], self.report["height_placed"] = bool(T), bool(hgt); (sx,), (sy,), _ = c.project(self.top + [0, 0, .012]); self.dot = bool(self.peak != "broad-peak" and c.visible(self.top, self.ter)[0] and self._cloudy(sx, sy)[0] < .5 )
        if T: self._title(im, c, T[0], 1, I, S)
        if show and r["behind"] <= 25: self.plan["route"].pop("hidden")
        self.report["names"] = {}; self.nt = len(self.held); own = (self.q["label"], self.q["title"].title()); self.names = [q for q in self.names if q[0] not in own]; self.tops = [(q[1] * W / 3840, q[2] * W / 3840) for q in self.names] + [(sx, sy)]
        if show: self._route(d, c, 1, self.total, S)
        if self.dot: q = 9 * self.u * S; d.ellipse([sx * S - q, sy * S - q, sx * S + q, sy * S + q], fill=(255, 255, 255, 255), outline=(12, 16, 26, 255), width=max(1, int(2 * self.u * S)))
        for q in self.names: self.report["names"][q[0]] = self.draw_name(d, q, S)
        if hgt: self._caption(im, hgt[0], 1, S)
        note, credit = self.words(r if show else None)
        self.place_text(im, dict(kind="credit", text=credit), S); self.place_text(im, dict(kind="note", text=note, size=22), S)
        if show and self.plan["route"].get("hidden") and r["behind"] > 25: self.place_text(im, dict(kind="faint", text=o.FAINT), S)
        self.report.update(note=note, credit=credit, drawn={k: [round(float(v)) for v in b] for k, b in self.drawn}, summit=[round(float(sx)), round(float(sy))], summit_dot=bool(self.dot)); return im.resize((W, H), Image.LANCZOS)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument("peak", choices=sorted(FILM)); ap.add_argument("--camera", required=True); ap.add_argument("--out", required=True); [ap.add_argument("--" + k) for k in ("picture", "matte", "clouds", "json")]; ap.add_argument("--names", default=os.path.join(o.ROOT, "unreal", "Exports", "pictures", "names.json"), help="names of neighbours per peak: [name, x, y at 3840 x 2160, lat, lon], or null for x and y"); ap.add_argument("--without-masks", action="store_true", help="for tests: use our own ground model for the sky and take the picture as cloudless")
    z = ap.parse_args()
    if not z.without_masks and not (z.matte and z.clouds): sys.exit("give --matte and --clouds (or --without-masks for a test): without them letters and lines could run over ground or cloud")
    cam = load_camera(z.camera, z.peak); N = json.load(open(z.names, encoding="utf-8")).get(z.peak, []) if os.path.exists(z.names) else []; p = Picture(cam, z.peak, N, z.clouds, z.matte); im = p.draw()
    if z.picture: b = Image.open(z.picture).convert("RGBA"); assert b.size == im.size, (b.size, im.size, "picture and camera differ in size"); im = Image.alpha_composite(b, im).convert("RGB")
    im.save(z.out)
    if z.json: json.dump(p.report, open(z.json, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps(p.report)); sys.exit(0 if p.report["title_placed"] and p.report["height_placed"] else 3)

if __name__ == "__main__": main()
