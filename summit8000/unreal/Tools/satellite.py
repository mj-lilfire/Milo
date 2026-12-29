"""Reproject Sentinel-2 L2A bands onto the terrain grid and derive snow cover and rock tint.

Inputs: Generated/s2/<tile>_<band>.tif for bands B02, B03, B04 (10 m) and B11 (20 m),
downloaded from the public Earth Search STAC (collection sentinel-2-l2a, bucket sentinel-cogs).
Scene used for Everest: 17 December 2024, tiles 45RVL and 45RVM, Sentinel-2A, cloud under 0.3 %.
That is the dry winter season: snow cover is near its yearly minimum.

Required credit wherever the result is shown: "Contains modified Copernicus Sentinel data 2024".

Outputs in Generated/:
  everest_sat.png          RGBA 4096: RGB = rock tint (colour / brightness, 0.5 = neutral), A = snow cover
  everest_sat_preview.jpg  true-colour preview on the terrain grid
The grid matches summit8000/tools/build_terrain.py: lon = lon0 + x / (cos(lat0) * 111.32),
lat = lat0 + y / 110.95, x east, y north, row 0 = north.

Usage: python satellite.py          (system Python with numpy, scipy, Pillow)
"""
import json, math, os
import numpy as np
from scipy import ndimage as ndi
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "Generated")
S2 = os.path.join(GEN, os.environ.get("S8K_S2", "s2"))     # scene folder; set S8K_S2 to switch scenes
SCENE = os.environ.get("S8K_S2_LABEL", "Sentinel-2A L2A, 2024-12-17, tiles 45RVL and 45RVM")
YEAR = os.environ.get("S8K_S2_YEAR", "2024")
META = os.path.join(HERE, "..", "..", "terrain", "unreal", "everest_unreal.json")
TILES = ["45RVM", "45RVL"]          # north tile first
OUT_N = 4096
UTM_ZONE_CM = 87.0                  # central meridian of UTM zone 45


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def utm_forward(lat, lon):
    """WGS84 latitude/longitude (degrees) to UTM zone 45N easting/northing (metres)."""
    a, f, k0 = 6378137.0, 1.0 / 298.257223563, 0.9996
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    phi, lam = np.radians(lat), np.radians(lon - UTM_ZONE_CM)
    s, c, t = np.sin(phi), np.cos(phi), np.tan(phi)
    N = a / np.sqrt(1 - e2 * s * s)
    T, C, A = t * t, ep2 * c * c, lam * c
    M = a * ((1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * phi
             - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * np.sin(2 * phi)
             + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * np.sin(4 * phi)
             - (35 * e2**3 / 3072) * np.sin(6 * phi))
    x = k0 * N * (A + (1 - T + C) * A**3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A**5 / 120) + 500000.0
    y = k0 * (M + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A**4 / 24
                           + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A**6 / 720))
    return x, y


def sample_band(band, E, Nn):
    """Bilinear sample of one band at UTM coordinates, taking each pixel from the tile that covers it."""
    out = np.zeros(E.shape, np.float32)
    done = np.zeros(E.shape, bool)
    for tile in TILES:
        im = Image.open(os.path.join(S2, "%s_%s.tif" % (tile, band)))
        px = im.tag_v2[33550][0]
        e0, n0 = im.tag_v2[33922][3], im.tag_v2[33922][4]
        col, row = (E - e0) / px - 0.5, (n0 - Nn) / px - 0.5
        inside = (~done) & (col >= 0) & (row >= 0) & (col <= im.size[0] - 1) & (row <= im.size[1] - 1)
        if not inside.any():
            continue
        r0, r1 = int(row[inside].min()), int(row[inside].max()) + 2
        c0, c1 = int(col[inside].min()), int(col[inside].max()) + 2
        arr = np.asarray(im.crop((c0, r0, c1, r1)), dtype=np.float32)
        vals = ndi.map_coordinates(arr, [row - r0, col - c0], order=1, mode="nearest")
        out[inside] = vals[inside]
        done |= inside
    # Baseline 04.00 and later: reflectance = (DN - 1000) / 10000
    return np.clip((out - 1000.0) / 10000.0, 0.0, 1.5), done


