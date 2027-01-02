"""Take fine grain out of the open sky of a film plate, using the depth pictures to know where the sky is.
Only sky pixels change; ridges and rock are untouched, and cloud edges are kept (differences above about 12 levels are left alone).
Usage: smooth_sky.py <plate folder>   Rewrites the PNGs in place, once: a marker file stops a second pass."""
import glob, os, sys, time
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
P = sys.argv[1]; mark = P + "/sky_smoothed.txt"
if os.path.exists(mark): sys.exit("already smoothed")
cv2.setNumThreads(1); fs = sorted(glob.glob(P + "/*.[0-9][0-9][0-9][0-9].png")); assert fs, "no frames"
assert len({os.path.basename(f).split(".")[0] for f in fs}) == 1, "pictures of two names in the folder"
part = P + "/sky_partly.txt"; done = set(open(part).read().split()) if os.path.exists(part) else set(); fs = [f for f in fs if f[-8:-4] not in done]; print(len(done), "done before,", len(fs), "to do")      # goes on after a stop; no frame is smoothed twice


def one(f):
    im = cv2.imread(f); z = cv2.imread("%s/depth/depth.%s.png" % (P, f[-8:-4]), -1); sky = (z == 65535).astype("uint8")
    m = cv2.GaussianBlur(cv2.erode(sky, np.ones((9, 9), "uint8")).astype("float32"), (0, 0), 1.5)[..., None]         # stay clear of the skyline
    s = im.astype("float32")
    for _ in range(2): s = cv2.bilateralFilter(s, 9, 12, 3.0)
    d = np.random.default_rng(int(f[-8:-4])).uniform(-.5, .5, im.shape[:2] + (1,))                                      # a trace of dither, so a smooth sky does not band
    out = np.clip(np.round(im * (1 - m) + (s + d) * m), 0, 255).astype("uint8"); t = f + ".tmp.png"; cv2.imwrite(t, out)
    for k in range(60):                                                                                                 # another program may be reading the frame just now
        try: os.replace(t, f); break
        except PermissionError:
            if k == 59: raise
            time.sleep(1)
    with open(part, "a") as q: q.write(f[-8:-4] + "\n")
    q = m[..., 0] > .99; hp = lambda a: float((a.astype("float32") - cv2.GaussianBlur(a.astype("float32"), (0, 0), 2))[q].std()) if q.any() else 0
    return hp(im), hp(out)


with ThreadPoolExecutor(12) as e: r = list(e.map(one, fs))
open(mark, "w").write("sky grain before %.2f, after %.2f levels (average of %d frames)\n" % (*np.mean(r, 0), len(r))); print(open(mark).read().strip())
