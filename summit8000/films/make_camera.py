"""Turn a shot plan (key positions) into one camera entry per frame, for Unreal and for overlay.py, and check it against the terrain.

    python make_camera.py shots/k2-first.json --out build/            both shapes
    python make_camera.py shots/k2-first.json --check                 only report
"""
import argparse, json, math, os
import numpy as np
import overlay as o


def smooth(t, v, x):
    """Monotone cubic through the keys (Fritsch-Carlson): no overshoot, still at the first and last key"""
    t, v = np.array(t, float), np.array(v, float); h = np.diff(t); d = np.diff(v) / h; m = np.zeros(len(t))
    for i in range(1, len(t) - 1):
        if d[i - 1] * d[i] > 0: w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    i = np.clip(np.searchsorted(t, x, "right") - 1, 0, len(h) - 1); s = np.clip((x - t[i]) / h[i], 0, 1); H = h[i]
    return (2*s**3 - 3*s**2 + 1) * v[i] + (s**3 - 2*s**2 + s) * H * m[i] + (-2*s**3 + 3*s**2) * v[i+1] + (s**3 - s**2) * H * m[i+1]


def build(shot, shape):
    """keys: t, bearing (degrees from the summit), km (from the summit), alt (m), look [km east, km north, m], hfov {"16x9", "9x16"}; look_9x16 optional"""
    K = shot["keys"]; t = [k["t"] for k in K]; fps = shot["fps"]; x = np.arange(int(round(shot["seconds"] * fps))) / fps
    ter = o.Terrain(shot["peak"]); cx, cy = ter.local(*shot["summit"]); col = lambda f: smooth(t, [f(k) for k in K], x)
    if "summit_at" in K[0]: return framed(shot, shape, K, t, x, ter, cx, cy, col)
    b, R, z = np.radians(col(lambda k: k["bearing"])), col(lambda k: k["km"]), col(lambda k: k["alt"]) / 1000; look = lambda k: k.get("look_9x16", k["look"]) if shape == "9x16" else k["look"]
    L = np.c_[tuple(col(lambda k, i=i: look(k)[i]) for i in range(3))]; L[:, 2] /= 1000; f = col(lambda k: k["hfov"][shape]); X, Y = cx + R * np.sin(b), cy + R * np.cos(b); L[:, 0] += cx; L[:, 1] += cy
    yaw = np.degrees(np.unwrap(np.arctan2(L[:, 1] - Y, L[:, 0] - X))); pit = np.degrees(np.arctan2(L[:, 2] - z, np.hypot(L[:, 0] - X, L[:, 1] - Y)))
    W, H = (3840, 2160) if shape == "16x9" else (2160, 3840)
    fr = [dict(pos=[round(float(X[i]) * 1e5, 1), round(float(-Y[i]) * 1e5, 1), round(float(z[i]) * 1e5, 1)], yaw=round(float(-yaw[i]), 4), pitch=round(float(pit[i]), 4), roll=0, hfov=round(float(f[i]), 4)) for i in range(len(x))]
    return dict(shot=shot["id"], shape=shape, width=W, height=H, fps=fps, space="unreal", sun=[dict(zip(("azimuth", "height"), map(lambda v: round(float(v), 2), q))) for q in zip(*[smooth([k["t"] for k in shot["sun"]], [k[n] for k in shot["sun"]], x) for n in ("azimuth", "height")])], frames=fr), ter


def turn(shot, x):
    """one arc about the summit, degrees: "arc": {"from", "to", "ease"}. Speed rises and falls over the ease share of the shot, steady in between. It starts at half speed so the turn is felt from the first second, and settles at the end"""
    A = shot["arc"]; u = np.linspace(0, 1, 2001); e = A.get("ease", .3); w = .5 - .5 * np.cos(np.pi * np.clip(np.minimum(u, 1 - u) / e, 0, 1)); v = np.where(u < .5, .5, .12) + np.where(u < .5, .5, .88) * w; c = np.r_[0, np.cumsum((v[1:] + v[:-1]) / 2)]; return A["from"] + (A["to"] - A["from"]) * np.interp(x / shot["seconds"], u, c / c[-1])


