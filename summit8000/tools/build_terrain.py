#!/usr/bin/env python3
"""Build Summit 8000 terrain from Copernicus DEM GLO-30, for one peak or all of them.

Outputs (see tools/README-terrain.md):
  <out-dir>/<id>.json + <id>.bin          shared terrain contract
  <out-dir>/unreal/<id>_<N>.r16 + <id>_unreal.json   Unreal Landscape heightmap
  <out-dir>/index.json                    which peaks have terrain, and at what size

Requires numpy, scipy, tifffile, imagecodecs.
"""
import argparse
import json
import math
import os
import sys
import urllib.error
import urllib.request

import numpy as np
import tifffile
from scipy.ndimage import map_coordinates

# Project-wide local coordinate convention (km per degree).
KM_PER_DEG_LON_EQ = 111.32
KM_PER_DEG_LAT = 110.95

ELEV_SCALE = 4          # contract: uint16 = round(elevation_m * 4)
SEARCH_RADIUS_KM = 1.5  # radius searched for the DEM maximum (reported, never used as origin)
TILE_PX = 3600          # GLO-30 tile size below 50 deg latitude
PAD_PX = 4              # margin for the cubic interpolation kernel

TILE_URL = ("https://copernicus-dem-30m.s3.amazonaws.com/"
            "{stem}/{stem}.tif")

SOURCE = ("Copernicus DEM GLO-30 (DSM, ~30 m, EGM2008 heights), AWS Open Data "
          "COG tiles, resampled with cubic-spline interpolation")

# terrain_data_ue5.md, "Copernicus DEM GLO-30" licence bullet: adapted data needs
# the notice beginning "produced using Copernicus WorldDEM-30 (c) DLR e.V. ..."
# plus a liability disclaimer. The notes only carry the first words; the rest of
# the string below is from memory and must be checked against the licence PDF.
ATTRIBUTION = ("produced using Copernicus WorldDEM-30 \u00a9 DLR e.V. 2010-2014 and "
               "\u00a9 Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS "
               "by the European Union and ESA; all rights reserved")
ATTRIBUTION_FLAGS = [
    "attribution: only the opening words 'produced using Copernicus WorldDEM-30 "
    "(c) DLR e.V.' are in the research notes (terrain_data_ue5.md); the remainder "
    "is from memory and unverified against the licence PDF",
    "licence also requires a liability disclaimer when distributing adapted data; "
    "its wording was not retrieved (terrain_data_ue5.md)",
]

# Epic's recommended Landscape sizes (Landscape Technical Guide, UE 5.9 docs,
# read 2026-12-29). Epic recommends at most 1024 Landscape Components, which is
# reached at 4033 and 8129.
UNREAL_SIZES = (127, 253, 505, 1009, 2017, 4033, 8129)

UNREAL_CONVENTION_NOTE = (
    "Z-scale rule (16-bit range = 512 m at Z scale 100), mid-level origin "
    "(h=32768 at the actor origin) and the recommended Landscape sizes were "
    "checked against Epic's Landscape Technical Guide (UE 5.9 docs) on "
    "2026-12-29. Axis orientation is NOT documented by Epic and is still "
    "unverified. Nothing has been imported: check a known elevation and north "
    "after import.")

# Per-peak tile size used by --peaks (single builds take the command-line values).
# Everest: the north-side base camp is about 17 km north of the summit, outside a
# 32 km tile, so the tile is 36 km at 1152 samples (same 31.3 m spacing as 32 km
# at 1024). Lhotse keeps its own 32 km tile.
TILE_OVERRIDES = {
    "everest": {"half_width_km": 18.0, "cols": 1152, "rows": 1152},
}


def tile_stem(lat_sw, lon_sw):
    ns = "N" if lat_sw >= 0 else "S"
    ew = "E" if lon_sw >= 0 else "W"
    return "Copernicus_DSM_COG_10_%s%02d_00_%s%03d_00_DEM" % (
        ns, abs(lat_sw), ew, abs(lon_sw))


