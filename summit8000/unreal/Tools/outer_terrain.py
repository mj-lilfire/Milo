"""Build a coarse terrain ring around the detailed Landscape, out to about 150 km.

Source: Copernicus DEM GLO-90 (about 90 m), AWS Open Data COG tiles, no account needed.
The ring is real terrain at 250 m spacing, with no synthetic detail. It follows the same
local convention as summit8000/tools/build_terrain.py:
    lon = lon0 + x / (cos(lat0) * 111.32),  lat = lat0 + y / 110.95,  x east, y north.
Heights are lowered by d^2 / (2 R) so the mesh follows the Earth's curvature, which the sky
atmosphere also models; at 150 km that is about 1.8 km.

Usage: python outer_terrain.py [peak]   (system Python with numpy, scipy, tifffile, imagecodecs)
Writes ../Generated/<peak>_outer.obj and <peak>_outer.json, and caches tiles in ../Generated/dem90/.
OBJ units are centimetres, X east, Y south, Z up, relative to the summit at sea level.
"""
import json, math, os, sys, urllib.request
import numpy as np
import tifffile
from scipy import ndimage as ndi

PEAK = sys.argv[1] if len(sys.argv) > 1 else "everest"
HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "Generated")
CACHE = os.path.join(GEN, "dem90")
META = os.path.join(HERE, "..", "..", "terrain", "unreal", PEAK + "_unreal.json")
HALF_KM = 150.0
STEP_M = 250.0
TILE_PX = 1200
EARTH_R = 6371000.0
URL = "https://copernicus-dem-90m.s3.amazonaws.com/{s}/{s}.tif"


def stem(lat, lon):
    return "Copernicus_DSM_COG_30_%s%02d_00_%s%03d_00_DEM" % (
        "N" if lat >= 0 else "S", abs(lat), "E" if lon >= 0 else "W", abs(lon))