def glide(cam, ter, step=6):
    """how fast the ground slides across the picture, as a share of the picture's long side each second: the fastest 2% of the ground in view, at its worst moment"""
    out = []
    for i in np.linspace(0, len(cam["frames"]) - 1 - step, 9).astype(int):
        W, H = 64, int(64 * cam["height"] / cam["width"]); c, d = (o.Camera(cam["frames"][j], cam["space"], W, H) for j in (i, i + step)); X, Y = np.meshgrid(np.arange(W) + .5, np.arange(H) + .5); D = c.fw + ((X - W / 2) / c.f)[..., None] * c.rt - ((Y - H / 2) / c.f)[..., None] * c.up; D = (D / np.linalg.norm(D[..., :2], axis=-1, keepdims=True)).reshape(-1, 3); live = np.ones(len(D), bool); G = np.full(len(D), np.nan)
        for R in np.arange(2, 36, .06):
            q = c.p + D[live] * R; h = q[:, 2] < ter.at(q[:, 0], q[:, 1]); k = np.flatnonzero(live)[h]; G[k] = R; live[k] = False
        k = np.isfinite(G); P = c.p + D[k] * G[k][:, None]; a, b_, _ = c.project(P); e, f, _ = d.project(P); out.append(np.percentile(np.hypot(e - a, f - b_) / max(W, H) * cam["fps"] / step, 98) if k.any() else 0)
    return max(out)


def framed(shot, shape, K, t, x, ter, cx, cy, col):
    """keys say where in the frame the summit sits ("summit_at": {"16x9": [x, y], "9x16": [x, y]}); the aim follows from that"""
    b = np.radians(turn(shot, x) if "arc" in shot else col(lambda k: k["bearing"])); R, z = col(lambda k: k["km"]), col(lambda k: k["alt"]) / 1000; f = col(lambda k: k["hfov"][shape]); ax, ay = (col(lambda k, i=i: k["summit_at"][shape][i]) for i in (0, 1))
    W, H = (3840, 2160) if shape == "16x9" else (2160, 3840); S = np.array([cx, cy, shot["summit_m"] / 1000.]); fr = []
    for i in range(len(x)):
        p = np.array([cx + R[i] * np.sin(b[i]), cy + R[i] * np.cos(b[i]), z[i]]); d = S - p; yaw, pit = np.degrees(np.arctan2(d[1], d[0])), np.degrees(np.arctan2(d[2], np.hypot(d[0], d[1]))); u = [round(p[0] * 1e5, 1), round(-p[1] * 1e5, 1), round(p[2] * 1e5, 1)]
        for _ in range(8):
            c = o.Camera(dict(pos=u, yaw=-yaw, pitch=pit, hfov=f[i]), "unreal", W, H); X, Y, _k = c.project(S); yaw += np.degrees(np.arctan((ax[i] * W - X[0]) / c.f)); pit += np.degrees(np.arctan((ay[i] * H - Y[0]) / c.f))
        fr.append(dict(pos=[float(q) for q in u], yaw=round(float(-yaw), 4), pitch=round(float(pit), 4), roll=0, hfov=round(float(f[i]), 4)))
    sun = [dict(zip(("azimuth", "height"), (round(float(v), 2) for v in q))) for q in zip(*[smooth([k["t"] for k in shot["sun"]], [k[n] for k in shot["sun"]], x) for n in ("azimuth", "height")])]
    return dict(shot=shot["id"], shape=shape, width=W, height=H, fps=shot["fps"], space="unreal", sun=sun, frames=fr), ter


def nearest_rock(c, ter, n=240):
    """km from the camera to the closest ground that is actually visible inside the frame"""
    a0 = np.arctan2(c.fw[1], c.fw[0]); half = np.arctan(np.hypot(c.W, c.H) / 2 / c.f) * 1.3; d = np.arange(.3, 40, .04); best = np.inf
    for A in a0 + np.linspace(-half, half, n):
        x, y = c.p[0] + np.cos(A) * d, c.p[1] + np.sin(A) * d; z = ter.at(x, y); e = np.where(z > -5, np.arctan2(z - c.p[2], d), -9)
        k = (e >= np.maximum.accumulate(e)) & (z > -5); px, py, f = c.project(np.c_[x, y, z][k]); g = d[k][f & (px > 0) & (px < c.W) & (py > 0) & (py < c.H)]
        if len(g): best = min(best, float(np.hypot(g[0], 0)))
    return best


