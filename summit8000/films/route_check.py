"""Writes route-check.md and one small map per route, for a climber or guide to check.   python route_check.py"""
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import overlay as o

Q = {  # route: (what is least certain, questions with a yes or no answer)
 "k2-abruzzi": ("Everything above Camp 3. The line past the hanging ice and up to the summit is not resolved.", ["Does the line follow the crest you would climb between Camp 1 and Camp 3?", "Near Camp 1, is our line too far east? An open route drawing shows the route about 170 to 280 m further west there.", "Is the Shoulder where point 2 is, at about 7,770 m? One open source puts it just below 8,000 m.", "Above the Shoulder, does the line pass on the correct side of the hanging ice?"]),
 "broad-peak-west-face": ("Which point is the main summit. Open sources give two, about 430 m apart: point 2 and point B. Our line goes to point 2. It is about 60 m from the start to point 1 and 340 m from there to point 2. That seems short, because one guide says the walk from the foresummit to the main summit takes about an hour. Our ground here is partly smoothed.", ["Does the line reach the ridge close to the right pass, marked P?", "Is point 1 the Rocky Summit? It is about 90 m from the lowest point of the ridge, and our ground there is about 200 m lower than the published 8,028 m.", "Is point 2 the main summit?", "Is point B the main summit, with the Rocky Summit near point 2?"]),
 "lhotse-west-face": ("Where the line leaves the Everest route and enters the couloir.", ["Do climbers turn right about here, above the Yellow Band?", "Is the high camp near point 1?", "Is this the couloir used to reach the summit?"]),
 "dhaulagiri-ne-ridge": ("Above Camp 3. We draw the 1960 ridge line; teams now cross the north face below it.", ["Does the line pass the Eiger rock wall on the correct side?", "Does it follow the ridge correctly from the Northeast Col to Camp 3?", "Is it fair to say teams now cross the face below the ridge we draw?"]),
 "makalu-nw-ridge": ("The slope below Makalu La, and everything above point 2. The lower route is left out.", ["Is Camp 2 on the flat shelf where our line starts, at about 6,600 m?", "Below it, does the route cross the ice wall at about 27.908 N, 87.052 E, with Camp 1 on the flat ground above? We have not drawn that part.", "Does the route reach Makalu La from this side and by this slope?", "From the pass, does it cross to point 2 on the correct side of the ridge?", "Is the French Couloir close to the last part of the line?", "Is Camp 3, on Makalu La, at about 7,400 m? One guide says 7,250 m, but the mapped pass is 7,427 m."]),
 "gasherbrum-i-japanese-couloir": ("Which gully is the Japanese Couloir, and the slopes above it.", ["Is Camp 2 near point 1?", "Is the Japanese Couloir the one we follow between points 1 and 2, and not one of the other ways up?", "Does the line above point 2 match the way climbers go?"]),
 "gasherbrum-ii-sw-ridge": ("All of it. The choice of spur is a judgement.", ["Do climbers cross almost level under the summit pyramid to the saddle at point 4, then follow the ridge up?", "Is this the Banana Ridge, between Camp 1 and point 1?", "Is Camp 2 near point 1?", "Are points 2 and 3 on the normal route?"]),
 "nanga-parbat-kinshofer": ("The gullies between Camps 1 and 2, the basin crossing and the summit gully.", ["Is Camp 1 near point 1?", "Is this the gully that leads to the Kinshofer Wall?", "Does the route cross the Bazhin Basin about where we show it?"]),
 "kangchenjunga-sw-face": ("Above the Great Shelf. The Gangway cannot be picked out on our ground. The lower route is left out.", ["Is Camp 1's saddle at about 27.679 N, 88.115 E, west of the icefall? We have not drawn that part.", "Does the line start on the plateau used for Camp 2?", "Is the Great Shelf where point 2 is?", "Does the Gangway start near point 2?"]),
 "shishapangma-north": ("The snow slopes between points 1 and 2. We draw the classic ridge; some teams now cross lower down.", ["Does the route use this glacier from Advance Base Camp?", "Does the classic route pass the saddle at point 3?", "Is it fair to say some teams now cross lower than the ridge?", "Is point 5 the main summit?", "Is point B the main summit instead? Two published positions are about 160 m apart, and our ground cannot tell which is right."]),
 "annapurna-north-face": ("Whether the mapped line belongs to this route at all, and the gap from about 5,900 to 7,500 m. The top follows the German line.", ["Is the mapped line part of today's normal route?", "Does it end a little above Camp 2, at about 5,700 m?", "Could you mark which rib is the Dutch Rib on this map?", "Does the German line reach the summit ridge at the pass marked 1, between the main and central summits?"])}

