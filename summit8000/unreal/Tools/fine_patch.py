"""Finer ground for the middle of a peak's square: 4033 x 4033 at 2.5 m (10.08 km), for the quality test.

  python fine_patch.py <peak> [strength]        strength 1 = as designed, 0 = only the measured 8 m ground, resampled

ILLUSTRATIVE: the relief added here (ribs and runnels down the measured fall line, ledges along the bedding, wind crust) is not data.
It is at most 3 m, measured square to the slope, averages out to nothing over about 100 m, and is zero within 150 m of the summit,
along sharp crests (so no skyline moves), within 40 m of the drawn route and at the patch's edge.
Writes Generated/<peak>_patch.f32, _patch.png (R relief, G rock tone by layer, B and A normal east and south), _patch_base.f32 (the 8 m ground, lowered under the patch) and _patch.json."""
import json, math, os, sys
import cv2, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

PEAK = sys.argv[1]; K = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
G = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated") + "/"
N, S = 4033, 2.5
meta = json.load(open(G + "../../terrain/unreal/%s_unreal.json" % PEAK)); ext = meta["extentKm"] * 1000.0; cell = ext / (N - 1)
h = np.fromfile(G + PEAK + "_4033.f32", "<f4").reshape(N, N)
if os.environ.get("S8K_GAP") == "1":                                       # gaps filled without a step (gap_fill.py); back to the level's own ground before the edge of this finer area
    g_ = np.fromfile(G + PEAK + "_4033_gap.f32", "<f4").reshape(N, N); a_ = np.abs(np.arange(N) - N // 2) * (json.load(open(G + "../../terrain/unreal/%s_unreal.json" % PEAK))["extentKm"] * 1000 / (N - 1)); in_ = np.clip((N // 2 * 2.5 - 150 - np.maximum(a_[None, :], a_[:, None])) / 250, 0, 1)
    h = np.float32(h + (g_ - h) * in_ * in_ * (3 - 2 * in_))
if os.path.exists(G + PEAK + "_knob.npz"):                                # a filled lump put right by Tools/knob_fix.py
    kz = np.load(G + PEAK + "_knob.npz"); h.ravel()[kz["cell"]] = kz["height"]; print("knob put right: %d cells" % len(kz["cell"]))
ax = (np.arange(N) - N // 2) * S                                        # metres from the centre, east and south
mc = np.float32(ax / cell + N // 2); mx, my = np.meshgrid(mc, mc)
cub = cv2.remap(h, mx, my, cv2.INTER_CUBIC)
_i = np.clip(np.floor(mc).astype(int), 0, N - 2); _f = np.float32(mc - _i); _r = h[_i] * (1 - _f[:, None]) + h[_i + 1] * _f[:, None]
lin = np.float32(_r[:, _i] * (1 - _f) + _r[:, _i + 1] * _f)              # exact: OpenCV rounds places to 1/32 cell, which is metres of height on a cliff
X, Y = np.meshgrid(np.float32(ax), np.float32(ax))
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
gs = lambda a, m: cv2.GaussianBlur(a, (0, 0), m / S)
rim = smooth(0, 200, N // 2 * S - np.maximum(abs(X), abs(Y)))
i0 = np.unravel_index(np.where(np.hypot(X, Y) < 1500, lin, 0).argmax(), lin.shape)
tops = [i0]
if PEAK == "everest":                                                    # Lhotse stands in the same square and has a picture of its own
    tops.append(np.unravel_index(np.where(np.hypot(X - 839, Y - 2911) < 300, lin, 0).argmax(), lin.shape))
if PEAK == "broad-peak":                                                 # its summit point is not settled: every top of the crest within 1.5 km keeps its height
    f_ = np.float32(np.where(np.hypot(X, Y) < 1500, lin, 0)); tops += list(zip(*np.nonzero((f_ == cv2.dilate(f_, np.ones((121, 121)))) & (f_ > f_.max() - 250))))
to_top = np.min([np.hypot(X - X[i], Y - Y[i]) for i in tops], 0)
top = smooth(20, 80, to_top)                     # the summit keeps its measured height
base = lin + (gs(cub, 4.0) - lin) * rim * top                            # a little smoothing takes out the 8 m grid's own steps
rng = np.random.default_rng(8611)

b = gs(base, 14.0); gy, gx = np.gradient(b, S); tan = np.hypot(gx, gy); slope = np.degrees(np.arctan(tan))
dx, dy = -gx / (tan + 1e-6), -gy / (tan + 1e-6)                          # downhill
fx = np.float32(gs(np.float32(dx), 10)); fy = np.float32(gs(np.float32(dy), 10)); q = np.hypot(fx, fy) + 1e-6; fx /= q; fy /= q
I, J = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32))


def along(a, metres):
    """Smear a along the measured fall line, up and down, so that it becomes ribs and runnels which bend and join as the ground does."""
    out, n = a.copy(), 1
    for sgn in (1, -1):
        px, py = I.copy(), J.copy(); step = 2.0
        for k in range(int(metres / 2 / (S * step))):
            vx, vy = cv2.remap(fx, px, py, cv2.INTER_LINEAR), cv2.remap(fy, px, py, cv2.INTER_LINEAR)
            px += sgn * step * vx; py += sgn * step * vy
            out += cv2.remap(a, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); n += 1
    return out / n


def norm(a, wide=90.0):
    a = a - gs(a, wide); return a / (np.sqrt(gs(a * a, wide)) + 1e-6)


def noise(m):
    return gs(np.float32(rng.standard_normal((N, N))), m)


def ridged(a):                                                          # sharp crests, round hollows; mean about 0
    return 0.62 - np.abs(np.clip(a, -2.2, 2.2)) * 0.78


sm = np.asarray(Image.open(G + PEAK + "_fine%s.png" % ((os.environ.get("S8K_DRY") == "1") * "_dry")))[..., 0].astype(np.float32) / 255.0
t = np.float32((ax + ext / 2) / ext * 4096 - 0.5); tx, ty = np.meshgrid(t, t)
snow = smooth(0.47, 0.53, cv2.remap(sm, tx, ty, cv2.INTER_LINEAR)); rock = 1 - snow
steep = smooth(30, 46, slope)
patchy = smooth(-0.9, 0.7, norm(noise(60), 400))                        # strong in places, faint in others
ribs = 1.7 * ridged(norm(along(noise(17.0), 380), 160)) + 1.1 * ridged(norm(along(noise(8.0), 220))) + 0.6 * ridged(norm(along(noise(3.8), 90), 50))
geo = json.load(open(G + "../research/geology_units.json", encoding="utf-8"))[PEAK]["dip"]; br = math.radians(geo["towardBearingDeg"])
bed = base + math.tan(math.radians(min(geo["deg"], 60) * 0.6)) * (X * math.sin(br) - Y * math.cos(br)) + 38 * norm(noise(120), 600) + 7 * norm(noise(22), 200)
R = 2048; rows = np.float32(rng.standard_normal((R, R)))


def beds(thick, length):
    """Broken beds: noise that is thin across the bedding and long along it, looked up by height in the rock and by place, so nothing repeats."""
    t = cv2.GaussianBlur(np.tile(rows, (1, 1)), (0, 0), 2.0); out = 0
    w = np.float32(gs(np.float32(fx * fx), 40))                          # faces turned east or west run north and south
    for q, k in ((Y, w), (X, 1 - w)):
        out = out + k * cv2.remap(t, np.float32((q / length * 4.7 + 311) % (R - 1)), np.float32((bed / thick * 4.7) % (R - 1)), cv2.INTER_LINEAR)
    return norm(out, 120)


ledge = np.tanh(0.95 * beds(19.0, 95.0) + 0.30 * beds(8.0, 40.0)) * 0.55 * smooth(-0.2, 1.1, norm(noise(26), 220))      # broken lengths, many missing
soft = PEAK == "dhaulagiri"                                              # all from 30 m data: on so smooth a surface beds and ribs show as even stripes
if soft:
    ledge *= 0.25; ribs = gs(np.float32(ribs), 6) * 0.5


def facets(size):
    """Angular blocks: every point takes the tilted plane of its nearest seed. Roughly -1 to 1."""
    from scipy.spatial import cKDTree
    m = int((N * S / size) ** 2); sd = rng.uniform(0, N, (m, 2)).astype(np.float32); t = rng.normal(0, 0.5, (m, 3)).astype(np.float32)
    wx, wy = I + 1.6 * norm(noise(9.0), 60), J + 1.6 * norm(noise(9.0), 60)
    k = cKDTree(sd).query(np.dstack([wx, wy]).reshape(-1, 2), workers=-1)[1].reshape(N, N)
    return t[k, 0] + (t[k, 1] * (wx - sd[k, 0]) + t[k, 2] * (wy - sd[k, 1])) * S / size * 1.6


blocks = gs(np.float32(facets(15.0) + 0.45 * facets(8.0)), 1.6)          # blocks of about 15 and 8 m, edges just softened
r_rock = steep * (0.45 + 0.55 * patchy) * (0.7 * ribs + 2.2 * ledge + 1.25 * blocks) + (1 - steep) * 0.4 * blocks
torn = smooth(-0.2, 1.2, norm(noise(45), 300))                           # runnels here and there, plain snow between
r_snow = steep * (torn * (0.50 * ridged(norm(along(noise(17.0), 260), 140)) + 0.20 * np.maximum(norm(noise(30), 200), 0) * ridged(norm(along(noise(8.0), 110), 70))) + 0.5 * ledge * smooth(52, 62, slope) + 0.35 * norm(noise(24), 120)) + (1 - steep) * (0.05 * norm(noise(5.0), 40) + 0.10 * norm(noise(28), 200))
r = rock * r_rock + snow * r_snow
r -= gs(np.float32(r), 60)
crest = gs(base, 6) - gs(base, 30)                                       # metres above the ground around: a sharp crest stands out by several
keep = 1 - (0.7 if os.environ.get("S8K_STILL") == "1" else 1.0) * smooth(3.5, 7.0, crest)      # single pictures keep about a third of it on crests, films none
if PEAK == "shishapangma":                                               # the top is a smooth surface made by hand: no added relief on it
    keep = np.minimum(keep, smooth(650, 850, np.hypot(X, Y)))
keep = np.minimum(gs(np.float32(keep), 5), smooth(150, 260, to_top))
line = np.full((N, N), 255, np.uint8)                                   # every point of the drawn overlay: mapped line, camps, links
if os.path.exists(G + PEAK + "_route.obj"):
    v = np.array([[float(q) for q in l.split()[1:3]] for l in open(G + PEAK + "_route.obj") if l.startswith("v ")]) / 100.0
    c, r_ = np.int32(np.round(v[:, 0] / S)) + N // 2, np.int32(np.round(v[:, 1] / S)) + N // 2
    ok = (c >= 0) & (c < N) & (r_ >= 0) & (r_ < N); line[r_[ok], c[ok]] = 0; print("route points in the patch:", int(ok.sum()))
keep = np.minimum(keep, smooth(40, 90, cv2.distanceTransform(line, cv2.DIST_L2, 5) * S))
if os.environ.get("S8K_REAL") == "1":                                      # the ground for Tools/real_ground.py, which runs next
    os.makedirs(G + "real", exist_ok=True); np.savez(G + "real/%s_base.npz" % PEAK, lin=np.float32(lin), base=np.float32(base), keep=np.float32(keep), rim=np.float32(rim), crest=np.float32(crest), snow=np.float32(snow), bed=np.float32(bed))
r = np.clip(r * K, -3, 3) * keep * rim
z = base + r / np.maximum(np.cos(np.radians(np.minimum(slope, 66))), 0.4)      # square to the slope, applied upright
lim = 1.0 + 3.5 * (1 - smooth(-1.0, 2.0, crest)); knife = cv2.dilate(np.float32(gs(lin, 3) - gs(lin, 12)), np.ones((3, 3))); lim = np.minimum(lim, 1.0 + 3.5 * (1 - smooth(0.4, 1.5, knife)))      # the second one finds crests only a cell or two wide
z = lin + np.clip(z - lin, -lim, lim)      # anything that stands out, and so may be skyline, stays within 1 m of the measured ground

z = np.float32(z); z.tofile(G + PEAK + "_patch.f32")
gy, gx = np.gradient(z, S); L = np.sqrt(gx * gx + gy * gy + 1)
tone = 0.5 + (0.3 if soft else 1.0) * (0.22 * np.tanh(beds(65.0, 900.0)) + 0.10 * np.tanh(beds(24.0, 300.0)))       # rock colour by layer: grey to brown
im = np.dstack([r / 6 + 0.5, tone, -gx / L * 0.5 + 0.5, -gy / L * 0.5 + 0.5]); im = cv2.resize(np.float32(im), (4096, 4096), interpolation=cv2.INTER_LINEAR)
Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA").save(G + PEAK + "_patch.png")
half = N // 2 * S; ox = (np.arange(N) - N // 2) * cell; inner = half - np.maximum(abs(ox[None, :]), abs(ox[:, None]))
low = h - np.float32(np.clip((inner - 3 * cell) / (2 * cell), 0, 1) * 45.0); low.tofile(G + PEAK + "_patch_base.f32")
json.dump({"n": N, "cellM": S, "strength": K, "maxPerpM": float(abs(r).max()), "rmsRockM": float(np.sqrt((r[(rock > .5) & (slope > 40)] ** 2).mean())), "topM": float(z.max()), "topBeforeM": float(h.max())}, open(G + PEAK + "_patch.json", "w"), indent=1)
print(open(G + PEAK + "_patch.json").read()); print("rock %.0f%%, steep %.0f%%, no relief %.0f%%; change from the measured ground p99 %.1f m, most %.1f m" % (rock.mean() * 100, steep.mean() * 100, (keep < .1).mean() * 100, np.percentile(abs(z - lin), 99), abs(z - lin).max()))
a, e = N // 2 - 100, N // 2 + 700


def sh(q):
    gy, gx = np.gradient(q[a:e, a:e], S); L = np.array([0.75, -0.25, 0.61]); return np.clip((-gx * L[0] - gy * L[1] + L[2]) / np.sqrt(gx * gx + gy * gy + 1), 0, 1) * 255


cv2.imwrite(G + "../Renders/tests/%s_patch.jpg" % PEAK, np.uint8(np.hstack([sh(h_ := lin), sh(z)])))
