"""Pick, download and process a Sentinel-2 L2A scene for any peak: snow cover and rock tint.

Chooses the scene itself from the public Earth Search STAC (collection sentinel-2-l2a, no
account): one acquisition date whose tiles cover the peak's terrain square, with little cloud
and a high sun, avoiding mid-winter and the monsoon. Downloads bands B02, B03, B04 (10 m) and
B11 (20 m) into Generated/s2_<peak>/, reprojects them onto the terrain grid using each tile's
own UTM zone, and writes:
  Generated/<peak>_sat.png        RGBA 4096: RGB = rock tint (0.5 neutral), A = snow cover
  Generated/<peak>_sat.json       the scene used and the credit line
  Generated/<peak>_sat_check.jpg  true colour beside the snow map, 9 km around the summit

Required credit wherever the result is shown: "Contains modified Copernicus Sentinel data <year>".
The grid matches summit8000/tools/build_terrain.py (x east, y north, row 0 = north).

Usage: python satellite_auto.py <peak> [--keep-bands]
"""
import json, math, os, sys, time
import numpy as np
import requests
from scipy import ndimage as ndi
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
PEAK = sys.argv[1]
DRY = {None: "", "1": "_dry"}.get(os.environ.get("S8K_DRY"), "_" + str(os.environ.get("S8K_DRY")))      # a second, drier scene beside the one the app uses (give its day in S8K_S2_DATE)
KEEP = "--keep-bands" in sys.argv
HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "Generated")
S2 = os.path.join(GEN, "s2_" + PEAK)
META = os.path.join(HERE, "..", "..", "terrain", "unreal", PEAK + "_unreal.json")
STAC = "https://earth-search.aws.element84.com/v1"
BANDS = {"blue": "B02", "green": "B03", "red": "B04", "swir16": "B11"}
OUT_N = 4096


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def utm_forward(lat, lon, cm_deg):
    """WGS84 degrees to UTM (northern hemisphere) easting/northing for a given central meridian."""
    a, f, k0 = 6378137.0, 1.0 / 298.257223563, 0.9996
    e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    phi, lam = np.radians(lat), np.radians(lon - cm_deg)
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


def in_ring(lon, lat, ring):
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def covers(geom, lon, lat):
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    return any(in_ring(lon, lat, [tuple(p[:2]) for p in poly[0]]) for poly in polys)


def choose_scene(lat0, lon0, half_km):
    kx = math.cos(math.radians(lat0)) * 111.32
    pts = [(lon0 + x / kx, lat0 + y / 110.95) for x in np.linspace(-half_km, half_km, 5) for y in np.linspace(-half_km, half_km, 5)]
    bbox = [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]
    feats, body = [], {"collections": ["sentinel-2-l2a"], "bbox": bbox, "limit": 200,
                       "datetime": "2023-03-01T00:00:00Z/2026-11-30T23:59:59Z", "query": {"eo:cloud_cover": {"lt": 8}}}
    url = STAC + "/search"
    for _ in range(12):
        r = requests.post(url, json=body, timeout=90); r.raise_for_status()
        j = r.json(); feats += j["features"]
        nxt = [l for l in j.get("links", []) if l.get("rel") == "next"]
        if not nxt:
            break
        body = nxt[0].get("body", body); url = nxt[0]["href"]
    groups = {}
    for f in feats:
        p = f["properties"]
        groups.setdefault((p["datetime"][:10], p.get("platform", "")), []).append(f)
    best = None
    for (date, plat), items in groups.items():
        seen = {}
        for f in items:                                       # one item per MGRS tile
            seen.setdefault(f["properties"].get("grid:code", f["id"]), f)
        items = list(seen.values())
        cover = [[covers(f["geometry"], lo, la) for (lo, la) in pts] for f in items]
        if sum(any(c[i] for c in cover) for i in range(len(pts))) < len(pts):
            continue
        chosen, left = [], set(range(len(pts)))
        while left:                                           # smallest set of tiles that covers the square
            k = max(range(len(items)), key=lambda q: len([i for i in left if cover[q][i]]))
            chosen.append(items[k]); left -= {i for i in left if cover[k][i]}
        sun = float(np.mean([f["properties"].get("view:sun_elevation", 0.0) for f in chosen]))
        cloud = float(np.mean([f["properties"].get("eo:cloud_cover", 9.0) for f in chosen]))
        month = int(date[5:7])
        # Season: the aim is the least seasonal snow, so the rock faces show.
        # Karakoram and Nanga Parbat (west of 78 E) get winter snow and little monsoon: late summer is barest.
        # Nepal and Tibet get monsoon snow high up and are wind-stripped and dry from late autumn to spring.
        if lon0 < 78.0:
            season = {8: 16.0, 9: 16.0, 7: 8.0, 10: 6.0, 6: -4.0}.get(month, -14.0)
        else:
            season = {10: 4.0, 11: 5.0, 3: 5.0, 4: 4.0, 12: -8.0, 1: -12.0, 2: -6.0, 7: -12.0, 8: -12.0, 9: -10.0}.get(month, 0.0)
        want = os.environ.get("S8K_S2_DATE")              # force a date: YYYY-MM-DD
        if want and date != want:
            continue
        score = sun - 4.0 * cloud + season - 2.0 * (len(chosen) - 1)
        if best is None or score > best[0]:
            best = (score, date, plat, chosen, sun, cloud)
    if best is None:
        raise SystemExit("no Sentinel-2 date covers the whole square with under 8% cloud")
    return best


