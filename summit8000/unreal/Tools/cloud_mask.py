"""Finish a cloud mask: Renders/films/mask_<view> (made by Tools/cloud_mask.sh) -> sky matte and cloud mask as grey PNGs.
The render is a white glowing ground and backdrop seen through unlit cloud, so brightness = light let through; mask = 1 - brightness."""
import glob, json, os, subprocess, sys
import cv2, numpy as np
v = sys.argv[1]; d = "Renders/films/mask_" + v; out = "Renders/best/masks"; os.makedirs(out, exist_ok=True)
f = [x for x in glob.glob(d + "/*.exr") if "epth" not in x]; assert f, "no mask picture in " + d
f = [x for x in f if "FinalImage" not in x][0]      # "FinalImage" is a by-product of the depth pass
w, h = map(int, subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", f]).decode().strip().split(",")[:2])
n = len(subprocess.check_output(["ffmpeg", "-v", "error", "-i", f, "-f", "rawvideo", "-pix_fmt", "gbrapf32le", "-"])) // (w * h * 4)
a = np.frombuffer(subprocess.check_output(["ffmpeg", "-v", "error", "-i", f, "-f", "rawvideo", "-pix_fmt", "gbrapf32le", "-"]), "<f4").reshape(n, h, w)[0].astype(np.float64)
top = np.percentile(a, 99); print("brightness: 1%% %.4g, 50%% %.4g, 99%% %.4g, most %.4g" % (*np.percentile(a, (1, 50, 99)), a.max()))
m = np.clip(1.0 - a / top, 0, 1); z = cv2.imread(glob.glob(d + "/depth/depth.*.png")[0], -1)
# The engine leaves pixels black whose line of sight misses the cloud layer, or only just enters it; that would read as cloud. Work out which they are.
lay = json.load(open(d + "/layer.json")); lo, hi = lay["baseKm"] * 1000.0, (lay["baseKm"] + lay["depthKm"]) * 1000.0
q = json.load(open(glob.glob(d + "/*_camera.json")[0]))["frames"][0]; t = np.tan(np.radians(q["hfov"] / 2)); hc, R, p = q["pos"][2] / 100.0, 6360000.0, np.radians(q["pitch"])
u = (np.arange(w) + .5) / w * 2 - 1; g = (1 - (np.arange(h) + .5) / h * 2) * h / w; U, G = np.meshgrid(u * t, g * t); L = np.sqrt(1 + U * U + G * G)
sn = (np.sin(p) + G * np.cos(p)) / L; far = np.where(z == 65535, 450.0e3, 100.0 * 3000.0 ** (z / 65534.0)) * L
def inside(top_m):                      # metres of each line of sight, up to the ground, that lie below this height
    b = (R + hc) * sn; q2 = b * b - (R + hc) ** 2 + (R + top_m) ** 2; r = np.sqrt(np.maximum(q2, 0)); return np.where(q2 > 0, np.clip(-b + r, 0, far) - np.clip(-b - r, 0, far), 0)
miss = (inside(hi) - inside(lo) < 1050.0) & (a < 0.02 * top)      # measured on three pictures: under about 1,000 m of layer the engine draws nothing and leaves black
band = cv2.dilate(miss.astype(np.uint8), np.ones((7, 7))) > 0; m = np.where(miss, 0, np.where(band, cv2.erode(m, np.ones((9, 9))), m))      # and the row or two where both meet
cv2.imwrite("%s/%s-cloud.png" % (out, v), np.rint(m * 255).astype(np.uint8))
print("camera %.0f m, cloud layer %.0f to %.0f m, %.0f%% of the picture looks past it" % (hc, lo, hi, 100 * miss.mean()))
cv2.imwrite("%s/%s-sky.png" % (out, v), ((z == 65535) * 255).astype(np.uint8))
print("%s: cloud covers %.0f%% of the picture, sky %.0f%%; clear places read %.3f to %.3f" % (v, 100 * (m > .5).mean(), 100 * (z == 65535).mean(), *np.percentile(m[m < .2], (5, 95))))
