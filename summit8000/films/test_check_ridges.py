"""python test_check_ridges.py CLEAN_FRAME CAMERA.json INDEX PEAK   - checks the checker with known movements"""
import sys, json, numpy as np
from PIL import Image, ImageEnhance, ImageFilter
import overlay as o, check_ridges as r

A = Image.open(sys.argv[1]).convert("RGB"); cam = json.load(open(sys.argv[2])); ter = o.Terrain(sys.argv[4])
c = o.Camera(cam["frames"][int(sys.argv[3])], cam.get("space", "local"), cam["width"], cam["height"]); W, H = A.size; px = W / 1920

def regrade(im):
    a = np.asarray(ImageEnhance.Contrast(im).enhance(1.35), np.float32); a = a * [.86, .97, 1.18] + np.random.default_rng(1).normal(0, 6, a.shape); return Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
def move(im, dx, dy): return im.transform(im.size, Image.AFFINE, (1, 0, -dx * px, 0, 1, -dy * px), Image.BICUBIC)
def warp(im, amp):
    """only the summit area is pushed up, as a model might do"""
    P = c.project([0, 0, 8.84])[0:2]; sx, sy = float(P[0][0]) * W / c.W, float(P[1][0]) * H / c.H; a = np.asarray(im, np.float32); y, x = np.mgrid[:H, :W]; d = amp * px * np.exp(-(((x - sx) / (.16 * W)) ** 2 + ((y - sy) / (.2 * H)) ** 2)); yy = np.clip(y + d, 0, H - 1.01); j = yy.astype(int); f = (yy - j)[..., None]
    return Image.fromarray((a[j, x] * (1 - f) + a[np.minimum(j + 1, H - 1), x] * f).astype("uint8"))
def cloud(im):
    a = np.asarray(im, np.float32).copy(); a[int(.12 * H):] = a[int(.12 * H):] * .03 + 225; return Image.fromarray(np.clip(a + np.random.default_rng(2).normal(0, 3, a.shape), 0, 255).astype("uint8"))

bad = 0
for name, B, want in (("same frame", A, "PASS"), ("new colour, contrast and grain", regrade(A), "PASS"), ("slightly soft", A.filter(ImageFilter.GaussianBlur(1.2 * W / 1920)), "PASS"), ("whole frame moved 1.5 px", move(regrade(A), 1.5, 0), "PASS"),
                      ("whole frame moved 6 px", move(regrade(A), 4, 5), "FAIL"), ("summit pushed up 10 px", warp(regrade(A), 10), "FAIL"), ("mountain buried in cloud", cloud(A), "CANNOT JUDGE")):
    v = r.verdict(*r.compare(A, B, c, ter, 18)[:2], 3.0); ok = v["verdict"] == want; bad += not ok
    print("ok  " if ok else "BAD ", f"{name:32s} {v['verdict']:13s} measured {v['points_measured']}/{v['points_asked']}  moved {v['share_moved']:.0%}  typical skyline {v['skyline']['typical']} ridge {v['ridge']['typical']}")
sys.exit(bad)
