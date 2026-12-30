"""Move a film camera from the map its plan was drawn on into the Unreal level it is rendered in.

Lhotse has a map of its own (centred on Lhotse) but is rendered in the Everest level (centred on Everest), 3 km apart.
Without this the Lhotse route landed on Everest. Usage: scene_camera.py <camera.json> <plan peak> <level peak> <out.json> [--back]
--back turns a rendered camera into the plan's own map again, which is what overlay.py needs.
With both peaks the same it only checks that the two centres agree, and stops if they do not."""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..", "..", "films"))
import numpy as np, overlay as o
src, plan, level, out = sys.argv[1:5]; back = "--back" in sys.argv
m = json.load(open(os.path.join(HERE, "real_ground", level + ".json"))); t = o.Terrain(plan)
x, y = (float(v[0]) for v in t.local(np.array([m["lat0"]]), np.array([m["lon0"]])))        # the level's centre on the plan's map, km
if plan == level and math.hypot(x, y) > .015: sys.exit("STOPPED: the film plan and the scene for %s have map centres %.0f m apart, so the route would land in the wrong place" % (plan, 1000 * math.hypot(x, y)))
if plan != level and (plan, level) != ("lhotse", "everest"): sys.exit("STOPPED: this film plan is for %s but the scene is %s" % (plan, level))
d = json.load(open(src)); assert d["space"] == "unreal"; s = -1 if back else 1
if plan != level:
    for f in d["frames"]: f["pos"] = [f["pos"][0] - s * x * 1e5, f["pos"][1] + s * y * 1e5, f["pos"][2]]
json.dump(d, open(out, "w")); print("%s in %s: camera moved %.2f km east, %.2f km north" % (plan, level, -s * x if plan != level else 0, -s * y if plan != level else 0))
