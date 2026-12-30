"""Remove isolated needle towers from the built heightmaps.

The 8 m source has a few blunders that stand as towers 110 m or more above everything 64 m away
on all sides (the same ones show in every Karakoram square). Nothing real at this grid does that.
Each is replaced by the surrounding surface (grey opening, smoothed). Prints what it removed.
Usage: python despike.py <peak> [...]"""
import sys, os
import numpy as np
from scipy import ndimage as ni

GEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated")


def _towers(h, ring_cells, drop_m, grow, open_size):
    ring = np.ones((2 * ring_cells + 1, 2 * ring_cells + 1), bool); ring[1:-1, 1:-1] = False
    core = (h - ni.maximum_filter(h, footprint=ring)) > drop_m
    if not core.any():
        return h, 0
    region = ni.binary_dilation(core, iterations=grow)
    opened = ni.grey_opening(h, size=(open_size, open_size))
    w = ni.gaussian_filter(region.astype(np.float32), 2.0)
    return (h * (1 - w) + ni.gaussian_filter(opened, 2.0) * w).astype(np.float32), int(ni.label(core)[1])


def despike(h):
    """Three passes, each a shape nothing real has at this grid:
    needles 110 m above everything 64 m away; obelisks 180 m above everything 126 m away (a free-standing
    tower steeper than 55 degrees on every side); and single cells more than 10 m above all eight neighbours
    (pins that cast tent-shaped shadows), which are lowered to their highest neighbour."""
    h, k1 = _towers(h, 8, 110.0, 9, 21)
    h, k2 = _towers(h, 16, 180.0, 18, 41)
    pins = 0
    nb = np.ones((3, 3), bool); nb[1, 1] = False
    for _ in range(2):
        m = ni.maximum_filter(h, footprint=nb)
        p = (h - m) > 10.0
        pins += int(p.sum())
        h = np.where(p, m, h).astype(np.float32)
    return h, (k1, k2, pins)


if __name__ == "__main__":
    for peak in sys.argv[1:]:
        for suffix in ("_hma_4033.f32", "_4033.f32"):
            f = os.path.join(GEN, peak + suffix)
            if not os.path.exists(f):
                continue
            h = np.fromfile(f, dtype=np.float32)
            n = int(round(len(h) ** 0.5))
            out, k = despike(h.reshape(n, n))
            if any(k):
                out.tofile(f)
            print("%s%s: %d needle(s), %d obelisk(s), %d single-cell pin(s) removed; max %.1f m" % ((peak, suffix) + k + (float(out.max()),)))
