#!/usr/bin/env python3
"""Builds the pictures of the opening globe: data/globe/*.webp and data/globe/globe.json.

  python3 -I tools/build_globe.py --cache /some/empty/folder [--only world|relief]

Two public sources, nothing else:

  world-land.webp    Natural Earth 1:50m land polygons (public domain) as a signed distance to the
                     nearest coast, so the coast stays crisp when it is magnified. There are no
                     country borders in the source file or here.
  world-shade.webp   Natural Earth 1:50m shaded relief SR_50M (public domain), made smaller.
  high-asia.webp     Heights of High Asia from Copernicus DEM GLO-90 (the 300 x 300 overview inside
                     each 1 degree tile, about 370 m apart), averaged down to GRID_PER_DEG nodes per
                     degree. Height in steps of STEP_M metres, high byte in red, low byte in green.
                     Lossless: the browser reads the numbers back.

Each block of overview cells becomes 0.65 x its mean + 0.35 x its highest cell, so that ridges keep
some of their height at this spacing. It is a picture of the relief, never a source of a figure.

The cache keeps what was downloaded; a second run downloads nothing. See tools/README-globe.md.
"""
import argparse
import io
import json
import os
import sys
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import tifffile
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt

Image.MAX_IMAGE_PIXELS = None

LAND_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson"
SHADE_URL = "https://naturalearth.s3.amazonaws.com/50m_raster/SR_50M.zip"
DEM_URL = "https://copernicus-dem-90m.s3.amazonaws.com/{stem}/{stem}.tif"

LON0, LON1, LAT0, LAT1 = 66, 100, 23, 43
OVERVIEW = 300        # cells per degree of the overview used
GRID_PER_DEG = 75     # nodes per degree kept
STEP_M = 16
HEAD_BYTES = 380000   # the overview sits at the front of the file

LAND_W, LAND_SUPER, LAND_BAND_PX = 3072, 4, 4
SHADE_W = 3072

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "globe")


def fetch(url, path, first_bytes=None):
    if os.path.isfile(path):
        return path
    req = urllib.request.Request(url)
    if first_bytes:
        req.add_header("Range", "bytes=0-%d" % (first_bytes - 1))
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = resp.read()
            break
        except urllib.error.HTTPError:
            raise
        except OSError:
            if attempt == 3:
                raise
    with open(path + ".part", "wb") as fh:
        fh.write(data)
    os.replace(path + ".part", path)
    return path


def save(img, name, **kw):
    path = os.path.join(OUT, name)
    img.save(path, "WEBP", method=6, **kw)
    print("%s %dx%d %.0f kB" % (name, *img.size, os.path.getsize(path) / 1000))
    return {"file": name, "width": img.size[0], "height": img.size[1]}


# ---------- the whole Earth, Natural Earth ----------

