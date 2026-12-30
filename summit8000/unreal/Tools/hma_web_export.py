"""Export NASA HMA 8 m heights for the web tool, in the web terrain contract.

Writes summit8000/terrain/hma/<peak>.bin and .json: little-endian Uint16, row-major,
row 0 = north, value = round(elev_m * elevScale), node-registered over the same square
and the same centre as summit8000/terrain/<peak>.json.

Measured heights only. Each output node is the mean of a K x K block of sample points
spread over its own cell (area averaging), each sample taken bilinearly from the 8 m tile.
Where the tile has no data, or a value is rejected as a blunder, the node comes from the
web tool's own GLO-30 grid (terrain/<peak>.bin) resampled with cubic splines; those nodes
are counted and mapped in the JSON. No synthetic detail is added anywhere.

Usage: python hma_web_export.py <tile.tif> [peak] [cols]
"""
import datetime, json, math, os, sys
import numpy as np
import tifffile
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
TILE = sys.argv[1]
PEAK = sys.argv[2] if len(sys.argv) > 2 else "everest"
N = int(sys.argv[3]) if len(sys.argv) > 3 else 2305
K = 2                                                # K x K samples per output cell
HERE = os.path.dirname(os.path.abspath(__file__))
TERRAIN = os.path.join(HERE, "..", "..", "terrain")
OUT = os.path.join(TERRAIN, "hma")
A_, F_ = 6378137.0, 1.0 / 298.257223563
E2 = F_ * (2 - F_); E_ = math.sqrt(E2)
PHI1, PHI2, PHI0, LAM0 = map(math.radians, (25.0, 47.0, 36.0, 85.0))


def _q(p):
    s = np.sin(p)
    return (1 - E2) * (s / (1 - E2 * s * s) - (1 / (2 * E_)) * np.log((1 - E_ * s) / (1 + E_ * s)))


def _m(p):
    return np.cos(p) / np.sqrt(1 - E2 * np.sin(p) ** 2)


def albers(lat, lon):
    n = (_m(PHI1) ** 2 - _m(PHI2) ** 2) / (_q(PHI2) - _q(PHI1))
    C = _m(PHI1) ** 2 + n * _q(PHI1)
    rho0 = A_ * np.sqrt(C - n * _q(PHI0)) / n
    rho = A_ * np.sqrt(C - n * _q(np.radians(lat))) / n
    th = n * (np.radians(lon) - LAM0)
    return rho * np.sin(th), rho0 - rho * np.cos(th)


