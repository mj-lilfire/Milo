"""Does any caption box touch the route, a camp label or the title?   python check_text.py CAMERA.json PLAN.json [--fix]"""

import json, sys
import numpy as np
import overlay as o

def check(cam, plan, every=.5):
    v = o.Overlay(dict(cam, width=cam["width"] // 4, height=cam["height"] // 4), plan); bad = []
    for i in range(0, len(cam["frames"]), int(every * cam["fps"])):
        t = i / cam["fps"]; live = [k for k in plan["captions"] if k["start"] < t < k["end"]]
        if not live: continue
        v.boxes = {}; v.drawn = []; v.frame(i); c = o.Camera(cam["frames"][i], cam["space"], v.W, v.H)
        on = plan.get("route") and plan["route"]["start"] < t < plan["route"]["end"]
        for kind, b in v.boxes.items():
            if on:
                f = min(max((t - plan["route"]["start"]) / plan["route"]["draw_seconds"], 0), 1); f = f * f * (3 - 2 * f)
                for P, s in v.pieces:
                    k = s <= f * v.total; x, y, z = c.project(P[k]) if k.any() else (np.array([]),) * 3; hit = (x > b[0] - 3) & (x < b[2] + 3) & (y > b[1] - 3) & (y < b[3] + 3) if len(x) else np.array([False])
                    if hit.any() and (plan["route"].get("hidden") or (c.visible(P[k][hit], v.ter)).any()): bad.append(f"{t:.1f} s: {kind} covers the route")
            for n, q in v.drawn:
                if b[0] < q[2] and q[0] < b[2] and b[1] < q[3] and q[1] < b[3]: bad.append(f"{t:.1f} s: {kind} covers label {n}")
            if b[0] < 0 or b[1] < 0 or b[2] > v.W or b[3] > v.H: bad.append(f"{t:.1f} s: {kind} leaves the frame")
    return bad

def place(cam, plan):
    """Move each note to the spot as low as possible that stays clear of the route and labels the whole time it is up"""
    v = o.Overlay(dict(cam, width=cam["width"] // 4, height=cam["height"] // 4), plan); x0, y0, x1, y1 = o.safe_box(v.W, v.H)
    for k in plan["captions"]:
        if k["kind"] not in ("note", "faint"): continue
        k.pop("x", None); k.pop("align", None); k["y"] = .5; pts, boxes = [], []
        lo, hi = (v.faint_window() or (k["start"], k["start"] + 1)) if k["kind"] == "faint" else (k["start"], k["end"]); b = None
        for t in np.arange(lo + .1, hi, .4):
            i = int(t * cam["fps"]); v.boxes = {}; v.drawn = []; v.frame(i); c = o.Camera(cam["frames"][i], cam["space"], v.W, v.H); b = v.boxes.get(k["kind"], b); boxes += [q for _, q in v.drawn] + [q for n, q in v.boxes.items() if n != k["kind"] and k["kind"] == "faint"]
            for P, s in v.pieces: x, y, z = c.project(P[::2]); u = (c.visible(P[::2], v.ter) | bool(plan["route"].get("hidden"))) & (x > 0) & (x < v.W) & (y > 0) & (y < v.H); pts.append(np.c_[x[u], y[u]])
        if b is None: continue
        pts = np.concatenate(pts); w, h, up = b[2] - b[0], b[3] - b[1], .5 * v.H - b[1]; best = None
        for X in np.linspace(x0, x1 - w, 25):
            for Y in np.linspace(y0, y1 - h, 40):
                if ((pts[:, 0] > X - 5) & (pts[:, 0] < X + w + 5) & (pts[:, 1] > Y - 5) & (pts[:, 1] < Y + h + 5)).any() or any(X - 3 < q[2] and q[0] < X + w + 3 and Y - 3 < q[3] and q[1] < Y + h + 3 for q in boxes): continue
                d = (y1 - h - Y) / v.H + .12 * abs(X + w / 2 - v.W / 2) / v.W
                if best is None or d < best[0]: best = (d, X, Y)
        if best is None: print("no clear place for:", k["text"]); continue
        k.update(x=round((best[1] + w / 2) / v.W, 4), y=round((best[2] + up) / v.H, 4))
    return plan


if __name__ == "__main__":
    cam, plan = json.load(open(sys.argv[1])), json.load(open(sys.argv[2], encoding="utf-8"))
    if "--fix" in sys.argv: plan = place(cam, plan); json.dump(plan, open(sys.argv[2], "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    b = check(cam, plan); print("\n".join(b) if b else "text is clear of the route and labels"); sys.exit(bool(b))
