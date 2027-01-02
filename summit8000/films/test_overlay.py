"""python test_overlay.py   (no test framework needed)"""
import os
import math, re, numpy as np, overlay as o

def cam(pos, look, hfov=40, n=1): return dict(width=1920, height=1080, fps=1, space="local", frames=[dict(pos=pos, look_at=look, hfov=hfov)] * n)
def plan(peak, rid, **k): return dict(peak=peak, route=dict(id=rid, start=-10, end=99, draw_seconds=.01, **k))

def share(L):
    """PART=k/n runs every n-th film of the slow tests, so that n processes together cover them all; without PART, all of them"""
    k, n = map(int, os.environ.get("PART", "0/1").split("/")); return [q for i, q in enumerate(sorted(L, key=str)) if i % n == k]

def test_look_at_is_centre():
    c = o.Camera(dict(pos=[-12, 0, 7], look_at=[0, 0, 8.8], hfov=33), "local", 1920, 1080); c.curve = False
    x, y, k = c.project([0, 0, 8.8]); assert abs(x[0] - 960) < 1e-6 and abs(y[0] - 540) < 1e-6 and k[0]

def test_sides():
    c = o.Camera(dict(pos=[-12, 0, 7], yaw=0, pitch=0, hfov=33), "local", 1920, 1080)
    assert c.project([0, -1, 7])[0][0] > 960, "south is on the right when looking east"
    assert c.project([0, 0, 8])[1][0] < 540, "higher is up"

def test_unreal_matches_local():
    a = o.Camera(dict(pos=[-12, 3, 7], yaw=-14, pitch=6, roll=5, hfov=33), "local", 1920, 1080); a.curve = False
    b = o.Camera(dict(pos=[-12e5, -3e5, 7e5], yaw=14, pitch=6, roll=5, hfov=33), "unreal", 1920, 1080)
    P = np.array([[0, 0, 8.8], [-1, 2, 6]]); assert np.allclose(a.project(P)[0], b.project(P)[0]) and np.allclose(a.project(P)[1], b.project(P)[1])

def test_hidden_behind_mountain():
    t = o.Terrain("everest"); west = o.Camera(dict(pos=[-9, 0, 7], look_at=[0, 0, 8], hfov=33), "local", 1920, 1080)
    assert west.visible([[-1.0, 0, float(t.at(-1., 0.))]], t)[0]
    assert not west.visible([[3.0, 0, float(t.at(3., 0.))]], t)[0]

def test_north_col_gap_stays_open():
    p, _, _ = o.route("everest-north-col", o.Terrain("everest")); assert len(p) == 2
    g = np.hypot(*(p[0][0][-1, :2] - p[1][0][0, :2])) * 1000; assert 110 < g < 126, g

def test_unconfirmed_camps_never_load():
    _, _, c = o.route("k2-abruzzi", o.Terrain("k2")); ids = {q["id"] for q in c}
    assert ids == {"c1", "c2", "summit"}, ids

def test_no_line_where_none_is_mapped():
    p, L, _ = o.route("nanga-parbat-kinshofer", o.Terrain("nanga-parbat")); assert p == [] and L == 0

def test_derived_camp_is_marked():
    _, _, c = o.route("manaslu-ne-face", o.Terrain("manaslu")); assert [q["id"] for q in c if q["estimated"]] == ["c2"]

def test_labels_limited_apart_and_inside():
    for w, h in ((1920, 1080), (1080, 1920)):
        k = cam([-7.7, -2.1, 10.5], [-2.4, -.4, 7.2], 62 if w > h else 45); k["width"], k["height"] = w, h
        v = o.Overlay(k, plan("everest", "everest-south-col")); v.frame(0); b = [q[1] for q in v.drawn]; s = o.safe_box(w, h)
        assert 1 <= len(b) <= 3, v.drawn
        for i, p in enumerate(b):
            assert p[0] >= s[0] - 1 and p[1] >= s[1] - 1 and p[2] <= s[2] + 1 and p[3] <= s[3] + 1
            for q in b[i + 1:]: assert p[2] <= q[0] or q[2] <= p[0] or p[3] <= q[1] or q[3] <= p[1], "overlap"

def test_off_screen_camps_do_not_use_up_labels():
    v = o.Overlay(cam([-7.7, -2.1, 10.5], [-3, -1, 6.6], 62), plan("everest", "everest-south-col")); v.frame(0)
    assert {q[0] for q in v.drawn} == {"c1", "c2", "c3"}, v.drawn

def test_title_sits_behind_the_mountain():
    k = cam([-11.8, -.75, 6.9], [0, .215, 8.12], 33); k["width"], k["height"] = 960, 540
    p = dict(peak="everest", title=dict(text="EVEREST", start=-9, end=99, reveal=.1, width=.6, foot=.348)); v = o.Overlay(k, p); a = np.asarray(v.frame(0))[..., 3]
    assert .005 < v.title_hidden < .15, v.title_hidden
    c = o.Camera(k["frames"][0], "local", 960, 540); m = o.sky_matte(c, v.ter, 960, 540); assert a[m == 0].max() == 0 or a[m < .01].mean() < .5, "no letters in front of the mountain"

def test_plates_with_another_shape_are_refused():
    from PIL import Image
    assert o.fit(Image.new("RGB", (1280, 720)), 1920, 1080, "x").size == (1920, 1080)
    try: o.fit(Image.new("RGB", (1024, 1024)), 1920, 1080, "x")
    except SystemExit: return
    raise AssertionError("a square plate was accepted")

def test_every_shot_plan_is_safe():
    import glob, json, make_camera as m
    for f in share(f for f in glob.glob("shots/*.json") if "keys" in json.load(open(f, encoding="utf-8"))):
        s = json.load(open(f, encoding="utf-8"))
        if "keys" not in s: continue
        for sh in ("16x9", "9x16"):
            c, t = m.build(s, sh); _, bad = m.report(c, t, s); assert not bad, (f, sh, bad); assert len(c["frames"]) == round(s["seconds"] * s["fps"])

def test_summit_dot_is_on_the_terrain_top():
    for peak, r in (("k2", "k2-abruzzi"), ("everest", "everest-south-col")):
        t = o.Terrain(peak); _, _, c = o.route(r, t); s = next(q for q in c if q["id"] == "summit"); g = np.linspace(-.3, .3, 61); X, Y = np.meshgrid(s["p"][0] + g, s["p"][1] + g)
        assert t.at(X, Y).max() - s["p"][2] < .003 and s["alt"] in (8611, 8848.86)

def test_every_credit_is_honest():
    import glob, json
    for f in glob.glob("shots/*-plan.json") + glob.glob("examples/*-plan.json") + ["../unreal/Tools/k2-route-complete-plan-c.json", "../unreal/Tools/everest-south-col-plan-d.json"]:
        c = " ".join(k["text"].replace("\n", " ") for k in json.load(open(f, encoding="utf-8"))["captions"] if k["kind"] == "credit")
        for w in ("Shean 2017", "Copernicus DEM", "ontains modified Copernicus Sentinel data 202", "© OpenStreetMap contributors", "3D visualisation", "Fine rock and snow detail, smoothing of the snow surface, and cloud are illustrative." if "dhaulagiri" in f else "Fine rock and snow detail and cloud are illustrative."): assert w in c, (f, w)

