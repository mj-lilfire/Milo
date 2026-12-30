"""Remove lone bright dots (up to about 10 pixels across, one frame) that path tracing leaves in open sky and cloud. Nothing else changes.
Usage: sky_dots.py <plate folder> [titled folder]    With a titled folder, the same pixels are put right there where no title or line covers them.
The old values are kept in <plate folder>/sky_dots.json."""
import glob, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
P = sys.argv[1]; T = sys.argv[2] if len(sys.argv) > 2 else None; note = P + "/sky_dots.json"
if os.path.exists(note): sys.exit("already done")
cv2.setNumThreads(1); fs = sorted(glob.glob(P + "/*.[0-9][0-9][0-9][0-9].png")); assert fs, "no frames"

yy, xx = np.mgrid[-8:9, -8:9]; rr = np.hypot(yy, xx); NEAR = ((rr > 3.4) & (rr <= 4.7)).astype("uint8"); RING = ((rr > 6.3) & (rr <= 8.2)).astype("uint8"); DISC = (rr <= 5.2).astype("uint8")


def save(f, im): t = f + ".tmp.png"; cv2.imwrite(t, im); os.replace(t, f)


def one(f):
    k = int(f[-8:-4]); im = cv2.imread(f); sky = cv2.erode((cv2.imread("%s/depth/depth.%04d.png" % (P, k), -1) == 65535).astype("uint8"), np.ones((9, 9), "uint8")) > 0
    # A glint is 2 or 3 pixels wide and brighter than everything on two rings round it (about 4 and 7 pixels out); cloud edges and tufts are not.
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); far, close = cv2.dilate(g, RING), cv2.dilate(g, NEAR); core = ((g.astype(np.int16) - np.maximum(far, close) > 8) & sky).astype("uint8")
    n, lab, st, ce = cv2.connectedComponentsWithStats(core); hit = np.zeros(sky.shape, bool); dots = []; md = im
    if n > 1:
        near = cv2.dilate(core, DISC) > 0; base = cv2.medianBlur(im, 13)
        hit = near & sky & (g.astype(np.int16) > cv2.cvtColor(base, cv2.COLOR_BGR2GRAY).astype(np.int16) + 3) | (core > 0)
        md = cv2.inpaint(im, hit.astype("uint8"), 4, cv2.INPAINT_TELEA); dots = [[int(ce[q][0]), int(ce[q][1]), int(st[q, 4]), int(g[lab == q].max())] for q in range(1, n)]
    if not dots: return k, [], 0
    ys, xs = np.nonzero(hit); old = [[int(x), int(y), *map(int, im[y, x])] for x, y in zip(xs, ys)]; left = 0
    if T:
        q = "%s/%05d.png" % (T, k); t = cv2.imread(q); same = hit & (np.abs(t.astype(int) - im).max(2) <= 2); left = int((hit & ~same).sum()); t[same] = md[same]; save(q, t)
    im[hit] = md[hit]; save(f, im); return k, dots, left, old


with ThreadPoolExecutor(6) as e: r = list(e.map(one, fs))
json.dump({str(x[0]): x[3] for x in r if x[1]}, open(note, "w")); h = [x for x in r if x[1]]
print("%d dots taken out of %d of %d frames; most in one frame: %d; dot pixels under a title or line, left alone: %d" % (sum(len(x[1]) for x in h), len(h), len(r), max([len(x[1]) for x in h] or [0]), sum(x[2] for x in h)))