def cache_candidates(lat_sw, lon_sw):
    ns = "N" if lat_sw >= 0 else "S"
    ew = "E" if lon_sw >= 0 else "W"
    a, o = abs(lat_sw), abs(lon_sw)
    return [
        tile_stem(lat_sw, lon_sw) + ".tif",
        "%s%02d_00_%s%03d_00.tif" % (ns, a, ew, o),
        "%s%02d_00_%s%03d.tif" % (ns, a, ew, o),
        "%s%02d%s%03d.tif" % (ns, a, ew, o),
    ]


def fetch_tile(lat_sw, lon_sw, cache):
    """Return the path of a cached tile, downloading it if absent."""
    for name in cache_candidates(lat_sw, lon_sw):
        path = os.path.join(cache, name)
        if os.path.isfile(path):
            return path
    stem = tile_stem(lat_sw, lon_sw)
    url = TILE_URL.format(stem=stem)
    dest = os.path.join(cache, stem + ".tif")
    tmp = dest + ".part"
    print("downloading %s" % url, file=sys.stderr)
    try:
        # urllib honours HTTPS_PROXY and SSL_CERT_FILE; TLS verification stays on.
        with urllib.request.urlopen(url, timeout=120) as resp, open(tmp, "wb") as fh:
            while True:
                chunk = resp.read(1 << 20)
                if not chunk:
                    break
                fh.write(chunk)
    except urllib.error.HTTPError as err:
        if os.path.exists(tmp):
            os.remove(tmp)
        # A missing tile is either open ocean or one of the non-public tiles;
        # the two cannot be told apart here, so do not guess.
        raise SystemExit("tile %s not available (HTTP %s); cannot build terrain"
                         % (stem, err.code))
    os.replace(tmp, dest)
    return dest


def read_tile(path, lat_sw, lon_sw):
    """Read a tile and check its georeferencing matches the expected layout."""
    with tifffile.TiffFile(path) as tif:
        page = tif.pages[0]
        scale = page.tags[33550].value          # ModelPixelScale
        tie = page.tags[33922].value            # ModelTiepoint
        geokeys = page.tags[34735].value if 34735 in page.tags else ()
        data = page.asarray()
    # GTRasterTypeGeoKey (1025): 2 = PixelIsPoint, otherwise PixelIsArea.
    pixel_is_point = False
    for i in range(4, len(geokeys) - 3, 4):
        if geokeys[i] == 1025:
            pixel_is_point = geokeys[i + 3] == 2
    half = 0.0 if pixel_is_point else 0.5
    lon_c0 = tie[3] + (half - tie[0]) * scale[0]
    lat_c0 = tie[4] - (half - tie[1]) * scale[1]
    step = 1.0 / TILE_PX
    ok = (data.shape == (TILE_PX, TILE_PX)
          and abs(scale[0] - step) < 1e-9 and abs(scale[1] - step) < 1e-9
          and abs(lon_c0 - lon_sw) < 1e-7 and abs(lat_c0 - (lat_sw + 1)) < 1e-7)
    if not ok:
        raise SystemExit(
            "%s: unexpected georeferencing (shape %s, scale %s, first pixel centre "
            "%.6f,%.6f); only 3600x3600 one-arc-second tiles are supported"
            % (path, data.shape, scale[:2], lat_c0, lon_c0))
    return data.astype(np.float32)


