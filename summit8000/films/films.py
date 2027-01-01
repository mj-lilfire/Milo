"""Builds the shot and the two overlay plans for each film from one short description.   python films.py ID [ID ...]   then make_camera.py and check_text.py --fix"""
import datetime as dt, glob, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
import overlay as o, sun

HON = "Fine rock and snow detail and cloud are illustrative."
YEARS = {"Lhotse": "Everest", "GasherbrumII": "GasherbrumIi"}          # Lhotse stands in the Everest scene
def imagery(peak, years=None):
    """the satellite credit in the wording its licence asks for, with the year of the pictures used (snow dates in unreal/embed-credits.json)"""
    if not years: k = "".join(w if w in ("II",) else w.capitalize() for w in peak.replace("-ii", "-II").replace("annapurna-i", "annapurna-I").replace("gasherbrum-i", "gasherbrum-I").split("-")) if peak != "k2" else "K2"; D = json.load(open(os.path.join(o.ROOT, "unreal", "embed-credits.json"), encoding="utf-8"))["snow"]; years = D[YEARS.get(k, k)][-4:]
    return f"Imagery: contains modified Copernicus Sentinel data {years}."
def source(peak, years=None): return "Terrain: NASA HMA 8 m (Shean 2017), Copernicus DEM. " + imagery(peak, years)
def osm(what=""):
    """OpenStreetMap's credit for everything it gave: the ground itself is coloured with its glacier outlines, so it is owed in every film and picture, with or without a route"""
    return (what.replace(" and ", ", ") + " and glaciers" if what else "Glaciers") + ": © OpenStreetMap contributors."
def F(**k): return k
FILMS = json.load(open(os.path.join(o.HERE, "films.json"), encoding="utf-8"))

def gap(name, width, shape, near=.5):
    """x position in the frame of the letter gap nearest to `near`, for a centred title"""
    st = o.TITLE["tall"]; f = o.font(400, file=st["file"]); d = ImageDraw.Draw(Image.new("L", (8, 8))); w = [d.textlength(c, font=f) for c in name]; tr = st["tr"] * 400; tot = sum(w) + tr * (len(name) - 1); x, g = 0, []
    for c, q in zip(name[:-1], w): x += q; g.append(x + tr / 2); x += tr
    g = np.array([.5 + width * (q / tot - .5) for q, c, e in zip(g, name, name[1:])]); return float(g[np.abs(g - near).argmin()])

MAP_TAGS = {  # what the map itself says about each solid line, from our copies of 30 December 2026
 "k2-abruzzi": "Base Camp to Advanced Base Camp, 4.1 km: no source given. From Advanced Base Camp to Camp 1, the last 1.3 km (way 896493445), the mapper tagged the position as estimated (location=estimated). The points are about 260 m apart, so it is a coarse line. Support for the dashed line, which stays our own estimate: (1) a route drawing on a photograph from Concordia, K2 south routes.svg on Wikimedia Commons, photograph by User:Kogo, drawn on by User:Alexparent, GFDL. Matched to our ground from the same spot, its Abruzzi line and ours are within about 30 m between 6,400 and 7,200 m, and within about 115 m on the skyline from there to 8,500 m, as seen across the view. Near Camp 1, from 6,000 to 6,200 m, the drawn route lies about 170 to 280 m further west than ours. (2) K2-above-Bottleneck.jpg by Rolf Zemp, CC BY-SA 3.0 or GFDL, shows a track along the foot of the ice wall. (3) K2 - bottleneck.jpg by Adha65, CC BY-SA 3.0, shows a climber in the gully below it. The agreement is across the view only: one photograph says nothing about depth. None of the three measures a position",
 "manaslu-ne-face": "tagged trail_visibility=no. The mapper names a trip report as a description of the climb; how the line was drawn is not stated. Not marked as estimated. Points are typically 140 m apart",
 "everest-south-col": "mapper's note: there is no path; the main route follows the Strava heatmap of 2022 to 2023. The first way above Base Camp says only that it comes from Strava (as read from the web session's raw copies)",
 "everest-north-col": "source given as recorded activities (2bulu, Strava heatmap), except the first 15 points above Base Camp, which give none (as read from the web session's raw copies). One gap of 118 m in the map is left open",
 "lhotse-west-face": "the Everest South Col line. Mapper's note: there is no path; the main route follows the Strava heatmap of 2022 to 2023. The first way above Base Camp says only that it comes from Strava (as read from the web session's raw copies). Where the two routes part is disputed: Wikipedia and a climber's accounts say after the Yellow Band above Camp 3, one ExplorersWeb article says Camp 3 and another Camp 4. The Yellow Band is the best supported and is what we draw",
 "broad-peak-west-face": "a plain path with no name, source or purpose. Ten points over 4.6 km, up to 900 m apart: very coarse. That it is the normal route is our reading of its ends",
 "gasherbrum-i-japanese-couloir": "a plain path with no name or source, up the glacier to Camp 1. Points up to 760 m apart: coarse",
 "gasherbrum-ii-sw-ridge": "a plain path with no name or source, up the glacier to Camp 1. Points up to 760 m apart: coarse",
 "annapurna-north-face": "source=Strava Heatmap, no name and no climbing tag. That it is the north face route is our inference"}

