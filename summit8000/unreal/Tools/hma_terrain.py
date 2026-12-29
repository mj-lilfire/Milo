"""Resample the NASA High Mountain Asia 8 m DEM onto the terrain grid, filling gaps from the 30 m data.

Source: HMA_DEM8m_MOS v1 (NSIDC), one GeoTIFF tile per roughly 100 km, float32 metres,
nodata -9999, in a custom Albers Equal Area projection (standard parallels 25 N and 47 N,
origin 36 N 85 E, WGS84). Needs a free NASA Earthdata login to download. Citation:
Shean, D. (2017). High Mountain Asia 8-meter DEM Mosaics Derived from Optical Imagery,
Version 1. NASA National Snow and Ice Data Center DAAC. doi:10.5067/KXOVQ9L172S2

The tile's heights and the 30 m data use different vertical references, so the offset
between them is measured here from the data (median difference on gentle ground) and
applied to the 8 m heights; it is not taken from a geoid model.

Usage: python hma_terrain.py <tile.tif> [peak]     (numpy, scipy, tifffile, imagecodecs)
Writes ../Generated/<peak>_hma_4033.f32 (float32 metres, row 0 = north, same grid as
detail_terrain.py), <peak>_hma.json and <peak>_hma_preview.png.
"""
import json, math, os, sys
import numpy as np
import tifffile
from scipy import ndimage as ndi
from PIL import Image

TILE = sys.argv[1]
PEAK = sys.argv[2] if len(sys.argv) > 2 else "everest"
HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "Generated")
SRC = os.path.join(HERE, "..", "..", "terrain", "unreal")
N_OUT = 4033
A, F = 6378137.0, 1.0 / 298.257223563
E2 = F * (2 - F)
E = math.sqrt(E2)
PHI1, PHI2, PHI0, LAM0 = map(math.radians, (25.0, 47.0, 36.0, 85.0))


def _q(phi):
    s = np.sin(phi)
    return (1 - E2) * (s / (1 - E2 * s * s) - (1 / (2 * E)) * np.log((1 - E * s) / (1 + E * s)))


def _m(phi):
    return np.cos(phi) / np.sqrt(1 - E2 * np.sin(phi) ** 2)


def albers(lat, lon):
    """WGS84 degrees to the HMA Albers Equal Area easting/northing in metres."""
    n = (_m(PHI1) ** 2 - _m(PHI2) ** 2) / (_q(PHI2) - _q(PHI1))
    C = _m(PHI1) ** 2 + n * _q(PHI1)
    rho0 = A * np.sqrt(C - n * _q(PHI0)) / n
    rho = A * np.sqrt(C - n * _q(np.radians(lat))) / n
    th = n * (np.radians(lon) - LAM0)
    return rho * np.sin(th), rho0 - rho * np.cos(th)