class Mosaic:
    """Crop of the stitched tiles. Pixel (r, c) centre is at
    lat = lat_n - (r0 + r) / 3600, lon = lon_w + (c0 + c) / 3600."""

    def __init__(self, lat_min, lat_max, lon_min, lon_max, cache):
        pad = PAD_PX / TILE_PX
        # A tile holds its north edge row but not its south edge row.
        lat_tiles = range(math.ceil(lat_min - pad) - 1, math.ceil(lat_max + pad))
        lon_tiles = range(math.floor(lon_min - pad), math.floor(lon_max + pad) + 1)
        self.lat_n = lat_tiles[-1] + 1
        self.lon_w = lon_tiles[0]
        r_lo = max(0, math.floor((self.lat_n - lat_max) * TILE_PX) - PAD_PX)
        r_hi = min(len(lat_tiles) * TILE_PX,
                   math.ceil((self.lat_n - lat_min) * TILE_PX) + PAD_PX + 1)
        c_lo = max(0, math.floor((lon_min - self.lon_w) * TILE_PX) - PAD_PX)
        c_hi = min(len(lon_tiles) * TILE_PX,
                   math.ceil((lon_max - self.lon_w) * TILE_PX) + PAD_PX + 1)
        self.r0, self.c0 = r_lo, c_lo
        self.data = np.empty((r_hi - r_lo, c_hi - c_lo), dtype=np.float32)
        self.tiles = []
        for lat_sw in lat_tiles:
            for lon_sw in lon_tiles:
                tr = (self.lat_n - (lat_sw + 1)) * TILE_PX
                tc = (lon_sw - self.lon_w) * TILE_PX
                a0, a1 = max(r_lo, tr), min(r_hi, tr + TILE_PX)
                b0, b1 = max(c_lo, tc), min(c_hi, tc + TILE_PX)
                if a0 >= a1 or b0 >= b1:
                    continue
                path = fetch_tile(lat_sw, lon_sw, cache)
                tile = read_tile(path, lat_sw, lon_sw)
                self.data[a0 - r_lo:a1 - r_lo, b0 - c_lo:b1 - c_lo] = \
                    tile[a0 - tr:a1 - tr, b0 - tc:b1 - tc]
                self.tiles.append(tile_stem(lat_sw, lon_sw))
        if not np.isfinite(self.data).all():
            raise SystemExit("DEM contains non-finite values (voids); not handled")

    def rowcol(self, lat, lon):
        return ((self.lat_n - lat) * TILE_PX - self.r0,
                (lon - self.lon_w) * TILE_PX - self.c0)

    def latlon(self, row, col):
        return (self.lat_n - (row + self.r0) / TILE_PX,
                self.lon_w + (col + self.c0) / TILE_PX)


def km_per_deg_lon(lat0):
    return math.cos(math.radians(lat0)) * KM_PER_DEG_LON_EQ


def find_dem_max(mosaic, lat, lon):
    """Highest DEM pixel within SEARCH_RADIUS_KM of the requested position.

    Diagnostic only. The terrain origin stays at the requested (peaks.json)
    position: on Everest the DEM maximum is an artefact about 130 m from the
    published summit, and moving the origin there misregistered every consumer
    that projects with the peaks.json position."""
    rows = np.arange(mosaic.data.shape[0])[:, None]
    cols = np.arange(mosaic.data.shape[1])[None, :]
    plat, plon = mosaic.latlon(rows, cols)
    dx = (plon - lon) * km_per_deg_lon(lat)
    dy = (plat - lat) * KM_PER_DEG_LAT
    inside = dx * dx + dy * dy <= SEARCH_RADIUS_KM ** 2
    masked = np.where(inside, mosaic.data, -np.inf)
    r, c = np.unravel_index(int(np.argmax(masked)), masked.shape)
    slat, slon = mosaic.latlon(int(r), int(c))
    x_km, y_km = float(dx[0, c]), float(dy[r, 0])
    return slat, slon, float(mosaic.data[r, c]), x_km, y_km


def grid_at(q, x_km, y_km, x0, x1, y0, y1):
    """Elevation the reader (core/terrain.js, bilinear) returns from the written grid."""
    rows, cols = q.shape
    gc = (x_km - x0) / (x1 - x0) * (cols - 1)
    gr = (y1 - y_km) / (y1 - y0) * (rows - 1)
    return float(map_coordinates(q.astype(np.float64), [[gr], [gc]], order=1,
                                 mode="nearest")[0]) / ELEV_SCALE


def resample(mosaic, lat0, lon0, x0, x1, y0, y1, cols, rows):
    """Node-registered grid: col c at x0 + c*(x1-x0)/(cols-1), row 0 at y1."""
    x = np.linspace(x0, x1, cols)
    y = np.linspace(y1, y0, rows)
    lon = lon0 + x / km_per_deg_lon(lat0)
    lat = lat0 + y / KM_PER_DEG_LAT
    r, _ = mosaic.rowcol(lat, lon0)
    _, c = mosaic.rowcol(lat0, lon)
    rr, cc = np.meshgrid(r, c, indexing="ij")
    return map_coordinates(mosaic.data, [rr, cc], order=3, mode="nearest")


