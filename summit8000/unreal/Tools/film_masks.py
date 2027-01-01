"""One cloud mask for every frame of a film plate, for overlay.py --clouds (white = cloud hides the ground).
  film_masks.py <peak> <plate folder> <sky command> [part length]
The mask render is a white ground seen through unlit cloud (S8K_MASK in Scripts/render_mrq.py). It runs in parts; each part sets the sky again
with S8K_CLOUD_T0 = its first second, so the cloud has drifted as far as in the film. The test level is put back after every part. Goes on where it stopped."""
import glob, hashlib, json, os, re, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
U = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace("\\", "/"); os.chdir(U); cv2.setNumThreads(1)
peak, plate, sky = sys.argv[1:4]; PART = int(sys.argv[4]) if len(sys.argv) > 4 else 96; W, H = 1920, 1080
lvl = "".join(w.capitalize() for w in peak.split("-")) + "_Test"; umap = "Content/Maps/%s.umap" % lvl; out = plate + "/clouds"; os.makedirs(out, exist_ok=True)
cam = os.environ["S8K_CAMERA_FILE"]; F = json.load(open(cam))["frames"]; md5 = lambda f: hashlib.md5(open(f, "rb").read()).hexdigest()


def bash(cmd, **env): return subprocess.run(["C:/Program Files/Git/bin/bash.exe", "-c", cmd], env={**os.environ, **{k: str(v) for k, v in env.items()}}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace").stdout


def exr(f):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", f, "-f", "rawvideo", "-pix_fmt", "gbrapf32le", "-"]); return np.frombuffer(raw, "<f4", count=W * H).reshape(H, W).astype(np.float64)


def mask(k, a, z, top, lo, hi):
    """as Tools/cloud_mask.py: brightness = light let through; lines of sight that miss the layer come out black and are put right"""
    m = np.clip(1.0 - a / top, 0, 1); q = F[k]; t = np.tan(np.radians(q["hfov"] / 2)); hc, R, p = q["pos"][2] / 100.0, 6360000.0, np.radians(q["pitch"])
    u = (np.arange(W) + .5) / W * 2 - 1; g = (1 - (np.arange(H) + .5) / H * 2) * H / W; X, G = np.meshgrid(u * t, g * t); L = np.sqrt(1 + X * X + G * G)
    sn = (np.sin(p) + G * np.cos(p)) / L; far = np.where(z == 65535, 450.0e3, 100.0 * 3000.0 ** (z / 65534.0)) * L
    def inside(tm): b = (R + hc) * sn; q2 = b * b - (R + hc) ** 2 + (R + tm) ** 2; r = np.sqrt(np.maximum(q2, 0)); return np.where(q2 > 0, np.clip(-b + r, 0, far) - np.clip(-b - r, 0, far), 0)
    miss = (inside(hi) - inside(lo) < 1050.0) & (a < 0.02 * top); band = cv2.dilate(miss.astype(np.uint8), np.ones((7, 7))) > 0
    m = np.where(miss, 0, np.where(band, cv2.erode(m, np.ones((9, 9))), m)); cv2.imwrite("%s/cloud.%04d.png" % (out, k), np.rint(m * 255).astype(np.uint8)); return m.mean()


while True:
    lo = next((i for i in range(len(F)) if not os.path.exists("%s/cloud.%04d.png" % (out, i))), len(F)); hi = min(len(F), lo + PART)
    if lo >= len(F): break
    t0 = time.time(); s = bash(sky, S8K_CLOUD_T0=lo / 24.0); txt = open("Saved/S8K/apply_sky.txt").read(); g = re.findall(r"cloud look .* base ([0-9.]+) km, depth ([0-9.]+) km", txt)[-1]; base, top_m = float(g[0]) * 1000, (float(g[0]) + float(g[1])) * 1000
    keep = "Generated/%s.umap.keep" % lvl; shutil.copy2(umap, keep); was = md5(umap); name = "mask_%s_%04d_%d" % (peak, lo, int(time.time()) % 100000); d = "Renders/films/" + name
    try:
        r = bash("bash Tools/wait_for_app.sh; bash Generated/film_plain.sh %s %s" % (peak, name), S8K_MAP=lvl, S8K_MASK=1, S8K_RES="%dx%d" % (W, H), S8K_SAMPLES=8, S8K_FLY_QUALITY="spatial", S8K_DEPTH=1, S8K_MIN_FREE_GB=60, S8K_FLY_RANGE="%d-%d" % (lo, hi),
                 S8K_CVARS="r.VolumetricRenderTarget=0,r.BloomQuality=0,r.Tonemapper.Quality=0,r.LocalExposure=0,r.AmbientOcclusionLevels=0,r.VolumetricCloud.DistanceToSampleMaxCount=8")
    finally:
        shutil.copy2(keep, umap); assert md5(umap) == was, "TEST LEVEL NOT PUT BACK, copy in " + keep; os.remove(keep)
    fs = sorted(x for x in glob.glob(d + "/*.exr") if "epth" not in x and "FinalImage" not in x)
    if len(fs) != hi - lo: print("STOPPED at %d: %d masks of %d; %s" % (lo, len(fs), hi - lo, r.strip()[-300:])); sys.exit(1)
    num = lambda f: int(re.search(r"(\d{4})\.exr$", f)[1])
    with ThreadPoolExecutor(8) as e:
        A = list(e.map(exr, fs)); top = float(np.median([np.percentile(a, 99) for a in A]))
        v = list(e.map(lambda q: mask(num(q[0]), q[1], cv2.imread("%s/depth/depth.%04d.png" % (d, num(q[0])), -1), top, base, top_m), zip(fs, A)))
    for f in glob.glob(d + "/*.exr"): os.remove(f)                # this tool's own temporary files
    print("masks %d-%d: cloud over %.0f%% to %.0f%% of the picture, %.0f s" % (lo, hi, 100 * min(v), 100 * max(v), time.time() - t0), flush=True)
print("MASKS DONE", len(glob.glob(out + "/cloud.*.png")))
