"""Remove isolated needle towers from the built heightmaps.

The 8 m source has a few blunders that stand as towers 110 m or more above everything 64 m away
on all sides (the same ones show in every Karakoram square). Nothing real at this grid does that.
Each is replaced by the surrounding surface (grey opening, smoothed). Prints what it removed.
Usage: python despike.py <peak> [...]"""
import sys, os
import numpy as np
from scipy import ndimage as ni

GEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated")


def despike(h):
    ring = np.ones((17, 17), bool); ring[1:-1, 1:-1] = False
    d = h - ni.maximum_filter(h, footprint=ring)
    core = d > 110.0
    if not core.any():
        return h, 0
    region = ni.binary_dilation(core, iterations=9)
    opened = ni.grey_opening(h, size=(21, 21))
    w = ni.gaussian_filter(region.astype(np.float32), 2.0)
    out = h * (1 - w) + ni.gaussian_filter(opened, 2.0) * w
    return out.astype(np.float32), int(ni.label(core)[1])


if __name__ == "__main__":
    for peak in sys.argv[1:]:
        for suffix in ("_hma_4033.f32", "_4033.f32"):
            f = os.path.join(GEN, peak + suffix)
            if not os.path.exists(f):
                continue
            h = np.fromfile(f, dtype=np.float32)
            n = int(round(len(h) ** 0.5))
            out, k = despike(h.reshape(n, n))
            if k:
                out.tofile(f)
            print("%s%s: %d tower(s) removed, max %.1f m" % (peak, suffix, k, float(out.max())))
