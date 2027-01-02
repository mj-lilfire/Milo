"""Look for sudden steps in a film's raw frames (clouds cut off for one frame, shadows that jump): step_check.py <film folder> [first] [last]
Each 64 px tile's change against the frames before and after, less what is normal there nearby in time. Over about 1.5 is worth a look; the old cloud map gave 5 to 17. Reads only."""
import cv2, glob, sys, numpy as np
from concurrent.futures import ThreadPoolExecutor
cv2.setNumThreads(1); F = sorted(f for f in glob.glob(sys.argv[1] + "/*_fly.*.png")); a, b = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, len(F)); F = F[a:b]
def rd(p):
    i = cv2.imread(p, -1); i = (i / 257. if i.dtype == np.uint16 else i).astype(np.float32)[..., :3].mean(2); return cv2.GaussianBlur(cv2.resize(i, (960, 540), interpolation=cv2.INTER_AREA), (0, 0), 1)
T = []
with ThreadPoolExecutor(8) as e:
    for k in range(0, len(F) - 2, 48):
        s = np.stack(list(e.map(rd, F[k:k + 50]))); d = np.abs(s[1:-1] - (s[:-2] + s[2:]) / 2)[:, :528]; T.append(d.reshape(len(d), 33, 16, 60, 16).mean((2, 4)))
t = np.concatenate(T); x = np.stack([t[i] - np.median(t[max(0, i - 6):i + 7], 0) for i in range(len(t))]); n = (x > 1.5).sum((1, 2))
print("%s: %d frames, %d with a step over 1.5, largest %.2f" % (sys.argv[1], len(F), (n > 0).sum(), x.max()))
for i in np.argsort(-x.reshape(len(x), -1).max(1))[:8]: r, c = np.unravel_index(x[i].argmax(), x[i].shape); print("  frame %4d  at x %4d y %4d  %.2f  (%d tiles)" % (a + i + 1, c * 64, r * 64, x[i].max(), n[i]))
