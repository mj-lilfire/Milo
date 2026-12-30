"""Remove lone bright dots (a few pixels, one frame) that path tracing leaves in open sky and cloud. Nothing else changes.
Usage: sky_dots.py <plate folder> [titled folder]    With a titled folder, the same pixels are put right there where no title or line covers them.
The old values are kept in <plate folder>/sky_dots.json."""
import glob, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
P = sys.argv[1]; T = sys.argv[2] if len(sys.argv) > 2 else None; note = P + "/sky_dots.json"
if os.path.exists(note): sys.exit("already done")
cv2.setNumThreads(1); fs = sorted(glob.glob(P + "/*.[0-9][0-9][0-9][0-9].png")); assert fs, "no frames"


def save(f, im): t = f + ".tmp.png"; cv2.imwrite(t, im); os.replace(t, f)


def one(f):
    k = int(f[-8:-4]); im = cv2.imread(f); sky = cv2.erode((cv2.imread("%s/depth/depth.%04d.png" % (P, k), -1) == 65535).astype("uint8"), np.ones((9, 9), "uint8")) > 0
    md = cv2.medianBlur(im, 7); g = lambda a: cv2.cvtColor(a, cv2.COLOR_BGR2GRAY).astype(np.int16); up = g(im) - g(md)
    n, lab, st, _ = cv2.connectedComponentsWithStats(((up > 8) & sky).astype("uint8")); hit = np.zeros(sky.shape, bool); dots = []
    for i in range(1, n):
        m = lab == i
        if st[i, 4] <= 16 and up[m].max() > 14: hit |= m; dots.append([int(st[i, 0]), int(st[i, 1]), int(st[i, 4]), int(up[m].max())])
    if not dots: return k, [], 0
    ys, xs = np.nonzero(hit); old = [[int(x), int(y), *map(int, im[y, x])] for x, y in zip(xs, ys)]; left = 0
    if T:
        q = "%s/%05d.png" % (T, k); t = cv2.imread(q); same = hit & (np.abs(t.astype(int) - im).max(2) <= 2); left = int((hit & ~same).sum()); t[same] = md[same]; save(q, t)
    im[hit] = md[hit]; save(f, im); return k, dots, left, old


with ThreadPoolExecutor(6) as e: r = list(e.map(one, fs))
json.dump({str(x[0]): x[3] for x in r if x[1]}, open(note, "w")); h = [x for x in r if x[1]]
print("%d dots taken out of %d of %d frames; most in one frame: %d; dot pixels under a title or line, left alone: %d" % (sum(len(x[1]) for x in h), len(h), len(r), max([len(x[1]) for x in h] or [0]), sum(x[2] for x in h)))
