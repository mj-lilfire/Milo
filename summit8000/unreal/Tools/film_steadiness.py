"""Measure flicker in neighbouring film frames: line each frame up with the one before (optical flow), then see what still changes.
Usage: film_steadiness.py <plate folder> [picture out]   Reports sky/cloud, dark rock and snow separately, and frames whose change stands out."""
import glob, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
P = sys.argv[1]; fs = sorted(glob.glob(P + "/*.[0-9][0-9][0-9][0-9].png")); cv2.setNumThreads(1)
im = [cv2.imread(f) for f in fs]; H, W = im[0].shape[:2]; gx, gy = np.meshgrid(np.arange(W, dtype="float32"), np.arange(H, dtype="float32"))


def pair(i):
    a, b = im[i], im[i + 1]; ga, gb = (cv2.cvtColor(x, cv2.COLOR_BGR2GRAY) for x in (a, b))
    fl = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(gb, ga, None)
    w = cv2.remap(ga, gx + fl[..., 0], gy + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype("float32"); d = gb.astype("float32") - w; d[:24] = d[-24:] = 0; d[:, :24] = d[:, -24:] = 0
    z = cv2.imread("%s/depth/depth.%s.png" % (P, fs[i + 1][-8:-4]), -1); sky = z == 65535; g = {"sky and cloud": sky, "dark ground": ~sky & (gb < 80), "bright ground": ~sky & (gb >= 80)}
    return {k: (float(np.abs(d[m]).mean()), float(np.percentile(np.abs(d[m]), 99.9)), float(d[m].mean())) for k, m in g.items()}, np.abs(d)


with ThreadPoolExecutor(12) as e: r = list(e.map(pair, range(len(im) - 1)))
for k in r[0][0]:
    v = np.array([x[0][k] for x in r]); print("%-14s change left after lining up: average %.2f levels, worst 0.1%% of pixels %.0f, whole-area brightness step at most %.2f, busiest frame %.1f times the usual" % (k, v[:, 0].mean(), v[:, 1].mean(), np.abs(v[:, 2]).max(), v[:, 0].max() / np.median(v[:, 0])))
if len(sys.argv) > 2: cv2.imwrite(sys.argv[2], np.clip(np.mean([x[1] for x in r], 0) * 12, 0, 255).astype("uint8"))
