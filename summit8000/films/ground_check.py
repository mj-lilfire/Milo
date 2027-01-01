"""Does a film's route line still lie on the ground after gaps were repaired (unreal/Tools/ground_repair/PEAK.npz)?

python ground_check.py nanga-parbat [more films from films.json]

Says how far the ground moved under the line, how many pixels that is in the film, and how many points of the line would change between
seen and hidden. Under about 3 pixels and 1 % nothing needs doing; above that the overlay must be drawn on the repaired ground.
"""
import json, os, sys
import numpy as np
import make_camera as m, overlay as o

class Repaired(o.Terrain):
    """our ground plus the repair, which fades out towards the edge of the finer area (fine_patch.py)"""
    def __init__(self, peak):
        super().__init__(peak); d = np.load(os.path.join(o.ROOT, "unreal", "Tools", "ground_repair", peak + ".npz")); g = np.zeros(4033 * 4033, "f4"); g[d["cell"]] = d["change_dm"] / 1e4; self.change = g.reshape(4033, 4033)
        self.half = json.load(open(os.path.join(o.ROOT, "terrain", "unreal", peak + "_unreal.json")))["extentKm"] / 2

    def added(self, x, y):
        x, y = np.asarray(x, float), np.asarray(y, float); c, r = (x + self.half) / (2 * self.half) * 4032, (self.half - y) / (2 * self.half) * 4032; ok = (c >= 0) & (r >= 0) & (c < 4032) & (r < 4032); c, r = np.where(ok, c, 0), np.where(ok, r, 0); j, i = c.astype(int), r.astype(int); b, a = c - j, r - i; h = self.change
        v = (h[i, j] * (1 - b) + h[i, j + 1] * b) * (1 - a) + (h[i + 1, j] * (1 - b) + h[i + 1, j + 1] * b) * a
        return np.where(ok, v, 0) * np.clip((4.89 - np.maximum(abs(x), abs(y))) / .25, 0, 1)

    def at(self, x, y): return super().at(x, y) + self.added(x, y)

def lines(route, ter, approx):
    pieces, start, _ = o.route(route, ter); return [P for P, _ in pieces + (o.approximate(route, ter, start)[0] if approx else [])]

def check(film):
    s = json.load(open(os.path.join(o.HERE, "shots", film + ".json"), encoding="utf-8")); old, new = o.Terrain(s["peak"]), Repaired(s["peak"]); out = {}
    for sh, W, H in (("16x9", 1920, 1080), ("9x16", 1080, 1920)):
        r = json.load(open(os.path.join(o.HERE, "shots", f"{film}-{sh}-plan.json"), encoding="utf-8"))["route"]; A, B = (lines(r["id"], t, r.get("approximate")) for t in (old, new)); c0, _ = m.build(s, sh); px = flip = n = 0
        for t in np.arange(r["start"], r["end"], 2):
            c = o.Camera(c0["frames"][int(t * 24)], c0["space"], W, H)
            for P, Q in zip(A, B):
                x, y, ok = c.project(P + [0, 0, .012]); u, v, _ = c.project(Q + [0, 0, .012]); on = ok & (x > 0) & (x < W) & (y > 0) & (y < H)
                if on.any(): px = max(px, float(np.hypot(x - u, y - v)[on].max())); flip += int(((c.visible(P, old) != c.visible(Q, new)) & on).sum()); n += int(on.sum())
        out[sh] = (round(px, 1), round(100 * flip / max(n, 1), 2))
    d = np.concatenate([new.added(P[:, 0], P[:, 1]) for P in A]) * 1000
    return dict(most_m=round(float(d[np.abs(d).argmax()]), 1), points_over_10_m=int((np.abs(d) > 10).sum()), points=len(d), pixels_and_percent_changed=out)

if __name__ == "__main__":
    for f in sys.argv[1:]: print(f, check(f))
