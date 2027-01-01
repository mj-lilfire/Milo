"""Fine per-pixel maps for the terrain material, from data already on disk (no downloads).

  python fine_maps.py <peak>

Writes ../Generated/<peak>_fine.png, 4096 x 4096 RGBA, row 0 = north, covering the 32 km square:
  R  signed distance to the Sentinel-2 snow edge, 0.5 = on the edge, full scale +/-120 m (inside snow > 0.5).
     The satellite snow map is 10 to 20 m data; a distance field lets the material move the edge with
     slope, gullies and ribs measured in the 8 m terrain instead of cutting round blobs.
  G  unblurred curvature of the terrain (0.5 flat, below 0.5 = gully or hollow, above = rib or crest).
  B,A  world-space surface normal X (east) and Y (south) from the terrain at its full resolution.
Nothing here is invented: every channel is derived from the measured terrain and the satellite snow map."""
import os, sys
import numpy as np
from scipy import ndimage as ndi
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

PEAK = sys.argv[1]; DRY = (os.environ.get("S8K_DRY") == "1") * "_dry"
GEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated")
N, T = 4033, 4096
import json
_lon = json.load(open(os.path.join(GEN, "..", "..", "terrain", "unreal", PEAK + "_unreal.json")))["lon0"]
SNOWLINE = 4800.0 if PEAK == "nanga-parbat" else 5200.0 if _lon < 78.0 else 5800.0 if PEAK in ("cho-oyu", "shishapangma") else 5500.0   # as Scripts/build_scene.py
h = np.fromfile(os.path.join(GEN, PEAK + "_4033.f32"), dtype="<f4").reshape(N, N)
cell = 32000.0 / (N - 1)
GAP = os.environ.get("S8K_GAP") == "1"                                    # test copies with the repaired gaps: curvature and normals must belong to THAT ground, or old steps stay as blobs of snow and dark spots
if GAP:
    if not DRY: sys.exit("S8K_GAP needs S8K_DRY: the app's own maps stay as they are")
    cell = json.load(open(os.path.join(GEN, "..", "..", "terrain", "unreal", PEAK + "_unreal.json")))["extentKm"] * 1000.0 / (N - 1); g_ = np.fromfile(os.path.join(GEN, PEAK + "_4033_gap.f32"), dtype="<f4").reshape(N, N)
    a_ = np.abs(np.arange(N) - N // 2) * cell; in_ = np.clip((N // 2 * 2.5 - 150 - np.maximum(a_[None, :], a_[:, None])) / 250, 0, 1); h = np.float32(h + (g_ - h) * in_ * in_ * (3 - 2 * in_))      # as Tools/fine_patch.py

lap = ndi.gaussian_laplace(h, 1.0)                       # > 0 in hollows
cav = np.clip(0.5 - lap * 0.22, 0.0, 1.0)
gy, gx = np.gradient(ndi.gaussian_filter(h, 0.6), cell)  # rows run south, columns east
nrm = np.sqrt(gx * gx + gy * gy + 1.0)
nx, ny = -gx / nrm, -gy / nrm

_s = os.path.join(GEN, PEAK + "_sat%s.png" % DRY)
sat = np.asarray(Image.open(_s if os.path.exists(_s) else os.path.join(GEN, PEAK + "_sat.png")))
snow = sat[..., 3] > 127
if DRY:                                                                   # the distance field blows a patch of a few pixels up to a smooth oval of 50 m: leave those out
    from scipy import ndimage as _nd
    for val, least in ((False, 10), (True, 6)):
        lab, cnt = _nd.label(snow == val); small = np.bincount(lab.ravel()) < least; small[0] = False
        snow = np.where(small[lab], not val, snow); print("%s patches under %d pixels left out: %d" % ("snow" if val else "rock", least, small.sum()))

# Stereo elevation data is noisy on bright featureless snow: gentle snowfields come out pocked with
# 50 to 150 m dimples that are not on the mountain. Where the satellite shows snow, the slope is under
# about 35 degrees and the ground is well above the glacier snowline (so real crevasse fields low down
# are left alone), the SHADING normal and curvature are taken from a smoothed surface. Heights are untouched.
snow_g = np.asarray(Image.fromarray(snow.astype(np.uint8) * 255).resize((N, N), Image.BILINEAR)) > 127
hs = ndi.gaussian_filter(h, 9.0)
sgy, sgx = np.gradient(hs, cell)
gentle = (np.hypot(sgx, sgy) < 0.70) & snow_g & (h > SNOWLINE + 500.0)
wsm = ndi.gaussian_filter(gentle.astype(np.float32), 6.0)
wsm = np.clip(wsm * 1.6 - 0.3, 0.0, 1.0)
sn = np.sqrt(sgx * sgx + sgy * sgy + 1.0)
nx = nx * (1 - wsm) + (-sgx / sn) * wsm
ny = ny * (1 - wsm) + (-sgy / sn) * wsm
cav = cav * (1 - wsm) + 0.5 * wsm
tc = 32000.0 / T
sd = (ndi.distance_transform_edt(snow) - ndi.distance_transform_edt(~snow)) * tc
sd = np.clip(0.5 + sd / 240.0, 0.0, 1.0)

def up(a):
    return ndi.zoom(a, T / N, order=1, mode="nearest", grid_mode=False)[:T, :T]

def pad(a):
    if a.shape == (T, T):
        return a
    out = np.zeros((T, T), a.dtype); out[:a.shape[0], :a.shape[1]] = a
    out[a.shape[0]:, :] = out[a.shape[0] - 1:a.shape[0], :]; out[:, a.shape[1]:] = out[:, a.shape[1] - 1:a.shape[1]]
    return out

q = lambda a: (np.clip(a, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
img = np.dstack([q(pad(sd)), q(pad(up(cav))), q(pad(up(nx)) * 0.5 + 0.5), q(pad(up(ny)) * 0.5 + 0.5)])
Image.fromarray(img, "RGBA").save(os.path.join(GEN, PEAK + "_fine%s.png" % DRY))
print("%s: fine maps written; snow %.1f%%, steeper than 55 deg %.1f%%" % (
    PEAK, snow.mean() * 100, (1.0 / nrm < 0.574).mean() * 100))
