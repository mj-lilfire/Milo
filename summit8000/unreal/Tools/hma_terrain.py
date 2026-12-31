"""Resample the NASA High Mountain Asia 8 m DEM onto the terrain grid, filling gaps from the 30 m data.

Source: HMA_DEM8m_MOS v1 (NSIDC), one GeoTIFF tile per roughly 100 km, float32 metres,
nodata -9999, in a custom Albers Equal Area projection (standard parallels 25 N and 47 N,
origin 36 N 85 E, WGS84). Needs a free NASA Earthdata login to download. Citation:
Shean, D. (2017). High Mountain Asia 8-meter DEM Mosaics Derived from Optical Imagery,
Version 1. NASA National Snow and Ice Data Center DAAC. doi:10.5067/KXOVQ9L172S2

The tile's heights and the 30 m data use different vertical references, so the offset
between them is measured here from the data (median difference on gentle ground) and
applied to the 8 m heights; it is not taken from a geoid model.

Usage: python hma_terrain.py <tile.tif>[,<tile2.tif>...] [peak]     (numpy, scipy, tifffile, imagecodecs)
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


# Summit islands judged doubtful and left out by decision (30 December 2026): east km, north km, reach in metres. Any body of
# under 400 cells that touches the circle is dropped, although summits are otherwise exempt from the island test.
# Gasherbrum I: 49 raw cells up to 8,064 m at the edge of a gap, about 75 m from the mapped summit, with only fill round them.
DOUBTFUL = {"gasherbrum-i": [(-0.103, 0.024, 40.0)]}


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

    # One or more tiles (comma-separated): a peak near a tile edge needs its neighbours too.
    hma = np.full((N_OUT, N_OUT), np.nan, np.float32)
    inside = np.zeros((N_OUT, N_OUT), bool)
    for tile_path in TILE.split(","):
        with tifffile.TiffFile(tile_path) as t:
            pg = t.pages[0]
            px = pg.tags[33550].value[0]
            tie = pg.tags[33922].value
            shape = pg.shape
            col = (ex - tie[3]) / px - 0.5
            row = (tie[4] - ny) / px - 0.5
            ins = (col >= 0) & (row >= 0) & (col <= shape[1] - 1) & (row <= shape[0] - 1)
            if not ins.any():
                continue
            dem = pg.asarray()
        r0, r1 = max(int(row[ins].min()) - 2, 0), min(int(row[ins].max()) + 3, dem.shape[0])
        c0, c1 = max(int(col[ins].min()) - 2, 0), min(int(col[ins].max()) + 3, dem.shape[1])
        crop = dem[r0:r1, c0:c1]
        del dem
        ok = (crop > -1000) & np.isfinite(crop)
        filled = np.where(ok, crop, 0.0).astype(np.float32)
        w = ndi.map_coordinates(ok.astype(np.float32), [row - r0, col - c0], order=1, mode="constant", cval=0.0)
        v = ndi.map_coordinates(filled, [row - r0, col - c0], order=1, mode="constant", cval=0.0)
        take = ins & (w > 0.999) & ~np.isfinite(hma)            # all four neighbours are real data
        hma[take] = (v / np.maximum(w, 1e-6))[take]
        inside |= ins
    valid = np.isfinite(hma)

    gy, gx = np.gradient(base, ext * 1000.0 / (N_OUT - 1))
    gentle = valid & (np.hypot(gx, gy) < 0.35)
    offset = float(np.median((base - hma)[gentle]))
    diff = hma + offset - base
    # Blunders in the stereo data show up as large jumps from the 30 m surface. The 30 m surface is itself
    # wrong at sharp summits and crests (it reads up to about 250 m LOW on Makalu, Manaslu and Shishapangma),
    # so 8 m data standing ABOVE it is kept up to 600 m, provided it is locally consistent with itself.
    good = valid & (diff > -250.0) & (diff < 600.0)
    # Isolated spikes and pits are judged against the 8 m data's own neighbourhood (40 m), not against the
    # 30 m surface: comparing with the smoother surface also threw away every real sharp crest and summit.
    # gaps take the nearest real 8 m height for these two tests, so a gap edge is not mistaken for a wall
    near = ndi.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    hfill = hma[near[0], near[1]]
    spike = np.abs(hfill - ndi.median_filter(hfill, 5)) > 25.0
    # a block standing far above the 30 m surface is believed only if no wall surrounds it
    gyh, gxh = np.gradient(hfill, ext * 1000.0 / (N_OUT - 1))
    wall = ndi.binary_dilation(np.hypot(gxh, gyh) > 6.0, iterations=2)
    good &= ~(ndi.binary_dilation(spike, iterations=1) | ((diff >= 250.0) & wall))
    # Small islands of 8 m data inside a gap: the fill round them is pulled to meet them, so a few bad cells grow
    # into a smooth tower that nothing measured (Gasherbrum I had one 120 m high at x 0.48, y -0.21 km). An island
    # of under 400 cells (0.03 km2) is dropped when its offset from the 30 m surface is more than 50 m away from
    # that of the nearest large body of data. The summit itself (300 m round the highest 8 m cell near the centre)
    # is exempt: there the 30 m surface is known to read low.
    lab, nlab = ndi.label(good)
    size = np.bincount(lab.ravel()); size[0] = 0
    big = (size >= 400)[lab]
    small = good & ~big
    if small.any() and big.any():
        bi = ndi.distance_transform_edt(~big, return_distances=False, return_indices=True)
        ref = ndi.uniform_filter(np.where(big, diff, 0.0).astype(np.float32), 9) / np.maximum(ndi.uniform_filter(big.astype(np.float32), 9), 1e-3)
        dev = np.abs(np.where(small, diff, 0.0) - ref[bi[0], bi[1]])
        ids = np.arange(nlab + 1)
        med = ndi.median(np.where(small, dev, 0.0), lab, ids)
        k0, m0 = 190, N_OUT // 2
        win = np.where(good, hma + offset, -1.0)[m0 - k0:m0 + k0 + 1, m0 - k0:m0 + k0 + 1]
        pk = np.unravel_index(np.argmax(win), win.shape); pr, pc = m0 - k0 + pk[0], m0 - k0 + pk[1]
        rr, cc = np.ogrid[:N_OUT, :N_OUT]
        near_top = np.unique(lab[(np.hypot(rr - pr, cc - pc) < 38) & good])
        drop = (size > 0) & (size < 400) & (med > 50.0)
        drop[near_top] = False
        for ekm, nkm, reach in DOUBTFUL.get(PEAK, []):
            for i in np.unique(lab[(np.hypot(X - ekm, Y - nkm) * 1000.0 < reach) & good]):
                if 0 < size[i] < 400:
                    drop[i] = True; print("doubtful summit island left out: %d cells" % size[i])
        print("islands dropped: %d (%d cells)" % (int(drop.sum()), int(size[drop].sum())))
        good &= ~drop[lab]
    if os.environ.get("S8K_MASK_ONLY"):
        # Share of real 8 m data in every 64 m block, 0 to 255, row 0 north; writes no heights.
        d = os.path.join(HERE, "real_ground"); os.makedirs(d, exist_ok=True)
        m = good[:4032, :4032].reshape(504, 8, 504, 8).mean((1, 3))
        Image.fromarray(np.rint(m * 255).astype("uint8")).save(os.path.join(d, PEAK + ".png"))
        json.dump({"peak": PEAK, "extentKm": ext, "lat0": lat0, "lon0": lon0, "size": 504, "value": "0 = all filled from 30 m data, 255 = all real 8 m data; row 0 north, column 0 west", "realPercent": round(float(m.mean()) * 100, 1)}, open(os.path.join(d, PEAK + ".json"), "w"), indent=1)
        print("%s: %.1f%% real 8 m" % (PEAK, m.mean() * 100)); return
    # Good cells keep their full 8 m height. In gaps the 30 m surface keeps its shape but is shifted to meet
    # the nearest good 8 m height, the shift fading out over 600 m into the gap, so a summit or crest
    # recovered from 8 m data is not ringed by a step down to the (lower, smoother) 30 m surface.
    dist, idx = ndi.distance_transform_edt(~good, return_indices=True)
    dn = np.where(good, diff, 0.0).astype(np.float32)[idx[0], idx[1]]
    dn = ndi.gaussian_filter(dn, 3.0)
    fade = np.clip(1.0 - dist / 76.0, 0.0, 1.0)
    blend = good.astype(np.float32)
    out = base + np.where(good, diff, dn * fade * fade * (3.0 - 2.0 * fade))

    # Filled ground that stood too high, put right by hand (HANDOFF.md, "Filled ground that stands too high"): cell numbers and their heights.
    pf = os.path.join(HERE, "ground_patches", PEAK + ".npz")
    if os.path.exists(pf):
        pz = np.load(pf); out.ravel()[pz["cell"]] = pz["height"]; print("ground patch: %d cells" % len(pz["cell"]))

    c = N_OUT // 2
    if os.environ.get("S8K_HMA_DIAG"):
        w = (slice(c - 200, c + 201), slice(c - 200, c + 201))
        hv = np.where(valid, hma + offset, -1.0)[w]
        i = np.unravel_index(np.argmax(hv), hv.shape)
        print("DIAG valid %.0f%% good %.0f%%; 8 m max %.0f at (%d,%d): diff %.0f good %s spike %s wall %s blend %.2f base %.0f out %.0f" % (
            valid[w].mean() * 100, good[w].mean() * 100, hv[i], i[0], i[1], diff[w][i], good[w][i], spike[w][i], wall[w][i], blend[w][i], base[w][i], out[w][i]))
    os.makedirs(GEN, exist_ok=True)
    out.astype("<f4").tofile(os.path.join(GEN, PEAK + "_hma_4033.f32"))
    i = int(np.argmax(out))
    info = {"tiles": [os.path.basename(x) for x in TILE.split(",")], "gridSize": N_OUT, "cellM": ext * 1000.0 / (N_OUT - 1),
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


if __name__ == "__main__":
    main()
