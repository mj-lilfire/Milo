"""Second step after fine_patch.py for the photoreal look: gullies and ribs that run together like real drainage, and snow that lies where such ground holds it.

  python real_ground.py <peak> [near|wide|both]            S8K_DRY, S8K_GAP, S8K_STILL as for fine_patch.py, which must have run before with S8K_REAL=1

near: the 10 km middle at 2.5 m, real relief that casts shadow. Rewrites <peak>_patch.f32 and _patch.png; writes _psnow.png.
wide: the whole square at about 4 m, for the eye only (the ground itself is not touched). Writes _wsnow.png and _wrel.png.
_psnow, _wsnow: R snow, G rib or hollow, B rock layer, A streaks (down the fall line on rock, with the wind on snow). _wrel: R, G slope added east and south, B, A spare.

ILLUSTRATIVE, not data: everything finer than the 8 m ground and the 10 m satellite picture. Limits as in fine_patch.py: at most 3 m, none at the summit, on the drawn route, on crests and at the edge.
Snow: the satellite's share of snow is kept in every stretch of about 50 m; inside it snow goes first to hollows, ledges and gentler steps, and leaves ribs and steep steps bare."""
import json, math, os, sys, time
import cv2, numpy as np
from PIL import Image
from scipy.special import ndtri
Image.MAX_IMAGE_PIXELS = None; T0 = time.time()
P = sys.argv[1]; WHAT = sys.argv[2] if len(sys.argv) > 2 else "both"; G = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated") + "/"; DRY = "_dry" * (os.environ.get("S8K_DRY") == "1")
say = lambda *a: print("%5.0f s" % (time.time() - T0), *a, flush=True)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lerp = lambda a, b, t: a + (b - a) * t
ext = json.load(open(G + "../../terrain/unreal/%s_unreal.json" % P))["extentKm"] * 1000.0; geo = json.load(open(G + "../research/geology_units.json", encoding="utf-8"))[P]["dip"]
sat = np.asarray(Image.open(G + P + "_sat%s.png" % DRY))[..., 3].astype(np.float32) / 255
BLOCKS = os.environ.get("S8K_BLOCKS", "1") == "1"                            # broken rock in flat faces, angular edges of the snow
SOFT = P == "dhaulagiri"                                                   # all from 30 m data: less, or the smooth surface shows even stripes


def cells(N, S, size, seed, turn, long=1.5):
    """Rock breaks along joints into blocks with flat faces: for every spot its block's middle (in cells of the grid) and three steady random numbers of that block. Blocks are `size` metres wide and `long` times as long, straight across the bearing `turn`."""
    y, x = np.indices((N, N), dtype=np.float32); ca, sa = math.cos(turn), math.sin(turn); u, v = (x * ca + y * sa) * S / size, (-x * sa + y * ca) * S / (size * long); rng = np.random.default_rng(seed); J = np.float32(rng.random((512, 512, 5))); iu, iv = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
    best = np.full((N, N), 1e9, np.float32); bu, bv = np.zeros_like(best), np.zeros_like(best); who = np.zeros((N, N, 2), np.int32)
    for i in (-1, 0, 1):
        for k in (-1, 0, 1):
            a, b = (iu + i) % 512, (iv + k) % 512; pu, pv = iu + i + 0.1 + 0.8 * J[a, b, 0], iv + k + 0.1 + 0.8 * J[a, b, 1]; q = (u - pu) ** 2 + (v - pv) ** 2; m = q < best; best = np.where(m, q, best); bu, bv = np.where(m, pu, bu), np.where(m, pv, bv); who[m] = np.stack([a, b], -1)[m]
    U, V = bu * size / S, bv * size * long / S; k = J[who[..., 0], who[..., 1], 2:]; return np.float32(U * ca - V * sa), np.float32(U * sa + V * ca), np.float32(k)


def faces(N, S, size, seed, turn):
    """Every block a flat face with its own height and lean: steps between them, metres, spread about 1."""
    mx, my, k = cells(N, S, size, seed, turn); y, x = np.indices((N, N), dtype=np.float32); return np.float32(1.5 * (k[..., 0] - 0.5) * 2 + ((x - mx) * (k[..., 1] - 0.5) + (y - my) * (k[..., 2] - 0.5)) * S / size * 2.6)


def angular(d, S, where, turn):
    """The edge of the snow follows the blocks: inside a block it is nearly all snow or all rock, so edges are broken and straight instead of round."""
    for size, seed, much in ((13.0, 5, 0.55), (6.5, 6, 0.60)): mx, my, _ = cells(len(d), S, size, seed, turn + 0.3 * (seed - 5)); d = np.float32(d + where * much * (cv2.remap(d, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) - d))
    return d