def build_land(cache):
    with open(fetch(LAND_URL, os.path.join(cache, "ne_50m_land.geojson")), encoding="utf-8") as fh:
        gj = json.load(fh)
    w, h = LAND_W * LAND_SUPER, LAND_W * LAND_SUPER // 2
    img = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(img)
    for f in gj["features"]:
        g = f["geometry"]
        for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
            for k, ring in enumerate(poly):
                draw.polygon([((p[0] + 180) / 360 * w, (90 - p[1]) / 180 * h) for p in ring], fill=0 if k else 1)
    a = np.asarray(img)
    # Wrapped at 180 degrees so the seam has no false coast.
    pad = LAND_SUPER * LAND_BAND_PX * 2
    a = np.concatenate([a[:, -pad:], a, a[:, :pad]], axis=1)
    d = distance_transform_edt(a) - distance_transform_edt(1 - a)
    d = d[:, pad:-pad].reshape(h // LAND_SUPER, LAND_SUPER, LAND_W, LAND_SUPER).mean(axis=(1, 3)) / LAND_SUPER
    q = np.round(np.clip(d / LAND_BAND_PX, -1, 1) * 28) * 4 + 128
    return save(Image.fromarray(q.astype(np.uint8)).convert("RGB"), "world-land.webp", lossless=True, quality=100)


def build_shade(cache):
    with zipfile.ZipFile(fetch(SHADE_URL, os.path.join(cache, "SR_50M.zip"))) as z:
        img = Image.open(io.BytesIO(z.read("SR_50M.tif"))).convert("L")
    img = img.resize((SHADE_W, SHADE_W // 2), Image.LANCZOS)
    return save(img.convert("RGB"), "world-shade.webp", quality=66)


# ---------- High Asia, Copernicus GLO-90 ----------

def tile(cache, lat, lon):
    stem = "Copernicus_DSM_COG_30_N%02d_00_E%03d_00_DEM" % (lat, lon)
    try:
        path = fetch(DEM_URL.format(stem=stem), os.path.join(cache, stem + ".head"), HEAD_BYTES)
    except urllib.error.HTTPError as err:
        if err.code == 404:
            return None   # open sea has no tile
        raise
    with open(path, "rb") as fh:
        data = fh.read()
    # The file is cut after the overview, so only that page is decoded.
    with tifffile.TiffFile(io.BytesIO(data)) as tif:
        page = next(p for p in tif.pages if p.shape == (OVERVIEW, OVERVIEW))
        if page.dataoffsets[0] + page.databytecounts[0] > len(data):
            raise SystemExit("%s: the overview is larger than HEAD_BYTES" % stem)
        return page.asarray()


def build_relief(cache):
    cols, rows = (LON1 - LON0) * OVERVIEW, (LAT1 - LAT0) * OVERVIEW
    z = np.zeros((rows, cols), np.float32)
    jobs = [(la, lo) for la in range(LAT0, LAT1) for lo in range(LON0, LON1)]
    sea = 0
    with ThreadPoolExecutor(24) as pool:
        for (la, lo), t in zip(jobs, pool.map(lambda j: tile(cache, *j), jobs)):
            if t is None:
                sea += 1
                continue
            r, c = (LAT1 - 1 - la) * OVERVIEW, (lo - LON0) * OVERVIEW
            z[r:r + OVERVIEW, c:c + OVERVIEW] = t
    k = OVERVIEW // GRID_PER_DEG
    b = np.maximum(z, 0).reshape(rows // k, k, cols // k, k)
    g = 0.65 * b.mean(axis=(1, 3)) + 0.35 * b.max(axis=(1, 3))
    q = np.round(g / STEP_M).astype(np.uint16)
    rgb = np.zeros((*q.shape, 3), np.uint8)
    rgb[..., 0], rgb[..., 1] = q >> 8, q & 255
    entry = save(Image.fromarray(rgb), "high-asia.webp", lossless=True, quality=100)
    print("tiles %d, no tile (sea) %d, highest node %.0f m" % (len(jobs) - sea, sea, g.max()))
    return {**entry, "west": LON0, "east": LON1, "south": LAT0, "north": LAT1, "stepM": STEP_M,
            "nodesPerDegree": GRID_PER_DEG, "maxM": int(round(float(g.max())))}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cache", required=True)
    ap.add_argument("--only", choices=["world", "relief"])
    args = ap.parse_args()
    os.makedirs(args.cache, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "globe.json")
    meta = {}
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as fh:
            meta = json.load(fh)
    if args.only != "relief":
        meta["land"] = {**build_land(args.cache), "bandPx": LAND_BAND_PX}
        meta["shade"] = build_shade(args.cache)
    if args.only != "world":
        meta["relief"] = build_relief(args.cache)
    meta["madeBy"] = "tools/build_globe.py"
    meta["credits"] = [
        {"label": "Globe", "text": "Made with Natural Earth. Land shapes and shaded relief at 1:50 million, public domain, naturalearthdata.com"},
        {"label": "Relief of High Asia", "text": "Copernicus DEM GLO-90, averaged to about 1.5 km: produced using Copernicus WorldDEM-90 \u00a9 DLR e.V. 2010-2014 and \u00a9 Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved"},
    ]
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, ensure_ascii=False, indent=2)
        fh.write("\n")


if __name__ == "__main__":
    sys.exit(main())
