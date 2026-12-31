"""Redo the dashed line where cloud covers the ground, on already titled film frames.

Cloud is not in the depth data, so the overlay draws the line over it at full strength. This blends the line back
towards the clean frame between two points of the line, which are followed from frame to frame by projection.
Usage: cloud_fade_line.py <plate folder> <stem> <titled in> <out> <route> <strength over cloud 0-1>
                          <reference frame> <cloud top y> <cloud bottom y> <left x> <right x> [first:last]
The y and x values are read by eye from the reference frame. Pixels outside them are untouched."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
FILMS = os.path.abspath(os.environ.get("S8K_FILMS") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "films")); sys.path.insert(0, FILMS)
import overlay as o
P, stem, tin, out, rid = sys.argv[1:6]; PEAK = rid.rsplit("-", 1)[0]; keep = float(sys.argv[6]); ref, yt, yb, xl, xr = map(int, sys.argv[7:12])
cam = json.load(open("%s/%s_camera.json" % (P, stem))); F = cam["frames"]; W, H = cam["width"], cam["height"]
ter = o.Terrain(PEAK)
pts = np.vstack([q[0] for q in o.approximate(rid, ter, 0.0)[0]])
def xy(k):
    u = o.Camera(F[k], cam["space"], W, H).project(pts); return np.c_[u[0], u[1]]
r = xy(ref); inside = (r[:, 0] > xl) & (r[:, 0] < xr); idx = np.where(inside)[0]
it, ib = idx[np.argmin(abs(r[idx, 1] - yt))], idx[np.argmin(abs(r[idx, 1] - yb))]
print("reference: top %s asked %d, bottom %s asked %d" % (r[it].round(), yt, r[ib].round(), yb))
os.makedirs(out, exist_ok=True); n = len(F); a, b = (map(int, sys.argv[12].split(":")) if len(sys.argv) > 12 else (0, n))
def one(k):
    t = cv2.imread("%s/%s/%05d.png" % (P, tin, k)); c = cv2.imread("%s/%s.%04d.png" % (P, stem, k)); q = xy(k)
    top, bot = q[it, 1] + (yt - r[it, 1]), q[ib, 1] + (yb - r[ib, 1]); dx = q[it, 0] - r[it, 0]
    y = np.arange(H, dtype=np.float32); s = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)); f = 26.0
    w = 1 - (1 - keep) * s((y - top + f / 2) / f) * s((bot + f / 2 - y) / f)
    x0, x1 = int(round(xl + dx)), int(round(xr + dx)); m = np.ones((H, W, 1), np.float32); m[:, x0:x1, 0] = w[:, None]
    cv2.imwrite("%s/%05d.png" % (out, k), np.rint(c + (t.astype(np.float32) - c) * m).astype("uint8"))
    return top, bot
with ThreadPoolExecutor(6) as e: R = list(e.map(one, range(a, b)))
if len(R) > 1: print("band moves: top %.0f to %.0f, bottom %.0f to %.0f, largest step %.1f px" % (R[0][0], R[-1][0], R[0][1], R[-1][1], max(abs(R[i+1][0]-R[i][0]) for i in range(len(R)-1))))
