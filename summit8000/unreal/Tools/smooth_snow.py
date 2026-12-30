"""Take stereo noise off gentle snowfields in the built heightmap.

Stereo elevation data is noisy on bright featureless snow: gentle snowfields come out pocked with
50 to 150 m dimples that are not on the mountain (worst where the square is part 30 m data).
Where the Sentinel-2 scene shows snow, the smoothed slope is under about 35 degrees and the ground is
above the snowline plus 200 m (so crevasse fields lower down are left alone), heights are replaced by
a 56 m Gaussian mean, by at most 12 m, and not on crests or summits. Rock, steep snow and ice below that line keep the measured heights.

Reads Generated/<peak>_hma_4033.f32, writes Generated/<peak>_4033.f32 (what the level is built from),
so running it twice does not smooth twice. Prints how much ground changed and by how much.
Where under 30% of the square is real 8 m data the limit is about 51 degrees instead of 35.
Usage: python smooth_snow.py <peak>"""
import json, os, sys
import numpy as np
from scipy import ndimage as ndi
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

PEAK = sys.argv[1]
GEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated")
N = 4033
_lon = json.load(open(os.path.join(GEN, "..", "..", "terrain", "unreal", PEAK + "_unreal.json")))["lon0"]
SNOWLINE = 4800.0 if PEAK == "nanga-parbat" else 5200.0 if _lon < 78.0 else 5800.0 if PEAK in ("cho-oyu", "shishapangma") else 5500.0
src = os.path.join(GEN, PEAK + "_hma_4033.f32")
if not os.path.exists(src):
    sys.exit("no 8 m heightmap for " + PEAK)
h = np.fromfile(src, dtype="<f4").reshape(N, N)
cell = 32000.0 / (N - 1)
snow = np.asarray(Image.open(os.path.join(GEN, PEAK + "_sat.png")))[..., 3]
snow = np.asarray(Image.fromarray(snow).resize((N, N), Image.BILINEAR)) > 127
hs = ndi.gaussian_filter(h, 7.0)
gy, gx = np.gradient(ndi.gaussian_filter(h, 12.0), cell)
# Mostly 30 m radar data (Dhaulagiri, 12% real 8 m): its dimples are noise on steeper snow too, and there is no fine detail to lose.
_real = json.load(open(os.path.join(GEN, PEAK + "_hma.json"))).get("real8mPercent", 100.0)
LIMIT = 1.25 if _real < 30.0 else 0.70
gentle = (np.hypot(gx, gy) < LIMIT) & snow & (h > SNOWLINE + 200.0)
gentle = ndi.binary_opening(gentle, iterations=4)                 # only real fields, not slivers on ledges
w = np.clip(ndi.gaussian_filter(gentle.astype(np.float32), 8.0) * 1.5 - 0.25, 0.0, 1.0)
crest = h - ndi.gaussian_filter(h, 14.0)                           # crests, summits and ridge lines stay as measured
w *= np.clip(1.0 - (crest - 4.0) / 6.0, 0.0, 1.0)
out = (h + np.clip(hs - h, -12.0, 12.0) * w).astype("<f4")          # no height moves by more than 12 m
out.tofile(os.path.join(GEN, PEAK + "_4033.f32"))
d = np.abs(out - h)
print("%s: snowfields smoothed over %.1f%% of the square; change median %.1f m, 99th percentile %.1f m, max %.1f m; summit %.1f -> %.1f m" % (
    PEAK, (w > 0.5).mean() * 100, float(np.median(d[w > 0.5])) if (w > 0.5).any() else 0.0,
    float(np.percentile(d[w > 0.5], 99)) if (w > 0.5).any() else 0.0, float(d.max()), float(h.max()), float(out.max())))