def main():
    meta = json.load(open(os.path.join(SRC, PEAK + "_unreal.json")))
    lat0, lon0, ext = meta["lat0"], meta["lon0"], meta["extentKm"]
    n0 = meta["size"][0]
    raw = np.fromfile(os.path.join(SRC, meta["heightmap"]), dtype="<u2").reshape(n0, n0)
    base30 = meta["zMinM"] + raw.astype(np.float64) / 65536.0 * (meta["zMaxM"] - meta["zMinM"])
    base = ndi.zoom(base30, N_OUT / n0, order=3, mode="nearest", grid_mode=False)[:N_OUT, :N_OUT].astype(np.float32)

    half = ext / 2.0
    X, Y = np.meshgrid(np.linspace(-half, half, N_OUT), np.linspace(half, -half, N_OUT))
    lat = lat0 + Y / 110.95
    lon = lon0 + X / (math.cos(math.radians(lat0)) * 111.32)
    ex, ny = albers(lat, lon)

    with tifffile.TiffFile(TILE) as t:
        pg = t.pages[0]
        px = pg.tags[33550].value[0]
        tie = pg.tags[33922].value
        dem = pg.asarray()
    col = (ex - tie[3]) / px - 0.5
    row = (tie[4] - ny) / px - 0.5
    inside = (col >= 0) & (row >= 0) & (col <= dem.shape[1] - 1) & (row <= dem.shape[0] - 1)
    r0, r1 = max(int(row.min()) - 2, 0), min(int(row.max()) + 3, dem.shape[0])
    c0, c1 = max(int(col.min()) - 2, 0), min(int(col.max()) + 3, dem.shape[1])
    crop = dem[r0:r1, c0:c1]
    ok = (crop > -1000) & np.isfinite(crop)
    filled = np.where(ok, crop, 0.0).astype(np.float32)
    w = ndi.map_coordinates(ok.astype(np.float32), [row - r0, col - c0], order=1, mode="constant", cval=0.0)
    v = ndi.map_coordinates(filled, [row - r0, col - c0], order=1, mode="constant", cval=0.0)
    valid = inside & (w > 0.999)                       # all four neighbours are real data
    hma = np.where(valid, v / np.maximum(w, 1e-6), np.nan).astype(np.float32)

    gy, gx = np.gradient(base, ext * 1000.0 / (N_OUT - 1))
    gentle = valid & (np.hypot(gx, gy) < 0.35)
    offset = float(np.median((base - hma)[gentle]))
    diff = hma + offset - base
    # Blunders in the stereo data show up as large jumps from the 30 m surface.
    good = valid & (np.abs(diff) < 250.0)
    spike = np.abs(diff - ndi.median_filter(np.where(good, diff, 0.0), 9)) > 40.0
    good &= ~spike
    # Feather: full 8 m detail well inside good areas, easing to the 30 m surface at gap edges.
    dist = ndi.distance_transform_edt(good)
    blend = np.clip(dist / 12.0, 0.0, 1.0)             # about 100 m
    blend = blend * blend * (3.0 - 2.0 * blend)
    out = base + np.where(good, diff, 0.0) * blend

    c = N_OUT // 2
    os.makedirs(GEN, exist_ok=True)
    out.astype("<f4").tofile(os.path.join(GEN, PEAK + "_hma_4033.f32"))
    i = int(np.argmax(out))
    info = {"tile": os.path.basename(TILE), "gridSize": N_OUT, "cellM": ext * 1000.0 / (N_OUT - 1),
            "coveredByTilePercent": round(float(inside.mean()) * 100, 1),
            "real8mPercent": round(float(good.mean()) * 100, 1),
            "verticalOffsetAppliedM": round(offset, 2),
            "zMinM": float(out.min()), "zMaxM": float(out.max()), "centreM": float(out[c, c]),
            "highestPointKm": {"x": float(X.ravel()[i]), "y": float(Y.ravel()[i])},
            "citation": "Shean, D. (2017). High Mountain Asia 8-meter DEM Mosaics Derived from Optical Imagery, Version 1. NASA NSIDC DAAC. doi:10.5067/KXOVQ9L172S2",
            "note": "Gaps and rejected blunders are filled from the Copernicus GLO-30 surface. No synthetic detail."}
    json.dump(info, open(os.path.join(GEN, PEAK + "_hma.json"), "w"), indent=1)

    # Preview: hillshade, with gap-filled areas tinted red
    q = N_OUT // 4
    hh = out[c - q:c + q, c - q:c + q]
    py, px_ = np.gradient(hh, info["cellM"])
    nrm = np.dstack([-px_, -py, np.ones_like(hh)])
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    L = np.array([-0.6, 0.6, 0.55]); L /= np.linalg.norm(L)
    shade = np.clip(nrm @ L, 0, 1)[..., None] * np.ones(3)
    gap = (1.0 - blend[c - q:c + q, c - q:c + q])[..., None]
    img = shade * (1 - 0.45 * gap) + np.array([0.6, 0.1, 0.1]) * 0.45 * gap
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((1400, 1400), Image.LANCZOS).save(
        os.path.join(GEN, PEAK + "_hma_preview.png"))
    print(json.dumps({k: info[k] for k in ("coveredByTilePercent", "real8mPercent", "verticalOffsetAppliedM",
                                           "zMinM", "zMaxM", "centreM", "highestPointKm")}))


main()