def download(items):
    os.makedirs(S2, exist_ok=True)
    tiles = []
    for it in items:
        p = it["properties"]
        code = p.get("proj:code") or ("EPSG:%s" % p.get("proj:epsg"))
        zone = int(str(code).split(":")[-1]) - 32600
        tile = {"id": it["id"], "cm": zone * 6 - 183, "offsetApplied": bool(p.get("earthsearch:boa_offset_applied", False)),
                "baseline": str(p.get("s2:processing_baseline", "")), "files": {}}
        for key, band in BANDS.items():
            out = os.path.join(S2, "%s_%s.tif" % (it["id"], band))
            tile["files"][band] = out
            if os.path.exists(out) and os.path.getsize(out) > 1e6:
                continue
            done = 0
            for _ in range(8):
                try:
                    h = {"Range": "bytes=%d-" % done} if done else {}
                    with requests.get(it["assets"][key]["href"], headers=h, stream=True, timeout=120) as r:
                        r.raise_for_status()
                        with open(out, "ab" if done else "wb") as f:
                            for ch in r.iter_content(1 << 20):
                                f.write(ch); done += len(ch)
                    break
                except Exception:
                    time.sleep(4)
        tiles.append(tile)
    return tiles


def sample_band(band, tiles, lat, lon):
    out = np.zeros(lat.shape, np.float32)
    done = np.zeros(lat.shape, bool)
    for t in tiles:
        im = Image.open(t["files"][band])
        px = im.tag_v2[33550][0]
        e0, n0 = im.tag_v2[33922][3], im.tag_v2[33922][4]
        E, Nn = utm_forward(lat, lon, t["cm"])
        col, row = (E - e0) / px - 0.5, (n0 - Nn) / px - 0.5
        inside = (~done) & (col >= 0) & (row >= 0) & (col <= im.size[0] - 1) & (row <= im.size[1] - 1)
        if not inside.any():
            continue
        r0, r1 = max(int(row[inside].min()) - 1, 0), int(row[inside].max()) + 2
        c0, c1 = max(int(col[inside].min()) - 1, 0), int(col[inside].max()) + 2
        arr = np.asarray(im.crop((c0, r0, c1, r1)), dtype=np.float32)
        vals = ndi.map_coordinates(arr, [row - r0, col - c0], order=1, mode="nearest")
        near = ndi.map_coordinates(arr, [row - r0, col - c0], order=0, mode="nearest")
        ok = inside & (near > 0)                               # 0 is "no data" outside the swath
        # Baseline 04.00+ stores reflectance as (DN - 1000) / 10000 unless the catalogue already removed the offset.
        shift = 0.0 if (t["offsetApplied"] or t["baseline"] < "04.00") else 1000.0
        out[ok] = np.clip((vals[ok] - shift) / 10000.0, 0.0, 1.5)
        done |= ok
    return out, done