def tile(lat, lon):
    """One-degree tile as float32 [1200, 1200], row 0 at the north edge; None if not published."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, stem(lat, lon) + ".tif")
    if not os.path.isfile(path):
        try:
            with urllib.request.urlopen(URL.format(s=stem(lat, lon)), timeout=120) as r, open(path + ".part", "wb") as f:
                f.write(r.read())
            os.replace(path + ".part", path)
        except Exception as e:
            print("tile %s not available: %s" % (stem(lat, lon), e))
            return None
    a = tifffile.imread(path).astype(np.float32)
    assert a.shape == (TILE_PX, TILE_PX), a.shape
    return a


def main():
    meta = json.load(open(META, encoding="utf-8"))
    lat0, lon0, inner_half = meta["lat0"], meta["lon0"], meta["extentKm"] / 2.0
    kx = math.cos(math.radians(lat0)) * 111.32
    n = int(round(2 * HALF_KM * 1000 / STEP_M)) + 1
    xs = np.linspace(-HALF_KM, HALF_KM, n)
    ys = np.linspace(HALF_KM, -HALF_KM, n)            # row 0 = north
    X, Y = np.meshgrid(xs, ys)
    lon, lat = lon0 + X / kx, lat0 + Y / 110.95

    lat_t = range(math.floor(lat.min()), math.floor(lat.max()) + 1)
    lon_t = range(math.floor(lon.min()), math.floor(lon.max()) + 1)
    mosaic = np.zeros((len(lat_t) * TILE_PX, len(lon_t) * TILE_PX), np.float32)
    missing = []
    for i, la in enumerate(reversed(lat_t)):           # north tile first
        for j, lo in enumerate(lon_t):
            t = tile(la, lo)
            if t is None:
                missing.append(stem(la, lo))
                continue
            mosaic[i * TILE_PX:(i + 1) * TILE_PX, j * TILE_PX:(j + 1) * TILE_PX] = t
    lat_n, lon_w = lat_t[-1] + 1, lon_t[0]
    # Pixel centres: tile pixel (r, c) is at lat_n - (r + 0.5)/1200, lon_w + (c + 0.5)/1200
    rows = (lat_n - lat) * TILE_PX - 0.5
    cols = (lon - lon_w) * TILE_PX - 0.5
    smooth = ndi.gaussian_filter(mosaic, STEP_M / 90.0 / 2.0)      # avoid aliasing at 250 m
    h = ndi.map_coordinates(smooth, [rows, cols], order=1, mode="nearest").astype(np.float32)

    d2 = (X * 1000.0) ** 2 + (Y * 1000.0) ** 2
    z = h - d2 / (2.0 * EARTH_R)
    # Tuck the ring under the detailed terrain where they overlap, easing back to true height by 3 km out.
    edge = np.maximum(np.abs(X), np.abs(Y)) - inner_half           # km outside the inner square
    t = np.clip(edge / 3.0, 0.0, 1.0)
    z -= 60.0 * (1.0 - t * t * (3.0 - 2.0 * t))

    keep = np.maximum(np.abs(X), np.abs(Y)) >= inner_half - 0.6    # overlap 600 m under the Landscape edge
    idx = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)[None, :]).ravel()
    a, b, c, e = idx, idx + 1, idx + n, idx + n + 1
    faces = np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, e], 1)])
    faces = faces[keep.ravel()[faces].any(axis=1)]
    used = np.zeros(n * n, bool); used[faces.ravel()] = True
    remap = np.cumsum(used) - 1
    # OBJ is written right-handed (x east, y NORTH, z up) with counter-clockwise faces, the standard form;
    # the Unreal importer negates Y itself, so the actor needs no mirroring. (An earlier version wrote y south
    # and mirrored the actor, which the path tracer lit as back-facing.)
    verts = np.stack([X.ravel() * 100000.0, Y.ravel() * 100000.0, z.ravel() * 100.0], 1)[used]
    # UV0 = (true altitude in km / 10, northing in units of 150 km) for the material
    uv = np.stack([h.ravel() / 10000.0, Y.ravel() / HALF_KM * 0.5 + 0.5], 1)[used]
    faces = remap[faces] + 1
    # Smooth vertex normals from the height grid (OBJ axes: x east, y north, z up), so the ring is not faceted.
    gy, gx = np.gradient(z, STEP_M)                    # gy along rows (southward), gx along columns (eastward)
    nrm = np.stack([-gx.ravel(), gy.ravel(), np.ones(n * n, np.float32)], 1)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    nrm = nrm[used]
    obj = os.path.join(GEN, PEAK + "_outer.obj")
    with open(obj, "w") as f:
        f.write("# Summit 8000 outer terrain ring from Copernicus DEM GLO-90\n")
        np.savetxt(f, verts, fmt="v %.0f %.0f %.0f")
        np.savetxt(f, uv, fmt="vt %.5f %.5f")
        np.savetxt(f, nrm, fmt="vn %.4f %.4f %.4f")
        np.savetxt(f, np.repeat(faces, 3, axis=1), fmt="f %d/%d/%d %d/%d/%d %d/%d/%d")
    json.dump({"halfKm": HALF_KM, "stepM": STEP_M, "n": n, "innerHalfKm": inner_half,
               "zRangeM": [float(h.min()), float(h.max())], "missingTiles": missing,
               "source": "Copernicus DEM GLO-90 (DSM, about 90 m), AWS Open Data COG tiles",
               "attribution": meta.get("attribution", ""),
               "note": "Real terrain at 250 m, no synthetic detail; lowered by Earth curvature."},
              open(os.path.join(GEN, PEAK + "_outer.json"), "w"), indent=1)
    print("grid %d, %d triangles, elevation %.0f to %.0f m, missing tiles %d, obj %.0f MB" % (
        n, len(faces), h.min(), h.max(), len(missing), os.path.getsize(obj) / 1e6))


main()