def main():
    meta = json.load(open(META, encoding="utf-8"))
    lat0, lon0, ext = meta["lat0"], meta["lon0"], meta["extentKm"]
    half = ext / 2.0
    xs = np.linspace(-half, half, OUT_N)
    ys = np.linspace(half, -half, OUT_N)             # row 0 = north
    X, Y = np.meshgrid(xs, ys)
    lon = lon0 + X / (math.cos(math.radians(lat0)) * 111.32)
    lat = lat0 + Y / 110.95
    E, Nn = utm_forward(lat, lon)
    check = utm_forward(np.array([lat0]), np.array([lon0]))
    print("summit UTM 45N: E %.0f N %.0f" % (check[0][0], check[1][0]))

    b, cover = sample_band("B02", E, Nn)
    g, _ = sample_band("B03", E, Nn)
    r, _ = sample_band("B04", E, Nn)
    sw, _ = sample_band("B11", E, Nn)
    print("grid covered by the tiles: %.1f%%" % (cover.mean() * 100))
    if not cover.all():
        # The two tiles stop about 1 km short of the east edge: repeat the nearest covered pixel.
        idx = ndi.distance_transform_edt(~cover, return_distances=False, return_indices=True)
        b, g, r, sw = (a[idx[0], idx[1]] for a in (b, g, r, sw))

    ndsi = (g - sw) / np.maximum(g + sw, 1e-3)
    # Two-step snow map. The SWIR band behind NDSI is only 20 m, so NDSI gives a soft "snow is
    # around here" prior, and the 10 m visible bands place the edge inside it:
    #   sunlit snow is far brighter than sunlit rock;
    #   shadowed snow is lit by the sky, so it is dim but distinctly blue, unlike shadowed rock.
    prior = ndi.gaussian_filter(smoothstep(0.15, 0.65, ndsi) * smoothstep(0.004, 0.015, g), 2.0)
    vis = 0.3 * r + 0.5 * g + 0.2 * b
    blue = b / np.maximum(r, 1e-3)
    lit = smoothstep(0.28, 0.48, vis)
    shaded = smoothstep(1.12, 1.40, blue) * smoothstep(0.02, 0.06, vis)
    snow = np.maximum(lit, shaded) * smoothstep(0.08, 0.35, prior)
    snow = np.maximum(snow, smoothstep(0.90, 0.99, prior))      # deep inside snowfields, trust the prior
    snow = ndi.gaussian_filter(snow, 0.6)

    lum = 0.3 * r + 0.5 * g + 0.2 * b
    rgb = np.dstack([r, g, b])
    # Rock tint: colour relative to brightness, smoothed, only where there is no snow.
    w = (1.0 - snow) * smoothstep(0.02, 0.06, lum)
    tint = np.empty_like(rgb)
    wl = ndi.gaussian_filter(w * lum, 4.0) + 1e-4
    for i in range(3):
        tint[..., i] = ndi.gaussian_filter(w * rgb[..., i], 4.0) / wl
    tint /= np.maximum(tint.mean(axis=2, keepdims=True), 1e-3)          # 1.0 = neutral grey
    known = ndi.gaussian_filter(w, 4.0)[..., None]
    tint = 1.0 + (tint - 1.0) * smoothstep(0.05, 0.3, known)            # neutral under snow
    tint = np.clip(tint, 0.7, 1.45)                                     # hue shift only; never darken to black

    out = np.dstack([np.clip(tint * 0.5, 0, 1), snow[..., None]])
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(GEN, "everest_sat.png"))
    prev = np.clip(rgb * 2.2, 0, 1) ** (1 / 2.2)
    Image.fromarray((prev * 255).astype(np.uint8)).resize((1600, 1600), Image.LANCZOS).save(
        os.path.join(GEN, "everest_sat_preview.jpg"), quality=88)
    Image.fromarray((snow * 255).astype(np.uint8)).resize((1600, 1600), Image.LANCZOS).save(
        os.path.join(GEN, "everest_sat_snow_preview.jpg"), quality=88)
    c0, q = OUT_N // 2, OUT_N // 8                     # 9 km around the summit
    crop = np.hstack([prev[c0 - q:c0 + q, c0 - q:c0 + q], np.repeat(snow[c0 - q:c0 + q, c0 - q:c0 + q, None], 3, axis=2)])
    Image.fromarray((crop * 255).astype(np.uint8)).save(os.path.join(GEN, "everest_sat_check.jpg"), quality=90)
    json.dump({"scene": SCENE,
               "source": "https://earth-search.aws.element84.com/v1 collection sentinel-2-l2a",
               "credit": "Contains modified Copernicus Sentinel data " + YEAR,
               "snowCoverPercent": round(float(snow.mean()) * 100, 1),
               "note": os.environ.get("S8K_S2_NOTE", "Dry winter scene: seasonal snow near its minimum. Shadows are long (sun about 36 degrees up).")},
              open(os.path.join(GEN, "everest_sat.json"), "w"), indent=1)
    print("snow cover %.1f%%, tint range %.2f to %.2f" % (snow.mean() * 100, tint.min(), tint.max()))


main()