def build(base, S, seed):
    """Relief r in metres square to the slope, snow line d (above 0 = snow) and colour fields for a square ground base with cells of S metres."""
    N = len(base); rng = np.random.default_rng(seed); I, J = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32)); ax = np.float32((np.arange(N) - (N - 1) / 2) * S)
    gs = lambda a, m: cv2.GaussianBlur(np.float32(a), (0, 0), max(m / S, 0.35)); noise = lambda m: gs(rng.standard_normal((N, N), dtype=np.float32), m)
    def norm(a, wide=90.0): a = np.float32(a) - gs(a, wide); return a / (np.sqrt(gs(a * a, wide)) + 1e-6)
    def grad(z): gy, gx = np.gradient(z, S); return np.float32(gx), np.float32(gy)
    R = lambda a, x, y: cv2.remap(a, x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    gx, gy = grad(gs(base, 14)); slope = np.degrees(np.arctan(np.hypot(gx, gy))); steep = smooth(28, 44, slope); wild = smooth(-1.1, 0.8, norm(noise(70), 450))

    def drain(z, soft, metres, out):
        """What falls on every spot runs downhill for a while; where much comes together there is a gully. Returns the log of that amount."""
        a, b = grad(gs(z, soft)); q = np.hypot(a, b) + 1e-5; vx, vy = -a / q, -b / q; px, py = I.copy(), J.copy(); acc = np.zeros(N * N, np.float32)
        for k in range(int(metres / S)):
            dx, dy = R(vx, px, py), R(vy, px, py); px += dx; py += dy; np.clip(px, 0, N - 1, px); np.clip(py, 0, N - 1, py)
            if k % 2: acc += np.bincount((np.rint(py).astype(np.int32) * N + np.rint(px).astype(np.int32)).ravel(), minlength=N * N)
        return gs(np.log1p(gs(acc.reshape(N, N), S * 0.6)), out)

    def streaks(vx, vy, metres):
        a = rng.standard_normal((N, N), dtype=np.float32); k = 1.0
        while k * S < metres: a = (a + R(a, I + vx * k, J + vy * k)) * 0.71; k *= 2
        return a

    q = np.hypot(gx, gy) + 1e-5; fallx, fally = -gx / q, -gy / q
    z = base + steep * (1.6 * norm(noise(26), 160) + 0.9 * norm(noise(11), 80) + 0.35 * norm(noise(5), 40))
    g1 = norm(drain(z, 9.0, 275, 3.0), 75); z = base + steep * (-1.5 * np.clip(g1, -1.6, 2.4) + 0.8 * norm(noise(9), 60) + 0.35 * norm(noise(4), 30))
    g2 = norm(drain(z, 4.0, 150, 1.8), 40); say("gullies")
    crag = lambda m, w: 0.75 - np.abs(np.clip(norm(noise(m), w), -2.4, 2.4))           # sharp edges between rounded hollows: broken rock
    tooth = norm(0.9 * crag(9.0, 60) + 1.0 * crag(5.0, 30) + 0.75 * crag(3.0, 20), 40); g3 = norm(drain(z + steep * (-1.2 * np.clip(g2, -1.6, 2.4) + 0.9 * tooth), 2.2, 80, 1.3), 20); say("runnels")
    br = math.radians(geo["towardBearingDeg"]); bed = base + math.tan(math.radians(min(geo["deg"], 60) * 0.6)) * (ax[None, :] * math.sin(br) - ax[:, None] * math.cos(br)) + 38 * norm(noise(120), 600) + 12 * norm(noise(30), 200)
    ew = gs((gx * gx) / (gx * gx + gy * gy + 1e-9), 40)

    def beds(thick, length, s):
        """Broken beds: thin across the bedding, long along it, looked up by height in the rock and by place."""
        t = cv2.GaussianBlur(np.float32(np.random.default_rng(s).standard_normal((2048, 2048))), (0, 0), 2.0); out = 0
        for a, k in ((np.broadcast_to(ax[:, None], (N, N)), ew), (np.broadcast_to(ax[None, :], (N, N)), 1 - ew)): out = out + k * cv2.remap(t, np.float32((a / length * 4.7 + 311) % 2047), np.float32((bed / thick * 4.7) % 2047), cv2.INTER_LINEAR)
        return np.float32(out)

    some = lambda m, w, a, b: smooth(a, b, norm(noise(m), w)); L1, L2 = norm(beds(24.0, 160.0, 1), 120), norm(beds(9.5, 60.0, 2), 60)
    ledge = (np.tanh(1.3 * L1) * some(60, 400, -0.4, 1.0) + 0.6 * np.tanh(1.4 * L2) * some(35, 250, -0.3, 1.0)) * (0.3 if SOFT else 1)
    r = steep * (0.55 + 0.45 * wild) * (-1.15 * np.clip(g1, -1.7, 2.8) - 1.20 * np.clip(g2, -1.7, 2.8) - 0.60 * np.clip(g3, -1.7, 2.8) + 1.15 * ledge + 1.35 * tooth) + (1 - steep) * 0.15 * tooth
    turn = br + 0.35
    if BLOCKS: r = r - 0.35 * steep * tooth + steep * (0.55 + 0.45 * wild) * (1.10 * faces(N, S, 27.0, 7, turn) + 0.85 * faces(N, S, 14.0, 8, turn + 0.5))
    r = np.float32(r - gs(r, 55)) * (0.6 if SOFT else 1)
    # snow: the satellite's share, put where this ground holds it
    t = np.float32((ax + ext / 2) / ext * 4096 - 0.5); f = np.clip(cv2.remap(sat, *np.meshgrid(t, t), cv2.INTER_CUBIC), 0, 1); plain = some(140, 900, -0.25, 0.55); share = np.clip(lerp(0.25, 0.70, plain) * gs(f, 9) + lerp(0.75, 0.30, plain) * gs(f, 34), 0, 1);          # plain: large walls of bare rock and large sheets of snow, as the satellite has them, with little fine pattern
    share = np.maximum(share, 0.045 * (1 - plain) * steep * some(90, 500, 0.0, 1.2))
    cosi = 1 / np.sqrt(1 + gx * gx + gy * gy); zr = base + np.clip(r, -3, 3) / np.maximum(cosi, 0.4); a, b = grad(gs(zr, 2.0)); fine = np.degrees(np.arctan(np.hypot(a, b))); hol = gs(zr, 4) - zr; wide = gs(zr, 26) - gs(zr, 7)        # above 0: lower than around
    u = lambda a, w: np.clip(norm(a, w), -2.5, 2.5)
    like = 0.66 * u(wide, 60) - 0.60 * u(gs(fine, 7), 60) + 0.45 * u(gs(hol, 2.5), 40) - 0.45 * u(gs(fine, 2.5), 30) + 0.50 * np.clip(g2, -2, 2.2) + 0.50 * np.clip(gs(g3, 1.5), -2, 2.2) + 0.25 * u(gs(streaks(fallx, fally, 30), 1.6), 40) - 0.50 * u(gs(tooth, 1.5), 30) + 0.45 * np.tanh(L1) * some(50, 300, -0.5, 1.0) + 0.40 * np.tanh(L2) + 0.30 * u(noise(3.0), 20)
    b = gs(like, 9); like = lerp(like, 0.75 * b / (b.std() + 1e-4) * like.std() + 0.45 * like + 0.35 * like.std() * np.clip(gs(tooth, 1.5), -2, 2), plain)
    mu = gs(like, 32); sd = np.sqrt(gs((like - mu) ** 2, 32)) + 1e-4; d = np.float32((like - mu) / sd - ndtri(1 - np.clip(share, 0.004, 0.996)))
    for _ in range(2): d = d + np.clip((gs(share, 30) - gs(d > 0, 30)) * 2.2, -1, 1)          # put the share right where the spread is not even
    d = np.float32(np.where(share > 0.985, np.maximum(d, 0.6), np.where(share < 0.006, np.minimum(d, -0.6), d)))
    for on, least in ((True, 45.0), (False, 30.0)):                                       # crumbs look like sprinkled rice: leave them out
        m = np.uint8((d > 0) == on); _, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8); big = np.bincount(lab.ravel(), plain.ravel(), len(st)) / np.maximum(st[:, 4], 1); small = st[:, 4] * S * S < least * (1 + 14 * big); small[0] = False; d = np.where(small[lab], -0.3 if on else 0.3, d)
    if BLOCKS: d = angular(np.float32(d), S, steep * np.clip(1.5 - np.abs(d), 0, 1), turn)
    if BLOCKS: d = np.float32(d - 0.9 * np.clip(gs(d > 0, 60) - gs(share, 60), -0.15, 0.15) * (np.abs(d) < 0.6))
    d = np.float32(d); snow = smooth(-0.16, 0.16, d); say("snow: satellite %.2f%%, placed %.2f%%, worst 100 m stretch %.0f points" % (100 * f.mean(), 100 * snow.mean(), 100 * abs(gs(snow - f, 50)).max()))
    # snow lies smooth: it fills the small relief; on steep snow shallow runnels stay, and the wind leaves low ridges
    wind = streaks(np.float32(0.94) + 0.25 * np.float32(np.tanh(norm(noise(60), 400))), np.float32(0.34) * np.ones_like(base) + 0.3 * np.float32(np.tanh(norm(noise(60), 400))), 45)
    sn = gs(snow, 2.0); run = steep * (0.35 + 0.65 * wild) * (-0.16 * np.clip(g2, -1.5, 2.2) - 0.24 * np.clip(g1, -1.5, 2.2) - 0.06 * np.clip(g3, -1.5, 2.2)) + 0.04 * norm(noise(24), 120) + 0.22 * norm(noise(70), 350) * (1 - steep) + 0.012 * u(gs(wind, 3.0), 40) * some(80, 500, 0.0, 1.4)          # broad faint waves, hardly any combing
    r = np.float32(r * (1 - sn) + sn * (0.50 * gs(r, 7) + run))
    down = u(gs(streaks(fallx, fally, 60), 1.8), 50)
    A = (1 - sn) * (0.16 * down * steep + 0.10 * u(noise(3.5), 25)) + sn * (0.035 * u(gs(wind, 2.5), 50) * some(80, 500, 0.0, 1.4) + 0.10 * u(noise(45), 300))
    tone = 0.5 + 0.22 * np.tanh(beds(70.0, 900.0, 3) * 2.2) + 0.09 * np.tanh(beds(23.0, 260.0, 4) * 2.2) * some(70, 400, -0.5, 1.0)
    return r, d, np.float32(tone), np.float32(np.clip(-0.16 * u(wide, 60) - 0.16 * u(hol, 20), -0.5, 0.5)), L2, np.float32(A), cosi, f, slope, gs, grad


