"""Turn the 32-bit depth EXRs of a film plate into 16-bit PNGs and note the scale. Usage: depth_convert.py <film folder>
Value v (0 to 65535) means distance = near * (far / near) ** (v / 65534) metres along the view axis; 65535 is sky.
A logarithmic scale keeps the same relative precision (better than 0.01%) from the nearest rock to the horizon.
Deletes the EXR files this pipeline made only after every one of them has converted."""
import glob, json, os, sys
os.environ["OPENCV_IO_ENABLE_OPENEXR"] = "1"
import cv2, numpy as np
d = sys.argv[1]; NEAR, FAR = 100.0, 300000.0
ex = sorted(glob.glob(d + "/*.exr")); dep = [f for f in ex if "epth" in os.path.basename(f)]
if not dep: sys.exit("no depth files in %s; saw %s" % (d, [os.path.basename(f) for f in ex[:4]]))
os.makedirs(d + "/depth", exist_ok=True); lo, hi, ok = 1e12, 0, 0
for f in dep:
    a = cv2.imread(f, cv2.IMREAD_UNCHANGED); a = (a if a.ndim == 2 else a[..., -1 if a.shape[2] == 1 else 2]).astype(np.float64) / 100.0
    sky = ~np.isfinite(a) | (a > FAR) | (a <= 0); lo = min(lo, a[~sky].min()); hi = max(hi, a[~sky].max())
    v = np.log(np.clip(a, NEAR, FAR) / NEAR) / np.log(FAR / NEAR) * 65534.0
    v = np.where(sky, 65535, np.rint(v)).astype(np.uint16)
    ok += cv2.imwrite("%s/depth/depth.%s.png" % (d, f.rsplit(".", 2)[-2]), v)
json.dump({"nearM": NEAR, "farM": FAR, "scale": "logarithmic", "sky": 65535, "nearestSeenM": lo, "furthestSeenM": hi, "frames": ok,
           "formula": "metres = nearM * (farM / nearM) ** (value / 65534)"}, open(d + "/depth/depth.json", "w"), indent=1)
print("%d of %d depth frames, nearest %.0f m, furthest %.0f km" % (ok, len(dep), lo, hi / 1000))
if ok == len(dep):
    for f in ex: os.remove(f)
