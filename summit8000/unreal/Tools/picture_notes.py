"""Check and caption for one single picture: how much of the ground in view is measured, how far the skyline moved, and a caption file.

  python picture_notes.py <view> <camera.json from best_view.py> [picture.png outdir]
With a picture it also writes <outdir>/<view>.png, <view>-credit.jpg (small credit line) and <view>.txt (caption)."""
import datetime, json, math, os, re, sys
import cv2, numpy as np
from scipy.ndimage import map_coordinates as mc
NAME, CAM = sys.argv[1:3]; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; n, c = 4033, 2016
V = json.load(open(D + "Generated/best_specs.json"))[NAME]; P = V["level"]; meta = json.load(open(D + "../terrain/unreal/%s_unreal.json" % P)); s = meta["extentKm"] * 1000 / (n - 1)
raw = np.fromfile(D + "Generated/%s_4033.f32" % P, "<f4").reshape(n, n); h = raw.copy(); g = np.unpackbits(np.load(D + "Generated/gapcheck/%s.npz" % P)["good"])[:n * n].reshape(n, n).astype(np.float32); hand = 0
for f in (D + "Generated/%s_knob.npz" % P, D + "Tools/ground_patches/%s.npz" % P):
    if os.path.exists(f):
        z = np.load(f); g.ravel()[z["cell"]] = 0; hand += len(z["cell"])
        if "knob" in f: h.ravel()[z["cell"]] = z["height"]
