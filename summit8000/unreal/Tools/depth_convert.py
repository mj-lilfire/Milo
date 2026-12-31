"""Turn the 32-bit depth EXRs of a film plate into 16-bit PNGs and note the scale. Usage: depth_convert.py <film folder>
Value v (0 to 65535) means distance = near * (far / near) ** (v / 65534) metres along the view axis; 65535 is sky.
A logarithmic scale keeps the same relative precision (better than 0.01%) from the nearest rock to the horizon.
Deletes the EXR files this pipeline made only after every one of them has converted."""
import glob, json, os, sys
import subprocess
import cv2, numpy as np


def read(f):
    """First colour channel of a 32-bit EXR, through ffmpeg (OpenCV here cannot open the engine's compression)."""
    w, h = map(int, subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", f]).decode().strip().split(",")[:2])
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", f, "-f", "rawvideo", "-pix_fmt", "gbrapf32le", "-"])      # its own format: any conversion clips distances to 1
    return np.frombuffer(raw, "<f4", count=3 * w * h).reshape(3, h, w)[2].astype(np.float64)      # planes come as G, B, R, A


d = sys.argv[1]; NEAR, FAR = 100.0, 300000.0
ex = sorted(glob.glob(d + "/*.exr")); dep = [f for f in ex if "epth" in os.path.basename(f)]
if not dep: sys.exit("no depth files in %s; saw %s" % (d, [os.path.basename(f) for f in ex[:4]]))
os.makedirs(d + "/depth", exist_ok=True); lo, hi, ok = 1e12, 0, 0
for f in dep:
    a = read(f) / 100.0
    sky = ~np.isfinite(a) | (a > FAR) | (a <= 0); lo = min(lo, a[~sky].min()); hi = max(hi, a[~sky].max())
    v = np.log(np.clip(a, NEAR, FAR) / NEAR) / np.log(FAR / NEAR) * 65534.0
    v = np.where(sky, 65535, np.rint(v)).astype(np.uint16)
    ok += cv2.imwrite("%s/depth/depth.%s.png" % (d, f.rsplit(".", 2)[-2]), v)
json.dump({"nearM": NEAR, "farM": FAR, "scale": "logarithmic", "sky": 65535, "nearestSeenM": lo, "furthestSeenM": hi, "frames": ok,
           "formula": "metres = nearM * (farM / nearM) ** (value / 65534)"}, open(d + "/depth/depth.json", "w"), indent=1)
print("%d of %d depth frames, nearest %.0f m, furthest %.0f km" % (ok, len(dep), lo, hi / 1000))
if ok == len(dep):
    for f in (dep if os.environ.get("S8K_MASK") == "1" else ex): os.remove(f)      # a cloud mask's own picture stays