def write_json(path, obj):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def update_index(out_dir, entries):
    """Merge {peakId: entry} into <out-dir>/index.json (the app reads it to learn
    which peaks have terrain)."""
    path = os.path.join(out_dir, "index.json")
    index = {"peaks": {}}
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as fh:
            index = json.load(fh)
    peaks = index.setdefault("peaks", {})
    for peak_id, entry in entries.items():
        old = peaks.get(peak_id)
        if isinstance(old, dict) and "/" in str(old.get("file", "")):
            # The peak is on a finer file in a subfolder (terrain/hma/, made by
            # unreal/Tools/hma_web_export.py). Keep it; this GLO-30 build is its fallback.
            old["fallback"] = {k: entry[k] for k in ("file", "cols", "rows") if k in entry}
        else:
            peaks[peak_id] = entry
    index["peaks"] = dict(sorted(index["peaks"].items()))
    write_json(path, index)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--peaks", help="path to data/peaks.json: build every peak in it "
                                    "(position and height from the file, tile size "
                                    "from TILE_OVERRIDES or the defaults)")
    ap.add_argument("--id", help="peak id (kebab-case); required without --peaks, "
                                 "with --peaks builds only that peak")
    ap.add_argument("--lat", type=float, help="summit latitude from data/peaks.json; becomes lat0")
    ap.add_argument("--lon", type=float, help="summit longitude from data/peaks.json; becomes lon0")
    ap.add_argument("--half-width-km", type=float, default=16.0)
    ap.add_argument("--cols", type=int, default=1024)
    ap.add_argument("--rows", type=int, default=1024)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--cache", required=True, help="directory of GLO-30 tiles")
    ap.add_argument("--unreal-size", type=int, default=1009, choices=UNREAL_SIZES,
                    help="Landscape heightmap size; 1009 (2.0 MB) keeps the file "
                         "small enough for the repo, 2017 is 8.1 MB")
    ap.add_argument("--true-elev-m", type=float, default=None,
                    help="surveyed summit height, recorded to quantify DEM error")
    args = ap.parse_args(argv)

    if args.peaks:
        with open(args.peaks, encoding="utf-8") as fh:
            peaks = json.load(fh)
        if args.id:
            peaks = [p for p in peaks if p["id"] == args.id]
            if not peaks:
                raise SystemExit("--id %s is not in %s" % (args.id, args.peaks))
        for p in peaks:
            one = argparse.Namespace(**vars(args))
            one.id, one.lat, one.lon = p["id"], p["lat"], p["lon"]
            one.true_elev_m = p["elevationM"]
            for key, value in TILE_OVERRIDES.get(p["id"], {}).items():
                setattr(one, key, value)
            build(one)
        return 0
    if args.id is None or args.lat is None or args.lon is None:
        ap.error("--id, --lat and --lon are required unless --peaks is given")
    build(args)
    return 0


