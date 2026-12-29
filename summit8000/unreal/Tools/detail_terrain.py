"""Build an 8 m detailed terrain and surface masks from the 30 m heightmap.

The added detail (gullies, rock ribs, cliff bands) is SYNTHETIC. It follows the real
slopes and drainage of the 30 m data but does not reproduce real features.

Usage: python detail_terrain.py [peak]      (system Python with numpy, scipy, Pillow)
Outputs go to ../Generated/: <peak>_4033.f32 (float32 metres, row 0 = north),
<peak>_masks.png (R snow, G glacier, B cavity/occlusion), <peak>_detail.json, <peak>_preview.png
"""
import json, os, sys
import numpy as np
from scipy import ndimage as ndi
from PIL import Image

PEAK = sys.argv[1] if len(sys.argv) > 1 else "everest"
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "terrain", "unreal")
OUT = os.path.join(HERE, "..", "Generated")
UP = 4
rng = np.random.default_rng(8000)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def spectral_noise(n, beta, lo_cut=0.0):
    """Fractal noise in [-1, 1] with power spectrum 1/f^beta."""
    f = np.fft.rfft2(rng.standard_normal((n, n)).astype(np.float32))
    fy = np.fft.fftfreq(n)[:, None]
    fx = np.fft.rfftfreq(n)[None, :]
    r = np.sqrt(fx * fx + fy * fy)
    r[0, 0] = 1.0
    amp = r ** (-beta / 2.0)
    amp[r < lo_cut] = 0.0
    amp[0, 0] = 0.0
    out = np.fft.irfft2(f * amp, s=(n, n)).astype(np.float32)
    return out / np.abs(out).max()


def slope_deg(h, cell):
    gy, gx = np.gradient(h, cell)
    return np.degrees(np.arctan(np.hypot(gx, gy))), gx, gy


def flow_accumulation(h):
    """D8 flow accumulation in cells."""
    n = h.shape[0]
    pad = np.pad(h, 1, mode="edge")
    best = np.zeros_like(h)
    recv = np.full(h.shape, -1, dtype=np.int64)
    idx = np.arange(n * n, dtype=np.int64).reshape(n, n)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy == 0 and dx == 0:
                continue
            nb = pad[1 + dy:1 + dy + n, 1 + dx:1 + dx + n]
            drop = (h - nb) / np.hypot(dy, dx)
            ok = drop > best
            yy = np.clip(np.arange(n)[:, None] + dy, 0, n - 1)
            xx = np.clip(np.arange(n)[None, :] + dx, 0, n - 1)
            recv = np.where(ok, yy * n + xx, recv)
            best = np.where(ok, drop, best)
    order = np.argsort(-h, axis=None, kind="stable").tolist()
    r = recv.ravel().tolist()
    acc = [1.0] * (n * n)
    for i in order:
        j = r[i]
        if j >= 0:
            acc[j] += acc[i]
    return np.asarray(acc, dtype=np.float32).reshape(n, n)