def plain(x):
    """source lines in plain words: a guide has no use for our file names"""
    if "Tools/ridges" in x: return "crest traced by us from ground data"
    for a, b in ((" and node/", " and "), ("node/3493062146", "points 3493062146"), (" (camp-positions/baltoro.json)", ""), ("OpenStreetMap node/", "OpenStreetMap point "), ("node/3493062146 and node/", "points 3493062146 and "), ("OpenStreetMap node", "OpenStreetMap point for the Rocky Summit"), ("OpenStreetMap summit node", "OpenStreetMap point for the summit")): x = x.replace(a, b)
    return x

VIEW = {"shishapangma-north": dict(marks=(("B", 28.35333, 85.77861),), left=("B",)), "broad-peak-west-face": dict(centre=(-.12, .47), side=1.35, left=("start",), marks=(("P, lowest point", -.18, .75), ("Central summit", 35.81972, 76.56667), ("B", 35.81056, 76.56833)))}      # a closer map with extra points, as km on our ground or as latitude and longitude

def picture(rid, d, out, W=900):
    t = o.Terrain(d["peak"]); solid = [p for p, _ in o.route(rid, t)[0]]; ap = [p for p, _ in o.approximate(rid, t, 0)[0]] if d["sections"] else []; top = next(c["p"] for c in o.route(rid, t)[2] if c["id"] == "summit")
    P = np.concatenate(ap + [top[None]] + [s[np.hypot(*(s - (ap[0][0] if ap else s[0]))[:, :2].T) < (2 if ap else 9)] for s in solid]); lo, hi = P[:, :2].min(0) - .7, P[:, :2].max(0) + .7; side = max(hi - lo); mid = (lo + hi) / 2; v = VIEW.get(rid, {}); side = v.get("side", side); mid = np.array(v.get("centre", mid), float); lo = mid - side / 2; k = W / side
    X, Y = np.meshgrid(lo[0] + (np.arange(W) + .5) / k, lo[1] + side - (np.arange(W) + .5) / k); Z = t.at(X, Y) * 1000; gy, gx = np.gradient(Z, 1000 / k); gy = -gy; h = np.clip((.55 * gx - .55 * gy + .63) / np.sqrt(1 + gx ** 2 + gy ** 2), 0, 1); I = np.repeat((95 + 155 * h)[..., None], 3, 2)
    for st, c, a in ((100, (70, 110, 200), .35), (500, (25, 40, 130), .8)):
        q = np.floor(Z / st); m = np.zeros(Z.shape, bool); m[:-1] |= q[:-1] != q[1:]; m[:, :-1] |= q[:, :-1] != q[:, 1:]; I[m] = I[m] * (1 - a) + np.array(c) * a
    im = Image.fromarray(I.astype("uint8")); D = ImageDraw.Draw(im); f = o.font(19, 600); xy = lambda p: ((p[0] - lo[0]) * k, (lo[1] + side - p[1]) * k)
    for s in solid: D.line([xy(p) for p in s], fill=(20, 20, 20), width=8); D.line([xy(p) for p in s], fill=(255, 158, 44), width=5)
    for s in ap:
        u = np.r_[0, np.cumsum(np.hypot(*np.diff(s[:, :2], axis=0).T))] * k; q = np.arange(0, u[-1], 1.); px, py = np.interp(q, u, s[:, 0]), np.interp(q, u, s[:, 1])
        for a in range(0, len(q), 18):
            e = [xy((px[i], py[i])) for i in range(a, min(a + 11, len(q)))]
            if len(e) > 1: D.line(e, fill=(20, 20, 20), width=8); D.line(e, fill=(255, 90, 40), width=5)
    def tag(p, s): x, y = xy(p); w = D.textlength(s, font=f); D.ellipse([x - 7, y - 7, x + 7, y + 7], fill="white", outline="black", width=2); x0 = x + 12 if x + 24 + w < W and s not in v.get("left", ()) else x - 20 - w; y = min(max(y, 16), W - 16); D.rectangle([x0 - 4, y - 14, x0 + w + 4, y + 14], fill=(15, 15, 20)); D.text((x0, y), s, font=f, fill="white", anchor="lm")
    for n, s in enumerate(ap, 1): tag(s[-1], str(n))
    if ap: tag(ap[0][0], "start")
    if not ap or np.hypot(*(ap[-1][-1] - top)[:2]) > .15: tag(top, "summit")
    for n, a, b in v.get("marks", ()): tag([float(q) for q in t.local(a, b)] if a > 9 else (a, b), n)
    u = 1 if side > 2 else .5; D.line([(20, W - 22), (20 + u * k, W - 22)], fill="black", width=5); D.text((20, W - 32), ("1 km" if u == 1 else "500 m") + ", north is up", font=f, fill="black", anchor="ls"); im.save(out, quality=82)

