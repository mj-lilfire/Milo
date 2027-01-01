"""The route note of a film, true to what the real cloud leaves in view.

python cloud_note.py --camera CAMERA.json --plan PLAN.json --clouds "masks/*.png" --out NEW-PLAN.json [--repaired-ground]

Measures, every half second while the line is up, how much of the mapped line (solid), of our estimate (dashed) and of the faint hidden parts
really shows. A kind of line that never shows is not explained, and where cloud takes a piece of the line away the note says so. If no mapped part ever shows, the credit changes too. Everything
else in the plan stays; the note moves only if it would now touch the route or a label. Prints what it found. Exit 0 = plan written,
4 = no line ever shows (nothing written: the film needs another cloud, camera or text).
"""
import argparse, copy, glob, json, os, re, sys
import numpy as np
import check_text, films, overlay as o

LEAST = 8          # pixels at 1080: less than this is a crumb nobody reads as a line

def measure(cam, plan, clouds=None, every=.5):
    """{"solid", "dashed", "faint": seconds in view, "cloud": seconds in which cloud hides a piece of the line that would else be seen, "behind": the same for the mountain}"""
    v = o.Overlay(dict(cam, width=cam["width"] // 2, height=cam["height"] // 2), plan); v.clouds = clouds; r = plan["route"]; out = dict.fromkeys(("solid", "dashed", "faint", "faint_solid", "cloud", "behind"), 0.)
    for t in np.arange(r["start"] + .5, r["end"] - .2, every):
        i = min(int(t * v.fps), len(cam["frames"]) - 1); c = o.Camera(cam["frames"][i], cam.get("space", "local"), v.W, v.H); v._cl = v._cloud_mask(i); f = min((t - r["start"]) / r["draw_seconds"], 1); up = f * f * (3 - 2 * f) * v.total; px = dict.fromkeys(out, 0.)
        for n, (P, s) in enumerate(v.pieces):
            x, y, ok = c.project(P + [0, 0, .012]); on = ok & (x > 0) & (x < v.W) & (y > 0) & (y < v.H) & (s <= up + 1e-9); L = np.r_[0, np.hypot(np.diff(x), np.diff(y))] / v.u; vis = v._vis(c, P, s); clear = v._clear(x, y)
            weak = L[on & ~vis & clear].sum() if v._faint(t) > 0 else 0; px["faint_solid"] += weak if n < v.solid else 0
            px["solid" if n < v.solid else "dashed"] += L[on & vis & clear].sum(); px["cloud"] += L[on & vis & ~clear].sum(); px["behind"] += L[on & ~vis].sum(); px["faint"] += weak
        for k in out: out[k] += every * (px[k] > LEAST)
    return out

def wrap(sentences, upright):
    """wide: as few lines as fit in about 100 letters; upright: a new line for each sentence, broken at about 34"""
    most, L, row = (34 if upright else 100), [], ""
    for s in sentences:
        if row and (upright or len(row) + 1 + len(s) > most): L.append(row); row = ""
        for w in s.split(" "):
            if row and len(row) + 1 + len(w) > most: L.append(row); row = w
            else: row = (row + " " + w).strip()
    return "\n".join(L + [row])

def note(text, seen, upright, hidden):
    """the note with only those sentences whose line shows; a sentence that follows "Solid" or "Dashed" belongs to it if it speaks of it"""
    out = []
    for s in [k.strip() for k in re.split(r"(?<=\.)\s+", text.replace("\n", " ")) if k.strip()]:
        if re.match(r"(Solid|Route: Open|(The )?[Oo]pen map|A \d+ m gap|Approximate route)", s) and not seen["solid"] + seen["faint_solid"]: continue
        if re.match(r"(Dashed|Least|Upper line|Teams now|In the gullies|In places|Above about)", s) and not seen["dashed"] + seen["faint"]: continue
        if s.startswith("Not for navigation"): break
        out.append(s)
    if seen["cloud"]: out.append("No line where cloud " + ("or the mountain " if seen["behind"] and not hidden else "") + "hides it.")
    return wrap(out + ["Not for navigation."], upright)

def credit(text, peak, upright):
    """where no mapped part of the route ever shows, OpenStreetMap is credited for the summit's position and the glaciers only, and the dashed line is named as ours: the same words as in the single pictures"""
    nl = "\n" if upright else " "; was = films.osm("Route") + nl + "Dashed line: our approximation."
    if was not in text: return text
    P = json.load(open(os.path.join(o.ROOT, "data", "peaks.json"), encoding="utf-8")); P = P if isinstance(P, list) else P["peaks"]; kind = (next(q for q in P if q["id"] == peak).get("summit") or {}).get("kind")
    return text.replace(was, "Dashed route: our approximation, not mapped." + nl + films.osm("Summit position" if kind == "osm-node" else "").replace(": ", ":" + nl))

def adapt(cam, plan, clouds):
    seen = measure(cam, plan, clouds); p = copy.deepcopy(plan); up = cam["height"] > cam["width"]
    if not seen["solid"] + seen["dashed"]: return seen, None
    for k in p["captions"]:
        if k["kind"] == "note":
            new = note(k["text"], seen, up, p["route"].get("hidden"))
            if new.replace("\n", " ") != k["text"].replace("\n", " "): k["text"] = new
        if k["kind"] == "credit" and not seen["solid"] + seen["faint_solid"]:
            new = credit(k["text"], p["peak"], up)
            if isinstance(k.get("y"), float): k["y"] = round(k["y"] - (new.count("\n") - k["text"].count("\n")) * 25 * 1.4 / 1920, 4)
            k["text"] = new
    if p["captions"] != plan["captions"] and check_text.check(cam, p): p = check_text.place(cam, p)
    return seen, p

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); [ap.add_argument("--" + k, required=True) for k in ("camera", "plan", "clouds", "out")]; ap.add_argument("--repaired-ground", action="store_true"); z = ap.parse_args(); o.Terrain.repaired = o.Terrain.repaired or z.repaired_ground
    C = sorted(glob.glob(z.clouds)); cam, plan = (json.load(open(f, encoding="utf-8")) for f in (z.camera, z.plan))
    if not C: sys.exit(f"no cloud masks at {z.clouds}")
    seen, p = adapt(cam, plan, C); print("seconds in view:", {k: round(v, 1) for k, v in seen.items()})
    if p is None: print("NO LINE EVER SHOWS: nothing written"); sys.exit(4)
    b = check_text.check(cam, p); print("note:", next(k["text"] for k in p["captions"] if k["kind"] == "note").replace("\n", " / ")); print("\n".join(b) if b else "text is clear of the route and labels"); json.dump(p, open(z.out, "w", encoding="utf-8"), indent=1, ensure_ascii=False); sys.exit(bool(b))
