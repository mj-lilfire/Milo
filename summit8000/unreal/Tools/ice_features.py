"""Generate the Khumbu Icefall and lower Western Cwm as a separate 1.5 m ice mesh.

Everything this adds (crevasses, serac blocks) is PROCEDURAL and PLAUSIBLE, not surveyed.
The real icefall moves about a metre a day; no data set fixes where its crevasses are.
The footprint is chosen from approximate coordinates of base camp and Camp I.

Usage: python ice_features.py          (system Python with numpy, scipy, Pillow)
Reads  ../Generated/everest_4033.f32 and everest_detail.json
Writes ../Generated/everest_icefall.obj, everest_icefall.json, everest_icefall_preview.png
OBJ units are centimetres, X east, Y south, Z up, relative to the origin in the JSON.
UV0 = (depth below the undisturbed ice surface / 40 m, ice mask).
"""
import json, os
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "Generated")
PEAK = "everest"
# Footprint in local km (x east, y north, origin at the summit)
X0, X1, Y_NORTH, Y_SOUTH = -7.0, -3.6, 2.0, -1.4
STEP = 1.5  # metres per vertex; features below about 4 x STEP turn into spikes
rng = np.random.default_rng(5400)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def noise(shape, sigma):
    n = ndi.gaussian_filter(rng.standard_normal(shape).astype(np.float32), sigma)
    return n / np.abs(n).max()