def node(route):
    """the summit marker: `summit` in data/peaks.json. Never lat/lon there, which is only the centre of the ground tiles, up to 405 m away.
    Where that field says the summit is disputed (Broad Peak, on hold), the mapped OpenStreetMap point stays until it is settled."""
    P = json.load(open(os.path.join(o.ROOT, "data", "peaks.json"), encoding="utf-8")); P = P if isinstance(P, list) else P["peaks"]
    peak = next(q["peak"] for q in FILMS.values() if q["route"] == route)          # some route files do not name their peak
    for f in glob.glob(os.path.join(o.CAMPS, "*.json")):
        d = json.load(open(f, encoding="utf-8"))["routes"].get(route)
        if not d: continue
        w = next(w for w in d["waypoints"] if w["id"] == "summit")["proposal"]; s = next((p.get("summit") for p in P if p["id"] == peak), None)
        return (s["lat"], s["lon"]) if s and s["kind"] != "earlier-point" else (w["lat"], w["lon"])
    raise SystemExit(f"{route}: no summit")

def make(i):
    q = FILMS[i]; name = q["title"]; P = json.load(open(os.path.join(o.ROOT, "data", "peaks.json"), encoding="utf-8")); P = P if isinstance(P, list) else P["peaks"]; p = next(z for z in P if z["id"] == q["peak"]); ter = o.Terrain(q["peak"])
    lat, lon = node(q["route"]); x, y = ter.local(lat, lon); g = np.linspace(-.35, .35, 141); X, Y = np.meshgrid(x + g, y + g); Z = ter.at(X, Y); k = np.unravel_index(Z.argmax(), Z.shape); S = [round(ter.lat0 + Y[k] / 110.8, 6), round(ter.lon0 + X[k] / (111.32 * np.cos(np.radians(ter.lat0))), 6)]
    an = os.path.join(o.HERE, "approx", q["route"] + ".anchors.json"); an = json.load(open(an, encoding="utf-8")) if os.path.exists(an) else {}
    if an.get("summit_decided") and not an.get("keep_aim"): S = an["summit_at"]; x, y = (float(v) for v in ter.local(*S)); g = np.linspace(-.12, .12, 49); X, Y = np.meshgrid(x + g, y + g); Z = ter.at(X, Y)     # a decided published point: its place, and the height of the top beside it
    if q.get("summit_fixed"): S = q["summit_fixed"]["at"]; Z = np.array([q["summit_fixed"]["m"] / 1000])
    n = len(name); W = {"16x9": {2: .19}.get(n, min(.60, .068 * n)), "9x16": {2: .36}.get(n, .76)}; W.update(q.get("title_width", {})); T = q.get("seconds", 24)
    s = dict(id=i, peak=q["peak"], route=q["route"], summit=S, summit_m=round(float(Z.max()) * 1000), fps=24, seconds=T, title_until=8, nearest_rock_km=q.get("rock", 7), least_sky=.05, test_still_seconds=q["still"], cloud=q["cloud"], light=q["light"], sun_stands_for=q["when"] + " local time")
    if q.get("one_piece"): s["one_piece_from"] = q["one_piece"]
    if "least_lead" in q: s["least_lead"], s["why_least_lead"] = q["least_lead"], q["why_lead"]
    d0 = dt.datetime.fromisoformat(q["when"]); z = sun.ZONE.get(q["peak"], 5.75); s["sun"] = [dict(zip(("t", "azimuth", "height"), (t, *(round(v, 2) for v in sun.position(d0 - dt.timedelta(hours=z), ter.lat0, ter.lon0))))) for t, d0 in ((0, d0), (T, dt.datetime.fromisoformat(q.get("when_end", q["when"]))))]
    if "when_end" in q: s["sun_stands_for"] += f", moving on to {q['when_end'][11:]} by the end"
    if q.get("on_hold"): s = dict(on_hold=q["on_hold"], **s)
    if q.get("plume"): s["plume"] = q["plume"]
    if "plume_length" in q: s["plume_length_m"] = q["plume_length"]
    if "plume_toward" in q: s["plume_toward_degrees"] = q["plume_toward"]          # where the snow blows to, not where the wind comes from
    if q.get("cloud_layers"): s["cloud_layers"] = q["cloud_layers"]
    if "arc" in q: s["arc"] = dict(zip(("from", "to"), q["arc"])); s["test_stills_seconds"] = q["stills"]
    s["keys"] = [dict(t=k["t"], **({} if "arc" in q else {"bearing": k["b"]}), km=k["km"], alt=k["alt"], hfov={"16x9": k["fov"][0], "9x16": k["fov"][1]}, summit_at={sh: ([round(gap(name, W[sh], sh, q.get("near", .5)), 4), (.37, .385)[j]] if k.get("at") is None else k["at"][j]) for j, sh in enumerate(("16x9", "9x16"))}) for k in q["keys"]]
    json.dump(s, open(os.path.join(o.HERE, "shots", i + ".json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    for sh in ("16x9", "9x16"):
        v = sh == "9x16"; foot = .408 if not v else .413; h = f"{q.get('height', p['elevationM']):,.0f} " + ("METRES" if not (v and n == 2) else "m"); right = .5 + W[sh] / 2 + .03
        hc = dict(kind="height", text=h, start=1.0 if v else 2.6, end=5.2 if v else 7.0); hc.update(dict(x=right, y=foot, align="left") if (n == 2 or (not v and right < .78)) else dict(y="auto"))
        if q.get("height_at"): hc.pop("x", None); hc.update(q["height_at"][sh])          # a long name over pale snow: the height goes beside the title or on the sky, never on the face
        at = q.get("title_at", {}).get(sh)          # the title stands a little beside the middle or higher, so that the mountain leaves every letter readable (title_check.wrong); the height goes with it, the camera does not
        if at: hc.update({c: round(hc[c] + at[t] - v0, 4) for c, t, v0 in (("x", "x", .5), ("y", "foot", foot)) if isinstance(hc.get(c), (int, float))})
        cr = source(q["peak"], q.get("imagery_years")) + "\n" + osm("Route") + (" Dashed line: our approximation." if q["approx"] else "") + " 3D visualisation.\n" + ("Fine rock and snow detail, smoothing of the snow surface, and cloud are illustrative." if q.get("smoothed") else HON)
        if v: cr = "Terrain: NASA HMA 8 m (Shean 2017),\nCopernicus DEM. " + imagery(q["peak"], q.get("imagery_years")).replace("modified ", "modified\n") + "\n" + osm("Route") + ("\nDashed line: our approximation. 3D visualisation." if q["approx"] else "\n3D visualisation.") + ("\nFine rock and snow detail, smoothing of the\nsnow surface, and cloud are illustrative." if q.get("smoothed") else "\nFine rock and snow detail\nand cloud are illustrative.")
        if "from_map" in q:                                            # nothing solid is drawn: the route is ours, and OpenStreetMap is credited only for the points it gave ("" = none)
            m_ = q["from_map"]; nl = "\n" if v else " "; was = "\n" + osm("Route") + nl + "Dashed line: our approximation. 3D visualisation."; assert was in cr and not o.route(q["route"], ter)[0], i
            cr = cr.replace(was, "\nDashed route: our approximation, not mapped." + nl + osm(m_).replace(": ", ":" + (nl if m_ else " ")) + (" " if m_ or not v else "\n") + "3D visualisation.")
        if q.get("summit_shape"): cr += ("\n" if v else " ") + (q["summit_shape"].replace(": ", ":\n") if v else q["summit_shape"])
        if q.get("snow"):                                              # new films from January 2027: the day of the light and the day of the snow map are both named, so nobody takes them for one moment
            day = dt.datetime.fromisoformat(q["when"]); cr += f"\nLight as on {day.day} {day:%B}" + (".\nSnow cover as on " if v else ", snow cover as on ") + q["snow"] + "."
        a, b = q["draw"]; end = T - 3.1; assert end - .5 - a - b >= 4 - 1e-6, (i, "the whole route must stay up four seconds")
        pl = dict(peak=q["peak"], title=dict(text=name, start=.2 if v else 1.0, end=5.5 if v else 7.5, reveal=1.2 if v else 2.5, width=W[sh], **({} if at else {"foot": foot}), light=q["tone"], **({"plume": True} if q.get("title_plume") else {}), **(at or {})), summit_label=dict(text=q["label"], start=a + b, end=T + .4),
                  route=dict(id=q["route"], start=a, draw_seconds=b, end=end, camps=q["camps"], **({"approximate": True} if q["approx"] else {}), **({"hidden": q["hidden"]} if q.get("hidden") else {}), **({"heights": q["heights"]} if q.get("heights") else {}), **({} if q.get("summit_fixed") else {"climbing_order": True}), **({"on_line": q["on_line"]} if q.get("on_line") else {}), **({"one_more": 1} if q.get("one_more") else {}), **({"steady": True} if sh in q.get("steady", []) else {}), **({"approx_side": q["approx_side"][sh]} if q.get("approx_side", {}).get(sh) else {}), **({"side": {k: (z_[sh] if isinstance(z_, dict) else z_) for k, z_ in q["side"].items() if not isinstance(z_, dict) or sh in z_}} if q.get("side") else {})),
                  captions=[hc, dict(kind="note", start=a, end=end - .2, text=q["note"][1 if v else 0], y=.6, size=28 if v else 22, **({} if q.get("summit_fixed") else {"with_line": True})), dict(kind="credit", text=cr, start=end + .05, end=T + .6, **({"y": round(.645 - cr.count("\n") * 25 * 1.4 / 1920, 4)} if v else {}))])
        if q.get("neighbours"): pl["neighbours"] = q["neighbours"]
        if q.get("hidden"): pl["captions"].insert(2, dict(kind="faint", start=a, end=end - .2, text=o.FAINT, y=.55))
        old = os.path.join(o.HERE, "shots", f"{i}-{sh}-plan.json")          # keep where check_text.py --fix put an unchanged note
        if os.path.exists(old):
            w = [c for c in json.load(open(old, encoding="utf-8"))["captions"] if c["kind"] in ("note", "faint") and "x" in c]
            for c in pl["captions"]:
                for z_ in w:
                    if (z_["kind"], z_["text"]) == (c["kind"], c["text"]): c.update({k_: z_[k_] for k_ in ("x", "y")})
        json.dump(pl, open(os.path.join(o.HERE, "shots", f"{i}-{sh}-plan.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    a = os.path.join(o.HERE, "approx", q["route"] + ".json"); L = [f"# {q['label']}: where the route line comes from", "", f"Film `{i}`, route `{q['route']}`. For films only, not for navigation.", ""]; pc, km, _ = o.route(q["route"], ter)
    L += [f"- **Solid, mapped:** {km:.1f} km on the map, OpenStreetMap, as fetched for `camp-positions/`. Community-mapped, not surveyed."] if pc else ["- **Solid, mapped:** none. No open map of this route was found."]
    if q["route"] in MAP_TAGS and pc: L += [f"- **What the map says about the solid line:** {MAP_TAGS[q['route']]}."]
    if os.path.exists(a) and json.load(open(a, encoding="utf-8")).get("follow_map"): L += [f"- **Solid, shared with another mapped route:** {json.load(open(a, encoding='utf-8'))['follow_map']['why']}."]
    if q["approx"]:
        A = json.load(open(a, encoding="utf-8")); L += [f"- **Dashed, to {s_['to']}** (certainty: {s_['sure']}): {s_['basis']}. Sources: {'; '.join(s_['sources'])}." for s_ in A["sections"]] + [f"- **Left out:** {s_}." for s_ in A["left_out"]]
    elif os.path.exists(a): L += [f"- **Left out:** {s_}." for s_ in json.load(open(a, encoding="utf-8"))["left_out"]]
    L += ["", f"Sun: calculated for {q['when'].replace('T', ' ')} local time{', moving on to ' + q['when_end'][11:] + ' during the shot' if 'when_end' in q else ''}. Snow, rock detail and cloud are illustrative."]; open(os.path.join(o.HERE, "shots", i + "-sources.md"), "w", encoding="utf-8").write("\n".join(L) + "\n")
    print("built", i, "sun", s["sun"][0])

if __name__ == "__main__":
    for i in sys.argv[1:]: make(i)
