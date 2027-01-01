"""ridge_masks.py <plate folder> [reach in mask pixels, 10]   Cloud masks put right along ridges, after film_masks.py and before cloud_note.py and overlay.py.
A route on a crest is drawn just above it, and there the mask sees the cloud sea tens of kilometres BEHIND the ridge: the line was cut although nothing hides it.
So within a few pixels of an edge in the depth picture, the far side takes the cloud cover of the near ground beside it. Cloud in front of the ridge still hides
the line. First run: clouds/ becomes clouds_raw/, the corrected masks go to clouds/. Always works from clouds_raw/, so it can be run again."""
import glob, os, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
from scipy import ndimage as ndi
P = sys.argv[1]; R = int(sys.argv[2]) if len(sys.argv) > 2 else 10; raw, out = P + "/clouds_raw", P + "/clouds"; cv2.setNumThreads(1)
if not os.path.isdir(raw): os.rename(out, raw)
os.makedirs(out, exist_ok=True); K = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * R + 1, 2 * R + 1))


def one(f):
    k = f[-8:-4]; m = cv2.imread(f, 0); h, w = m.shape; z = cv2.imread("%s/depth/depth.%s.png" % (P, k), -1).astype(np.float32); D = cv2.resize(100 * 3000.0 ** (z / 65534.0), (w, h), interpolation=cv2.INTER_NEAREST).astype(np.float32)
    near = D * 1.3 < cv2.dilate(D, K); far = D > cv2.erode(D, K) * 1.3; near &= ~far
    if near.any():
        v = cv2.erode(np.where(near, m, 255).astype(np.uint8), np.ones((5, 5), np.uint8)); d, i = ndi.distance_transform_edt(~near, return_indices=True); t = far & (d <= R); n = m.copy(); n[t] = np.minimum(v[i[0][t], i[1][t]], m[t])
    else: n = m
    cv2.imwrite("%s/cloud.%s.png" % (out, k), n); return float((n != m).mean())


F = sorted(glob.glob(raw + "/cloud.*.png"))
with ThreadPoolExecutor(8) as e: v = list(e.map(one, F))
print("RIDGE MASKS DONE %d; changed %.2f%% of the picture on average, most %.2f%%" % (len(F), 100 * np.mean(v), 100 * max(v)))