def main():
    d = json.load(open(os.path.join(GEN, PEAK + "_detail.json")))
    n, cell, ext = d["size"], d["cellM"], d["extentKm"]
    base = np.fromfile(os.path.join(GEN, PEAK + "_4033.f32"), dtype="<f4").reshape(n, n)

    nx = int(round((X1 - X0) * 1000 / STEP)) + 1
    ny = int(round((Y_NORTH - Y_SOUTH) * 1000 / STEP)) + 1
    xs = (X0 * 1000 + np.arange(nx) * STEP + ext * 500) / cell          # column in base samples
    ys = (ext * 500 - Y_NORTH * 1000 + np.arange(ny) * STEP) / cell     # row in base samples (south positive)
    rr, cc = np.meshgrid(ys, xs, indexing="ij")
    h = ndi.map_coordinates(base, [rr, cc], order=3, mode="nearest").astype(np.float32)

    px = lambda m: m / STEP
    hs = ndi.gaussian_filter(h, px(100))
    gy, gx = np.gradient(hs, STEP)
    grad = np.hypot(gx, gy)
    slope_s = np.degrees(np.arctan(grad))
    gy2, gx2 = np.gradient(ndi.gaussian_filter(h, px(20)), STEP)
    slope_l = np.degrees(np.arctan(np.hypot(gx2, gy2)))

    # Where the glacier is: valley floor between the walls, in the icefall and Cwm altitude band
    rel = h - ndi.gaussian_filter(h, px(400))
    mask = smoothstep(25.0, -15.0, rel) * smoothstep(5330.0, 5420.0, hs) * smoothstep(6260.0, 6140.0, hs)
    mask *= smoothstep(40.0, 28.0, slope_l)
    edge = np.minimum.reduce([np.arange(ny)[:, None] + 0 * rr, (ny - 1 - np.arange(ny))[:, None] + 0 * rr,
                              np.arange(nx)[None, :] + 0 * rr, (nx - 1 - np.arange(nx))[None, :] + 0 * rr]) * STEP
    mask *= smoothstep(40.0, 140.0, edge)
    mask = ndi.gaussian_filter(mask, px(15)).astype(np.float32)

    chaos = smoothstep(7.0, 17.0, slope_s)          # 0 on the flat Cwm, 1 in the icefall

    # Transverse crevasses follow contours of the smoothed surface (across the flow)
    warp = noise(h.shape, px(60))
    spacing = 22.0 - 13.0 * chaos                    # metres of elevation between crevasses
    t = (hs + 18.0 * warp) / spacing
    width_m = 7.0 + 6.0 * (noise(h.shape, px(40)) * 0.5 + 0.5)
    half_w = np.maximum(0.5 * width_m * grad / spacing, 1e-4)
    c = 1.0 - smoothstep(0.0, 1.0, np.abs(t - np.floor(t) - 0.5) / half_w)
    keep = smoothstep(0.42 - 0.35 * chaos, 0.60 - 0.35 * chaos, noise(h.shape, px(90)) * 0.5 + 0.5)
    c = smoothstep(0.0, 0.35, c * keep)
    crev_depth = c * (12.0 + 25.0 * (noise(h.shape, px(120)) * 0.5 + 0.5))

    # Serac blocks: Voronoi cells with random heights and tilts, gaps between them
    area = nx * ny * STEP * STEP
    # Mixed block sizes: a sparse set everywhere plus a dense set kept only in patches
    big = rng.uniform([0, 0], [ny * STEP, nx * STEP], size=(int(area / (70.0 * 70.0)), 2))
    small = rng.uniform([0, 0], [ny * STEP, nx * STEP], size=(int(area / (26.0 * 26.0)), 2))
    patch = noise(h.shape, px(140))
    si = np.clip((small / STEP).astype(int), 0, [ny - 1, nx - 1])
    pts = np.concatenate([big, small[patch[si[:, 0], si[:, 1]] > -0.05]])
    yy, xx = np.meshgrid(np.arange(ny) * STEP, np.arange(nx) * STEP, indexing="ij")
    dist, idx = cKDTree(pts).query(np.stack([yy.ravel(), xx.ravel()], 1), k=2, workers=-1)
    gap = (1.0 - smoothstep(1.5, 5.0, dist[:, 1] - dist[:, 0])).reshape(h.shape)
    cid = idx[:, 0].reshape(h.shape)
    lift = rng.uniform(-4.0, 5.0, len(pts))[cid]
    tilt = rng.uniform(-0.12, 0.12, (len(pts), 2))
    lean = tilt[cid, 0] * (yy - pts[cid, 0]) + tilt[cid, 1] * (xx - pts[cid, 1])
    gap_depth = gap * (6.0 + 12.0 * (rng.uniform(0, 1, len(pts))[cid]))

    cut = np.maximum(crev_depth, gap_depth * chaos)
    disp = ndi.gaussian_filter(mask * (chaos * (lift + lean) - cut), 1.1)   # no single-vertex spikes, softened block edges
    h2 = h + disp + mask * noise(h.shape, px(4)) * 0.3
    depth = np.clip((h + mask * chaos * (lift + lean) - h2) / 40.0, 0.0, 1.0)
    # The mesh rim dips 1.5 m under the Landscape; the interior sits 0.6 m proud of it,
    # and the Landscape itself is sunk under the interior (see the *_sunk.f32 output).
    h2 += 0.6 - 2.1 * (1.0 - smoothstep(0.02, 0.10, mask))

    zref = float(np.floor(h2.min()))
    verts = np.stack([xx.ravel() * 100.0, yy.ravel() * 100.0, (h2.ravel() - zref) * 100.0], 1)
    uv = np.stack([depth.ravel(), mask.ravel()], 1)
    i = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None, :]).ravel()
    a, b, c_, e = i, i + 1, i + nx, i + nx + 1
    faces = np.concatenate([np.stack([a, c_, b], 1), np.stack([b, c_, e], 1)])
    on_ice = mask.ravel() > 0.02
    faces = faces[on_ice[faces].all(axis=1)]            # keep only triangles on the glacier
    used = np.zeros(nx * ny, bool); used[faces.ravel()] = True
    remap = np.cumsum(used) - 1
    verts, uv, faces = verts[used], uv[used], remap[faces] + 1
    obj = os.path.join(GEN, PEAK + "_icefall.obj")
    with open(obj, "w") as f:
        f.write("# Summit 8000 procedural icefall mesh; plausible, not surveyed\n")
        np.savetxt(f, verts, fmt="v %.1f %.1f %.1f")
        np.savetxt(f, uv, fmt="vt %.4f %.4f")
        np.savetxt(f, np.repeat(faces, 2, axis=1), fmt="f %d/%d %d/%d %d/%d")
    json.dump({"originWorldCm": [X0 * 100000.0, -Y_NORTH * 100000.0, zref * 100.0],
               "footprintKm": {"x0": X0, "x1": X1, "yNorth": Y_NORTH, "ySouth": Y_SOUTH},
               "stepM": STEP, "nx": nx, "ny": ny, "sizeCm": [(nx - 1) * STEP * 100.0, (ny - 1) * STEP * 100.0],
               "zRangeM": [float(h2.min()), float(h2.max())],
               "note": "Procedural crevasses and seracs; plausible, not surveyed."},
              open(os.path.join(GEN, PEAK + "_icefall.json"), "w"), indent=1)
    # Sink the Landscape under the ice interior so the two surfaces never fight.
    sunk = base.copy()
    r0, r1 = int(np.floor(ys[0])), int(np.ceil(ys[-1])) + 1
    c0, c1 = int(np.floor(xs[0])), int(np.ceil(xs[-1])) + 1
    br, bc = np.meshgrid(np.arange(r0, r1), np.arange(c0, c1), indexing="ij")
    m_base = ndi.map_coordinates(mask, [(br - ys[0]) * cell / STEP, (bc - xs[0]) * cell / STEP], order=1, mode="constant", cval=0.0)
    cut_base = ndi.map_coordinates(mask * cut, [(br - ys[0]) * cell / STEP, (bc - xs[0]) * cell / STEP], order=1, mode="constant", cval=0.0)
    sunk[r0:r1, c0:c1] -= smoothstep(0.2, 0.5, m_base) * 14.0 + ndi.maximum_filter(cut_base, 5)
    sunk.astype("<f4").tofile(os.path.join(GEN, PEAK + "_4033_sunk.f32"))

    # Preview: hillshade with the ice mask tinted blue
    py_, px_ = np.gradient(h2, STEP)
    nrm = np.dstack([-px_, -py_, np.ones_like(h2)])
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    L = np.array([-0.6, 0.6, 0.55]); L /= np.linalg.norm(L)
    shade = np.clip(nrm @ L, 0, 1)
    col = (0.2 + 0.8 * shade)[..., None] * (np.array([0.5, 0.45, 0.4]) * (1 - mask[..., None]) + np.array([0.85, 0.93, 1.0]) * mask[..., None])
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(os.path.join(GEN, PEAK + "_icefall_preview.png"))
    print("grid %d x %d, %d triangles, ice cover %.0f%%, z %.0f to %.0f m, obj %.0f MB" % (
        nx, ny, len(faces), mask.mean() * 100, h2.min(), h2.max(), os.path.getsize(obj) / 1e6))


main()