def main():
    meta = json.load(open(os.path.join(SRC, PEAK + "_unreal.json")))
    n0 = meta["size"][0]
    raw = np.fromfile(os.path.join(SRC, meta["heightmap"]), dtype="<u2").reshape(n0, n0)
    h0 = meta["zMinM"] + raw.astype(np.float64) / 65536.0 * (meta["zMaxM"] - meta["zMinM"])
    n = (n0 - 1) * UP + 1
    cell = meta["extentKm"] * 1000.0 / (n - 1)
    h = ndi.zoom(h0, n / n0, order=3, mode="nearest", grid_mode=False)[:n, :n].astype(np.float32)
    assert h.shape == (n, n), h.shape
    base = h.copy()

    c = n // 2
    hma = os.path.join(OUT, PEAK + "_hma_4033.f32")
    use_hma = os.path.exists(hma)
    if use_hma:
        # Real 8 m elevation (Tools/hma_terrain.py). No synthetic detail is added on top.
        h = np.fromfile(hma, dtype="<f4").reshape(n, n).copy()
        base = h.copy()
    else:
        sl, _, _ = slope_deg(ndi.gaussian_filter(h, 3), cell)
        steep = smoothstep(22.0, 45.0, sl)

        # 1. Rock ribs: ridged fractal noise, only on steep ground.
        rid = 1.0 - np.abs(spectral_noise(n, 2.2, lo_cut=1.0 / 400))
        h += (rid - rid.mean()) * 45.0 * steep
        h += spectral_noise(n, 2.6, lo_cut=1.0 / 120) * 6.0 * (0.25 + steep)

        # 2. Cliff bands: partial terracing of steep faces, with wavy band heights.
        wav = ndi.gaussian_filter(spectral_noise(n, 3.0), 12) * 400.0
        band = 70.0
        t = (h + wav) / band
        stepped = (np.floor(t) + smoothstep(0.25, 0.75, t - np.floor(t))) * band - wav
        h += (stepped - h) * 0.45 * smoothstep(35.0, 55.0, sl)

        # 3. Gullies: carve along drainage lines found on the roughened surface.
        for depth in (5.0, 3.0):
            acc = flow_accumulation(h)
            carve = np.clip(np.log2(acc) - 3.0, 0.0, 8.0) * depth
            carve = ndi.gaussian_filter(carve, 1.2) * smoothstep(12.0, 32.0, sl)
            h -= carve
        h = ndi.gaussian_filter(h, 0.6)
        h += (base - ndi.gaussian_filter(h, 24)) - (base - ndi.gaussian_filter(base, 24))  # keep large-scale shape
        c = n // 2
        w = np.exp(-((np.arange(n)[:, None] - c) ** 2 + (np.arange(n)[None, :] - c) ** 2) / (2 * 40.0 ** 2))
        h += (base - h) * w  # the summit keeps its source height

    # Masks
    hs = ndi.gaussian_filter(h, 2.0)
    sl2, gx, gy = slope_deg(hs, cell)
    curv = ndi.gaussian_laplace(h, 3.0) * 9.0 / cell        # >0 concave (gully), <0 convex (rib)
    south = np.clip(gy / (np.hypot(gx, gy) + 1e-6), -1, 1)  # rows increase southward: +gy means ground rises to the south, so the slope faces north
    facing_south = -south
    nz = ndi.gaussian_filter(spectral_noise(n, 2.4), 1.0)
    snowline = 5450.0 + 250.0 * facing_south + 350.0 * nz
    alt_mask = smoothstep(snowline - 150.0, snowline + 150.0, h)
    hold = smoothstep(57.0, 40.0, sl2 + 9.0 * nz)
    gully = smoothstep(0.02, 0.25, curv) * smoothstep(72.0, 55.0, sl2)
    scour = smoothstep(0.05, 0.35, -curv) * smoothstep(28.0, 45.0, sl2)
    snow = np.clip(alt_mask * np.clip(np.maximum(hold, 0.85 * gully) - 0.7 * scour, 0, 1), 0, 1)

    rel = h - ndi.gaussian_filter(h, 70)
    glacier = smoothstep(14.0, 6.0, sl2) * smoothstep(-20.0, -90.0, rel) * smoothstep(4700.0, 4950.0, h)

    cav = np.clip(0.5 - 0.9 * curv, 0, 1) * 0.6 + 0.4 * np.clip(0.5 + rel / 500.0, 0, 1)

    os.makedirs(OUT, exist_ok=True)
    h.astype("<f4").tofile(os.path.join(OUT, PEAK + "_4033.f32"))
    rgb = np.dstack([snow, glacier, cav])
    img = Image.fromarray((rgb * 255.0 + 0.5).astype(np.uint8), "RGB").resize((4096, 4096), Image.LANCZOS)
    img.save(os.path.join(OUT, PEAK + "_masks.png"))
    json.dump({"size": n, "cellM": cell, "zMinM": float(h.min()), "zMaxM": float(h.max()),
               "centreM": float(h[c, c]), "extentKm": meta["extentKm"],
               "note": ("Real 8 m elevation (NASA HMA DEM), gaps filled from 30 m; no synthetic detail."
                        if use_hma else "Detail below about 30 m is synthetic.")},
              open(os.path.join(OUT, PEAK + "_detail.json"), "w"), indent=1)

    # Preview: hillshade from the south-east with the snow mask, 16 km around the summit
    q = n // 4
    hh, ss = h[c - q:c + q, c - q:c + q], snow[c - q:c + q, c - q:c + q]
    py, px = np.gradient(hh, cell)
    nrm = np.dstack([-px, -py, np.ones_like(hh)])
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    L = np.array([1.0, 1.0, 0.9]); L /= np.linalg.norm(L)   # +col east, +row south
    shade = np.clip((nrm @ L), 0, 1)
    col = (0.25 + 0.75 * shade)[..., None] * (np.array([0.35, 0.30, 0.27]) * (1 - ss[..., None]) + np.array([0.95, 0.96, 1.0]) * ss[..., None])
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).resize((1400, 1400), Image.LANCZOS).save(os.path.join(OUT, PEAK + "_preview.png"))
    print("size", n, "cell %.2f m" % cell, "min %.1f max %.1f centre %.1f" % (h.min(), h.max(), h[c, c]),
          "max change %.1f m" % np.abs(h - base).max(), "snow cover %.0f%%" % (snow.mean() * 100))


main()