def report(cam, ter, shot):
    n = len(cam["frames"]); fps = cam["fps"]; P = np.array([f["pos"] for f in cam["frames"]]) / 1e5; P[:, 1] *= -1; out = []; bad = []
    v = np.linalg.norm(np.diff(P, axis=0), axis=1) * fps * 1000; cl = (P[:, 2] - ter.at(P[:, 0], P[:, 1])) * 1000; cl = cl[np.abs(cl) < 9000]
    out.append(f"top speed {v.max():.0f} m/s, lowest above ground {cl.min():.0f} m" if len(cl) else f"top speed {v.max():.0f} m/s, camera outside the terrain square")
    g = glide(cam, ter); B = np.degrees(np.unwrap(np.arctan2(P[:, 0] - ter.local(*shot["summit"])[0], P[:, 1] - ter.local(*shot["summit"])[1]))); out.append(f"turns {abs(B[-1] - B[0]):.0f} degrees about the summit; near ground glides at up to {g * 100:.1f}% of the picture a second")
    if g > shot.get("most_glide", .09): bad.append(f"near ground moves {g * 100:.0f}% of the picture a second")
    if len(cl) and cl.min() < 600: bad.append("camera under 600 m above ground")
    pc, _, camps = o.route(shot["route"], ter) if shot.get("route") else ([], 0, []); LINE = np.concatenate([q[0] for q in pc]) if pc else np.zeros((0, 3)); cuts = max(0, len(pc) - 1)     # known gaps in the map are not our fault
    S = np.array([*ter.local(*shot["summit"]), shot["summit_m"] / 1000.])
    near = []
    for i in np.linspace(0, n - 1, 6).astype(int):
        c = o.Camera(cam["frames"][i], "unreal", cam["width"], cam["height"]); x, y, k = c.project(S); az, el, rg = o.horizon(c, ter, 500); sx, sy = o.direction_to_pixel(c, az, el); top = np.abs(sx - x[0]) > .10 * cam["width"]
        inside = (sx > 0) & (sx < cam["width"]); lead = (sy[top & inside].min() - y[0]) / cam["height"] if (top & inside).any() else 1; q = LINE[::8] if len(LINE) else S[None]; lx, ly, lk = c.project(q); vis = c.visible(q, ter) & lk & (lx > 0) & (lx < cam["width"]) & (ly > 0) & (ly < cam["height"])
        near.append(nearest_rock(c, ter)); pieces = sum(int((np.diff(np.r_[0, (c.visible(q_[0][::3], ter)).astype(int)]) == 1).sum()) for q_ in pc) - cuts
        if i / fps >= shot.get("one_piece_from", 1e9) and pieces != 1: bad.append(f"the line shows in {pieces} pieces at {i / fps:.1f} s")
        hz = o.direction_to_pixel(c, np.array([np.arctan2(c.fw[1], c.fw[0])]), np.array([-np.arccos(6371 / (6371 + c.p[2]))]))[1][0]; sky = max(0., min(hz, cam["height"])) / cam["height"]   # above the true horizon
        if sky < shot.get("least_sky", 0): bad.append(f"only {sky * 100:.0f}% sky at {i / fps:.1f} s")
        out.append(f"  {i / fps:5.1f} s  summit at {x[0] / cam['width']:.2f}, {y[0] / cam['height']:.2f}  lead over other summits {lead * 100:+.0f}% of frame height  mapped line in view {vis.mean() * 100:.0f}%  sky {sky * 100:.0f}% of frame  in {pieces} piece(s)  nearest rock {near[-1]:.1f} km")
        if not (0 < x[0] < cam["width"] and 0 < y[0] < cam["height"]): bad.append(f"summit out of frame at {i / fps:.1f} s")
        if i / fps < shot["title_until"] and lead < shot.get("least_lead", .02): bad.append(f"named peak is not clearly highest at {i / fps:.1f} s")
    lim = shot.get("nearest_rock_km", 0)
    if min(near) < lim: bad.append(f"rock {min(near):.1f} km away, the plan allows {lim}")
    return out, bad


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument("shot"); ap.add_argument("--out"); ap.add_argument("--check", action="store_true"); a = ap.parse_args()
    shot = json.load(open(a.shot, encoding="utf-8"))
    if shot.get("on_hold") and not a.check: raise SystemExit(f"{shot['id']}: {shot['on_hold']}")
    for sh in ("16x9", "9x16"):
        cam, ter = build(shot, sh); out, bad = report(cam, ter, shot); print(shot["id"], sh, f"{len(cam['frames'])} frames"); print("\n".join(out)); print("  PROBLEM: " + "; ".join(bad) if bad else "  checks passed")
        if a.out and not a.check:
            os.makedirs(a.out, exist_ok=True); p = os.path.join(a.out, f"{shot['id']}-{sh}-camera.json"); json.dump(cam, open(p, "w")); print("  wrote", p)
