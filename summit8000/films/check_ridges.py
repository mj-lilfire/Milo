"""Has an AI finish moved the mountain? Compares finished frames with the clean Unreal originals along the skyline and the main ridges.

    python check_ridges.py --camera cam.json --peak k2 --original "clean/*.png" --finished finished.mp4 --report report.json

The ridge positions come from the camera and the terrain. At each one, the same small patch is found again in the finished
frame, and the distance it moved is measured. Colour, brightness, grain and added snow or cloud do not count as movement.
Verdicts: PASS, FAIL (moved), or CANNOT JUDGE (too much hidden or repainted to measure, which is not a pass).
"""
import argparse, glob, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
import overlay as o


def edges(im):
    """Edge strength with local brightness and contrast removed, so a new grade does not matter"""
    g = np.asarray(im.convert("L"), np.float32) / 255
    def blur(a, r):
        for ax in (0, 1):
            c = np.cumsum(np.pad(a, [(r + 1, r) if k == ax else (0, 0) for k in (0, 1)], "edge"), axis=ax)
            a = (np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)
        return a
    g = blur(g, 1); gy, gx = np.gradient(g); return gx, gy, blur(gx * gx + gy * gy, 2)


def points(c, ter, W, H, step):
    az, el, rg = o.horizon(c, ter, 1600); k = W / c.W; out = []
    for kind, A, E in (("skyline", az, el), ("ridge", rg[:, 0], rg[:, 1])):
        x, y = o.direction_to_pixel(c, A, E); x, y = x * k, y * k; last = []
        for a, b in sorted(zip(x, y)):
            if not (40 < a < W - 40 and 40 < b < H - 40): continue
            last = [q for q in last if a - q[0] < step]
            if any((a - q[0]) ** 2 + (b - q[1]) ** 2 < step * step for q in last): continue
            last.append((a, b)); out.append((kind, a, b))
    return out


def compare(A, B, c, ter, search, work=1280):
    W = work; H = int(round(A.height * W / A.width)); A = A.convert("RGB").resize((W, H), Image.LANCZOS); B = o.fit(B.convert("RGB"), *A.size, "finished frame")
    ga, gb = edges(A), edges(B); r = 15; s = int(np.ceil(search * W / 1920)); res = []; asked = 0
    for kind, x, y in points(c, ter, W, H, 22):
        x, y = int(x), int(y)
        if not (r + s < x < W - r - s - 1 and r + s < y < H - r - s - 1): continue
        p = [q[y - r:y + r + 1, x - r:x + r + 1] for q in ga[:2]]; e = p[0] ** 2 + p[1] ** 2
        if ga[2][y - 5:y + 6, x - 5:x + 6].max() < 1.5e-5: continue            # nothing visible here in the original either (cloud, haze)
        asked += 1; w = 1 / np.sqrt(e + np.percentile(e, 60) + 1e-8); T = [q * w for q in p]; nT = np.sqrt(sum((q * q).sum() for q in T)); best = np.full((2 * s + 1, 2 * s + 1), -1.0)
        for dy in range(-s, s + 1):
            for dx in range(-s, s + 1):
                q = [z[y + dy - r:y + dy + r + 1, x + dx - r:x + dx + r + 1] for z in gb[:2]]; m = q[0] ** 2 + q[1] ** 2; v = 1 / np.sqrt(m + np.percentile(m, 60) + 1e-8) if False else 1 / np.sqrt(m + m.mean() + 1e-8)
                best[dy + s, dx + s] = sum((a * b * v).sum() for a, b in zip(T, q)) / (nT * np.sqrt((m * v * v).sum()) + 1e-9)
        j, i = np.unravel_index(best.argmax(), best.shape); sc = best[j, i]
        if sc < .45: continue
        ok = best > sc - .02; dj, di = np.nonzero(ok); d = np.hypot(dj - s, di - s).min() if ok[s, s] else np.hypot(j - s, i - s)   # along a straight edge many answers fit: take the smallest
        res.append((kind, x, y, float(d) * 1920 / W, float(sc), (i - s) * 1920 / W, (j - s) * 1920 / W))
    return res, asked, A, B


def verdict(res, asked, limit):
    out = {}
    for kind in ("skyline", "ridge"):
        d = np.array([q[3] for q in res if q[0] == kind]); out[kind] = dict(measured=len(d), typical=round(float(np.median(d)), 1) if len(d) else None, worst_tenth=round(float(np.percentile(d, 90)), 1) if len(d) else None, moved=round(float((d > limit).mean()), 3) if len(d) else None)
    n = len(res); frac = n / max(1, asked); d = np.array([q[3] for q in res]); moved = float((d > limit).mean()) if n else 0
    if n >= 12 and moved > .08: v = "FAIL"
    elif n < 25 or frac < .5: v = "CANNOT JUDGE"
    else: v = "PASS"
    return dict(verdict=v, points_asked=asked, points_measured=n, share_moved=round(moved, 3), **out)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--camera", required=True); ap.add_argument("--peak", required=True); ap.add_argument("--original", required=True); ap.add_argument("--finished", required=True)
    ap.add_argument("--finished-fps", type=float); ap.add_argument("--finished-start", type=float, default=0); ap.add_argument("--every", type=float, default=1.0, help="seconds between checks")
    ap.add_argument("--limit", type=float, default=3.0, help="allowed movement in pixels of a 1920-wide frame"); ap.add_argument("--search", type=float, default=18); ap.add_argument("--report", default="ridges.json"); ap.add_argument("--pictures", help="folder for marked-up frames")
    z = ap.parse_args(); cam = json.load(open(z.camera)); ter = o.Terrain(z.peak); tmp = os.path.splitext(z.report)[0] + "_frames"
    A = o.load_plates(z.original, tmp + "_a"); B = o.load_plates(z.finished, tmp + "_b"); fps = z.finished_fps or cam["fps"]; rows = []
    for j in range(0, len(B), max(1, int(round(z.every * fps)))):
        i = int(round((z.finished_start + j / fps) * cam["fps"]))
        if i >= min(len(A), len(cam["frames"])): break
        c = o.Camera(cam["frames"][i], cam.get("space", "local"), cam["width"], cam["height"]); res, asked, a, b = compare(Image.open(A[i]), Image.open(B[j]), c, ter, z.search); v = verdict(res, asked, z.limit); rows.append(dict(seconds=round(i / cam["fps"], 2), **v)); print(f"{i / cam['fps']:6.2f} s  {v['verdict']:13s} measured {v['points_measured']}/{asked}  moved {v['share_moved'] * 100:.0f}%  skyline typical {v['skyline']['typical']} px")
        if z.pictures:
            os.makedirs(z.pictures, exist_ok=True); d = ImageDraw.Draw(b)
            for q in res: col = (255, 60, 60) if q[3] > z.limit else (60, 230, 120); d.ellipse([q[1] - 3, q[2] - 3, q[1] + 3, q[2] + 3], fill=col); d.line([q[1], q[2], q[1] + q[5] * b.width / 1920, q[2] + q[6] * b.width / 1920], fill=col, width=2)
            b.save(os.path.join(z.pictures, f"{i:05d}.png"))
    vs = [q["verdict"] for q in rows]; total = "FAIL" if "FAIL" in vs else "CANNOT JUDGE" if not vs or "CANNOT JUDGE" in vs else "PASS"
    json.dump(dict(verdict=total, limit_px_at_1920=z.limit, frames=rows), open(z.report, "w"), indent=1); print("CLIP:", total); sys.exit(0 if total == "PASS" else 1)
