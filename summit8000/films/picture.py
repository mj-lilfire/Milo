"""Title, names, route and credits on ONE still picture, in the films' style.   python picture.py PEAK --camera CAMERA.json --picture IN.png --out OUT.png --matte SKY.png --clouds CLOUD.png

PEAK is a folder name in terrain (k2, everest, annapurna-i ...). CAMERA.json: a film camera with one frame; "level" says which scene it was rendered in, if not the peak's own.
SKY.png: white = sky, black = ground. CLOUD.png: white = cloud hides the ground, black = none. Both any size, same shape as the picture.
Everything is placed by itself: the title behind the summit, the height beside it, names clear of each other and of the route, captions and credits where nothing lies under them.
The route follows the films' rules: solid = mapped, dashed = our estimate, faint = behind the mountain; it stops at cloud. If this side of the mountain shows none of it, no line is drawn and the caption says so.
Without --picture it writes the overlay alone, on a clear ground. --json FILE writes what was drawn and where, for checking."""
import argparse, copy, json, math, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import overlay as o, films, title_check as tc

FILM = {"k2": "k2-clear", "everest": "everest-south-col", "lhotse": "lhotse", "makalu": "makalu", "nanga-parbat": "nanga-parbat", "annapurna-i": "annapurna", "cho-oyu": "cho-oyu", "manaslu": "manaslu", "dhaulagiri": "dhaulagiri", "gasherbrum-i": "gasherbrum-i", "broad-peak": "broad-peak", "gasherbrum-ii": "gasherbrum-ii", "shishapangma": "shishapangma", "kangchenjunga": "kangchenjunga"}
ROUTE = {"k2-abruzzi": "Abruzzi Spur", "everest-south-col": "South Col route", "everest-north-col": "North Col route", "lhotse-west-face": "West Face", "makalu-nw-ridge": "Makalu La and Northwest Ridge", "nanga-parbat-kinshofer": "Kinshofer route", "annapurna-north-face": "North Face", "cho-oyu-nw-ridge": "Northwest Ridge", "manaslu-ne-face": "Northeast Face", "dhaulagiri-ne-ridge": "Northeast Ridge", "gasherbrum-i-japanese-couloir": "Japanese Couloir", "broad-peak-west-face": "West Face", "gasherbrum-ii-sw-ridge": "Southwest Ridge", "shishapangma-north": "North side", "kangchenjunga-sw-face": "Southwest Face"}          # as in data/routes, shortened
OTHER_SIDE, MOST_BEHIND, CLOUD_GAP = "The usual route is on the other side.", "Most of the route is on the other side.", "No line where cloud covers it."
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
    plan_label = False
    def __init__(self, cam, peak, names=(), clouds=None, matte=None, photo=None, measured=None):
        self.years = cam.get("imagery_years")          # "2024 and 2025" where the snow comes from two satellite days
        self.measured = measured if measured is not None else cam.get("measured")
        q = self.q = films.FILMS[FILM[peak]]; self.peak = peak; R = dict(id=q["route"], start=0, draw_seconds=.2, end=2.4, camps=list(q["camps"]), hidden={"strength": .35}); [R.update({k: q[k]}) for k in ("heights", "on_line") if q.get(k)]
        if q["approx"]: R["approximate"] = True
        self.label_seen_only = True; self.lift = .004; super().__init__(cam, dict(peak=peak, route=R, captions=[dict(kind="faint", start=0, end=0, text=o.FAINT)])); self.names = list(names); self.report = {}; self.photo = None if photo is None else np.asarray(photo.convert("L").resize((self.W, self.H), Image.BILINEAR), float)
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
                for down in (.038, .025, .012, 0, -.015, -.03, -.045):
                    foot = sy + down; k = dict(text=name, x=x, foot=foot, width=wd); m = self._letters(k, W, H); yy, xx = np.nonzero(m)
                    if not len(yy) or yy.min() < y0 / 4 or foot > .8: continue
                    gone = small[yy, xx] < .5; hid = gone.mean(); other = 0.
                    if gone.any(): j = np.flatnonzero(gone)[::7]; other = hid * (1 - self._own(xx[j] * 4 + 2, yy[j] * 4 + 2).mean())
                    if hid > .35 or other > .005: continue
                    X0, X1, Y1 = 4 * xx.min(), 4 * xx.max(), 4 * yy.max(); tight = sum(X0 - 45 * self.u < a < X1 + 45 * self.u and b > sy * self.H - 5 * self.u and Y1 > b - 72 * self.u for a, b in self.tops[:-1])          # neighbours whose names would find no sky above them
                    cost = 2.4 * tight + 6 * (1 - scale) + 2.5 * abs(x - .5) + 8 * (.038 - down) + 1.5 * hid
                    if best is not None and cost >= best[0]: continue
                    if tc.misread(k, small < .5, W, H): continue          # an L without its foot reads as an I
                    best = (cost, k, hid, other, (4 * xx.min(), 4 * yy.min(), 4 * xx.max() + 4, 4 * yy.max() + 4))
        if best is None: return None
        _, k, hid, other, box = best; sun = self.cam.get("sun"); k.update(light="sunset" if sun and sun[0]["height"] < 14 else "day"); self.report["title"] = dict(misread=tc.misread(k, small < .5, W, H), width=round(k["width"], 3), x=round(k["x"], 3), foot=round(k["foot"], 3), hidden=round(100 * hid, 1), by_others=round(100 * other, 1)); return k, box

    def _letters(self, k, W, H):
        st = o.TITLE[o.LETTERING]; im = Image.new("L", (W, H)); d = ImageDraw.Draw(im); f = o.font(400, file=st["file"]); size = 400 * k["width"] * W / (sum(f.getlength(q) for q in k["text"]) + st["tr"] * 400 * (len(k["text"]) - 1)); o.tracked(d, (k["x"] * W, k["foot"] * H), k["text"], o.font(size, file=st["file"]), st["tr"], 255, "m"); return np.asarray(im) > 127

    def place_height(self, title, route=None):
        """height, and under it in small type the name of the route where one is drawn: beside the title, or above it; on sky, and not over another summit"""
        text = f"{self.q.get('height', self.height):,.0f} METRES"; t, B = title; x0, y0, x1, y1 = o.safe_box(self.W, self.H)
        for size in (28, 24, 21):
            f1, f2 = o.font(size * self.u * 2, 700, 125), o.font(size * .68 * self.u * 2, 600, 100); w1 = f1.getlength(text) + .10 * f1.size * (len(text) - 1); w2 = f2.getlength(route) + .04 * f2.size * (len(route) - 1) if route else 0; w, h = max(w1, w2) / 2, (size * (2.15 if route else 1) + 4) * self.u
            for where in ("right", "left", "above"):
                base = t["foot"] * self.H if where != "above" else B[1] - (24 + (size * 1.15 if route else 0)) * self.u; x = {"right": B[2] + .03 * self.W, "left": B[0] - .03 * self.W - w, "above": (B[0] + B[2] - w) / 2}[where]; b = (x - 8 * self.u, base - size * self.u, x + w + 8 * self.u, base - size * self.u + h + 4 * self.u)
                if b[0] < x0 or b[2] > x1 or b[1] < .02 * self.H or overlap(b, B) or any(b[0] - 45 * self.u < a < b[2] + 45 * self.u and b[1] < q and b[3] > q - 60 * self.u for a, q in self.tops[:-1]): continue
                if self.sky[int(b[1]):int(b[3]), int(b[0]):int(b[2])].mean() > .97: return dict(text=text, route=route, size=size, x=x, base=base, w=w, where=where), b
        return None

    def draw_height(self, im, k, S):
        e = self.u * S; f1, f2 = o.font(k["size"] * e, 700, 125), o.font(k["size"] * .68 * e, 600, 100); ax = {"right": (k["x"], "l"), "left": (k["x"] + k["w"], "r"), "above": (k["x"] + k["w"] / 2, "m")}[k["where"]]
        def put(d, ink):
            for text, f, tr, dy in ((k["text"], f1, .10, 0), (k["route"], f2, .04, 1.15 * k["size"])):
                if not text: continue
                w = f.getlength(text) + tr * f.size * (len(text) - 1); x = ax[0] * S - {"l": 0, "r": w, "m": w / 2}[ax[1]]; o.tracked(d, (x, k["base"] * S + dy * e), text, f, tr, ink, "l")
        m = Image.new("L", im.size); put(ImageDraw.Draw(m), 200); m = m.filter(ImageFilter.GaussianBlur(f1.size / 10)); im.alpha_composite(Image.merge("RGBA", [Image.new("L", im.size, q) for q in (10, 14, 26)] + [m])); put(ImageDraw.Draw(im), (255, 250, 242, 255))

    def draw_name(self, d, q, S):
        """a neighbour's name, small and quiet, clear above its summit or beside it, with a short line; only where the summit is really in view"""
        name, u, v = q[0], *[k * self.W / 3840 for k in q[1:3]]          # where the PC session found it in this very picture, in clear view
        if not (.02 * self.W < u < .98 * self.W and .03 * self.H < v < .95 * self.H): return "outside the picture"
        if self._cloudy(u, v)[0] > .5: return "in cloud"
        f, w, m, h = self._small(dict(name=name), S); bw = w + 2 * m; x0, _, x1, y1 = [k * S for k in o.safe_box(self.W, self.H)]; top = self._name_top() * S; u, v = u * S, v * S; e = self.u * S
        best = None; C = [((u - bw / 2, v - g * e - h, u + bw / 2, v - g * e), (u, v - g * e), g) for g in (24, 44, 70, 100, 140, 190)] + [((u - bw / 2, v + g * e, u + bw / 2, v + g * e + h), (u, v + g * e), g + 60) for g in (90, 130, 180, 240)]          # above; on its own face only well below the top
        for a in (28, 50, 80, 120, 170, 230, 300):                # beside, from well above to below the level of the summit: there the sky often begins under a title's foot
            for b in (-110, -80, -50, -25, 0, 25, 50, 80, 110): C += [((u + a * e, v + b * e - h / 2, u + a * e + bw, v + b * e + h / 2), (u + a * e, v + b * e), math.hypot(a, b) + 6), ((u - a * e - bw, v + b * e - h / 2, u - a * e, v + b * e + h / 2), (u - a * e, v + b * e), math.hypot(a, b) + 8)]
        for B, foot, far in C:
            for _ in (0,):
                if B[0] < x0 * .4 or B[2] > self.W * S - x0 * .4 or B[1] < top or any(overlap(B, k, 4 * e) for k in self.held) or self._on_line(B, S) or self._on_face(B, S): continue
                z = np.linspace(0, 1, 40)[1:-3]; lx, ly = foot[0] + (u - foot[0]) * z, foot[1] + (v - foot[1]) * z
                if any(((lx > k[0]) & (lx < k[2]) & (ly > k[1]) & (ly < k[3])).any() for k in self.held[self.nt:]): continue          # its line must not run through another box
                cross = max([((lx > k[0]) & (lx < k[2]) & (ly > k[1]) & (ly < k[3])).mean() for k in self.held[:self.nt]] + [0]); q_ = [int(np.clip(b / S, 0, m_ - 1)) for b, m_ in zip(B, (self.W, self.H, self.W, self.H))]; clear = float(self.sky[q_[1]:q_[3] + 1, q_[0]:q_[2] + 1].mean()); cost = far + 260 * cross + 260 * (1 - clear) + (220 if clear < .97 else 0)          # in clear sky if at all possible
                if best is None or cost < best[0]: best = (cost, B, foot)
        if best:
            _, B, foot = best; L = math.hypot(foot[0] - u, foot[1] - v); s = 7 * e / L; tip = (u + (foot[0] - u) * s, v + (foot[1] - v) * s); d.line([foot, tip], fill=(12, 16, 26, 130), width=max(1, int(4 * e))); d.line([foot, tip], fill=(255, 255, 255, 225), width=max(1, int(1.8 * e))); self.report.setdefault("name_lines", {})[name] = round(float(math.hypot(foot[0] - tip[0], foot[1] - tip[1]) / e))          # every name is tied to its own top
            self.held.append(B); self.extra += 1; self.drawn.append((name, tuple(k / S for k in B)))
            d.rounded_rectangle(B, radius=6 * e, fill=(8, 10, 16, 105)); d.text(((B[0] + B[2]) / 2, (B[1] + B[3]) / 2), name, font=f, fill=(255, 255, 255, 205), anchor="mm"); self.report.setdefault("summits", {})[name] = [round(float(u / S)), round(float(v / S))]; return "drawn"
        return "no room"

    def _approx_label(self, d, c, a, upto, S):
        """where only a short piece near the top is drawn, "Approximate, not mapped" stands in the sky with a line to it; otherwise as in the films"""
        if not self.most_behind: return super()._approx_label(d, c, a, upto, S)
        e = self.u * S; f = o.font(26 * e, 600, 100); text = "Approximate, not mapped"; w, h, m = d.textlength(text, font=f), 26 * 1.25 * e, 10 * e; x0, y0, x1, y1 = [v * S for v in o.safe_box(self.W, self.H)]; best = None; L = []
        for P, s in self.pieces[self.solid:]: x, y, ok = c.project(P + [0, 0, self.lift]); v = self._vis(c, P, s) & ok & (x > 0) & (x < self.W) & (y > 0) & (y < self.H) & self._clear(x, y); L += list(np.c_[x, y][v] * S)
        if not L: return
        for px, py in [L[int(t * (len(L) - 1))] for t in np.linspace(0, 1, 9)]:
            for dx in (*range(50, 620, 30), *range(-620, -49, 30)):
                for dy in range(-200, 260, 20):
                    ax, ay = px + dx * e, py + dy * e; B = (ax, ay - h / 2 - m, ax + w + 2 * m, ay + h / 2 + m) if dx > 0 else (ax - w - 2 * m, ay - h / 2 - m, ax, ay + h / 2 + m)
                    if B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1 or any(overlap(B, q, 6 * e) for q in self.held) or self._on_line(B, S): continue
                    q = [int(v / S) for v in B]; clear = float(self.sky[q[1]:q[3] + 1, q[0]:q[2] + 1].mean())
                    if clear < .99: continue
                    z = np.linspace(0, 1, 60)[1:-1]; lx, ly = ax + (px - ax) * z, ay + (py - ay) * z; cross = sum(((lx > k[0]) & (lx < k[2]) & (ly > k[1]) & (ly < k[3])).mean() for k in self.held[:self.nt]); own = sum(np.hypot(lx - u * S, ly - v * S).min() < 14 * e for u, v in self.tops); cost = math.hypot(dx, dy) + 400 * cross + 200 * own
                    if best is None or cost < best[0]: best = (cost, B, (ax, ay), (px, py))
        if best is None: return super()._approx_label(d, c, a, upto, S)
        _, B, foot, at = best; self.held.append(B); self.approx_label = tuple(v / S for v in B); self.drawn.append(("approximate", self.approx_label)); d.line([at, foot], fill=(12, 16, 26, 130), width=max(1, int(4.5 * e))); d.line([at, foot], fill=(255, 255, 255, 225), width=max(1, int(2.2 * e))); d.rounded_rectangle(B, radius=8 * e, fill=(8, 10, 16, 175)); d.text((B[0] + m, B[1] + m), text, font=f, fill=(255, 214, 150, 255), anchor="la")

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
                        if B[0] < x0 or B[2] > x1 or B[1] < y0 or B[3] > y1 or any(overlap(B, q, 4 * e) for q in self.held) or self._on_line(B, S) or self._on_face(B, S) or any(B[0] - 12 * e < q[0] < B[2] + 12 * e and B[1] - 12 * e < q[1] < B[3] + 12 * e for q in spots): continue
                        q = gap + 10 * n1 + 14 * n2
                        if best is None or q < best[0]: best = (q, sd, bx, by, B)
            if best is None: self.report.setdefault("camps_without_room", []).append(k["name"]); continue
            _, sd, bx, by, B = best; self.held.append(B); self.drawn.append((k["id"], tuple(v / S for v in B))); q, ring = 9 * e, max(1, int(4 * e)); d.rounded_rectangle(B, radius=8 * e, fill=(8, 10, 16, 165)); d.line([(x, y), (B[0] if sd == 1 else B[2], (B[1] + B[3]) / 2)], fill=(255, 255, 255, 190), width=max(1, int(2.2 * e)))
            if k["estimated"]: d.ellipse([x - q, y - q, x + q, y + q], outline=(255, 255, 255, 255), width=ring)
            else: d.ellipse([x - q, y - q, x + q, y + q], fill=(255, 255, 255, 255), outline=(12, 16, 26, 255), width=max(1, ring // 2))
            d.text((bx, by + (h if not alt else h * .98) * (.72 if not alt else .40)), k["name"], font=f1, fill=(255, 255, 255, 255), anchor="ls")
            if alt: d.text((bx, by + h * .92), alt, font=f2, fill=(255, 222, 184, 255), anchor="ls")

    def _on_face(self, B, S, own=True):
        """does a box lie on a named summit or on its upper face (a wedge that opens downward from it, 150 px deep at 1920 wide)?"""
        for n, (a, b) in enumerate(self.tops):
            if n == len(self.tops) - 1 and not own: continue
            u, v, e, deep = a * S, b * S, self.u * S, (110 if n == len(self.tops) - 1 else 150) * self.u * S; y0, y1 = max(B[1], v - 14 * e), min(B[3], v + deep)
            if y0 < y1 and B[0] < u + 14 * e + .9 * max(0, y1 - v) and B[2] > u - 14 * e - .9 * max(0, y1 - v): return True
        return False

    def _on_line(self, B, S, m=6): return any(((L[:, 0] * S > B[0] - m * S) & (L[:, 0] * S < B[2] + m * S) & (L[:, 1] * S > B[1] - m * S) & (L[:, 1] * S < B[3] + m * S)).any() for L in self.ink)

    def measure_route(self):
        """what of the route this picture shows, as length on screen: seen / behind the mountain / under cloud, and which kinds are seen"""
        r = dict(seen=0., behind=0., cloud=0., solid=0., dashed=0., solid_behind=0., dashed_behind=0.); self.ink = []
        for n, (P, s) in enumerate(self.pieces):
            x, y, ok = self.c.project(P + [0, 0, self.lift]); on = ok & (x > 0) & (x < self.W) & (y > 0) & (y < self.H); vis = self._vis(self.c, P, s); clear = self._clear(x, y); L = np.r_[0, np.hypot(np.diff(x), np.diff(y))] / self.u; a = L[on & vis & clear].sum(); r["seen"] += a; r["solid" if n < self.solid else "dashed"] += a; b = L[on & ~vis].sum(); r["behind"] += b; r["solid_behind" if n < self.solid else "dashed_behind"] += L[on & ~vis & clear].sum();          # what is drawn faintly: not where cloud covers it
            r["cloud"] += L[on & vis & ~clear].sum(); self.ink.append(np.c_[x, y][on & clear])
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
                if kind == "all" or (kind == "solid" and (r["solid"] > 8 or (r["behind"] > 25 and r["solid_behind"] > 150))) or (kind == "dash" and dash): out.append(s.replace(";; ", "; ") + ".")
            if self.most_behind: out = [k for k in out if not k.startswith(("Gap", "Lower", "Route below", "Upper", "Not for"))] + [MOST_BEHIND, "Not for navigation."]
            note = " ".join(out)
            if r["cloud"] > 25: note = note.replace("Not for navigation.", CLOUD_GAP + " Not for navigation.")
        named = bool(self.dot); src = films.osm("Summit position" if named and self.osm_summit else "")
        if solid: src = films.osm("Route") + (" Dashed line: our approximation." if dash else "")
        elif dash: p = q["from_map"] if "from_map" in q else "Summit position" if self.osm_summit and named else ""; src = "Dashed route: our approximation, not mapped." + " " + films.osm(p)
        years = self.years; terrain, shape = films.source(self.peak, years), q.get("summit_shape")
        if self.measured is not None and self.measured < .5: terrain, shape = "Terrain: Copernicus DEM 30 m; no 8 m data on the ground in view. " + films.imagery(self.peak, years), None if shape and "30 m" in shape else shape
        elif self.measured is not None and self.measured < 50: terrain += f" About {self.measured:.0f}% of the ground in view from 8 m data."
        return note, terrain + "\n" + (src + " " if src else "") + "3D visualisation.\n" + ("Fine rock and snow detail, smoothing of the snow surface, and cloud are illustrative." if q.get("smoothed") else films.HON) + (" " + shape if shape else "")

    def slim_text(self, im, rows, S):
        """caption, key and credits as one small text without a box, bottom left: rows of (text, strong). A soft shadow in the shape of the letters keeps it readable over snow and cloud"""
        e = self.u * S; size = 16; fonts = {k: o.font(size * e, 650 if k else 500, 100) for k in (True, False)}; x0, x1, y1 = .032 * self.W * S, .968 * self.W * S, .966 * self.H * S; best = None
        for most in (900, 680, 520, 400):
            L = []
            for text, strong in rows:
                row = ""
                for part in text.replace(". ", ".\n").split("\n"):       # sentence by sentence; words are parted only where one sentence is too long
                    if row and fonts[strong].getlength(row + " " + part) > most * e: L.append((row, strong)); row = ""
                    for w in part.split(" "):
                        if row and fonts[strong].getlength(row + " " + w) > most * e: L.append((row, strong)); row = w
                        else: row = (row + " " + w).strip()
                L.append((row, strong))
            w = max(fonts[k].getlength(t) for t, k in L); h = len(L) * size * 1.36 * e
            for X in [x0 + (x1 - w - x0) * q for q in np.linspace(0, 1, 13)]:
                for Y in np.arange(y1 - h, .5 * self.H * S, -12 * e):
                    B = (X - 6 * e, Y - 4 * e, X + w + 6 * e, Y + h + 4 * e)
                    if any(overlap(B, q, 8 * e) for q in self.held) or self._on_line(B, S, 8 * self.u) or self._on_face(B, S): continue
                    c = (y1 - h - Y) / (self.H * S) * 3 + .5 * (X - x0) / (self.W * S) + (900 - most) / 6000
                    if best is None or c < best[0]: best = (c, X, Y, B, L)
                    break
        if best is None: raise RuntimeError("no clear place for the credits")
        _, X, Y, B, L = best
        def put(d, ink):
            for n, (t, k) in enumerate(L): d.text((X, Y + (n * 1.36 + 1) * size * e), t, font=fonts[k], fill=ink, anchor="ls")
        q = [int(np.clip(v / S, 0, m_ - 1)) for v, m_ in zip(B, (self.W, self.H, self.W, self.H))]; dark = False
        if self.photo is not None: g = self.photo[q[1]:q[3], q[0]:q[2]] / 255; dark = bool(g.mean() > .68 and np.percentile(g, 4) > .56)          # evenly bright below: dark letters read better there than white ones with a shadow
        for blur, a, up in (((.5, 200, 1.6),) if dark else ((.9, 150, 2.2), (.22, 235, 1.5))): m = Image.new("L", im.size); put(ImageDraw.Draw(m), a); m = m.filter(ImageFilter.GaussianBlur(blur * size * e)).point(lambda v: min(255, int(v * up))); im.alpha_composite(Image.merge("RGBA", [Image.new("L", im.size, v) for v in ((244, 246, 250) if dark else (10, 14, 26))] + [m]))
        put(ImageDraw.Draw(im), (22, 30, 46, 255) if dark else (255, 255, 255, 245)); self.report["text_ink"] = "dark" if dark else "white"; self.held.append(B); self.report["text_box"] = [round(float(v / S)) for v in B]; self.report["text"] = [t for t, _ in L]

    def draw(self):
        S = 2; W, H = self.W, self.H; im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); self.drawn, self.held, self.extra = [], [], 0; c = self.c
        r = self.measure_route(); show = r["seen"] > 45 and r["seen"] > .12 * (r["seen"] + r["behind"] + r["cloud"]); self.report["line"] = show = bool(show)
        if not show: self.ink = []
        self.most_behind = show and r["behind"] > 3 * r["seen"]          # faint dashes across the face we look at would read as a route up this side: only what is in clear view is drawn, and the caption says so
        if self.most_behind: r.update(behind=0., solid_behind=0., dashed_behind=0.)
        self.report["hidden_part_left_out"] = bool(self.most_behind)
        (sx,), (sy,), _ = c.project(self.top + [0, 0, .012]); own = (self.q["label"], self.q["title"].title()); self.names = [q for q in self.names if q[0] not in own]; self.tops = [(q[1] * W / 3840, q[2] * W / 3840) for q in self.names] + [(sx, sy)]
        T = self.place_title(); hgt = self.place_height(T, ROUTE[self.q["route"]] if show else None) if T else None
        if T: self.held.append([v * S for v in T[1]]); self.extra += 1
        if hgt: self.held.append([v * S for v in hgt[1]]); self.extra += 1
        self.report["title_placed"], self.report["height_placed"] = bool(T), bool(hgt); self.dot = bool(self.peak != "broad-peak" and c.visible(self.top, self.ter)[0] and self._cloudy(sx, sy)[0] < .5 )
        if T: self._title(im, c, T[0], 1, I, S)
        if show and r["behind"] <= 25: self.plan["route"].pop("hidden")
        self.report["names"] = {}; self.nt = len(self.held)
        faces = []
        for n, (a, b) in enumerate(self.tops):
            for q in range(-14, 110 if n == len(self.tops) - 1 else 150, 15): wd = 16 + .9 * max(0, q + 16); faces.append([(a - wd * self.u) * S, (b + q * self.u) * S, (a + wd * self.u) * S, (b + (q + 16) * self.u) * S])
        self.held += faces          # "Approximate, not mapped" keeps off them too
        if show: self._route(d, c, 1, self.total, S)
        self.held = [q for q in self.held if not any(q is f for f in faces)]
        if self.dot: q = 9 * self.u * S; d.ellipse([sx * S - q, sy * S - q, sx * S + q, sy * S + q], fill=(255, 255, 255, 255), outline=(12, 16, 26, 255), width=max(1, int(2 * self.u * S)))
        for q in self.names: self.report["names"][q[0]] = self.draw_name(d, q, S)
        if hgt: self.draw_height(im, hgt[0], S); self.report["route_name"] = hgt[0]["route"]
        note, credit = self.words(r if show else None)
        key = show and self.plan["route"].get("hidden") and r["solid_behind"] + r["dashed_behind"] > 25; self.slim_text(im, [(note + (" " + o.FAINT + "." if key else ""), True)] + [(k, False) for k in credit.split("\n")], S)
        self.report.update(note=note, credit=credit, drawn={k: [round(float(v)) for v in b] for k, b in self.drawn}, summit=[round(float(sx)), round(float(sy))], summit_dot=bool(self.dot)); return im.resize((W, H), Image.LANCZOS)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument("peak", choices=sorted(FILM)); ap.add_argument("--camera", required=True); ap.add_argument("--out", required=True); [ap.add_argument("--" + k) for k in ("picture", "matte", "clouds", "json")]; ap.add_argument("--measured", type=float, help="percentage of the mountain's ground in view that comes from 8 m data; if not given it is read from the camera file, or from the caption file beside the picture (PICTURE.txt)"); ap.add_argument("--names", default=os.path.join(o.ROOT, "unreal", "Exports", "pictures", "names.json"), help="names of neighbours per peak: [name, x, y at 3840 x 2160, lat, lon], or null for x and y"); ap.add_argument("--without-masks", action="store_true", help="for tests: use our own ground model for the sky and take the picture as cloudless")
    z = ap.parse_args()
    if not z.without_masks and not (z.matte and z.clouds): sys.exit("give --matte and --clouds (or --without-masks for a test): without them letters and lines could run over ground or cloud")
    cam = load_camera(z.camera, z.peak); N = json.load(open(z.names, encoding="utf-8")).get(z.peak, []) if os.path.exists(z.names) else []; share = z.measured if z.measured is not None else cam.get("measured"); txt = os.path.splitext(z.picture)[0] + ".txt" if z.picture else ""
    if share is None and os.path.exists(txt): T = open(txt, encoding="utf-8").read(); q = re.search(r"about (\d+)% comes from 8 m", T); share = float(q.group(1)) if q else 0. if "None of the mountain's ground in view comes from 8 m" in T else None
    if share is None: sys.exit("how much of the ground in view is from 8 m data? Give --measured PERCENT, or put it in the camera file, or keep the caption file beside the picture")
    b = Image.open(z.picture).convert("RGBA") if z.picture else None; p = Picture(cam, z.peak, N, z.clouds, z.matte, b, share); im = p.draw()
    if b: assert b.size == im.size, (b.size, im.size, "picture and camera differ in size"); im = Image.alpha_composite(b, im).convert("RGB")
    im.save(z.out)
    if z.json: json.dump(p.report, open(z.json, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps(p.report)); sys.exit(0 if p.report["title_placed"] and p.report["height_placed"] else 3)

if __name__ == "__main__": main()