def to(name, planes, n):
    im = np.float32(np.dstack(planes)); im = im if len(im) == n else cv2.resize(im, (n, n), interpolation=cv2.INTER_CUBIC); Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA").save(G + P + name, compress_level=1)


if WHAT in ("near", "both"):
    F = np.load(G + "real/%s_base.npz" % P); lin, base, keep, rim, crest = (F[k] for k in ("lin", "base", "keep", "rim", "crest")); S = 2.5
    r, d, tone, rib, L2, A, cosi, f, slope, gs, grad = build(base, S, 8126); r = np.clip(r, -3, 3) * keep * rim
    zz = base + r / np.maximum(cosi, 0.4); lim = 1.0 + 3.5 * (1 - smooth(-1.0, 2.0, crest)); knife = cv2.dilate(np.float32(gs(lin, 3) - gs(lin, 12)), np.ones((3, 3))); lim = np.minimum(lim, 1.0 + 3.5 * (1 - smooth(0.4, 1.5, knife)))
    zz = np.float32(lin + np.clip(zz - lin, -lim, lim)); zz.tofile(G + P + "_patch.f32"); bare = np.float32(d < 0); qx, qy = grad(zz + 0.9 * bare * (r - gs(r, 9)) / np.maximum(cosi, 0.4)); q = np.sqrt(1 + qx * qx + qy * qy)          # the light sees the small steps of bare rock a little sharper than a 2.5 m grid can hold them
    to("_patch.png", (r / 6 + 0.5, tone, -qx / q * 0.5 + 0.5, -qy / q * 0.5 + 0.5), 4096); to("_psnow.png", (0.5 + d * 0.5, 0.5 + rib, 0.5 + 0.25 * L2, 0.5 + A), 8192)
    j = json.load(open(G + P + "_patch.json")); rk = (d < 0) & (slope > 40); j.update(real=True, maxPerpM=float(abs(r).max()), rmsRockM=float(np.sqrt((r[rk] ** 2).mean())), topM=float(zz.max()), satelliteSnow=float(f.mean()), placedSnow=float((d > 0).mean())); json.dump(j, open(G + P + "_patch.json", "w"), indent=1)
    say(j, "change from measured p99 %.1f most %.1f m" % (np.percentile(abs(zz - lin), 99), abs(zz - lin).max()))
if WHAT in ("wide", "both"):
    n = 8192; h = np.fromfile(G + P + "_4033%s.f32" % ("_gap" * (os.environ.get("S8K_GAP") == "1")), "<f4").reshape(4033, 4033); k = np.float32((np.arange(n) + 0.5) / n * 4032); base = cv2.remap(h, *np.meshgrid(k, k), cv2.INTER_CUBIC); S = ext / n
    r, d, tone, rib, L2, A, cosi, f, slope, gs, grad = build(cv2.GaussianBlur(base, (0, 0), 1.2), S, 4711); bare = np.float32(d < 0); qx, qy = grad((np.clip(r, -3, 3) + 0.9 * bare * (r - gs(r, 9))) / np.maximum(cosi, 0.4))
    to("_wsnow.png", (0.5 + d * 0.5, 0.5 + rib, tone, 0.5 + A), n); to("_wrel.png", (qx / 3 + 0.5, qy / 3 + 0.5, 0.5 + 0.25 * L2, r / 6 + 0.5), n); say("wide maps")
