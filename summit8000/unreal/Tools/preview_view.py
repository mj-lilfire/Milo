"""Quick look from any camera, drawn from the height and satellite files on the CPU (no Unreal).
Usage: python preview_view.py <peak> <out.jpg> <sunAz> <sunEl> <cam> [<cam> ...]
cam = x,y,heightAboveGround (or @altitude),hfovDeg,targetX,targetY,targetAlt[,label]   (km east, km north, m, degrees, km, km, m)"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
G = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated")
peak, out, az, el = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
N = 4033
half = json.load(open(os.path.join(G, "..", "..", "terrain", "unreal", peak + "_unreal.json")))["extentKm"] * 500.0
H = np.fromfile(os.path.join(G, peak + "_4033.f32"), dtype="<f4").reshape(N, N); cell = 2 * half / (N - 1)
snow = np.asarray(Image.open(os.path.join(G, peak + "_sat.png")).getchannel(3).resize((N, N), Image.BILINEAR), np.float32) / 255
gy, gx = np.gradient(H, cell); n = np.stack([-gx, gy, np.ones_like(H)]); n /= np.sqrt((n ** 2).sum(0))   # east, north, up
a, e = math.radians(az), math.radians(el); L = (math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))
lit = np.clip(n[0] * L[0] + n[1] * L[1] + n[2] * L[2], 0, 1)
def at(A, x, y):
    c = np.clip(((x + half) / cell).astype(np.int32), 0, N - 1); r = np.clip(((half - y) / cell).astype(np.int32), 0, N - 1); return A[r, c]
def bil(x, y):
    c = np.clip((x + half) / cell, 0, N - 2); r = np.clip((half - y) / cell, 0, N - 2); c0, r0 = c.astype(np.int32), r.astype(np.int32); fc, fr = c - c0, r - r0
    return (H[r0, c0] * (1 - fc) + H[r0, c0 + 1] * fc) * (1 - fr) + (H[r0 + 1, c0] * (1 - fc) + H[r0 + 1, c0 + 1] * fc) * fr
sh = np.ones_like(H, bool)                                                      # cast shadows, coarse
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); X, Y = xx * cell - half, half - yy * cell
Hs = H[::8, ::8]; xs, ys = X[::8, ::8], Y[::8, ::8]; s = np.ones_like(Hs, bool)
for d in np.geomspace(80, 14000, 40):
    qx, qy = xs + L[0] / math.cos(e) * d, ys + L[1] / math.cos(e) * d
    s &= ~((at(H, qx, qy) > Hs + d * math.tan(e) + 8) & (abs(qx) < half) & (abs(qy) < half))
sh = np.kron(s, np.ones((8, 8), bool))[:N, :N]
W, HT = 640, 360; tiles = []
for cam in sys.argv[5:]:
    p = cam.split(","); absz = p[2].startswith("@"); p[2] = p[2].lstrip("@"); x0, y0, ag, fov, tx, ty, tz = map(float, p[:7]); x0 *= 1e3; y0 *= 1e3; tx *= 1e3; ty *= 1e3
    z0 = float(bil(np.array([x0]), np.array([y0]))[0]) * (not absz) + ag
    f = np.array([tx - x0, ty - y0, tz - z0]); f /= np.linalg.norm(f); r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r); u = np.cross(r, f)
    t = math.tan(math.radians(fov / 2)); px, py = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, (1 - (np.arange(HT) + .5) / HT * 2) * HT / W)
    D = f[:, None, None] + r[:, None, None] * px * t + u[:, None, None] * py * t
    dist = np.full(HT * W, np.nan); prev = 20.0; live = np.arange(HT * W); Dx, Dy, Dz = (D[k].ravel() for k in range(3))
    for d in np.concatenate([np.geomspace(20, 2000, 200), np.arange(2010, 30000, 25.0)]):      # only rays still in the air
        X_, Y_ = x0 + Dx[live] * d, y0 + Dy[live] * d
        inside = (abs(X_) < half) & (abs(Y_) < half); hit = inside & (z0 + Dz[live] * d < bil(X_, Y_))
        dist[live[hit]] = (d + prev) / 2; live = live[~hit & inside]; prev = d
        if not live.size: break
    dist = dist.reshape(HT, W)
    ok = ~np.isnan(dist); d = np.where(ok, dist, 0); X_, Y_ = x0 + D[0] * d, y0 + D[1] * d
    sn = at(snow, X_, Y_) > .5; li = at(lit, X_, Y_) * at(sh, X_, Y_)
    base = np.where(sn[..., None], [.93, .94, .97], [.33, .29, .26]); c = base * (li[..., None] * np.array([1.0, .96, .9]) * 1.05 + np.array([.16, .21, .3]))
    hz = (1 - np.exp(-d / 60000))[..., None]; c = c * (1 - hz) + np.array([.45, .6, .8]) * hz
    im = np.where(ok[..., None], c, [.12, .3, .55]); im = Image.fromarray((np.clip(im, 0, 1) ** .7 * 255).astype("uint8"))
    ImageDraw.Draw(im).text((6, 5), "%s cam %.0f m" % (p[7] if len(p) > 7 else cam, z0), fill=(255, 255, 0)); tiles.append(im)
cols = min(3, len(tiles)); sheet = Image.new("RGB", (W * cols, HT * ((len(tiles) + cols - 1) // cols)))
for i, im in enumerate(tiles): sheet.paste(im, ((i % cols) * W, (i // cols) * HT))
sheet.save(out, quality=90)