def main():
    web = json.load(open(os.path.join(TERRAIN, PEAK + ".json"), encoding="utf-8"))   # UTF-8: the attribution holds copyright signs
    lat0, lon0 = web["lat0"], web["lon0"]
    x0, x1, y0, y1 = web["x0Km"], web["x1Km"], web["y0Km"], web["y1Km"]
    assert abs(x0 + x1) < 1e-9 and abs(y0 + y1) < 1e-9 and abs((x1 - x0) - (y1 - y0)) < 1e-9
    half = x1
    step_km = (x1 - x0) / (N - 1)
    kx = math.cos(math.radians(lat0)) * 111.32

    base30 = np.fromfile(os.path.join(TERRAIN, PEAK + ".bin"), dtype="<u2").reshape(web["rows"], web["cols"]) / float(web["elevScale"])
    rr, cc = np.meshgrid(np.linspace(0, web["rows"] - 1, N), np.linspace(0, web["cols"] - 1, N), indexing="ij")
    base = ndi.map_coordinates(base30, [rr, cc], order=3, mode="nearest").astype(np.float32)

    with tifffile.TiffFile(TILE) as t:
        pg = t.pages[0]
        px = pg.tags[33550].value[0]; tie = pg.tags[33922].value
        dem = pg.asarray()
    ok_full = (dem > -1000) & np.isfinite(dem)
    filled = np.where(ok_full, dem, 0.0).astype(np.float32)
    okf = ok_full.astype(np.float32)

    xs = np.linspace(x0, x1, N); ys = np.linspace(y1, y0, N)       # row 0 = north
    acc = np.zeros((N, N), np.float64); wacc = np.zeros((N, N), np.float64); cnt = np.zeros((N, N), np.int32)
    offs = [((j + 0.5) / K - 0.5) * step_km for j in range(K)]
    for dy in offs:
        for dx in offs:
            X, Y = np.meshgrid(xs + dx, ys + dy)
            ex, ny = albers(lat0 + Y / 110.95, lon0 + X / kx)
            col = (ex - tie[3]) / px - 0.5; row = (tie[4] - ny) / px - 0.5
            w = ndi.map_coordinates(okf, [row, col], order=1, mode="constant", cval=0.0)
            v = ndi.map_coordinates(filled, [row, col], order=1, mode="constant", cval=0.0)
            good = w > 0.999
            acc += np.where(good, v / np.maximum(w, 1e-6), 0.0); cnt += good
    valid = cnt == K * K                                           # every sample in the cell is real 8 m data
    hma = np.where(valid, acc / np.maximum(cnt, 1), np.nan).astype(np.float32)

    gy, gx = np.gradient(base, step_km * 1000.0)
    gentle = valid & (np.hypot(gx, gy) < 0.35)
    offset = float(np.median((base - hma)[gentle]))
    diff = hma + offset - base
    good = valid & (np.abs(diff) < 250.0)
    good &= ~(np.abs(diff - ndi.median_filter(np.where(good, diff, 0.0), 5)) > 40.0)
    out = np.where(good, hma + offset, base)                       # no blending: a node is one source or the other

    os.makedirs(OUT, exist_ok=True)
    scale = int(web["elevScale"])
    q = np.clip(np.rint(out * scale), 0, 65535).astype("<u2")
    q.tofile(os.path.join(OUT, PEAK + ".bin"))
    G = 48                                                          # coarse map of gap-filled share, row 0 = north
    edges = np.linspace(0, N, G + 1).astype(int)
    gapmap = [[round(float((~good)[edges[i]:edges[i + 1], edges[j]:edges[j + 1]].mean()), 3) for j in range(G)] for i in range(G)]
    i = int(np.argmax(out))
    info = {
        "id": PEAK, "cols": N, "rows": N, "halfWidthKm": half, "originLat": lat0, "originLon": lon0,
        "lat0": lat0, "lon0": lon0, "x0Km": x0, "x1Km": x1, "y0Km": y0, "y1Km": y1,
        "elevScale": scale, "minElevM": float(q.min()) / scale, "maxElevM": float(q.max()) / scale,
        "registration": web.get("registration"),
        "source": "NASA HMA_DEM8m_MOS v1 resampled; gaps filled from Copernicus GLO-30",
        "citation": "Shean, D. (2017). High Mountain Asia 8-meter DEM Mosaics Derived from Optical Imagery, Version 1. Boulder, Colorado USA. NASA National Snow and Ice Data Center Distributed Active Archive Center. doi:10.5067/KXOVQ9L172S2",
        "attribution": web.get("attribution"),
        "tiles": [os.path.basename(TILE)],
        "hmaCoverageFraction": round(float(good.mean()), 4),
        "gapFilledCells": int((~good).sum()),
        "gapFilledShareGrid": {"size": G, "rowZero": "north", "values": gapmap,
                               "meaning": "share of nodes in each block that come from GLO-30, not the 8 m data"},
        "verticalOffsetAppliedM": round(offset, 2),
        "verticalOffsetMethod": "median of (GLO-30 minus HMA) over nodes where the GLO-30 slope is under 0.35 (about 19 degrees), added to every HMA height",
        "verticalDatum": "approximately EGM2008 orthometric: HMA heights are WGS84 ellipsoidal and were shifted onto the GLO-30 (EGM2008) reference by one measured constant, not a geoid model",
        "resampling": "area mean of %d x %d bilinear samples per %.3f m cell from the 8 m tile (custom Albers Equal Area, standard parallels 25 N and 47 N, origin 36 N 85 E, WGS84); GLO-30 fill by cubic spline from terrain/%s.bin" % (K, K, step_km * 1000.0, PEAK),
        "blunderRejection": "an HMA node is rejected if it differs from GLO-30 by more than 250 m, or from the 5 x 5 median of that difference by more than 40 m",
        "syntheticDetail": False,
        "highestNode": {"elevM": float(out.ravel()[i]), "xKm": float(xs[i % N]), "yKm": float(ys[i // N])},
        "builtUtc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "builtBy": "summit8000/unreal/Tools/hma_web_export.py (local PC session)",
        "note": "DEM values, not surveyed heights. The true summit height is 8,848.86 m.",
    }
    json.dump(info, open(os.path.join(OUT, PEAK + ".json"), "w", encoding="utf-8"), indent=1, ensure_ascii=True)
    print(json.dumps({k: info[k] for k in ("cols", "minElevM", "maxElevM", "hmaCoverageFraction", "gapFilledCells",
                                           "verticalOffsetAppliedM", "highestNode")}), os.path.getsize(os.path.join(OUT, PEAK + ".bin")))


main()
