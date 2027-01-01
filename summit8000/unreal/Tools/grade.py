"""The camera's part of the photoreal look, on finished frames: a natural tone curve that keeps lit snow, and the crispness of a good lens. grade.py <in.png> <out.png>   or   grade.py <plate folder> <out folder>
No invented detail, no grain, no flare; the sky (smooth) is not sharpened."""
import glob, os, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
X = np.linspace(0, 1, 65536); K = ((0, 0), (0.06, 0.034), (0.18, 0.140), (0.38, 0.360), (0.58, 0.590), (0.76, 0.768), (0.90, 0.893), (1, 0.985))
from scipy.interpolate import PchipInterpolator
LUT = np.float32(PchipInterpolator(*zip(*K))(X))


def grade(im):
    a = im.astype(np.float32) / (65535 if im.dtype == np.uint16 else 255); L = a @ np.float32([0.07, 0.72, 0.21]); d1, d2 = L - cv2.GaussianBlur(L, (0, 0), 1.1), L - cv2.GaussianBlur(L, (0, 0), 3.2)
    act = np.clip(cv2.GaussianBlur(np.abs(d1), (0, 0), 6) * 140 - 0.25, 0, 1)            # where there is something to sharpen: not in sky and smooth cloud
    G = np.clip(L + act * np.clip(0.95 * d1 + 0.28 * d2, -0.10, 0.10), 0, 1); T = LUT[np.int32(G * 65535)]; r = T / np.maximum(L, 1e-3); out = a * r[..., None]
    g = out @ np.float32([0.07, 0.72, 0.21]); return np.clip(g[..., None] + (out - g[..., None]) * 0.96, 0, 1)


def one(f, t):
    o = grade(cv2.imread(f, -1)[..., :3]) * 255; cv2.imwrite(t, np.uint8(np.clip(o + np.random.default_rng(7).random(o.shape[:2], np.float32)[..., None], 0, 255)))      # half a step of fixed dither against bands in the sky


if __name__ == "__main__":
    a, b = sys.argv[1:3]
    if os.path.isdir(a):
        cv2.setNumThreads(1); os.makedirs(b, exist_ok=True); fs = sorted(glob.glob(a + "/*.[0-9][0-9][0-9][0-9].png"))
        with ThreadPoolExecutor(12) as e: list(e.map(lambda f: one(f, b + "/" + os.path.basename(f)), fs))
        print("graded", len(fs))
    else: one(a, b)
