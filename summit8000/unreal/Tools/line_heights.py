"""How far each film's route line lies off the ground Unreal shows: line_heights.py [shot ...]   Run in summit8000/films. Writes ../unreal/line_heights.json: for every route with a point more than 15 m off, our ground height at each point of the line.
The line lies on the overlay's copy of the repaired ground. Ground: the repaired heights where there are any, without the added fine pattern (at most about 4 m)."""
import json, os, sys
import numpy as np
from scipy.ndimage import map_coordinates as mc
sys.path.insert(0, "."); import overlay as o
U = "../unreal/Generated/"; out = {}
for name in sys.argv[1:] or [f[:-5] for f in sorted(os.listdir("shots")) if f.endswith(".json") and not f.endswith("plan.json")]:
    q = json.load(open("shots/%s.json" % name, encoding="utf-8")); P, rid = q.get("peak"), q.get("route")
    if not P or not rid: print(name, "no route in its shot file"); continue
    rid = rid["id"] if isinstance(rid, dict) else rid
    try:
        te = o.Terrain(P, True); so, _, tot = (list(o.route(rid, te)) + [0])[:3]; tot = tot if isinstance(tot, (int, float)) else 0
        allp = []; parts = [("mapped", p[0]) for p in so if isinstance(p, (list, tuple))] + ([("approximate", p[0]) for p in o.approximate(rid, te, tot)[0]] if os.path.exists("approx/%s.json" % rid) else [])
        L = "everest" if P == "lhotse" else P; s = json.load(open("../terrain/unreal/%s_unreal.json" % L))["extentKm"] * 1000 / 4032; f = U + L + "_4033_gap.f32"; gap = os.path.exists(f); H = np.fromfile(f if gap else U + L + "_4033.f32", "<f4").reshape(4033, 4033); bad = []; al = []; m = json.load(open("../terrain/unreal/%s_unreal.json" % L)); E0, N0 = (te.lon0 - m["lon0"]) * 111320 * np.cos(np.radians(m["lat0"])), (te.lat0 - m["lat0"]) * 110800      # the line is measured from its own terrain's centre (Lhotse lies in Everest's level)
        for kind, R in parts:
            R = np.asarray(R) * 1000 + [E0, N0, 0]; z = mc(H, [2016 - R[:, 1] / s, R[:, 0] / s + 2016], order=1); d = R[:, 2] - z; al += list(abs(d)); allp += [[kind, round(float(r[0]), 1), round(float(-r[1]), 1), round(float(g), 1), round(float(r[2]), 1)] for r, g in zip(R, z)]
            bad += [dict(part=kind, east=round(float(r[0])), south=round(float(-r[1])), ground=round(float(g), 1), line=round(float(r[2]), 1)) for r, g, e in zip(R, z, d) if abs(e) > 15]
        al = np.array(al); print("%-22s %-28s most %5.1f m, 95%% within %4.1f, over 15 m: %3d of %d points %s" % (name, rid, al.max(), np.percentile(al, 95), len(bad), len(al), "" if gap else "(unrepaired ground)")); out[name] = dict(peak=P, route=rid, most=round(float(al.max()), 1), points=len(al), over15=len(bad), columns=["part", "metres east", "metres south", "our ground", "line"], line=allp if len(bad) else [])
    except Exception as e: print(name, rid, "FAILED", repr(e)[:200])
f = "../unreal/line_heights.json"; out = {**(json.load(open(f)) if os.path.exists(f) else {}), **out}      # routes not asked for stay as they are
json.dump(out, open("../unreal/line_heights.json", "w"), separators=(",", ":"))
