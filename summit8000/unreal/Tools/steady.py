"""Finish of a film plate: settle the render's grain by following each point into the two frames before and after, then the camera's part (Tools/grade.py).
steady.py <plate folder> <out folder> [jobs]      The plate itself stays as it is. A neighbour counts only where it agrees after following the motion, so nothing smears or ghosts."""
import glob, os, sys
from concurrent.futures import ProcessPoolExecutor
import cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

LIT = float(os.environ.get("S8K_LIT", "0")); EXT = os.environ.get("S8K_EXT", ".png")                                                     # .jpg: a third of the room, full colour resolution


def work(a):
    fs, k, out = a; to = out + "/" + os.path.basename(fs[k])[:-4] + EXT
    if os.path.exists(to): return 0
    import grade
    cv2.setNumThreads(2); c = cv2.imread(fs[k])[..., :3]; H, W = c.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); flow = cv2.DISOpticalFlow_create(1); g = cv2.cvtColor(c, cv2.COLOR_BGR2GRAY)
    cf = c.astype(np.float32); cs = cv2.GaussianBlur(cf, (0, 0), 1.2); S, N = cf.copy(), np.ones((H, W, 1), np.float32)
    lum = cv2.GaussianBlur(g.astype(np.float32), (0, 0), 6) / 255; keep = (1 - LIT * np.clip((lum - 0.26) / 0.12, 0, 1))[..., None]      # S8K_LIT 0 to 1: how much less averaging in the light, where there is hardly any grain to settle
    for j in (k - 2, k - 1, k + 1, k + 2):
        if not 0 <= j < len(fs): continue
        b = cv2.imread(fs[j])[..., :3]; f = flow.calc(g, cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), None); mx, my = xx + f[..., 0], yy + f[..., 1]
        w = cv2.remap(b, mx, my, cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        e = np.abs(cv2.GaussianBlur(w, (0, 0), 1.2) - cs).max(2); q = np.clip(1.6 - e / 5.0, 0, 1) * ((mx >= 0) & (mx <= W - 1) & (my >= 0) & (my <= H - 1)); q = q[..., None].astype(np.float32) * keep; S += w * q; N += q
    o = grade.grade(np.uint16(np.clip(S / N, 0, 255) * 257)) * 255; o += np.random.default_rng(7).random((H, W, 1), np.float32); t = to + ".tmp" + EXT; cv2.imwrite(t, np.uint8(np.clip(o, 0, 255)), [1, 98, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, 0x111111] if EXT == ".jpg" else []); os.replace(t, to); return 1


if __name__ == "__main__":
    p, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); fs = sorted(glob.glob(p + "/*.[0-9][0-9][0-9][0-9].png")); assert len({os.path.basename(f).split(".")[0] for f in fs}) == 1, "pictures of two names in the folder"
    with ProcessPoolExecutor(int(sys.argv[3]) if len(sys.argv) > 3 else 8) as e: print("finished", sum(e.map(work, [(fs, k, out) for k in range(len(fs))])), "of", len(fs))