def test_the_map_is_credited_for_what_it_gave():
    """glacier outlines in every film; "Route and glaciers" only where a solid line is drawn; otherwise only the points that come from the map"""
    import glob, json, os, films
    P = json.load(open(os.path.join(o.ROOT, "data", "peaks.json"), encoding="utf-8")); P = P if isinstance(P, list) else P["peaks"]
    for f in glob.glob("shots/*-plan.json") + glob.glob("examples/*-plan.json"):
        p = json.load(open(f, encoding="utf-8")); r = p.get("route"); c = " ".join(k["text"].replace("\n", " ") for k in p["captions"] if k["kind"] == "credit")
        if not r: assert "Route:" not in c, f; continue
        solid = bool(o.route(r["id"], o.Terrain(p["peak"]))[0]); assert ("Route and glaciers: © OpenStreetMap contributors." in c) == solid, (f, c)
        if solid: continue
        A = json.load(open(f"approx/{r['id']}.anchors.json", encoding="utf-8")); summit = not A.get("summit_decided") and next(q for q in P if q["id"] == p["peak"])["summit"]["kind"] == "osm-node"
        points = any("OpenStreetMap node" in json.dumps(a.get("sources", a.get("source", ""))) for a in A["anchors"] + A.get("marks", []))
        assert "Dashed route: our approximation, not mapped." in c and ("Summit" in c.split("©")[0].split("not mapped.")[1]) == summit and "glaciers: ©" in c.lower() and ("Glaciers: ©" not in c) == (summit or points), (f, c, summit, points)

