"""Search camera positions around a peak and measure what each one sees.   python scout.py PEAK ROUTE|- [hfov] [--top N]
Columns: bearing, km, metres; share of the line in frame and visible; pieces; nearest rock; lead of the named summit over others in a title frame (--title DEGREES, normally 28)."""
import json, math, os, sys
from multiprocessing import Pool
import numpy as np
import overlay as o, make_camera as m, films

def setup(peak, rid, hf, tf=28.):
    global T, LINE, S, HF, TF
    T = o.Terrain(peak); P = json.load(open(os.path.join(o.ROOT, "data", "peaks.json"), encoding="utf-8")); P = P if isinstance(P, list) else P["peaks"]; p = next(q for q in P if q["id"] == peak); x, y = (float(q) for q in T.local(*(films.node(rid) if rid != "-" else (p["lat"], p["lon"]))))     # the mapped summit; the stored point is only the tile centre
    g = np.linspace(-.35, .35, 141); X, Y = np.meshgrid(x + g, y + g); Z = T.at(X, Y); k = np.unravel_index(Z.argmax(), Z.shape); S = np.array([X[k], Y[k], float(Z[k])]); HF = hf; TF = tf
    pc = o.route(rid, T)[0] if rid != "-" else []; f = os.path.join(o.HERE, "approx", rid + ".json"); pc = pc + (o.approximate(rid, T, 0)[0] if os.path.exists(f) else []); LINE = [np.concatenate([q[0] for q in pc])[::6]] if pc else []

def aim(p, yaw, y_at, hf, W=1920, H=1080):
    """pitch that puts the summit at height y_at in the frame"""
    d = S - p; el = math.atan2(d[2] - (d[0] ** 2 + d[1] ** 2) / 12742, math.hypot(d[0], d[1])); f = W / 2 / math.tan(math.radians(hf) / 2); return math.degrees(el - math.atan((.5 - y_at) * H / f))

def one(a):
    b, km, dz = a; q = math.radians(b); p = np.array([S[0] + km * math.sin(q), S[1] + km * math.cos(q), S[2] + dz]); gr = float(T.at(p[0], p[1]))
    if gr > p[2] - .8: return None
    ys = math.degrees(math.atan2(S[1] - p[1], S[0] - p[0])); vis, n = 0., 0; yaw = ys
    if LINE:
        A = np.concatenate(LINE); off = (np.degrees(np.arctan2(A[:, 1] - p[1], A[:, 0] - p[0])) - ys + 180) % 360 - 180; yaw = ys + float(np.clip(np.median(off) * .6, -.28 * HF, .28 * HF))
    c = o.Camera(dict(pos=list(p), yaw=yaw, pitch=aim(p, yaw, .15, HF), hfov=HF), "local", 1920, 1080)
    if not c.visible(S, T, .03)[0]: return None
    rock = m.nearest_rock(c, T, 80)
    if LINE:
        tot = 0
        for L in LINE:
            v = c.visible(L, T); x, y, z = c.project(L); w = v & z & (x > 20) & (x < 1900) & (y > 20) & (y < 1060); tot += w.sum(); n += int((np.diff(np.r_[0, w.astype(int)]) == 1).sum())
        vis = tot / sum(len(L) for L in LINE)
    t = o.Camera(dict(pos=list(p), yaw=ys, pitch=aim(p, ys, .37, TF), hfov=TF), "local", 1920, 1080); az, el, _ = o.horizon(t, T, 200); sx, sy = o.direction_to_pixel(t, az, el); k = (np.abs(sx - 960) > 192) & (sx > 0) & (sx < 1920); lead = float((sy[k].min() - .37 * 1080) / 1080) if k.any() else 1
    return dict(b=b, km=km, alt=int(p[2] * 1000), line=round(float(vis), 2), n=n, rock=round(rock, 1), lead=round(lead * 100), ground=int((p[2] - gr) * 1000) if gr > -5 else None)

if __name__ == "__main__":
    peak, rid = sys.argv[1:3]; hf = float(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3][0] != "-" else 40.; N = int(sys.argv[sys.argv.index("--top") + 1]) if "--top" in sys.argv else 14
    KM = [float(v) for v in sys.argv[sys.argv.index("--km") + 1].split(",")] if "--km" in sys.argv else (10, 13, 16)
    G = [(b, km, dz) for b in range(0, 360, 12) for km in KM for dz in (-1.4, -.4, .6, 1.6)]
    tf = float(sys.argv[sys.argv.index("--title") + 1]) if "--title" in sys.argv else 28.
    with Pool(4, setup, (peak, rid, hf, tf)) as po: R = [q for q in po.map(one, G, 8) if q]
    show = lambda t, Q: (print(t), [print("  ", " ".join(f"{k} {v}" for k, v in q.items())) for q in Q])
    if rid != "-": show("best for the line, rock 7 km or more", sorted([q for q in R if q["rock"] >= 7], key=lambda q: (-q["line"] + .03 * q["n"]))[:N])
    show("best openings, any distance", sorted([q for q in R if q["alt"] < 9300], key=lambda q: -q["lead"])[:N])