def main():
    meta = json.load(open(META, encoding="utf-8"))
    lat0, lon0, half = meta["lat0"], meta["lon0"], meta["extentKm"] / 2.0
    score, date, plat, items, sun, cloud = choose_scene(lat0, lon0, half)
    print("scene %s %s: %d tile(s) %s, sun %.1f deg, cloud %.2f%%" % (date, plat, len(items), [i["id"] for i in items], sun, cloud))
    tiles = download(items)

    X, Y = np.meshgrid(np.linspace(-half, half, OUT_N), np.linspace(half, -half, OUT_N))
    lon = lon0 + X / (math.cos(math.radians(lat0)) * 111.32)
    lat = lat0 + Y / 110.95
    b, cover = sample_band("B02", tiles, lat, lon)
    g, _ = sample_band("B03", tiles, lat, lon)
    r, _ = sample_band("B04", tiles, lat, lon)
    sw, _ = sample_band("B11", tiles, lat, lon)
    if not cover.all():
        idx = ndi.distance_transform_edt(~cover, return_distances=False, return_indices=True)
        b, g, r, sw = (a[idx[0], idx[1]] for a in (b, g, r, sw))

    # Snow: a 20 m NDSI prior, with the edge placed by the 10 m visible bands
    # (bright = sunlit snow; dim but blue = shadowed snow).
    ndsi = (g - sw) / np.maximum(g + sw, 1e-3)
    prior = ndi.gaussian_filter(smoothstep(0.15, 0.65, ndsi) * smoothstep(0.004, 0.015, g), 2.0)
    vis = 0.3 * r + 0.5 * g + 0.2 * b
    blue = b / np.maximum(r, 1e-3)
    snow = np.maximum(smoothstep(0.28, 0.48, vis), smoothstep(1.12, 1.40, blue) * smoothstep(0.02, 0.06, vis)) * smoothstep(0.08, 0.35, prior)
    snow = ndi.gaussian_filter(np.maximum(snow, smoothstep(0.90, 0.99, prior)), 0.6)
    if DRY:
        # Rock in shade is lit by the blue sky and passes for snow above. Beside shaded snow it is clearly darker: compare with the brightest shade within about 300 m.
        shade = smoothstep(0.32, 0.22, vis); sv = ndi.gaussian_filter(np.where(vis < 0.30, vis, 0.0), 1.0)
        ref = ndi.gaussian_filter(ndi.percentile_filter(sv[::4, ::4], 88, size=19), 4.0); ref = np.asarray(Image.fromarray(ref.astype(np.float32)).resize((OUT_N, OUT_N), Image.BILINEAR))
        dark = smoothstep(0.74, 0.56, vis / np.maximum(ref, 0.02)) * shade
        np.save(os.path.join(GEN, PEAK + "_ndsi%s.npy" % DRY), (np.clip(ndsi, -1, 1) * 100).astype(np.int8))      # a ratio, so shade hardly changes it: tells bare from badly lit
        was = snow.mean(); snow = np.minimum(snow, 1.0 - dark); print("rock found in the shade: %.1f%% of the square" % ((was - snow.mean()) * 100))
        old = os.path.join(GEN, PEAK + "_sat.png")             # bare on either day counts as bare: the least snow of the two days
        snow = np.minimum(snow, np.asarray(Image.open(old))[..., 3] / 255.0)

    rgb = np.dstack([r, g, b])
    w = (1.0 - snow) * smoothstep(0.02, 0.06, vis)
    wl = ndi.gaussian_filter(w * vis, 4.0) + 1e-4
    tint = np.dstack([ndi.gaussian_filter(w * rgb[..., i], 4.0) / wl for i in range(3)])
    tint /= np.maximum(tint.mean(axis=2, keepdims=True), 1e-3)
    tint = 1.0 + (tint - 1.0) * smoothstep(0.05, 0.3, ndi.gaussian_filter(w, 4.0))[..., None]
    tint = np.clip(tint, 0.7, 1.45)

    out = np.dstack([np.clip(tint * 0.5, 0, 1), snow[..., None]])
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(GEN, PEAK + "_sat%s.png" % DRY))
    prev = np.clip(rgb * 2.2, 0, 1) ** (1 / 2.2)
    c0, q = OUT_N // 2, OUT_N // 8
    crop = np.hstack([prev[c0 - q:c0 + q, c0 - q:c0 + q], np.repeat(snow[c0 - q:c0 + q, c0 - q:c0 + q, None], 3, axis=2)])
    Image.fromarray((crop * 255).astype(np.uint8)).save(os.path.join(GEN, PEAK + "_sat_check%s.jpg" % DRY), quality=90)
    json.dump({"scene": "Sentinel-2 L2A %s (%s), tiles %s" % (date, plat, ", ".join(t["id"] for t in tiles)),
               "source": STAC + " collection sentinel-2-l2a",
               "credit": "Contains modified Copernicus Sentinel data " + date[:4],
               "sunElevationDeg": round(sun, 1), "cloudPercent": round(cloud, 2),
               "gridCoveredPercent": round(float(cover.mean()) * 100, 1),
               "snowCoverPercent": round(float(snow.mean()) * 100, 1)},
              open(os.path.join(GEN, PEAK + "_sat%s.json" % DRY), "w"), indent=1)
    if not KEEP:
        for t in tiles:
            for f in t["files"].values():
                try:
                    os.remove(f)
                except OSError:
                    pass
    print("covered %.1f%%, snow cover %.1f%%" % (cover.mean() * 100, snow.mean() * 100))


main()
