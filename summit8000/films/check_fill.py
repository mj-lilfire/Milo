"""How much of each frame is filled ground (no 8 m survey, only the smooth 30 m model), and how near?   python check_fill.py CAMERA.json ... [--draw OUT.png]

Filled ground close to the camera looks melted. A patch counts as "near" when it is under 12 km away and covers more than 0.3% of the frame.
Dhaulagiri is 88% filled, so there only distance helps."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import label
import overlay as o

def look(cam, ter, mask, i, n=200):
    """-> distance to the ground (km, inf = sky) and filled yes/no for a coarse grid of the frame"""
    W, H = (n, int(n * cam["height"] / cam["width"])); c = o.Camera(cam["frames"][i], cam["space"], W, H); x, y = np.meshgrid(np.arange(W) + .5, np.arange(H) + .5)
    d = c.fw + ((x - W / 2) / c.f)[..., None] * c.rt - ((y - H / 2) / c.f)[..., None] * c.up; d /= np.linalg.norm(d[..., :2], axis=-1, keepdims=True); D = np.full(x.shape, np.inf); live = np.ones(x.shape, bool)
    for r in np.arange(2, 36, .04):
        q = c.p + d[live] * r; z = q[:, 2] + (r * r / (2 * o.R_KM) if c.curve else 0); hit = z < ter.at(q[:, 0], q[:, 1]); idx = np.flatnonzero(live)[hit]; D.flat[idx] = r; live.flat[idx] = False
        if not live.any(): break
    g = np.isfinite(D); P = c.p[:2] + d[..., :2] * np.where(g, D, 0)[..., None]; N = mask.shape[0]; a = np.clip(((P[..., 0] + ter.hw) / (2 * ter.hw) * (N - 1)).round().astype(int), 0, N - 1); b = np.clip(((ter.hw - P[..., 1]) / (2 * ter.hw) * (N - 1)).round().astype(int), 0, N - 1)
    return D, g & (mask[b, a] > 0), P

def peak(path):
    n = os.path.basename(path).rsplit("-", 2)[0]; return json.load(open(os.path.join(o.HERE, "shots", n + ".json"), encoding="utf-8"))["peak"]

def report(cam, peak, seconds=None):
    T = len(cam["frames"]) / cam["fps"]; seconds = seconds or [T * q for q in (0, .15, .3, .45, .6, .8, .995)]
    ter = o.Terrain(peak); f = os.path.join(o.ROOT, "terrain", "hma", peak + ".fill.bin")
    if os.path.exists(f): m = np.fromfile(f, np.uint8); m = m.reshape((int(m.size ** .5),) * 2)
    else: m = (np.asarray(Image.open(os.path.join(o.ROOT, "unreal", "Tools", "real_ground", peak + ".png")).convert("L")) < 128).astype(np.uint8)     # coarser map made by the PC session
    out, worst, keep = [], 0, []
    for t in seconds:
        i = min(int(t * cam["fps"]), len(cam["frames"]) - 1); D, F, P = look(cam, ter, m, i); g = np.isfinite(D); L, k = label(F & (D < 12)); s = f"  {t:4.1f} s  filled {F.sum() / max(1, g.sum()) * 100:3.0f}% of the ground in view"; near = 0
        for q in range(1, k + 1):
            w = L == q; a = w.mean()
            if a > .003: near += a; yy, xx = np.nonzero(w); s += f"; near patch {a * 100:.1f}% of frame at {D[w].min():.1f} km, frame {xx.mean() / w.shape[1]:.2f},{yy.mean() / w.shape[0]:.2f}, ground x {P[w][:, 0].mean():.1f} y {P[w][:, 1].mean():.1f}"
        out.append(s); worst = max(worst, near); keep.append((D, F))
    return out, worst, keep

if __name__ == "__main__":
    A = [a for a in sys.argv[1:] if a.endswith(".json")]; rows = []
    for a in A:
        cam = json.load(open(a, encoding="utf-8")); r, w, keep = report(cam, peak(a)); print(os.path.basename(a), f"most near filled ground: {w * 100:.1f}% of frame"); print("\n".join(r))
        if keep and "--draw" in sys.argv: D, F = keep[4]; v = np.clip(255 - np.where(np.isfinite(D), D, 0) * 8, 40, 255); I = np.where(np.isfinite(D)[..., None], np.stack([v, v, v], -1), [90, 130, 190]); I[F] = I[F] * .5 + np.array([230, 40, 40]) * .5; rows.append(np.pad(I, ((0, 360 - I.shape[0] if I.shape[0] < 360 else 0), (0, 6), (0, 0))))
    if rows: Image.fromarray(np.concatenate(rows, 1).astype("uint8")).save(sys.argv[sys.argv.index("--draw") + 1])
