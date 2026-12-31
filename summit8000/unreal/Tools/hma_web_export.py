"""Export NASA HMA 8 m heights for the web tool, in the web terrain contract.

Writes summit8000/terrain/hma/<peak>.bin and .json: little-endian Uint16, row-major,
row 0 = north, value = round(elev_m * elevScale), node-registered over the same square
and the same centre as summit8000/terrain/<peak>.json.

Measured heights only. Each output node is the mean of a K x K block of sample points
spread over its own cell (area averaging), each sample taken bilinearly from the 8 m tile.
Where the tiles have no data, or a value is rejected as a blunder, the node comes from the
web tool's own GLO-30 grid (terrain/<peak>.bin) resampled with cubic splines and shifted to
meet the 8 m data at the patch edge. Every node's origin is written to hma/<peak>.fill.bin
(one byte per node, row 0 north). No synthetic detail is added anywhere.

Usage: python hma_web_export.py <peak> [tile.tif[,tile2.tif...]] [cols]
Tiles default to Generated/hma_tiles_bbox.json; cols defaults to 15.625 m spacing.
Set S8K_WEB_MIN_COVER (default 0) to skip writing when the 8 m share is at or below it.
"""
import datetime, json, math, os, sys
import numpy as np
import tifffile
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
PEAK = sys.argv[1]
TILE = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] else ""
N = int(sys.argv[3]) if len(sys.argv) > 3 else 0
VERSION = "2.0"
FEATHER_M = 600.0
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
    global N
    web = json.load(open(os.path.join(TERRAIN, PEAK + ".json"), encoding="utf-8"))   # UTF-8: the attribution holds copyright signs
    lat0, lon0 = web["lat0"], web["lon0"]
    x0, x1, y0, y1 = web["x0Km"], web["x1Km"], web["y0Km"], web["y1Km"]
    assert abs(x0 + x1) < 1e-9 and abs(y0 + y1) < 1e-9 and abs((x1 - x0) - (y1 - y0)) < 1e-9
    half = x1
    if not N:
        N = int(round((x1 - x0) / 0.015625)) + 1
    step_km = (x1 - x0) / (N - 1)
    step_m = step_km * 1000.0
    kx = math.cos(math.radians(lat0)) * 111.32
    gen = os.path.join(HERE, "..", "Generated")
    tiles = TILE.split(",") if TILE else [os.path.join(gen, "hma", t) for t in json.load(open(os.path.join(gen, "hma_tiles_bbox.json")))["byPeak"]["everest" if PEAK == "lhotse" else PEAK]]

    base30 = np.fromfile(os.path.join(TERRAIN, PEAK + ".bin"), dtype="<u2").reshape(web["rows"], web["cols"]) / float(web["elevScale"])
    rr, cc = np.meshgrid(np.linspace(0, web["rows"] - 1, N), np.linspace(0, web["cols"] - 1, N), indexing="ij")
    base = ndi.map_coordinates(base30, [rr, cc], order=3, mode="nearest").astype(np.float32)

    xs = np.linspace(x0, x1, N); ys = np.linspace(y1, y0, N)       # row 0 = north
    offs = [((j + 0.5) / K - 0.5) * step_km for j in range(K)]
    acc = np.zeros((N, N), np.float64); cnt = np.zeros((N, N), np.int32)
    sample = [[np.full((N, N), np.nan, np.float32) for _ in offs] for _ in offs]
    for tile_path in tiles:
        with tifffile.TiffFile(tile_path) as t:
            pg = t.pages[0]
            px = pg.tags[33550].value[0]; tie = pg.tags[33922].value
            shape = pg.shape
            X, Y = np.meshgrid(xs, ys)
            ex, ny = albers(lat0 + Y / 110.95, lon0 + X / kx)
            col = (ex - tie[3]) / px - 0.5; row = (tie[4] - ny) / px - 0.5
            ins = (col >= -2) & (row >= -2) & (col <= shape[1] + 1) & (row <= shape[0] + 1)
            if not ins.any():
                continue
            dem = pg.asarray()
        r0, r1 = max(int(row[ins].min()) - 4, 0), min(int(row[ins].max()) + 5, dem.shape[0])
        c0, c1 = max(int(col[ins].min()) - 4, 0), min(int(col[ins].max()) + 5, dem.shape[1])
        crop = dem[r0:r1, c0:c1]; del dem
        ok = (crop > -1000) & np.isfinite(crop)
        filled = np.where(ok, crop, 0.0).astype(np.float32); okf = ok.astype(np.float32)
        for a, dy in enumerate(offs):
            for b, dx in enumerate(offs):
                X, Y = np.meshgrid(xs + dx, ys + dy)
                ex, ny = albers(lat0 + Y / 110.95, lon0 + X / kx)
                col = (ex - tie[3]) / px - 0.5 - c0; row = (tie[4] - ny) / px - 0.5 - r0
                w = ndi.map_coordinates(okf, [row, col], order=1, mode="constant", cval=0.0)
                v = ndi.map_coordinates(filled, [row, col], order=1, mode="constant", cval=0.0)
                take = (w > 0.999) & ~np.isfinite(sample[a][b])
                sample[a][b][take] = (v / np.maximum(w, 1e-6))[take]
    for a in range(K):
        for b in range(K):
            g = np.isfinite(sample[a][b])
            acc += np.where(g, sample[a][b], 0.0); cnt += g
    del sample
    valid = cnt == K * K                                           # every sample in the cell is real 8 m data
    hma = np.where(valid, acc / np.maximum(cnt, 1), np.nan).astype(np.float32)

    gy, gx = np.gradient(base, step_m)
    gentle = valid & (np.hypot(gx, gy) < 0.35)
    offset = float(np.median((base - hma)[gentle]))
    # check only: the same median in a 4 x 4 grid of squares. One constant is still what is applied.
    Q = 4; qe = np.linspace(0, N, Q + 1).astype(int); sq = []
    for i in range(Q):
        rowv = []
        for j in range(Q):
            m = gentle[qe[i]:qe[i + 1], qe[j]:qe[j + 1]]
            rowv.append(round(float(np.median((base - hma)[qe[i]:qe[i + 1], qe[j]:qe[j + 1]][m])), 2) if m.sum() >= 2000 else None)
        sq.append(rowv)
    sqv = [v for r in sq for v in r if v is not None]
    spread = round(max(sqv) - min(sqv), 2) if sqv else None

    diff = hma + offset - base
    # GLO-30 reads up to about 250 m LOW on sharp summits, so 8 m data standing above it is kept up to 600 m
    # when it is consistent with its own neighbours; spikes are judged against the 8 m data itself.
    good = valid & (diff > -250.0) & (diff < 600.0)
    near = ndi.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    hfill = hma[near[0], near[1]]
    spike = np.abs(hfill - ndi.median_filter(hfill, 3)) > 40.0
    gyh, gxh = np.gradient(hfill, step_m)
    wall = ndi.binary_dilation(np.hypot(gxh, gyh) > 6.0, iterations=1)
    good &= ~(spike | ((diff >= 250.0) & wall))
    g1 = good.copy()
    # Scraps of 8 m data left inside a rejected area (under 12 connected nodes) are not trusted either: they are what leaves isolated steps in a filled patch.
    lab, nlab = ndi.label(good)
    if nlab > 1:
        keep = np.bincount(lab.ravel()) >= 12; keep[0] = False
        good = keep[lab]

    if os.environ.get("S8K_HMA_DIAG"):
        c = N // 2; k = 96; ww = (slice(c - k, c + k + 1), slice(c - k, c + k + 1))
        hv = np.where(valid, hma + offset, -1.0)[ww]; i = np.unravel_index(np.argmax(hv), hv.shape)
        print("DIAG 8 m max %.0f diff %.0f valid %s range %s spike %s wall %s stage1 %s final %s base %.0f" % (
            hv[i], diff[ww][i], valid[ww][i], (-250 < diff[ww][i] < 600), spike[ww][i], wall[ww][i], g1[ww][i], good[ww][i], base[ww][i]))
        return
    # Fill: the GLO-30 surface keeps its shape but is shifted to meet the nearest measured 8 m height,
    # the shift fading to nothing FEATHER_M into the patch. Measured nodes are never altered.
    dist, idx = ndi.distance_transform_edt(~good, return_indices=True)
    dn = np.where(good, diff, 0.0).astype(np.float32)[idx[0], idx[1]]
    sm = np.clip(dist / 6.0, 0.0, 1.0)                              # exact at the patch edge, smoothed further in
    dn = dn * (1 - sm) + ndi.gaussian_filter(dn, 3.0) * sm
    fade = np.clip(1.0 - dist * step_m / FEATHER_M, 0.0, 1.0)
    shift = dn * fade * fade * (3.0 - 2.0 * fade)
    out = (base + np.where(good, diff, shift)).astype(np.float32)

    # Filled ground that stood too high and was put right in the Unreal ground (Tools/ground_patches): the same heights here.
    patched = np.zeros((N, N), bool); pf = os.path.join(HERE, "ground_patches", PEAK + ".npz")
    if os.path.exists(pf):
        fine = np.fromfile(os.path.join(gen, PEAK + "_hma_4033.f32"), "<f4"); M = int(round(math.sqrt(len(fine))))
        fine = fine.reshape(M, M); shiftm = offset - json.load(open(os.path.join(gen, PEAK + "_hma.json")))["verticalOffsetAppliedM"]
        h9 = np.zeros((N, N))
        for dy in offs:
            for dx in offs:
                rc = [(y1 - (ys + dy)) / (y1 - y0) * (M - 1), (xs + dx - x0) / (x1 - x0) * (M - 1)]; rc = np.meshgrid(*rc, indexing="ij")
                h9 += ndi.map_coordinates(fine, rc, order=1, mode="nearest") / K ** 2
        X, Y = np.meshgrid(xs, ys); W = np.zeros((N, N))
        for ek, nk, rad in np.load(pf)["zones"]: W = np.maximum(W, np.clip(1.0 - (np.hypot(X - ek, Y - nk) * 1000.0 - rad) / 100.0, 0.0, 1.0))
        W = W * W * (3.0 - 2.0 * W); was = out; out = (out * (1.0 - W) + (h9 + shiftm) * W).astype(np.float32)
        patched = np.abs(out - was) > 2.0; out = np.where(W > 0, out, was)
        print("ground patch: %d nodes, vertical constant differs by %.2f m" % (patched.sum(), shiftm))

    # Needle towers (110 m or more above everything 4 nodes away on all sides) are stereo blunders.
    ring = np.ones((9, 9), bool); ring[1:-1, 1:-1] = False
    core = (out - ndi.maximum_filter(out, footprint=ring)) > 110.0
    tower = ndi.binary_dilation(core, iterations=5) if core.any() else core
    if core.any():
        wgt = ndi.gaussian_filter(tower.astype(np.float32), 1.0)
        out = (out * (1 - wgt) + ndi.gaussian_filter(ndi.grey_opening(out, size=(11, 11)), 1.0) * wgt).astype(np.float32)
        tower = wgt > 0.01

    mask = np.zeros((N, N), np.uint8)
    mask[~valid] = 1
    mask[valid & ~good] = 2
    mask[~good & (np.abs(shift) > 0.125)] = 4
    mask[tower] = 3
    mask[patched] = 5
    measured = mask == 0

    # largest height step between a measured node and a neighbouring non-measured one, beyond the local slope
    def seam(a, b, ma, mb):
        e = ma != mb
        return np.abs(a - b)[e]
    st = np.concatenate([seam(out[:, 1:], out[:, :-1], measured[:, 1:], measured[:, :-1]),
                         seam(out[1:, :], out[:-1, :], measured[1:, :], measured[:-1, :])])

    cover = float(measured.mean())
    if cover <= float(os.environ.get("S8K_WEB_MIN_COVER", "0")):
        print(json.dumps({"id": PEAK, "skipped": True, "hmaCoverageFraction": round(cover, 4)}))
        return

    os.makedirs(OUT, exist_ok=True)
    scale = int(web["elevScale"])
    q = np.clip(np.rint(out * scale), 0, 65535).astype("<u2")
    q.tofile(os.path.join(OUT, PEAK + ".bin"))
    mask.tofile(os.path.join(OUT, PEAK + ".fill.bin"))
    G = 48                                                          # coarse map of non-measured nodes, row 0 = north
    edges = np.linspace(0, N, G + 1).astype(int)
    nm = ~measured
    counts = [[int(nm[edges[i]:edges[i + 1], edges[j]:edges[j + 1]].sum()) for j in range(G)] for i in range(G)]
    sizes = [[int((edges[i + 1] - edges[i]) * (edges[j + 1] - edges[j])) for j in range(G)] for i in range(G)]
    gapmap = [[round(counts[i][j] / sizes[i][j], 5) for j in range(G)] for i in range(G)]
    i = int(np.argmax(out))
    info = {
        "id": PEAK, "generatorVersion": VERSION, "cols": N, "rows": N, "halfWidthKm": half, "originLat": lat0, "originLon": lon0,
        "lat0": lat0, "lon0": lon0, "x0Km": x0, "x1Km": x1, "y0Km": y0, "y1Km": y1,
        "elevScale": scale, "minElevM": float(q.min()) / scale, "maxElevM": float(q.max()) / scale,
        "registration": web.get("registration"),
        "source": "NASA HMA_DEM8m_MOS v1 resampled; gaps filled from Copernicus GLO-30",
        "citation": "Shean, D. (2017). High Mountain Asia 8-meter DEM Mosaics Derived from Optical Imagery, Version 1. Boulder, Colorado USA. NASA National Snow and Ice Data Center Distributed Active Archive Center. doi:10.5067/KXOVQ9L172S2",
        "attribution": web.get("attribution"),
        "tiles": [os.path.basename(t) for t in tiles],
        "hmaCoverageFraction": round(cover, 4),
        "gapFilledCells": int(nm.sum()),
        "fillMask": {"file": PEAK + ".fill.bin", "dtype": "uint8", "rowZero": "north", "cols": N, "rows": N,
                     "values": {"0": "measured 8 m height, unaltered apart from the one vertical constant",
                                "1": "no 8 m data: GLO-30, not shifted (further than the feather width from measured data)",
                                "2": "8 m value rejected as a blunder: GLO-30, not shifted",
                                "3": "needle tower removed (despiked): replaced by the surrounding surface",
                                "4": "GLO-30 fill (no data or rejected) shifted to meet the 8 m level at the patch edge (feathered)",
                                **({"5": "put right by hand round a gap: a smooth surface between the measured heights beside the gap, because the usual fill stood higher than anything measured there; also a few doubtful measured nodes at the edge of the gap"} if patched.any() else {})},
                     "counts": {str(v): int((mask == v).sum()) for v in range(6 if patched.any() else 5)}},
        "seamFeather": {"method": "inside a filled patch the GLO-30 surface is shifted by the 8 m minus GLO-30 difference at the nearest measured node (exact at the edge, smoothed with sigma 3 nodes from 6 nodes in), the shift fading by a smoothstep to zero %d m into the patch; measured nodes are not altered" % FEATHER_M,
                        "widthM": FEATHER_M, "widthNodes": round(FEATHER_M / step_m, 1),
                        "stepAcrossSeamM": {"max": round(float(st.max()), 1) if st.size else 0.0, "p99": round(float(np.percentile(st, 99)), 1) if st.size else 0.0,
                                            "median": round(float(np.median(st)), 1) if st.size else 0.0,
                                            "meaning": "height difference between adjacent nodes where one is measured and the other is not; includes the real slope over one %.1f m step" % step_m}},
        "gapFilledShareGrid": {"size": G, "rowZero": "north", "values": gapmap, "counts": counts, "blockNodes": sizes,
                               "meaning": "per block: share (5 decimals) and count of nodes whose fill mask is not 0"},
        "verticalOffsetAppliedM": round(offset, 2),
        "verticalOffsetMethod": "median of (GLO-30 minus HMA) over nodes where the GLO-30 slope is under 0.35 (about 19 degrees), added to every HMA height",
        "verticalOffsetBySquare": {"size": Q, "squareKm": round((x1 - x0) / Q, 3), "rowZero": "north", "values": sq, "spreadM": spread,
                                   "meaning": "check only: the same median computed in each square (null where under 2,000 gentle measured nodes); the single constant above is what was applied",
                                   "warning": ("spread exceeds 15 m: one constant leaves a regional bias of this size" if spread is not None and spread > 15.0 else None)},
        "verticalDatum": "approximately EGM2008 orthometric: HMA heights are WGS84 ellipsoidal and were shifted onto the GLO-30 (EGM2008) reference by one measured constant, not a geoid model",
        "resampling": "area mean of %d x %d bilinear samples per %.3f m cell from the 8 m tiles (custom Albers Equal Area, standard parallels 25 N and 47 N, origin 36 N 85 E, WGS84); GLO-30 fill by cubic spline from terrain/%s.bin" % (K, K, step_m, PEAK),
        "blunderRejection": "an 8 m node is rejected if it is more than 250 m below or 600 m above GLO-30, if it differs from the 3 x 3 median of the 8 m data by more than 40 m, or if it stands 250 m or more above GLO-30 beside a wall (8 m gradient over 6); scraps of under 12 connected accepted nodes are rejected too. GLO-30 reads low on sharp summits, so 8 m data above it is otherwise kept. Needle towers 110 m or more above every node 4 nodes away are removed.",
        "syntheticDetail": False,
        "highestNode": {"elevM": float(out.ravel()[i]), "xKm": float(xs[i % N]), "yKm": float(ys[i // N])},
        "builtUtc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "builtBy": "summit8000/unreal/Tools/hma_web_export.py (local PC session)",
        "note": "DEM values, not surveyed heights.",
    }
    json.dump(info, open(os.path.join(OUT, PEAK + ".json"), "w", encoding="utf-8"), indent=1, ensure_ascii=True)
    print(json.dumps({"id": PEAK, "cols": N, "max": info["maxElevM"], "cover": info["hmaCoverageFraction"], "mask": info["fillMask"]["counts"],
                      "offset": info["verticalOffsetAppliedM"], "spread": spread, "seam": info["seamFeather"]["stepAcrossSeamM"]["max"],
                      "top": info["highestNode"]}))


main()