def build(args):
    os.makedirs(args.cache, exist_ok=True)
    unreal_dir = os.path.join(args.out_dir, "unreal")
    os.makedirs(unreal_dir, exist_ok=True)

    hw = args.half_width_km
    reach = hw + SEARCH_RADIUS_KM + 0.5
    dlat = reach / KM_PER_DEG_LAT
    dlon = reach / km_per_deg_lon(args.lat)
    mosaic = Mosaic(args.lat - dlat, args.lat + dlat,
                    args.lon - dlon, args.lon + dlon, args.cache)

    # Origin = requested position exactly (project convention: origin at the
    # peak summit as listed in data/peaks.json).
    lat0, lon0 = args.lat, args.lon
    max_lat, max_lon, max_m, max_x, max_y = find_dem_max(mosaic, lat0, lon0)
    offset_m = 1000.0 * math.hypot(max_x, max_y)
    print("origin %.6f, %.6f; DEM maximum %.2f m at %.6f, %.6f "
          "(%.0f m from the origin)"
          % (lat0, lon0, max_m, max_lat, max_lon, offset_m))

    # --- shared-contract pair -------------------------------------------------
    grid = resample(mosaic, lat0, lon0, -hw, hw, -hw, hw, args.cols, args.rows)
    q = np.rint(grid * ELEV_SCALE)
    if q.min() < 0 or q.max() > 65535:
        raise SystemExit("elevation outside the uint16*%d range" % ELEV_SCALE)
    q = q.astype("<u2")
    bin_path = os.path.join(args.out_dir, args.id + ".bin")
    q.tofile(bin_path)
    # Value at the origin as consumers will read it, so demError matches the file.
    origin_m = grid_at(q, 0.0, 0.0, -hw, hw, -hw, hw)
    print("grid elevation at the origin: %.2f m" % origin_m)

    flags = list(ATTRIBUTION_FLAGS)
    on_boundary = offset_m > 0.95 * SEARCH_RADIUS_KM * 1000.0
    if on_boundary:
        msg = ("highest DEM cell lies on the edge of the %.1f km search disc, so the "
               "requested position is probably not a true summit; check --lat/--lon"
               % SEARCH_RADIUS_KM)
        print("WARNING: " + msg, file=sys.stderr)
        flags.append(msg)
    flags.append("GLO-30 is a surface model with slope-dependent error on steep "
                 "terrain (terrain_data_ue5.md); elevations are estimates, see demError")
    meta = {
        "id": args.id,
        "lat0": round(lat0, 7),
        "lon0": round(lon0, 7),
        "x0Km": -hw, "x1Km": hw, "y0Km": -hw, "y1Km": hw,
        "cols": args.cols, "rows": args.rows,
        "elevScale": ELEV_SCALE,
        "minElevM": float(q.min()) / ELEV_SCALE,
        "maxElevM": float(q.max()) / ELEV_SCALE,
        "source": SOURCE,
        "attribution": ATTRIBUTION,
        # Extra, non-contract fields below.
        "registration": "node: col c at x0Km + c*(x1Km-x0Km)/(cols-1), "
                        "row r at y1Km - r*(y1Km-y0Km)/(rows-1)",
        "tiles": mosaic.tiles,
        "summit": {
            "requestedLat": args.lat, "requestedLon": args.lon,
            "originIsRequestedPosition": True,
            "demAtOriginElevM": round(origin_m, 2),
            "demMaxElevM": round(max_m, 2),
            "demMaxLat": round(max_lat, 7), "demMaxLon": round(max_lon, 7),
            "demMaxXKm": round(max_x, 4), "demMaxYKm": round(max_y, 4),
            "demMaxOffsetM": round(offset_m, 1),
            "searchRadiusKm": SEARCH_RADIUS_KM,
            "onSearchBoundary": on_boundary,
            "note": "The DEM maximum is reported for information only; the origin "
                    "(lat0, lon0) is the requested position, not the DEM maximum.",
        },
        "demError": {
            "trueElevM": args.true_elev_m,
            # Grid value at the origin (the requested summit position) minus trueElevM.
            "demMinusTrueM": (None if args.true_elev_m is None
                              else round(origin_m - args.true_elev_m, 1)),
            "demMaxMinusTrueM": (None if args.true_elev_m is None
                                 else round(max_m - args.true_elev_m, 1)),
            "note": "Difference between the DEM value at the summit position and "
                    "the surveyed height is DEM error (30 m posting smooths sharp "
                    "summits; radar DEMs degrade on steep slopes). Expect errors "
                    "of this order anywhere on steep ground. trueElevM is "
                    "supplied by the caller and is not checked here.",
            "verified": False,
        },
        "flags": flags,
    }
    write_json(os.path.join(args.out_dir, args.id + ".json"), meta)

    # --- Unreal Landscape heightmap ---------------------------------------------
    n = args.unreal_size
    ugrid = resample(mosaic, lat0, lon0, -hw, hw, -hw, hw, n, n)
    # Landscape convention, checked against Epic's Landscape Technical Guide
    # (UE 5.9 docs, read 2026-12-29): heights are stored as -256 to 255.992 units
    # with 16-bit precision, then multiplied by the Z scale; the ratio is 1/512 =
    # 0.001953125. Epic does not print the formula below; it is the linear mapping
    # that reproduces that documented range:
    #   world Z (cm) = (h - 32768) / 128 * ZScale
    #   so at ZScale 100 the 65536 levels span 65536/128 = 512 m = 51200 cm.
    # We map [zMin, zMax] onto h = 0..65536 (clipped to 65535):
    #   ZScale  = (zMax - zMin) [m] * 100 [cm/m] / 512
    #   h       = (elev - zMin) / (zMax - zMin) * 65536
    #   h=32768 sits at the actor origin, so for true altitude place the actor at
    #   Z = (zMin + zMax) / 2 * 100 cm.
    # XY: n samples span 2*hw km, so quad size = 2*hw*1e5 cm / (n - 1).
    z_min = math.floor(float(ugrid.min()))
    z_max = math.ceil(float(ugrid.max())) + 1
    h = np.clip(np.rint((ugrid - z_min) / (z_max - z_min) * 65536.0), 0, 65535)
    r16_name = "%s_%d.r16" % (args.id, n)
    h.astype("<u2").tofile(os.path.join(unreal_dir, r16_name))
    xy_scale = 2.0 * hw * 1e5 / (n - 1)
    z_scale = (z_max - z_min) * 100.0 / 512.0
    write_json(os.path.join(unreal_dir, args.id + "_unreal.json"), {
        "id": args.id,
        "heightmap": r16_name,
        "heightmapBytes": n * n * 2,
        "validOnlyFor": "%s (%dx%d). landscapeScale, landscapeLocationZCm and "
                        "zMinM/zMaxM change with --unreal-size; a heightmap built "
                        "at another size must use the JSON written by that same "
                        "run, never this one." % (r16_name, n, n),
        "format": "raw uint16 little-endian, row-major, row 0 = north, col 0 = west",
        "size": [n, n],
        "extentKm": 2.0 * hw,
        "lat0": round(lat0, 7), "lon0": round(lon0, 7),
        "zMinM": z_min, "zMaxM": z_max,
        "landscapeScale": {
            "x": round(xy_scale, 4), "y": round(xy_scale, 4), "z": round(z_scale, 6)},
        "landscapeLocationZCm": (z_min + z_max) / 2.0 * 100.0,
        "metresPerSample": round(xy_scale / 100.0, 4),
        "arithmetic": {
            "xy": "2*%g km * 100000 cm/km / (%d - 1) = %.4f" % (hw, n, xy_scale),
            "z": "(%d - %d) m * 100 / 512 = %.6f" % (z_max, z_min, z_scale),
            "decode": "elev_m = zMinM + h / 65536 * (zMaxM - zMinM)",
        },
        "axes": "With row 0 = north the import puts east on +X and south on +Y "
                "(from memory, unverified: Epic's import page documents only a "
                "'Flip Y Axis' option and does not state which image edge maps to "
                "+X/+Y); the centre sample is the origin "
                "(lat0, lon0), which is the peaks.json summit position, not "
                "the DEM maximum.",
        # Two flags so the checked Z-scale rule cannot be read as covering the axes.
        "zScaleConventionVerified": True,
        "axesVerified": False,
        "conventionNote": UNREAL_CONVENTION_NOTE,
        "resolutionNote": "Source data is ~30 m; finer sample spacing is "
                          "interpolation, not added detail.",
        "source": SOURCE,
        "attribution": ATTRIBUTION,
        "flags": flags,
    })

    # --- read back and check ----------------------------------------------------
    back = np.fromfile(bin_path, dtype="<u2").reshape(args.rows, args.cols) / ELEV_SCALE
    r, c = np.unravel_index(int(np.argmax(back)), back.shape)
    print("%s: %dx%d, %.1f-%.1f m, max at row %d col %d (centre %.1f, %.1f)"
          % (bin_path, args.cols, args.rows, back.min(), back.max(), r, c,
             (args.rows - 1) / 2, (args.cols - 1) / 2))
    print("unreal: %s scale X=Y=%.4f Z=%.6f" % (r16_name, xy_scale, z_scale))
    update_index(args.out_dir, {args.id: {
        "file": args.id + ".json", "cols": args.cols, "rows": args.rows,
        "halfWidthKm": hw}})


if __name__ == "__main__":
    sys.exit(main())