fine = np.fromfile(D + "Generated/%s_patch.f32" % P, "<f4").reshape(n, n); J = json.load(open(CAM)); q = J["frames"][0]; cam = np.array(q["pos"]) / 100
y0, p = math.radians(q["yaw"]), math.radians(q["pitch"]); W, H = 384, 216; F = W / 2 / math.tan(math.radians(q["hfov"] / 2))
fw = np.array([math.cos(p) * math.cos(y0), math.cos(p) * math.sin(y0), math.sin(p)]); rt = np.array([-math.sin(y0), math.cos(y0), 0]); up = np.cross(fw, rt); up *= np.sign(up[2])
t = np.arange(100, 22000, 8.0); near = np.zeros((H, W)); state = np.full((H, W), -1.0); hgt = np.zeros((H, W))
for x in range(W):
    d = fw * F + rt * (x + .5 - W / 2) + up * (H / 2 - np.arange(H)[:, None] - .5); hl = np.hypot(d[:, 0], d[:, 1])[:, None]; d = d / hl
    X, Y = cam[0] + d[H // 2, 0] * t, cam[1] + d[H // 2, 1] * t; Z = mc(h, [Y / s + c, X / s + c], order=1, cval=-1e4)
    for y in range(H):
        k = np.argmax(cam[2] + d[y, 2] * t < Z)
        if cam[2] + d[y, 2] * t[k] < Z[k]: near[y, x] = t[k]; state[y, x] = g[int(round(Y[k] / s + c)), int(round(X[k] / s + c))]; hgt[y, x] = Z[k]
ground = state >= 0; km = V["km"] * 1000; own = ground & (abs(near - km) < 5000); share = 100 * state[own].mean()
top = hgt[own].max(); upper = own & (hgt > top - 500); share500 = 100 * state[upper].mean()
u = np.linspace(-W / 2, W / 2, 1600); B = np.arctan2(fw[1] * F + rt[1] * u, fw[0] * F + rt[0] * u); tt = np.arange(km - 4500, km + 4500, 2.0); X, Y = cam[0] + np.outer(np.cos(B), tt), cam[1] + np.outer(np.sin(B), tt); ins = np.maximum(abs(X), abs(Y)) < 4850
sil = lambda G, st: (lambda a: (a.max(1), a.argmax(1)))(np.where(ins, (mc(G, [Y / st + c, X / st + c], order=1) - cam[2]) / tt, -9))
(a0, i0), (a1, _) = sil(h, s), sil(fine, 2.5); ok = a0 > -5; m = ((a1 - a0) * tt[i0])[ok]
print("%s: ground of the mountain in view measured %.0f%%, its top 500 m %.0f%%; skyline 95%% within %.1f m, most %.1f m; %d cells put right by hand" % (NAME, share, share500, np.percentile(abs(m), 95), abs(m).max(), hand))
vis = np.zeros((H, W, 3), np.uint8); vis[~ground] = (200, 150, 90); vis[ground & (state > .5)] = (90, 160, 90); vis[ground & (state <= .5)] = (60, 60, 210); cv2.imwrite(D + "Renders/tests/measured_%s.png" % NAME, cv2.resize(vis, (960, 540), interpolation=cv2.INTER_NEAREST))
if len(sys.argv) > 4:
    PNG, OUT = sys.argv[3:5]; os.makedirs(OUT, exist_ok=True); im = cv2.imread(PNG); cv2.imwrite(OUT + "/%s.png" % NAME, im)
    title = {"k2": "K2", "annapurna-i": "Annapurna I", "gasherbrum-i": "Gasherbrum I", "gasherbrum-ii": "Gasherbrum II"}.get(NAME, NAME.replace("-", " ").title()); side = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][round(V["from"] / 45) % 8]
    e = J["sun"][0]; when = "%s, %02d:%02d solar time" % ((datetime.date(2026, 1, 1) + datetime.timedelta(J["day"] - 1)).strftime("%d %B").lstrip("0"), int(J["hour"]), round(J["hour"] % 1 * 60) % 60) if "day" in J else os.environ.get("S8K_WHEN", "")
    scenes = [json.load(open(f))["scene"] for f in (D + "Generated/%s_sat%s.json" % (P, k) for k in ("", "_dry")) if os.path.exists(f)]; YEARS = ", ".join(sorted({y for t_ in scenes for y in re.findall(r"(20\d\d)-\d\d-\d\d", t_)}))      # every year of the images used
    credit = "Heights: NASA HMA 8 m DEM (NSIDC); gaps and far country: Copernicus DEM GLO-30 and GLO-90, (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Colour: contains modified Copernicus Sentinel data %s. Glacier outlines: (c) OpenStreetMap contributors." % YEARS
    note = ["Computer-generated picture, not a photograph.", "Rock and snow detail finer than 8 m is illustrative. Clouds and weather are illustrative.",
            ("None of the mountain's ground in view comes from 8 m measurements; it is all filled in from 30 m data." if share < 0.5 else "Of the mountain's ground in view, about %d%% comes from 8 m measurements; the rest is filled in from 30 m data. In the top 500 m it is about %d%%." % (round(share), round(share500)))]
    if NAME in ("shishapangma",): note.append("Summit shape partly filled in: gap in the height data.")
    if NAME in ("dhaulagiri", "manaslu"): note.append("No 8 m measurements exist at this summit in our data: its shape is smoother and lower than the real one.")
    others = {"lhotse": "The dark pyramid left of Lhotse's summit is Everest, 3 km behind; the white pyramid at right is Lhotse Shar.",
              "everest": "Nuptse stands in front at right, Lhotse behind it; the peak at the far right is Makalu, 26 km away. Changtse is at left.",
              "makalu": "The lower top at left is Kangchungtse (Makalu II).",
              "annapurna-i": "The highest point is in the middle; the top just right of it, almost as high, is the east summit of Annapurna I.",
              "manaslu": "The peak at the left edge is Ngadi Chuli.",
              "broad-peak": "The lower top at left is Broad Peak North. At the right edge stand Gasherbrum IV, III and II.",
              "gasherbrum-ii": "The highest top is Gasherbrum II; in front, left of it, is its east summit, and just right behind it Gasherbrum III.",
              "kangchenjunga": "The highest top is the main summit; the one just left of it, almost as high, is Kangchenjunga South."}.get(NAME)      # each checked by projecting the summits into the picture
    if others: note.insert(0, others)
    if os.path.exists(D + "Generated/%s_fine_dry.png" % P): note.append("Rock patches in the snow smaller than about 25 m across are left out.")
    dry = D + "Generated/%s_sat_dry.json" % P
    if os.path.exists(dry): note.append("Snow cover: the least snow seen on two satellite days (%s)." % " and ".join(json.load(open(f))["scene"].split()[2] for f in (D + "Generated/%s_sat.json" % P, dry)))
    if NAME == "broad-peak": note.append("Two tops in the middle are almost equally high in our data. No summit is marked: sources disagree on the exact highest point.")
    if NAME != "shishapangma" and hand: note.append("Some filled ground that stood too high was put right by hand.")
    open(OUT + "/%s.txt" % NAME, "w", encoding="utf-8").write("%s from the %s, %d km away.\nLight: %s, sun %.0f degrees high.\n\n%s\n\n%s\n" % (title, side, V["km"], when, e["height"], "\n".join(note), credit))
    w = im.shape[1]; b = im.copy(); txt = "Computer-generated. Detail finer than 8 m and clouds illustrative. Data: NASA HMA DEM, Copernicus DEM (c) DLR/Airbus, modified Copernicus Sentinel data %s, (c) OpenStreetMap contributors" % YEARS; sc = w / 3840 * 1.0
    cv2.putText(b, txt, (int(40 * w / 3840), b.shape[0] - int(36 * w / 3840)), cv2.FONT_HERSHEY_DUPLEX, sc, (20, 20, 20), max(1, int(5 * sc)), cv2.LINE_AA); cv2.putText(b, txt, (int(40 * w / 3840), b.shape[0] - int(36 * w / 3840)), cv2.FONT_HERSHEY_DUPLEX, sc, (245, 245, 245), max(1, int(2 * sc)), cv2.LINE_AA)
    cv2.imwrite(OUT + "/%s-credit.jpg" % NAME, b, [1, 95])
