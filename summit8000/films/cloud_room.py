"""Is the cloud really in the picture, and off the route?   python cloud_room.py FILM ... [--tune]

A layer is a wedge of the sky about the summit: compass bearings from/to, inner and outer distance (km), base and top (m, the highest billow). A ray meets it if it
passes through the wedge before it meets the ground. Checked at the start, middle and end stills of both shapes. --tune FOLDER picks the
tops for the two usual layers, "behind" (a bank beyond the mountain) and "front" (mist on the near ridges), and writes them to FOLDER to copy into films.json."""
import json, os, sys
import numpy as np
import overlay as o, make_camera as m

HERE = o.HERE

def rays(cam, ter, S, t, L, n=80):
    i = int(t * cam["fps"]); W, H = (n, n * 9 // 16) if cam["width"] > cam["height"] else (n * 9 // 16, n); c = o.Camera(cam["frames"][i], cam["space"], W, H); X, Y = np.meshgrid(np.arange(W) + .5, np.arange(H) + .5)
    d = (c.fw + ((X - W / 2) / c.f)[..., None] * c.rt - ((Y - H / 2) / c.f)[..., None] * c.up).reshape(-1, 3); d /= np.linalg.norm(d[:, :2], axis=1)[:, None]; R = np.arange(1, 52, .12); P = c.p[None, None] + d[:, None] * R[None, :, None]
    g = ter.at(P[..., 0], P[..., 1]); hit = P[..., 2] < g; far = np.where(hit.any(1), hit.argmax(1), len(R)); live = np.arange(len(R))[None] < far[:, None]
    x, y, k = c.project(L); v = k & (x > 0) & (x < W) & (y > 0) & (y < H) & c.visible(L, ter); q = L[v] - c.p; q3 = c.p + q[:, None] * np.linspace(0, .985, 160)[None, :, None]
    pol = lambda A: (np.degrees(np.arctan2(A[..., 0] - S[0], A[..., 1] - S[1])) % 360, np.hypot(A[..., 0] - S[0], A[..., 1] - S[1])); return dict(P=P[..., 2] * 1000, pol=pol(P), live=live, q=q3[..., 2] * 1000, qpol=pol(q3))

def meets(z, pol, a): return ((pol[0] - a["from"]) % 360 <= (a["to"] - a["from"]) % 360) & (pol[1] >= a["inner"]) & (pol[1] <= a["outer"]) & (z >= a["base"]) & (z <= a["top"])
def share(r, a): return float((meets(r["P"], r["pol"], a) & r["live"]).any(1).mean())
def covered(r, a): return float(meets(r["q"], r["qpol"], a).any(1).mean()) if len(r["q"]) else 0.

def scene(film):
    s = json.load(open(os.path.join(HERE, "shots", film + ".json"), encoding="utf-8")); ter = o.Terrain(s["peak"]); S = np.array([float(q) for q in ter.local(*s["summit"])]); L = [p for p, _ in o.route(s["route"], ter)[0]]; f = os.path.join(HERE, "approx", s["route"] + ".json")
    if os.path.exists(f): L += [p for p, _ in o.approximate(s["route"], ter, 0)[0]]
    L = np.concatenate(L); far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L[:, :2], axis=0), axis=1))]; far /= far[-1]; d = json.load(open(os.path.join(HERE, "shots", film + "-16x9-plan.json"), encoding="utf-8"))["route"]
    def drawn(t): q = min(max((t - d["start"]) / d["draw_seconds"], 0), 1); return L[far <= q * q * (3 - 2 * q) + 1e-6][::6] if t > d["start"] else L[:1] - [0, 0, 9]     # only what is on screen by then can be hidden
    return s, {(sh, t): rays(m.build(s, sh)[0], ter, S, t, drawn(t)) for sh in ("16x9", "9x16") for t in s["test_stills_seconds"]}

def tune(film):
    s, R = scene(film); a, b = s["arc"]["from"], s["arc"]["to"]; lo, hi = min(a, b), max(a, b); out = []; km = min(k["km"] for k in s["keys"])
    back = dict(name="behind", **{"from": (lo + 180 - 40) % 360, "to": (hi + 180 + 40) % 360}, inner=7, outer=30, base=5200); front = dict(name="front", **{"from": (lo - 30) % 360, "to": (hi + 30) % 360}, inner=5.5, outer=round(km - 4, 1), base=3000)
    t0 = s["test_stills_seconds"][0]; pick = None
    for top in range(5600, 9400, 100):                             # behind: the lowest bank that already shows behind the title in both shapes
        z = dict(back, top=top); v = {k: share(r, dict(z, top=5200 + BILLOW * (top - 5200))) for k, r in R.items()}
        if max(v.values()) > .38 or max(covered(r, z) for r in R.values()) > .02: break
        pick = z
        if min(v[k] for k in v if k[1] == t0) >= .05: break
    out += [pick] if pick else []
    for top in range(7000, 4000, -100):                            # front: the highest mist that leaves the route clear
        z = dict(front, top=top); v = [share(r, z) for r in R.values()]
        if max(v) <= .16 and max(covered(r, z) for r in R.values()) <= .02: out += [z] if max(v) > .01 else []; break
    return out

BILLOW = .82                                                      # Unreal's tops reach 65 to 100% of a layer's depth: what shows is judged at the middle of that, what it hides at the full height. Thin mist (density 0.1 or less) does not hide the route

def check(film, layers=None):
    s, R = scene(film); L = layers or s.get("cloud_layers", []); out = {}
    for k, r in R.items():
        Q = [dict(a, top=a.get("top_9x16", a["top"])) if k[0] == "9x16" else a for a in L]          # the phone render may have its own top
        M = [dict(a, top=a["base"] + BILLOW * (a["top"] - a["base"])) for a in Q]
        out[k] = (round(100 * float(np.any([(meets(r["P"], r["pol"], a) & r["live"]).any(1) for a in M], 0).mean()), 1) if L else 0., round(100 * max([covered(r, a) for a in Q if a.get("density", 1) > .1] or [0]), 1))
    return out

if __name__ == "__main__":
    F = [a for a in sys.argv[1:] if a[0] != "-" and not os.path.isdir(a)]
    for f in F:
        L = tune(f) if "--tune" in sys.argv else None
        if L: open(os.path.join(sys.argv[-1] if os.path.isdir(sys.argv[-1]) else HERE, f + ".layers.json"), "w").write(json.dumps(L))
        r = check(f, L); print(f, [(q["name"], q["top"]) for q in L] if L else "", "cloud % of frame (route covered %):", " ".join(f"{sh[:2]}@{t}:{v[0]}({v[1]})" for (sh, t), v in r.items()))
