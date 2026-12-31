"""Mattes that let the summit's snow plume pass in front of a film's title.

Marches each picture ray through the same plume formula the cloud material uses (Scripts/s8k_clouds.py, PLUME_HLSL) and
writes how much still shows through it: white = clear sky, darker = thicker snow. The ground's own matte is multiplied in.
Usage: plume_matte.py <camera.json> <"bearing,length,strength"> <summit z m> <summit x km east> <summit y km north> <out folder> <first> <last> [ground matte folder]
Frame numbers count from the first frame of the camera file. The clock in Unreal starts a little before frame 0, so the
smallest curls can be a few metres off; the banner itself is not."""
import json, math, os, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
cam, (to, length, k) = json.load(open(sys.argv[1])), (float(v) for v in sys.argv[2].split(","))
Z, SX, SY = (float(v) for v in sys.argv[3:6]); out, lo, hi = sys.argv[6], int(sys.argv[7]), int(sys.argv[8]); ground = sys.argv[9] if len(sys.argv) > 9 else None
W, H = 640, 360; ASPECT_W, ASPECT_H = cam["width"], cam["height"]; H = round(W * ASPECT_H / ASPECT_W); t = math.radians(to - 90); ct, st = math.cos(t), math.sin(t)
ss = lambda a, b, v: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1))
os.makedirs(out, exist_ok=True)


def dens(X, Y, z, T):
    """X downwind, Y across, z above the summit, metres -> extinction per metre"""
    x = np.maximum(X, 0); u = X - 14 * T
    a1 = .22 * np.sin(u / 520 + 1.3) + .13 * np.sin(u / 210 + 4.1); a2 = .20 * np.sin(u / 640 + 2.2) + .14 * np.sin(u / 260 + .4); rad = 50 + .15 * x
    body = np.exp(-1.7 * ((Y - .22 * x * a1) ** 2 + (z + 8 - .05 * x - .18 * x * a2) ** 2) / rad ** 2)
    g = np.stack([u / 240, Y / 90, z / 80]); g = g + .9 * np.sin(g[[1, 2, 0]] * 1.7 + np.array([0, 1.3, 2.1]).reshape(3, *[1] * X.ndim))
    g = g + .6 * np.sin(g[[2, 0, 1]] * 2.9 + np.array([.7, .2, 3.3]).reshape(3, *[1] * X.ndim)); n1 = .5 + .25 * (np.sin(g[0]) + np.sin(g[1] + .7 * g[2]))
    d = np.clip(body * 1.45 - .85 * n1 * (1 - .6 * body), 0, 1) * 50 / rad
    return .030 * k * d * ss(-40, 40, X) * np.exp(-x / (length * .36)) * ss(1, .75, x / length) * ((X > -40) & (X < length))


def one(f):
    q = cam["frames"][f]; yaw, pit = math.radians(q["yaw"]), math.radians(q["pitch"]); fl = W / 2 / math.tan(math.radians(q["hfov"] / 2))
    F = np.array([math.cos(pit) * math.cos(yaw), math.cos(pit) * math.sin(yaw), math.sin(pit)]); R = np.array([-math.sin(yaw), math.cos(yaw), 0]); U = np.cross(F, R)     # Unreal: x east, y south, z up
    if U[2] < 0: U = -U
    v, u = np.mgrid[0:H, 0:W] + .5; D = F * fl + R * (u - W / 2)[..., None] + U * (H / 2 - v)[..., None]; D /= np.linalg.norm(D, axis=-1, keepdims=True)
    P = np.array(q["pos"]) / 100 - np.array([SX * 1000, -SY * 1000, Z]); rot = lambda a: np.stack([a[..., 0] * ct + a[..., 1] * st, a[..., 1] * ct - a[..., 0] * st, a[..., 2]], -1)
    P, D = rot(P), rot(D); tau = np.zeros((H, W)); lo3, hi3 = np.array([-40, -1500, -900]), np.array([length, 1500, 1600])       # only rays that cross the plume's box
    with np.errstate(divide="ignore", invalid="ignore"): t0, t1 = (lo3 - P) / D, (hi3 - P) / D
    near, far = np.minimum(t0, t1).max(-1), np.maximum(t0, t1).min(-1); m = far > np.maximum(near, 0); n = 90
    if m.any():
        a, b, dd = np.maximum(near[m], 0), far[m], D[m]; s = (np.arange(n) + .5) / n; T = []
        for i in range(0, len(a), 8000):            # in pieces: the whole picture at once needs GBs of memory per frame
            j = slice(i, i + 8000); q3 = P + dd[j, None] * (a[j, None] + (b - a)[j, None] * s)[..., None]
            T.append(dens(q3[..., 0], q3[..., 1], q3[..., 2], f / cam["fps"]).sum(-1) * (b - a)[j] / n)
        tau[m] = np.concatenate(T)
    im = cv2.resize((255 * np.exp(-tau)).astype("uint8"), (ASPECT_W, ASPECT_H), interpolation=cv2.INTER_LINEAR)
    if ground:
        gm = cv2.imread(sorted(os.path.join(ground, x) for x in os.listdir(ground) if x.endswith(".png"))[f], 0); im = (im.astype(float) * cv2.resize(gm, (ASPECT_W, ASPECT_H)) / 255).astype("uint8")
    cv2.imwrite(os.path.join(out, "%05d.png" % f), im); return im.min()


with ThreadPoolExecutor(6) as e: r = list(e.map(one, range(lo, hi)))
print("%d mattes, thickest snow lets %d%% through" % (len(r), min(r) / 2.55))
