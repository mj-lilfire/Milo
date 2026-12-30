"""Which wide turns stay good all the way round?   python arcs.py FILM [--km 14,17] [--up 0.3,1.0] [--span 66]

For every bearing within SPAN degrees of the film's present last view: summit's lead over other tops in a tight frame, share of the whole
route in view, nearest rock, and near filled ground (under 12 km) in the wide and phone frames. Writes nothing; prints one row per position."""
import json, math, os, sys
import numpy as np
from multiprocessing import Pool
import overlay as o, check_fill as cf, scout

def start(peak, rid, fw, fp):
    global T, M, S, FW, FP
    scout.setup(peak, rid, fw, 15.); T, S, FW, FP = scout.T, scout.S, fw, fp; f = os.path.join(o.ROOT, "terrain", "hma", peak + ".fill.bin")
    if os.path.exists(f): M = np.fromfile(f, np.uint8); M = M.reshape((int(M.size ** .5),) * 2)
    else: M = (np.asarray(cf.Image.open(os.path.join(o.ROOT, "unreal", "Tools", "real_ground", peak + ".png")).convert("L")) < 128).astype(np.uint8)

def fill(p, hf, sy, W, H):
    v = S - p; fr = dict(pos=list(p), yaw=math.degrees(math.atan2(v[1], v[0])), pitch=0., hfov=hf)
    for _ in range(4): c = o.Camera(fr, "local", W, H); x, y, _f = c.project(S); fr["pitch"] -= math.degrees(math.atan((y[0] - sy * H) / c.f))
    D, F, _p = cf.look(dict(width=W, height=H, frames=[fr], space="local"), T, M, 0, n=W); return round(float((F & (D < 12)).mean()) * 100, 1)

def one(q):
    b, km, dz = q; r = scout.one(q)
    if not r: return None
    a = math.radians(b); p = S + [km * math.sin(a), km * math.cos(a), dz]; return dict(b=b % 360, km=km, dz=dz, lead=r["lead"], line=r["line"], rock=r["rock"], fw=fill(p, FW, .18, 64, 36), fp=fill(p, FP, .40, 36, 64))

if __name__ == "__main__":
    A = lambda n, d: sys.argv[sys.argv.index(n) + 1] if n in sys.argv else d; q = json.load(open(os.path.join(o.HERE, "films.json"), encoding="utf-8"))[sys.argv[1]]; k = q["keys"][-1]; sp = int(A("--span", 66)); b0 = round(float(A("--at", k["b"] if "b" in k else q["arc"][1])) / 6) * 6
    L = [(b, float(km), float(u)) for km in A("--km", "14,17").split(",") for u in A("--up", "0.3,1.0").split(",") for b in range(b0 - sp, b0 + sp + 1, 6)]
    with Pool(2, start, (q["peak"], q["route"], *k["fov"])) as P: R = [r for r in P.map(one, L, 4) if r]
    print("##", sys.argv[1], "now ends at", q.get("arc", [k.get("b")])[-1], k["km"], "km")
    for km in sorted({r["km"] for r in R}):
        for dz in sorted({r["dz"] for r in R}):
            print(f"{km:g} km, {dz:+g} km: " + " ".join(f"{r['b']}:{r['lead']:+d}/{r['line'] * 100:.0f}/{r['rock']:.0f}/{r['fw']:.0f},{r['fp']:.0f}" for r in R if r["km"] == km and r["dz"] == dz))
