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
STEP = float(os.environ.get("S8K_ICE_STEP", "1.5"))  # metres per vertex; features below about 4 x STEP turn into spikes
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
    gy, gx = np.gradient(hs, STEP)                      # rows run south, columns east
    grad = np.hypot(gx, gy)
    slope_s = np.degrees(np.arctan(grad))
    gy2, gx2 = np.gradient(ndi.gaussian_filter(h, px(20)), STEP)
    slope_l = np.degrees(np.arctan(np.hypot(gx2, gy2)))

    # Where the glacier is: the mapped outline (OpenStreetMap), inside the footprint, off the steep walls.
    from PIL import Image as _I
    _I.MAX_IMAGE_PIXELS = None
    gl = np.asarray(_I.open(os.path.join(GEN, PEAK + "_glacier.png")).convert("L"), np.float32) / 255.0
    gs = gl.shape[0] / float(n)
    mask = ndi.map_coordinates(gl, [rr * gs, cc * gs], order=1, mode="nearest")
    mask *= smoothstep(38.0, 26.0, slope_l) * smoothstep(29.0, 22.0, slope_s) * smoothstep(5300.0, 5360.0, hs) * smoothstep(6500.0, 6380.0, hs)   # valley glacier only, not ice on the walls
    edge = np.minimum.reduce([np.arange(ny)[:, None] + 0 * rr, (ny - 1 - np.arange(ny))[:, None] + 0 * rr,
                              np.arange(nx)[None, :] + 0 * rr, (nx - 1 - np.arange(nx))[None, :] + 0 * rr]) * STEP
    mask *= smoothstep(40.0, 140.0, edge)
    mask = ndi.gaussian_filter(mask, px(12)).astype(np.float32)
    margin = smoothstep(0.15, 0.9, mask)                # 0 at the glacier edge, 1 in the middle

    # Flow runs down the smoothed surface. Ice stretches and cracks where the bed steepens downstream.
    fx, fy = -gx / (grad + 1e-6), -gy / (grad + 1e-6)   # unit downhill direction (east, south)
    sgy, sgx = np.gradient(ndi.gaussian_filter(grad, px(60)), STEP)
    stretch = np.clip((sgx * fx + sgy * fy) * 900.0, -1.0, 1.0)       # > 0: steepening downstream (extension)
    chaos = smoothstep(8.0, 18.0, slope_s)              # 0 on the flat Cwm, 1 in the icefall
    crack = np.clip(np.maximum(chaos, smoothstep(0.05, 0.5, stretch) * 0.8), 0.0, 1.0) * margin

    # Family A, transverse: across the flow, bowed downstream in mid-glacier (the surface elevation is the
    # along-flow coordinate), broken into lens-shaped segments instead of running wall to wall.
    warp = noise(h.shape, px(70)); warp2 = noise(h.shape, px(18))
    spacing = 30.0 - 22.0 * chaos                        # metres of elevation between crevasses
    tA = (hs + 16.0 * warp + (3.0 + 5.0 * chaos) * warp2 + 2.0 * chaos * noise(h.shape, px(7))) / spacing
    fa = np.abs(tA - np.floor(tA) - 0.5)
    seg = noise(h.shape, px(55)) * 0.5 + 0.5
    seg = 0.65 * seg + 0.35 * (noise(h.shape, px(22)) * 0.5 + 0.5)          # short breaks along each crevasse
    present = smoothstep(0.74 - 0.38 * crack, 0.84 - 0.38 * crack, seg)      # few on the Cwm, about two thirds in the icefall
    wA = (2.5 + 7.0 * (noise(h.shape, px(45)) * 0.5 + 0.5)) * (0.4 + 0.6 * present)
    halfA = np.maximum(0.5 * wA * grad / spacing, 1e-4)
    cA = (1.0 - smoothstep(0.55, 1.0, fa / halfA)) * present * margin
    dA = cA * (10.0 + 26.0 * (noise(h.shape, px(110)) * 0.5 + 0.5))

    # Family B, along the flow, only where the ice is breaking up: with A it cuts the surface into blocks.
    fxs, fys = ndi.gaussian_filter(fx, px(250)), ndi.gaussian_filter(fy, px(250))
    nrm_f = np.hypot(fxs, fys) + 1e-6
    yy, xx = np.meshgrid(np.arange(ny) * STEP, np.arange(nx) * STEP, indexing="ij")
    cross = (xx * (-fys / nrm_f) + yy * (fxs / nrm_f))  # metres across the flow (approximate where the flow bends)
    spB = 34.0 - 14.0 * chaos
    tB = (cross + 22.0 * noise(h.shape, px(50)) + 5.0 * warp2) / spB
    fb = np.abs(tB - np.floor(tB) - 0.5)
    wB = 2.0 + 4.0 * (noise(h.shape, px(35)) * 0.5 + 0.5)
    cB = (1.0 - smoothstep(0.55, 1.0, fb / np.maximum(0.5 * wB / spB, 1e-4))) * smoothstep(0.45, 0.8, chaos) * smoothstep(0.35, 0.6, noise(h.shape, px(80)) * 0.5 + 0.5)
    dB = cB * (8.0 + 16.0 * (noise(h.shape, px(90)) * 0.5 + 0.5))

    # Blocks between the two families settle, tilt and stand as seracs in the steepest ground.
    ia, ib = np.floor(tA + 0.5).astype(np.int64), np.floor(tB + 0.5).astype(np.int64)
    key = (ia * 73856093) ^ (ib * 19349663)
    r1 = ((key * 2654435761) & 0xFFFF) / 65535.0
    r2 = (((key + 977) * 40503) & 0xFFFF) / 65535.0
    r3 = (((key + 4409) * 69069) & 0xFFFF) / 65535.0
    blocky = smoothstep(0.55, 0.9, chaos) * margin
    lift = (r1 - 0.45) * 7.0 + smoothstep(0.86, 0.97, r2) * 9.0          # a few towers stand 6 to 12 m proud
    lean = ((r2 - 0.5) * (tA - ia) * spacing / np.maximum(grad, 0.08) + (r3 - 0.5) * (tB - ib) * spB) * 0.22
    # Light surface relief everywhere on the ice: sastrugi-scale, so the 8 m data's own form still reads.
    rough = noise(h.shape, px(9)) * 0.5 + noise(h.shape, px(3)) * 0.2

    cut = np.maximum(dA, dB)
    disp = ndi.gaussian_filter(mask * (blocky * (lift + lean) - cut), 0.9)   # no single-vertex spikes
    h2 = h + disp + mask * rough * (0.4 + 0.8 * chaos)
    depth = np.clip((h + mask * blocky * (lift + lean) - h2) / 40.0, 0.0, 1.0)
    # The mesh rim dips 1.5 m under the Landscape; the interior sits 0.6 m proud of it,
    # and the Landscape itself is sunk under the interior (see the *_sunk.f32 output).
    h2 += 0.6 - 2.1 * (1.0 - smoothstep(0.02, 0.10, mask))

    # OBJ written right-handed (x east, y NORTH, z up), absolute centimetres, counter-clockwise faces:
    # the Unreal importer negates Y itself, so the actor sits at the origin with no mirroring.
    xe = (X0 * 1000.0 + xx) * 100.0
    yn = (Y_NORTH * 1000.0 - yy) * 100.0
    verts = np.stack([xe.ravel(), yn.ravel(), h2.ravel() * 100.0], 1)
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
        f.write("# Summit 8000 illustrative icefall mesh: real 8 m surface with generated crevasses and seracs\n")
        np.savetxt(f, verts, fmt="v %.1f %.1f %.1f")
        np.savetxt(f, uv, fmt="vt %.4f %.4f")
        np.savetxt(f, np.repeat(faces, 2, axis=1), fmt="f %d/%d %d/%d %d/%d")
    json.dump({"version": 2, "absolute": True,
               "footprintKm": {"x0": X0, "x1": X1, "yNorth": Y_NORTH, "ySouth": Y_SOUTH},
               "stepM": STEP, "nx": nx, "ny": ny,
               "zRangeM": [float(h2.min()), float(h2.max())],
               "iceAreaKm2": round(float((mask > 0.5).sum()) * STEP * STEP / 1e6, 2),
               "note": "Illustrative, not surveyed: the glacier outline is OpenStreetMap's and the underlying surface is the 8 m "
                       "terrain, but every crevasse and serac is generated (placed by slope and flow direction). The real "
                       "icefall moves about a metre a day and changes each season."},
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