if __name__ == "__main__":
    F = json.load(open(os.path.join(o.HERE, "films.json"), encoding="utf-8")); label = {q["route"]: q["label"] for q in F.values()}; os.makedirs(os.path.join(o.HERE, "route-check"), exist_ok=True)
    L = ["# Route check for a climber or guide", "", "We drew these lines for short films. **Solid** is a line mapped by volunteers on OpenStreetMap. **Dashed** is our own estimate from published descriptions and the shape of the ground. Nobody who has climbed these routes has checked them yet. That is what we are asking you to do.", "", "Please answer yes or no, and mark up the picture if a line is wrong. \"I don't know\" is a useful answer. Thin blue lines are every 100 m of height, dark ones every 500 m. The ground data is too coarse to show single gullies, seracs or rock steps. These maps are not for navigation.", ""]
    for r, (weak, qs) in Q.items():
        SRC = {"k2-abruzzi": ["crest traced by us from ground data", "OpenStreetMap points for Camp 2 and Camp 3", "Wikipedia, https://en.wikipedia.org/wiki/Bottleneck_(K2)"]}.get(r)
        d = json.load(open(os.path.join(o.HERE, "approx", r + ".json"), encoding="utf-8")); more = {"broad-peak-west-face": ["Wikipedia, https://en.wikipedia.org/wiki/List_of_highest_mountains_on_Earth (point B)", "Wikipedia, https://en.wikipedia.org/wiki/Broad_Peak_Central"], "shishapangma-north": ["Wikipedia, https://en.wikipedia.org/wiki/Shishapangma (point 5)", "Wikipedia, https://en.wikipedia.org/wiki/List_of_highest_mountains_on_Earth (point B)"]}.get(r, []); picture(r, d, os.path.join(o.HERE, "route-check", r + ".jpg")); L += [f"## {label[r]}", "", f"![{label[r]}](route-check/{r}.jpg)", ""]
        if d["sections"]: L += ["Points on the map:", ""] + [f"{n}. {s['to']}" for n, s in enumerate(d["sections"], 1)] + [""]
        L += [f"**Least certain:** {weak}", "", "| Question | Yes | No | Don't know |", "|---|---|---|---|"] + [f"| {q} | | | |" for q in qs] + ["", "**Sources:** " + ("; ".join(dict.fromkeys(map(plain, SRC or [x for s in d["sections"] for x in s["sources"]] + more))) or "OpenStreetMap; ExplorersWeb, https://explorersweb.com/annapurna-a-climbers-guide/") + ".", ""]
    L += ["## Not on this list", "", "Cho Oyu is held back while its sources are checked.", "", "Everest (both sides) and Manaslu are drawn only from mapped lines, with one 118 m gap left open on Everest's north side.", ""]; open(os.path.join(o.HERE, "route-check.md"), "w", encoding="utf-8").write("\n".join(L).replace("Alan Arnette", "a climbing news blog"))     # no names of people on the sheet; print("wrote", len(Q), "routes")