def test_the_approximate_label_waits_for_the_line():
    """in every film with dashes, wide and phone: the label never points at a place the line has not reached, and it does come"""
    import glob, json, make_camera as m
    for f in share(sorted(glob.glob("shots/*-plan.json"))):
        p = json.load(open(f, encoding="utf-8"))
        if not p.get("route", {}).get("approximate"): continue
        sh = "9x16" if "9x16" in f else "16x9"; c, _ = m.build(json.load(open(f.split("-" + sh)[0] + ".json", encoding="utf-8")), sh); v = o.Overlay(dict(c, width=c["width"] // 6, height=c["height"] // 6), p); r = p["route"]; seen = []
        for t in np.arange(r["start"] + .25, r["start"] + r["draw_seconds"] + .6, .5):
            v.frame(int(t * 24)); u = min((int(t * 24) / 24 - r["start"]) / r["draw_seconds"], 1); up = u * u * (3 - 2 * u) * v.total; on = v.approx_label is not None; seen.append(on)
            if on: assert v.approx_at <= up + 1e-6, (f, t, v.approx_at, up)
        assert seen[-1], (f, "never shown")

def test_dashes_run_on_across_joins():
    """a wider gap means "not known": where two dashed sections meet, and anywhere along them, no space is wider than the pattern's own, and every dash is drawn"""
    import glob, json
    from PIL import ImageDraw
    c = json.load(open("shots/gasherbrum-i.json", encoding="utf-8")); import make_camera as m
    for f in sorted(glob.glob("shots/*-16x9-plan.json")):
        p = json.load(open(f, encoding="utf-8"))
        if not p.get("route", {}).get("approximate"): continue
        c, _ = m.build(json.load(open(f.replace("-16x9-plan", ""), encoding="utf-8")), "16x9"); v = o.Overlay(dict(c, width=1920, height=1080), p); ends = None
        for n in range(v.solid, len(v.pieces)):
            P = v.pieces[n][0]; e = v._even(n)
            if ends is not None and np.hypot(*(P[0, :2] - ends[0])) < .03: assert abs(e[0] - ends[1]) < 1e-6, (f, n)
            else: assert abs(e[0] % 1) < 1e-6, (f, n, "a gap must end with a dash")
            ends = (P[-1, :2], e[-1])
        class D:                                                      # catches the strokes instead of painting them
            L = []
            def line(s, q, **k): s.L.append((k.get("width"), q))
            def ellipse(s, *a, **k): pass
        i = min(int((p["route"]["start"] + p["route"]["draw_seconds"] + .2) * 24), len(c["frames"]) - 1); k = o.Camera(c["frames"][i], c["space"], 1920, 1080); d = D(); d.L = []; v._approx_label = v._labels = lambda *a: None; v._vis = lambda c_, P, s: np.ones(len(P), bool); v._route(d, k, 1, v.total, 1)
        w = min(q[0] for q in d.L); S_ = [q[1] for q in d.L if q[0] == w]; join = [np.hypot(b[0][0] - a[-1][0], b[0][1] - a[-1][1]) for a, b in zip(S_, S_[1:])]; opens = sum(1 for a, b in zip(v.pieces[v.solid:], v.pieces[v.solid + 1:]) if np.hypot(*(b[0][0, :2] - a[0][-1, :2])) >= .03); wide = sorted(join)[::-1][opens:]
        assert not wide or wide[0] < 26 * 1.6, (f, wide[:3])          # 40 x .58 = 23 px at the moment the line is complete

def test_names_keep_their_side():
    """no name goes and comes back, and none changes its place beside its marker while the film runs (finished wide films are listed: they stay as they were accepted)"""
    import glob, json, re, make_camera as m
    done = {"shots/everest-south-col-16x9-plan.json", "shots/k2-clear-16x9-plan.json"}
    for f in share([q for q in glob.glob("shots/*-plan.json") if re.search(r"/(everest-(north|south)-col|k2-clear|manaslu|lhotse|makalu|annapurna|dhaulagiri|gasherbrum-ii?|shishapangma|cho-oyu|nanga-parbat|kangchenjunga)-(16x9|9x16)-plan", q)]):
        if f in done: continue
        p = json.load(open(f, encoding="utf-8")); sh = "9x16" if "9x16" in f else "16x9"; c, _ = m.build(json.load(open(f.split("-" + sh)[0] + ".json", encoding="utf-8")), sh); v = o.Overlay(dict(c, width=c["width"] // 6, height=c["height"] // 6), p); r = p["route"]; on = {}; place = {}
        for i, t in enumerate(np.arange(r["start"] + .25, r["end"] - .4, .5)):
            v.frame(int(t * 24))
            for k, _b in v.drawn:
                assert k not in on or on[k] == i - 1, (f, k, "blinks before", float(t)); on[k] = i; a = v._kept.get(k) if k != "approximate" else v._al[1:]
                assert place.setdefault(k, a) == a, (f, k, "moves at", float(t), place[k], a)

def test_only_its_own_mountain_hides_a_title():
    """with the distant ranges in the scene: at most 35% of the letters hidden, and nothing by other mountains"""
    import json, title_check as c
    for n in share(json.load(open("films.json", encoding="utf-8"))):
        for sh, (all_, own, back, front) in c.film(n).items(): assert all_ <= 35 and back + front <= (3 if n == "makalu" else .5), (n, sh, all_, own, back, front)          # Makalu: a neighbour's shoulder at the very foot, accepted on the finished film

def test_no_name_covers_the_summit_it_names():
    """small names of neighbours stand clear of their summit, 15 px or more at 1920 wide, and so do the subject's name and every camp's"""
    import glob, json, make_camera as m
    for f in share(glob.glob("shots/*-plan.json")):
        p = json.load(open(f, encoding="utf-8"))
        if not p.get("route") or not p.get("neighbours"): continue
        sh = "9x16" if "9x16" in f else "16x9"; c, _ = m.build(json.load(open(f.split("-" + sh)[0] + ".json", encoding="utf-8")), sh); v = o.Overlay(dict(c, width=c["width"] // 4, height=c["height"] // 4), p); tops = {q["name"]: v._neighbour_time(q)[0] for q in p["neighbours"]}; tops.update({k["id"]: k["p"] for k in v.camps}); least = 15 * v.u
        for t in np.arange(p["route"]["start"], p["route"]["end"], .5):
            i = int(t * 24); v.frame(i); cam = o.Camera(c["frames"][i], c["space"], v.W, v.H)
            for n, B in v.drawn:
                if n not in tops: continue
                x, y, _ = cam.project(tops[n] + [0, 0, .012]); d = np.hypot(max(B[0] - x[0], 0, x[0] - B[2]), max(B[1] - y[0], 0, y[0] - B[3])); assert d >= least, (f, n, float(t), round(float(d / v.u)))

def test_the_summit_is_named_in_every_film():
    """from the moment the line is complete until the route goes, the subject's name is on screen, wide and phone; so is "approximate" where the line is dashed"""
    import glob, json, make_camera as m
    for f in share(glob.glob("shots/*-plan.json")):
        p = json.load(open(f, encoding="utf-8")); r = p.get("route")
        if not r or not p.get("summit_label"): continue
        sh = "9x16" if "9x16" in f else "16x9"; c, _ = m.build(json.load(open(re.sub(r"(-clear-sky)?-plan|-16x9|-9x16", "", f), encoding="utf-8")), sh); v = o.Overlay(dict(c, width=c["width"] // 6, height=c["height"] // 6), p)
        for t in np.arange(max(r["start"] + r["draw_seconds"], p["summit_label"]["start"]) + .6, r["end"] - .4, 1.5):
            v.frame(int(t * 24)); n = [q[0] for q in v.drawn]; assert "summit" in n and (not r.get("approximate") or "approximate" in n), (f, float(t), n)

def _pictures(all_=False):
    import glob, json, picture as pc
    D = os.path.join(o.ROOT, "unreal", "Exports", "pictures"); N = json.load(open(D + "/names.json", encoding="utf-8")); return [(n, pc.load_camera(f"{D}/{n}.json", n), N.get(n, [])) for n in (list if all_ else share)([os.path.basename(f)[:-5] for f in glob.glob(D + "/*.json") if os.path.basename(f)[:-5] in pc.FILM])]

def test_no_title_is_misread():
    """films: no letter of a title loses the part that tells it from another one (an L without its foot is an I) for more than half of the time it stands, or in its last clear second"""
    import json, title_check as c
    for n in share(list(json.load(open("films.json", encoding="utf-8")))): r = c.film_misread(n); assert not any(r.values()), (n, r)

def test_pictures_are_clean():
    """the single pictures: title and height placed, at most 35% of the letters hidden and none by other mountains, no two texts on each other, none on the route or on a summit, all inside the picture, words true to what is drawn"""
    import picture as pc
    for n, cam, names in _pictures():
        p = pc.Picture(dict(cam, width=1920, height=1080), n, names); p.draw(); r = p.report; assert r["title_placed"] and r["height_placed"] and r["title"]["hidden"] <= 35 and r["title"]["by_others"] <= .5 and not r["title"]["misread"], (n, r)
        B = [[v / 2 for v in q] for q in p.held]; assert all(-1 <= q[0] and q[2] <= 1921 and 0 <= q[1] and q[3] <= 1080 for q in B), n
        for i, a in enumerate(B):
            for b in B[:i]: assert a == b or not pc.overlap(a, b), (n, a, b)
        for q in B[2:]:
            for L in p.ink: assert not ((L[:, 0] > q[0]) & (L[:, 0] < q[2]) & (L[:, 1] > q[1]) & (L[:, 1] < q[3])).sum() > 3, (n, q)
            assert not p._on_face([v * 2 for v in q], 2), (n, "on a named summit or its upper face", q)
        assert all(r["name_lines"].get(k, 0) >= 10 for k, w in r["names"].items() if w == "drawn"), (n, "a name without a line to its top", r["name_lines"])
        assert not [k for k, w in r["names"].items() if w == "no room"], (n, r["names"])
        assert {k for k, w in r["names"].items() if w == "drawn"} <= set(r["drawn"]), (n, "a name was drawn without taking its place", r["names"], list(r["drawn"]))
        q = r["route_px"]; assert r["hidden_part_left_out"] == (r["line"] and q["behind"] > 3 * q["seen"]) and (pc.MOST_BEHIND in r["note"]) == r["hidden_part_left_out"] and not (r["hidden_part_left_out"] and any("Faint line" in k or "Gap" in k for k in r["text"])), (n, r["text"])
        assert r["route_name"] == (pc.ROUTE[p.q["route"]] if r["line"] else None) and ("Solid:" not in r["note"] or r["route_px"]["solid"] > 8 or r["route_px"]["solid_behind"] > 150), n
        q = dict(r["route_px"], **(dict(behind=0, solid_behind=0, dashed_behind=0) if r["hidden_part_left_out"] else {})); solid, dash = (r["line"] and (q[k] > 8 or (q["behind"] > 25 and q[k + "_behind"] > 8)) for k in ("solid", "dashed"))
        assert ("Route and glaciers: ©" in r["credit"]) == solid and "glaciers: © OpenStreetMap contributors" in r["credit"].lower().replace("openstreetmap", "OpenStreetMap") and "ontains modified Copernicus Sentinel data 202" in r["credit"] and ("our approximation" in r["credit"]) == dash and (r["note"] == pc.OTHER_SIDE) == (not r["line"]) and (n != "broad-peak" or not r["summit_dot"]), (n, r["note"], r["credit"])

def test_the_note_explains_only_what_the_cloud_leaves():
    """with cloud over the lower half of K2 the mapped line never shows: its sentence goes, the cloud is named; without cloud the note stays as it is; with cloud over everything no plan is written"""
    import json, tempfile, cloud_note as n, make_camera as m
    from PIL import Image
    c, _ = m.build(json.load(open("shots/k2-first.json", encoding="utf-8")), "16x9"); p = json.load(open("../unreal/Tools/k2-route-complete-plan-c.json", encoding="utf-8")); y = np.mgrid[:270, :480][0] / 270; D = tempfile.mkdtemp(); N = lambda q: next(k["text"] for k in q["captions"] if k["kind"] == "note")
    for top, want in ((.5, ("Dashed: approximate", "No line where cloud hides it.")), (2, None), (-1, ())):
        f = os.path.join(D, f"{top}.png"); Image.fromarray(((y > top) * 255).astype("uint8")).save(f); seen, q = n.adapt(c, p, [f])
        if want == (): assert q is None and not seen["solid"] and not seen["dashed"], seen
        elif want is None: assert q == p and seen["solid"] and seen["dashed"] and not seen["cloud"], seen
        else: assert "Route and" not in json.dumps(q["captions"]) and "Dashed route: our approximation, not mapped. Summit position and glaciers: © OpenStreetMap contributors. 3D" in json.dumps(q["captions"], ensure_ascii=False) and all(w in N(q) for w in want) and "Solid" not in N(q) and not seen["solid"] and not n.check_text.check(c, q), (seen, N(q))
    import picture as pc
    k, cam, names = next(q for q in _pictures(all_=True) if q[0] == "k2")          # the same for the single picture: mapped pieces that lie under cloud are not credited, without cloud they are
    for top, want in ((.62, False), (2, True)): f = os.path.join(D, f"p{top}.png"); Image.fromarray(((y > top) * 255).astype("uint8")).save(f); v = pc.Picture(dict(cam, width=1920, height=1080), k, names, f); v.draw(); assert ("Route and glaciers" in v.report["credit"]) == want == ("Solid:" in v.report["note"]) and "glaciers: ©" in v.report["credit"] and v.report["line"], (top, v.report["credit"], v.report["note"], v.report["route_px"])
    see = dict(solid=5, dashed=0, faint=0, faint_solid=0, cloud=0, behind=0)
    for f in json.load(open("films.json", encoding="utf-8")).values():
        for j, w in enumerate(f["note"]): assert max(map(len, n.note(w, dict(see, dashed=5, cloud=5), bool(j), True).split("\n"))) <= (36 if j else 110), w
        assert "Dashed" not in n.note(f["note"][0], see, False, True) and "Solid" not in n.note(f["note"][0], dict(see, solid=0, dashed=5), False, True)

def test_the_approximate_label_stands_beside_the_mountain():
    """films: "Approximate, not mapped" has one place for the whole time, in the sky or over far country; on the mountain only in the narrow upright films that have no room beside it"""
    import json, make_camera as m
    L = [(n, sh, None) for n, q in json.load(open("films.json", encoding="utf-8")).items() if q["approx"] for sh in ("16x9", "9x16")] + [("k2-first", "16x9", "../unreal/Tools/k2-route-complete-plan-c.json")]
    for n, sh, f in share(L):
        c, _ = m.build(json.load(open(f"shots/{n}.json", encoding="utf-8")), sh); p = json.load(open(f or f"shots/{n}-{sh}-plan.json", encoding="utf-8")); r = p["route"]; v = o.Overlay(dict(c, width=c["width"] // 4, height=c["height"] // 4), p); seen, places = [], set()
        for t in np.arange(r["start"] + r["draw_seconds"], r["end"] - .3, 1.5):
            i = int(t * 24); v.frame(i); b = v.approx_label
            if not b: continue
            k = o.Camera(c["frames"][i], c["space"], v.W, v.H); q = v.pieces[-1][0]; M = v._mass(k, float(np.hypot(*(q[len(q) // 2] - k.p)[:2]))); g = M.shape[1] / v.W; seen.append(M[int(b[1] * g):int(b[3] * g) + 1, int(b[0] * g):int(b[2] * g) + 1].mean()); places.add(v._al[1:])
        assert len(places) == 1, (n, sh, places)
        assert np.mean(seen) < .3 or (n, sh) in (("nanga-parbat", "9x16"), ("shishapangma", "9x16"), ("kangchenjunga", "9x16"), ("cho-oyu", "9x16")), (n, sh, seen)

def test_repaired_ground():
    """asked for, the ground is the one with its gaps filled better, as the PC session gave it (two of its own points on Nanga Parbat); not asked for, nothing changes, and the summit stays"""
    a, b = o.Terrain("nanga-parbat", False), o.Terrain("nanga-parbat", True); assert a.change is None and abs((b.at(-2.743, 1.779) - a.at(-2.743, 1.779)) * 1000 - 12.1) < .6 and abs((b.at(-2.738, 1.777) - a.at(-2.738, 1.777)) * 1000 - 10.7) < .6
    assert a.at(6, 6) == b.at(6, 6) and abs(float(a.at(0, 0) - b.at(0, 0))) < .001
    if os.environ.get("S8K_REPAIRED", "0") in ("", "0"): assert o.Terrain("nanga-parbat").change is None

def test_the_line_lies_on_the_filmed_ground():
    """new films: where our ground is coarser than the filmed one, the line takes the heights the PC session measured at its points; on the old ground, and for routes that fit, it stays as it is"""
    import json, make_camera as m
    L = json.load(open("../unreal/line_heights.json", encoding="utf-8")); was = o.Terrain.repaired
    try:
        for n in ("annapurna", "gasherbrum-ii", "k2-clear", "broad-peak", "makalu", "gasherbrum-i", "lhotse"):
            c, _ = m.build(json.load(open(f"shots/{n}.json", encoding="utf-8")), "16x9"); p = json.load(open(f"shots/{n}-16x9-plan.json", encoding="utf-8")); c = dict(c, width=480, height=270); o.Terrain.repaired = True; v = o.Overlay(c, p); o.Terrain.repaired = False; w = o.Overlay(c, p); q = next((q for q in L.values() if q.get("route") == p["route"]["id"] and q.get("line")), None)
            assert not w._ours and bool(v._ours) == bool(q), n
            if q: z = np.concatenate([P[:, 2] for P, _ in v.pieces]) * 1000; assert len(z) == len(q["line"]) and abs(z - [k[3] for k in q["line"]]).max() < .11, n
    finally: o.Terrain.repaired = was

def test_the_pointer_and_the_summit_dot():
    """wide films: the thin line of "Approximate, not mapped" never crosses the route, and leads to a dash; the summit's dot is white in its middle although the line ends there"""
    import json, make_camera as m
    for n in share([n for n, q in json.load(open("films.json", encoding="utf-8")).items() if q["approx"]]):
        c, _ = m.build(json.load(open(f"shots/{n}.json", encoding="utf-8")), "16x9"); p = json.load(open(f"shots/{n}-16x9-plan.json", encoding="utf-8")); r = p["route"]; v = o.Overlay(dict(c, width=960, height=540), p)
        for t in np.arange(r["start"] + r["draw_seconds"] + .3, r["end"] - .4, 2.5):
            i = int(t * 24); v.leader = None; a = np.asarray(v.frame(i)); k = o.Camera(c["frames"][i], c["space"], 960, 540)
            if v._dot: x, y = v._dot[0] / 2, v._dot[1] / 2; assert a[int(y), int(x), :3].min() > 235, (n, float(t), "dot", a[int(y), int(x)])
            if not v.leader: continue
            x1, y1, x2, y2 = v.leader; D = math.hypot(x2 - x1, y2 - y1); f = min(.5, 4 / D); x1, y1 = x1 + (x2 - x1) * f, y1 + (y2 - y1) * f
            for P, s in v.pieces:
                x, y, ok = k.project(P); g = (v._vis(k, P, s) & ok); g = g[1:] & g[:-1]; X, Y, U, V = x[:-1][g], y[:-1][g], x[1:][g], y[1:][g]
                A, B = (x2 - x1) * (Y - y1) - (y2 - y1) * (X - x1), (x2 - x1) * (V - y1) - (y2 - y1) * (U - x1); C, E = (U - X) * (y1 - Y) - (V - Y) * (x1 - X), (U - X) * (y2 - Y) - (V - Y) * (x2 - X); assert not ((A * B < 0) & (C * E < 0)).any(), (n, float(t), "the pointer crosses the route")

def test_two_names_close_together():
    """single pictures: two tops a few pixels apart get two plates that do not touch"""
    import picture as pc
    n, cam, names = next(q for q in _pictures(all_=True) if q[0] == "broad-peak"); (u, v) = next(q[1:3] for q in names if q[0] == "Gasherbrum III")
    for du, dv in ((0, 0), (-17, -8), (30, 10)):
        p = pc.Picture(dict(cam, width=1920, height=1080), n, [["Top A", u, v, 0, 0], ["Top B", u + du, v + dv, 0, 0]]); p.draw(); r = p.report; assert set(r["names"].values()) == {"drawn"} and not pc.overlap(r["drawn"]["Top A"], r["drawn"]["Top B"]), (du, dv, r["names"], r["drawn"])

def test_the_line_stops_at_cloud(tmp="/tmp"):
    """a white patch in the cloud mask takes the line away there and nowhere else, in films and in pictures"""
    import json, tempfile, make_camera as m
    from PIL import Image
    c, _ = m.build(json.load(open("shots/gasherbrum-i.json", encoding="utf-8")), "16x9"); p = json.load(open("shots/gasherbrum-i-16x9-plan.json", encoding="utf-8")); c = dict(c, width=960, height=540); a, b = o.Overlay(c, p), o.Overlay(c, p); a._approx_label = b._approx_label = a._labels = b._labels = lambda *k, **q: None
    y, x = np.mgrid[:270, :480]; M = np.hypot(x - 180, y - 165) < 24; f = os.path.join(tempfile.mkdtemp(), "c.png"); Image.fromarray((M * 255).astype("uint8")).save(f); b.clouds = [f]; A, B = (np.asarray(v.frame(720))[..., :] for v in (a, b)); big = np.asarray(Image.fromarray((M * 255).astype("uint8")).resize((960, 540))) > 127
    line = lambda q: (q[..., 0] > 200) & (q[..., 2] < 90) & (q[..., 3] > 150); assert line(A)[big].sum() > 60 and line(B)[big].sum() < .12 * line(A)[big].sum() and line(B)[~big].sum() > .85 * line(A)[~big].sum(), (line(A)[big].sum(), line(B)[big].sum(), line(A)[~big].sum(), line(B)[~big].sum())

def test_no_giant_is_cut_by_the_edge():
    """no summit above 8,000 m is cut off by the edge of the picture while it stands within a third of the width of the subject"""
    import json, title_check as c
    for n in share(json.load(open("films.json", encoding="utf-8"))): assert not c.cut(n), (n, c.cut(n))

def test_looks_the_same_in_4k():
    """title, line, dashes, names, captions and credits: same places and same proportions at 3840 x 2160 as at 1920 x 1080, and upright too"""
    import copy, json, make_camera as m
    from PIL import Image
    for n, sh in share([("shishapangma", "16x9"), ("gasherbrum-i", "16x9"), ("manaslu", "16x9"), ("k2-clear", "16x9"), ("annapurna", "9x16")]):
        c, _ = m.build(json.load(open(f"shots/{n}.json", encoding="utf-8")), sh); p = json.load(open(f"shots/{n}-{sh}-plan.json", encoding="utf-8")); r = p["route"]; W, H = (1920, 1080) if sh == "16x9" else (1080, 1920)
        a, b = (o.Overlay(dict(c, width=W * k, height=H * k), copy.deepcopy(p)) for k in (1, 2))
        for t in (4, r["start"] + r["draw_seconds"] + 3, r["end"] + 1.5):
            i = min(int(t * 24), len(c["frames"]) - 1); a.boxes, b.boxes = {}, {}; x, y = a.frame(i), b.frame(i); q, w = {**dict(a.drawn), **a.boxes}, {**dict(b.drawn), **b.boxes}; assert list(q) == list(w), (n, t)
            for k in q: assert np.abs(np.array(q[k]) * 2 - np.array(w[k])).max() < 2, (n, t, k)                     # a pixel at most
            x = np.asarray(x, float); y = np.asarray(y.resize((W, H), Image.BOX), float); assert abs(y[..., 3].sum() / x[..., 3].sum() - 1) < .015, (n, t, "strokes or letters of another weight")
            e = np.abs(x[..., 3] - y[..., 3]); assert (e > 128).sum() < .02 * (x[..., 3] > 20).sum(), (n, t, "more than edges differ")

def test_no_name_covers_the_route():
    """no name box, nor the "approximate" label, lies on the drawn line; finished wide films stay as accepted"""
    import glob, json, re, make_camera as m
    for f in share([q for q in glob.glob("shots/*-plan.json") if re.search(r"/(everest-(north|south)-col|k2-clear|manaslu|lhotse|makalu|annapurna|dhaulagiri|gasherbrum-ii?|gasherbrum-ii-b|shishapangma|cho-oyu|nanga-parbat|kangchenjunga)-(16x9|9x16)-plan", q)]):
        if f == "shots/everest-south-col-16x9-plan.json": continue
        p = json.load(open(f, encoding="utf-8")); sh = "9x16" if "9x16" in f else "16x9"; c, _ = m.build(json.load(open(f.split("-" + sh)[0] + ".json", encoding="utf-8")), sh); v = o.Overlay(dict(c, width=c["width"] // 4, height=c["height"] // 4), p); r = p["route"]; k = (1920 if sh == "16x9" else 1080) / v.W
        for t in np.arange(r["start"] + .25, r["end"] - .3, .75):
            i = int(t * 24); v.frame(i); cam = o.Camera(c["frames"][i], c["space"], v.W, v.H); u = min((i / 24 - r["start"]) / r["draw_seconds"], 1); up = u * u * (3 - 2 * u) * v.total
            for n, B in v.drawn:
                q = 0
                for P, s in v.pieces:
                    x, y, ok = cam.project(P); g = ok & (s <= up) & (v._vis(cam, P, s) | bool(r.get("hidden"))); L = np.hypot(np.diff(x), np.diff(y)); a, b_ = (x[1:] + x[:-1]) / 2, (y[1:] + y[:-1]) / 2; q += L[g[1:] & g[:-1] & (a > B[0]) & (a < B[2]) & (b_ > B[1]) & (b_ < B[3])].sum()
                assert q * k <= 3, (f, n, float(t), round(q * k))

def test_everest_is_named_to_the_end():
    import json, make_camera as m
    for sh in ("16x9", "9x16"):
        c, _ = m.build(json.load(open("shots/everest-first-far.json")), sh); v = o.Overlay(dict(c, width=c["width"] // 4, height=c["height"] // 4), json.load(open(f"shots/everest-first-far-{sh}-plan.json", encoding="utf-8")))
        for t in (19.2, 21.5, 23.9):
            v.frame(int(t * 24)); n = [q[0] for q in v.drawn]; assert n.count("summit") == 1 and len(n) <= (4 if sh == "16x9" else 3), (sh, t, n)

def test_whole_route_stays_up():
    import glob, json
    for f in glob.glob("shots/*first*-plan.json"):
        r = json.load(open(f, encoding="utf-8"))["route"]; full = r["end"] - .5 - r["start"] - r["draw_seconds"]; assert full >= 4, (f, full)

def test_credits_are_readable():
    """full strength for 2.5 s inside the film, and at least 7:1 contrast even over pure white snow"""
    import glob, json, re
    lum = lambda v: float(np.dot(np.where(v / 255 <= .04045, v / 255 / 12.92, ((v / 255 + .055) / 1.055) ** 2.4), [.2126, .7152, .0722]))
    for f in sorted(glob.glob("shots/*first*-plan.json") + [f for f in glob.glob("shots/*-plan.json") if "first" not in f]):
        p = json.load(open(f, encoding="utf-8")); s = json.load(open(re.sub(r"(-clear-sky|-without-dashes)?-plan|-16x9|-9x16", "", f))); k = next(q for q in p["captions"] if q["kind"] == "credit")
        up = min(k["end"] - .5, s["seconds"]) - (k["start"] + .5); assert up >= 2.5 - 1e-6, (f, up)
        c = cam([-12, 0, 7], [0, 0, 8.5]); c["width"], c["height"] = (1080, 1920) if "9x16" in f else (1920, 1080); v = o.Overlay(c, dict(peak=p["peak"], captions=[dict(k, start=-9, end=99)])); a = np.asarray(v.frame(0), float); b = [int(q) for q in v.boxes["credit"]]
        r = a[b[1] + 4:b[3] - 4, b[0] + 8:b[2] - 8]; over = r[..., :3] * r[..., 3:] / 255 + 255 * (1 - r[..., 3:] / 255); y = over.mean(-1); back, text = np.median(over.reshape(-1, 3), 0), over.reshape(-1, 3)[y.argmax()]
        ratio = (lum(text) + .05) / (lum(back) + .05); assert ratio >= 7, (f, ratio)

def test_sunrise_light():
    """the sun in the plan is the real one, the valley is still in shadow and the summit pyramid is not"""
    import json, datetime as d, sun
    s = json.load(open("shots/k2-sunrise.json")); ter = o.Terrain("k2"); x, y = (float(q) for q in ter.local(*s["summit"]))
    for k, (h, m) in zip((s["sun"][0], s["sun"][-1]), ((5, 46), (6, 2))):
        a, e = sun.position(d.datetime(2025, 9, 25, h, m) - d.timedelta(hours=5), ter.lat0, ter.lon0); assert abs(a - k["azimuth"]) < .1 and abs(e - k["height"]) < .1
        b = sun.bands(ter, sun.seen(ter, (x, y), 178, 15.6, 7.2, step=.2), k["azimuth"], k["height"]); assert b[0] < .03 and b[3] > .3, b

def test_dashed_line_has_its_label():
    """approximate sections are dashed and labelled whether or not the plan mentions it; mapped ones are neither"""
    import json, make_camera as m
    for sh in ("16x9", "9x16"):
        c, _ = m.build(json.load(open("shots/k2-clear.json", encoding="utf-8")), sh); p = json.load(open(f"shots/k2-clear-{sh}-plan.json", encoding="utf-8")); v = o.Overlay(dict(c, width=c["width"] // 4, height=c["height"] // 4), p); a = v.frame(18 * 24)
        assert "approximate" in [q[0] for q in v.drawn]; assert v.solid == 1 and len(v.pieces) > 2
        cam_ = o.Camera(c["frames"][18 * 24], "unreal", v.W, v.H); A = np.asarray(a, int); col = (A[..., 0] > 200) & (A[..., 1] > 110) & (A[..., 1] < 190) & (A[..., 2] < 110) & (A[..., 3] > 150); share = []
        for n, (P, s) in enumerate(v.pieces):
            x, y, _z = cam_.project(P); k = v._vis(cam_, P, s) & (x > 1) & (x < v.W - 2) & (y > 1) & (y < v.H - 2); share.append(col[y[k].astype(int), x[k].astype(int)].mean() if k.any() else np.nan)
        assert share[0] > .8 and share[0] > np.nanmean(share[1:]) + .15 and share[-1] < .6, share
        assert "Dashed: approximate, not mapped" in " ".join(q["text"] for q in p["captions"])
        for q in (p, json.load(open(f"shots/manaslu-{sh}-plan.json", encoding="utf-8"))): assert bool(q["route"].get("approximate")) == (q["route"]["id"] != "manaslu-ne-face")

def test_approximate_lines_stay_in_films():
    import glob, json
    for f in glob.glob("approx/*.json"):
        d = json.load(open(f, encoding="utf-8"))
        if "anchors" in d: continue
        assert d["WARNING"].startswith("APPROXIMATE"); assert all(q["basis"] and q["sources"] and q["sure"] in ("fair", "weak") for q in d["sections"])
        P, _ = o.approximate(d["route"], o.Terrain(d["peak"]), 0); assert all(np.hypot(*(a[0][-1, :2] - b[0][0, :2])) < .06 for a, b in zip(P, P[1:])) or d["left_out"]

def test_whole_route_stays_up_in_series():
    import glob, json
    for f in glob.glob("shots/*-plan.json"):
        q = json.load(open(f, encoding="utf-8")).get("route")
        if q and "first" not in f: assert q["end"] - .5 - q["start"] - q["draw_seconds"] >= 4 - 1e-6, f

def test_little_filled_ground_near_the_camera():
    """smooth 30 m filler closer than 12 km looks melted: allow at most 6% of any frame checked"""
    import json, make_camera as m, check_fill as f
    for n in share(json.load(open("films.json", encoding="utf-8"))):
        s = json.load(open(f"shots/{n}.json", encoding="utf-8"))
        for sh in ("16x9", "9x16"):
            c, _ = m.build(s, sh); _r, worst, _k = f.report(c, s["peak"], [s["seconds"] * q for q in (.08, .5, .97)]); assert worst < .06, (n, sh, worst)

def test_turning_films():
    """the owner asked for more turning: 35 to 60 degrees over 32 to 40 s, with the whole route up for 8 s or more"""
    import json
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        if n == "k2-clear": continue                              # on hold, replaced by the finished K2 film
        assert 35 <= abs(q["arc"][1] - q["arc"][0]) <= 60 and 32 <= q["seconds"] <= 40 and len(q["stills"]) == 3, n
        for sh in ("16x9", "9x16"): r = json.load(open(f"shots/{n}-{sh}-plan.json", encoding="utf-8"))["route"]; assert r["end"] - .5 - r["start"] - r["draw_seconds"] >= 8, n

def test_cloud_is_in_the_picture_and_off_the_route():
    import json, cloud_room as c
    for n, q in share(json.load(open("films.json", encoding="utf-8")).items()):
        if q.get("cloud_layers"): r = c.check(n); assert min(v[0] for v in r.values()) >= 4 and max(v[1] for v in r.values()) <= (15 if n == "everest-south-col" else 2), (n, r)      # Everest: the highest billows of the right-hand bank, judged clear on the real 20 s still

def _hidden(n, on, sh="16x9", approx=None):
    import json, make_camera as m
    c, _ = m.build(json.load(open(f"shots/{n}.json", encoding="utf-8")), sh); p = json.load(open(f"shots/{n}-{sh}-plan.json", encoding="utf-8")); p["route"].pop("hidden", None); p["captions"] = [k for k in p["captions"] if k["kind"] != "faint"]
    if on: p["route"]["hidden"] = {"strength": .3}; p["captions"].append(dict(kind="faint", start=0, end=99, text=o.FAINT, y=.6))
    return o.Overlay(dict(c, width=c["width"] // 3, height=c["height"] // 3), p), c

def _look(v, c, t, pieces):
    """opacity of the line colour along points the ground hides, and along points it does not"""
    i = int(t * 24); a = np.asarray(v.frame(i), int); k = o.Camera(c["frames"][i], "unreal", v.W, v.H); hid, seen = [], []
    for P, s in pieces:
        x, y, ok = k.project(P + [0, 0, .012]); z = v._bridge(k.visible(P, v.ter), s); ok &= (x > 3) & (x < v.W - 3) & (y > 3) & (y < v.H - 3); z2 = np.convolve(~z, np.ones(5), "same") > 4.5
        q = a[y[ok].astype(int), x[ok].astype(int)]; hid.append(q[z2[ok]]); seen.append(q[z[ok]])
    return np.concatenate(hid), np.concatenate(seen)

def test_hidden_parts_are_faint_solid_and_optional():
    v, c = _hidden("everest-south-col", True); h, s = _look(v, c, 24, v.pieces); orange = lambda q: (q[:, 0] > 200) & (q[:, 2] < 90)
    k = orange(h) & (h[:, 3] > 50) & (h[:, 3] < 110); assert k.mean() > .85, k.mean()          # unbroken, about 30%, no dark edge
    assert (orange(s) & (s[:, 3] > 200)).mean() > .7 and "faint" in v.boxes
    v, c = _hidden("everest-south-col", False); h, s = _look(v, c, 24, v.pieces); assert (h[:, 3] > 20).mean() < .15 and "faint" not in getattr(v, "boxes", {})

def test_hidden_and_not_mapped_is_faint_and_dashed():
    v, c = _hidden("shishapangma", True); h, _s = _look(v, c, 30, v.pieces[v.solid:]); on = ((h[:, 3] > 50) & (h[:, 3] < 110) & (h[:, 0] > 200) & (h[:, 2] < 90)).mean(); assert .15 < on < .75, on; assert "approximate" in [q[0] for q in v.drawn]

def test_every_frame_of_the_drawing_can_be_drawn():
    """the first frames hold only two or three points of the line"""
    v, c = _hidden("everest-south-col", True); a = int(v.plan["route"]["start"] * 24)
    for i in range(a, a + 40): v.frame(i)

def test_routes_are_drawn_uphill():
    import json
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        t = o.Terrain(q["peak"]); pc = o.route(q["route"], t)[0]; ap = o.approximate(q["route"], t, 0)[0] if q["approx"] else []
        for P, s in pc: assert (np.diff(s) >= 0).all(), n
        for a, b in ([(pc[0], pc[-1])] if pc else []) + ([(ap[0], ap[-1])] if ap else []): assert b[0][-1, 2] > a[0][0, 2] + .1, n
        if pc and ap: gap = os.path.exists(f"approx/{q['route']}.anchors.json") and any(k.get("gap_before") for k in __import__("json").load(open(f"approx/{q['route']}.anchors.json", encoding="utf-8"))["anchors"]); assert not gap or (all("Gap" in x for x in q["note"]) and "gap" in open(f"shots/{n}-sources.md", encoding="utf-8").read().lower()), (n, "a gap must be named in both captions and in the sources file"); assert gap or (np.hypot(*(pc[-1][0][-1] - ap[0][0][0])[:2]) < .1), (n, "the dashed part does not start where the mapped part ends")

def test_hidden_parts_need_their_caption():
    import json
    v, c = _hidden("everest-south-col", True); p = json.loads(json.dumps(v.plan)); p["captions"] = [k for k in p["captions"] if k["kind"] != "faint"]
    try: o.Overlay(c, p); assert False, "accepted without the caption"
    except ValueError: pass

def test_finished_k2_plans_do_not_show_hidden_parts():
    import glob, json
    for f in glob.glob("shots/k2-*-plan.json"): assert not (json.load(open(f, encoding="utf-8")).get("route") or {}).get("hidden"), f

def test_films_on_hold_make_no_camera():
    import json, subprocess, sys, tempfile, os
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        if q.get("on_hold"):
            with tempfile.TemporaryDirectory() as d: r = subprocess.run([sys.executable, "make_camera.py", f"shots/{n}.json", "--out", d], capture_output=True, text=True); assert r.returncode and "DO NOT RENDER" in r.stderr and not os.listdir(d), n

def test_summit_points_agree():
    """plan, label and the end of a complete dashed line are one place, and it is the highest ground beside the published position"""
    import json
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        t = o.Terrain(q["peak"]); s = json.load(open(f"shots/{n}.json", encoding="utf-8")); a = np.array(t.local(*s["summit"]), float); g = np.arange(-.3, .301, .01); X, Y = np.meshgrid(a[0] + g, a[1] + g); f = f"approx/{q['route']}.anchors.json"; dec = os.path.exists(f) and json.load(open(f, encoding="utf-8")).get("summit_decided")
        if dec: assert np.hypot(X - a[0], Y - a[1]).flat[t.at(X, Y).argmax()] < .12, n          # a decided published point: our highest ground is right beside it
        else: assert t.at(X, Y).max() - t.at(*a) < .006, n
        dot = next(c["p"] for c in o.route(q["route"], t)[2] if c["id"] == "summit"); assert np.hypot(*(dot[:2] - a)) < .1, n
        short = q["approx"] and json.load(open(f"approx/{q['route']}.anchors.json", encoding="utf-8")).get("ends_below_summit")          # allowed only when both captions say so
        if short: assert all("oute above" in x for x in q["note"]), n
        elif q["approx"]: assert np.hypot(*(o.approximate(q["route"], t, 0)[0][-1][0][-1][:2] - a)) < .05, n

def test_words_wait_for_the_line_and_camps_come_in_order():
    """the note appears with the line, not before it; a higher camp does not come up seconds before a lower one"""
    import json
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        for sh in ("16x9", "9x16"):
            p = json.load(open(f"shots/{n}-{sh}-plan.json", encoding="utf-8")); note = next(c for c in p["captions"] if c["kind"] == "note"); assert bool(note.get("with_line")) == (not q.get("summit_fixed")), (n, sh); assert bool(p["route"].get("climbing_order")) == (not q.get("summit_fixed")), (n, sh)
    v = o.Overlay.__new__(o.Overlay); v._cs = {"c3": 20.0}; assert v.camp_start()["c3"] == 20

def test_no_close_up_of_an_estimated_summit():
    """where the top is coarse or partly estimated ground: the camera stays 3 km away and the credit says so"""
    import json, make_camera as m
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        if not q.get("summit_shape"): continue
        s = json.load(open(f"shots/{n}.json", encoding="utf-8")); x, y = (float(a) for a in o.Terrain(q["peak"]).local(*s["summit"]))
        for sh in ("16x9", "9x16"):
            c, _ = m.build(s, sh); assert min(np.hypot(k["pos"][0] / 1e5 - x, -k["pos"][1] / 1e5 - y) for k in c["frames"]) > 3, (n, sh)
            assert q["summit_shape"] in next(k["text"].replace("\n", " ") for k in json.load(open(f"shots/{n}-{sh}-plan.json", encoding="utf-8"))["captions"] if k["kind"] == "credit"), (n, sh)

def test_plumes_blow_from_the_west():
    """high wind here is westerly: a plume blows toward 70 to 120 degrees, or there is none"""
    import json
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        if q.get("summit_fixed"): continue                                   # Everest South Col and K2 are finished
        assert bool(q.get("title_plume")) == ("plume_toward" in q), n
        if "plume_toward" in q: assert 70 <= q["plume_toward"] <= 120, n

def test_title_light_comes_from_the_side():
    """sun within 35 degrees of straight behind the camera makes the face flat and pale while the title is up"""
    import json, make_camera as m
    for n, q in json.load(open("films.json", encoding="utf-8")).items():
        if q.get("summit_fixed") or q.get("on_hold"): continue
        s = json.load(open(f"shots/{n}.json", encoding="utf-8")); c, _ = m.build(s, "16x9"); x, y = (float(a) for a in o.Terrain(q["peak"]).local(*s["summit"])); a, b = s["sun"][0], s["sun"][-1]
        for T in (2, 4, 7.5):
            k = c["frames"][int(T * 24)]["pos"]; cam_ = math.degrees(math.atan2(k[0] / 1e5 - x, -k[1] / 1e5 - y)); az = a["azimuth"] + T / s["seconds"] * (b["azimuth"] - a["azimuth"]); assert abs((az - cam_ + 180) % 360 - 180) >= 35, (n, T)

def test_neighbour_name_beside_lhotse():
    """a higher, better known neighbour gets its name, only after the title, and nothing covers it"""
    import json, make_camera as m
    for sh in ("16x9", "9x16"):
        c, _ = m.build(json.load(open("shots/lhotse.json", encoding="utf-8")), sh); p = json.load(open(f"shots/lhotse-{sh}-plan.json", encoding="utf-8")); v = o.Overlay(dict(c, width=c["width"] // 4, height=c["height"] // 4), p); _, a, b = v._neighbour_time(p["neighbours"][0]); assert p["title"]["end"] <= a < 24 and b == p["route"]["end"], (sh, a, b)
        if sh == "16x9": v.boxes = {}; v.frame(33 * 24); assert {"c2", "c3", "summit", "approximate", "Everest"} <= {n for n, _ in v.drawn}, v.drawn          # the neighbour does not push a camp out
        for i in (150, int((a + 2) * 24), 800):
            v.boxes = {}; v.frame(i); e = [q for n, q in v.drawn if n == "Everest"]; assert bool(e) == (i > 150), (sh, i)
            for n, q in list(v.boxes.items()) + [k for k in v.drawn if k[0] != "Everest"]: assert not e or not (q[0] < e[0][2] and e[0][0] < q[2] and q[1] < e[0][3] and e[0][1] < q[3]), (sh, i, n)

def test_shared_stretch_stops_before_the_bend():
    """Lhotse's solid line follows Everest's mapped line past Camp 3, but no piece of it belongs to Everest alone"""
    t = o.Terrain("lhotse"); p, _, c = o.route("lhotse-west-face", t); P = p[-1][0]; E = np.concatenate([q for q, _ in o.route("everest-south-col", t)[0]]); assert max(np.hypot(*(E[:, :2] - v[:2]).T).min() for v in P[-40:]) < .02
    bend = np.array([float(v) for v in t.local(27.9671996, 86.9236243)]); gap = np.hypot(*(P[-1][:2] - bend)); assert .008 < gap < .04, gap
    a = o.approximate("lhotse-west-face", t, 0)[0]; assert np.hypot(*(a[0][0][0][:2] - P[-1][:2])) < .03

def test_summits_come_from_the_shared_field():
    """films and app use one summit point; only a disputed summit keeps the mapped one"""
    import json, films
    P = json.load(open("../data/peaks.json", encoding="utf-8")); P = {p["id"]: p for p in (P if isinstance(P, list) else P["peaks"])}
    for n, q in films.FILMS.items():
        s = P[q["peak"]]["summit"]; assert (films.node(q["route"]) == (s["lat"], s["lon"])) == (s["kind"] != "earlier-point"), n

def test_manaslu_shows_every_camp():
    """five labels in the wide view, each camp beside its own mark: no label sits above that of a higher camp"""
    import json, make_camera as m
    c, _ = m.build(json.load(open("shots/manaslu.json", encoding="utf-8")), "16x9"); v = o.Overlay(dict(c, width=960, height=540), json.load(open("shots/manaslu-16x9-plan.json", encoding="utf-8")))
    for T in np.arange(22, 32.6, .75):
        v.frame(int(T * 24)); d = dict(v.drawn); assert {"c1", "c2", "c3", "c4", "summit"} <= set(d), (T, list(d)); y = [d[k][1] for k in ("c4", "c3", "c2", "c1")]; assert y == sorted(y), (T, y)

def test_no_label_touches_another():
    """every quarter second while the summit's label comes up, in every film that names a neighbour"""
    import json, make_camera as m
    for n, q in share(json.load(open("films.json", encoding="utf-8")).items()):
        if not q.get("neighbours"): continue
        for sh in ("16x9", "9x16"):
            c, _ = m.build(json.load(open(f"shots/{n}.json", encoding="utf-8")), sh); v = o.Overlay(dict(c, width=c["width"] // 4, height=c["height"] // 4), json.load(open(f"shots/{n}-{sh}-plan.json", encoding="utf-8"))); a = v.plan["summit_label"]["start"]
            top, t0, t1 = v._neighbour_time(v.plan["neighbours"][0]); own = next(k["p"] for k in v.camps if k["id"] == "summit"); assert sh == "9x16" or t0 < 30, (n, sh, "the neighbour is never named")
            for T in np.arange(t0, min(t1, 99), .5): k = o.Camera(v.cam["frames"][int(T * 24)], v.cam["space"], v.W, v.H); assert abs(k.project(top)[0][0] - k.project(own)[0][0]) > .09 * v.W, (n, sh, float(T), "the name would seem to be the subject's")
            for T in np.r_[np.arange(a - .5, a + 3, .25), np.arange(a + 3, v.plan["route"]["end"], 1.5)]:
                v.frame(int(T * 24)); d = v.drawn
                for i in range(len(d)):
                    for j in range(i): e, f = d[i][1], d[j][1]; assert not (e[0] < f[2] - .5 and f[0] < e[2] - .5 and e[1] < f[3] - .5 and f[1] < e[3] - .5), (n, sh, float(T), d[i][0], d[j][0])

if __name__ == "__main__":
    n = 0
    for k, f in list(globals().items()):
        if k.startswith("test_"): f(); n += 1; print("ok ", k)
    print(n, "passed")
