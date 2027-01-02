"""Render a film in the new look in parts that can be started again: film_parts.py <spec.json> [until frame]     Output: Renders/films/<name>/
spec: peak, level, name, camera, day, hour, haze, exposure, layers, animateSun, t0 (seconds of cloud drift before frame 0), quality (mblur; spatial for single test frames), width, height, samples, bounces, part, cvars (",name=number").
Goes on from the first missing frame. Every part begins one frame early: that frame must match the one already there, or the cloud would jump at the join (S8K_CLOUD_T0
carries the drift over). Stops for Generated/STOP_FILM, under 64 GB of free disk, and after two failures at one place. Test levels only."""
import glob, json, os, shutil, subprocess, sys, time
import cv2, numpy as np
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); S = json.load(open(sys.argv[1])); F = json.load(open(S["camera"]))["frames"]; END = min(int(sys.argv[2]), len(F)) if len(sys.argv) > 2 else len(F)
LVL = S["level"]; assert LVL.endswith("_Test"); STEM = LVL[:-5] + "_fly"; PART = S.get("part", 96); OUT = "Renders/films/" + S["name"]; os.makedirs(OUT + "/depth", exist_ok=True)
have = lambda: {int(f[-8:-4]) for f in glob.glob("%s/%s.*.png" % (OUT, STEM))}
vs = lambda: set(glob.glob("Renders/v[0-9]*"))
def say(*a):
    s = time.strftime("%H:%M ") + " ".join(map(str, a)); print(s, flush=True); open(OUT + "/log.txt", "a").write(s + "\n")
def bash(cmd, **env): return subprocess.run(["C:/Program Files/Git/bin/bash.exe", "-c", cmd], env={**os.environ, **{k: str(v) for k, v in env.items()}}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace").stdout
SKY = dict(S8K_MAP=LVL, S8K_CLOUD_NAME="S8K_M_CloudTest", S8K_CLOUD_FINE=1, S8K_CLOUD_LOOK="Clear", S8K_HAZE=S.get("haze", 0.42), S8K_DAY=S["day"], S8K_TIME=S["hour"], S8K_EXPOSURE=S.get("exposure", 0.6), S8K_CLOUD_LAYERS=json.dumps(S["layers"]))


def take(src, whole, since=0):
    """move frames in; of a broken part the newest frame may be half written and stays behind"""
    fs = sorted(f for f in glob.glob("%s/%s.*.png" % (src, STEM)) if os.path.getmtime(f) >= since)
    for f in fs if whole else fs[:-1]:
        k = f[-8:-4]; to = "%s/%s.%s.png" % (OUT, STEM, k)
        if os.path.exists(to):
            a, b = (cv2.imread(x).astype(float) for x in (f, to)); say("join at %s: differs by %.3f of 255 smoothed, %.3f raw" % (k, np.abs(cv2.GaussianBlur(a - b, (0, 0), 4)).mean(), np.abs(a - b).mean())); os.makedirs(OUT + "/joins", exist_ok=True); shutil.copy(f, "%s/joins/join.%s.png" % (OUT, k))
        else: shutil.move(f, to)
    for f in (f for f in glob.glob(src + "/depth/*.png") if os.path.getmtime(f) >= since):
        if not os.path.exists(OUT + "/depth/" + os.path.basename(f)): shutil.move(f, OUT + "/depth/")
    for f in ("manifest.json", "depth/depth.json"):
        if os.path.exists(src + "/" + f) and not os.path.exists(OUT + "/" + f): shutil.copy(src + "/" + f, OUT + "/" + f)


def shoot(part, a, b, only=False):
    return bash("bash Tools/wait_for_app.sh; bash Generated/film_plain.sh %s %s" % (S["peak"], part), **{**SKY, **dict(S8K_ANIMATE_SUN=1 if S.get("animateSun") else 0, S8K_CAMERA_FILE=os.path.abspath(S["camera"]).replace("\\", "/"), S8K_RES="%dx%d" % (S.get("width", 3840), S.get("height", 2160)),
                 S8K_SAMPLES=S.get("samples", 48), S8K_FLY_QUALITY=S.get("quality", "mblur"), S8K_DEPTH=1, S8K_DEPTH_ONLY=int(only), S8K_MIN_FREE_GB=60, S8K_FLY_RANGE="%d-%d" % (a, b), S8K_CVARS="r.PathTracing.CloudMultipleScatterMode=2,r.PathTracing.MaxBounces=%d" % S.get("bounces", 16) + S.get("cvars", ""))})


if __name__ == "__main__":
    shutil.copy(S["camera"], "%s/%s_camera.json" % (OUT, STEM)); fails = 0
    while True:
        h = have(); lo = next((i for i in range(END) if i not in h), END)
        if lo >= END: break
        if os.path.exists("Generated/STOP_FILM"): say("stopped by request at frame", lo); sys.exit(3)
        if min(shutil.disk_usage(d).free for d in ("C:/", os.getcwd())) < 64e9: say("disk low, stopped at frame", lo); sys.exit(4)
        a = max(0, lo - 1); b = min(END, (lo // PART + 1) * PART); part = "%s_part_%04d_%d" % (S["name"], a, int(time.time()) % 100000); t0 = time.time()
        say("sky:", bash("bash Tools/wait_for_app.sh; bash Tools/sky_only.sh " + S["peak"], S8K_CLOUD_T0=S.get("t0", 0) + a / 24.0, **SKY).strip()[-160:].replace("\n", " "))
        r = shoot(part, a, b)
        say("frames %d-%d: %s" % (a, b, r.strip()[-300:].replace("\n", " "))); ok = bool(glob.glob("Renders/films/%s/%s.*.png" % (part, STEM)))      # a failed part leaves an empty folder
        src = ["Renders/films/" + part] if ok else sorted(v for v in vs() if any(os.path.getmtime(f) >= t0 for f in glob.glob("%s/%s.*.png" % (v, STEM))))      # by time: a broken part may use an old folder again
        d = np.diff(sorted(os.path.getmtime(f) for s in src for f in glob.glob("%s/%s.*.png" % (s, STEM))))
        if len(d): say("seconds a frame: median %.1f, slowest %.1f" % (np.median(d), d.max()))
        for s in src: take(s, ok, 0 if ok else t0)
        fails = 0 if len(have()) > len(h) + 8 or END - lo < 9 and ok else fails + 1
        if fails >= 2: say("failed twice at frame", lo); sys.exit(5)
    for k in range(20):                          # frames saved from a broken part came without their depth: make only that
        no = [i for i in range(END) if not os.path.exists("%s/depth/depth.%04d.png" % (OUT, i))]
        if not no: break
        a, b = no[0], next((i for i in range(no[0], END) if i not in no), END); part = "%s_depth_%04d_%d" % (S["name"], a, int(time.time()) % 100000)
        say("depth only %d-%d: %s" % (a, b, shoot(part, a, b, True).strip()[-200:].replace("\n", " "))); take("Renders/films/" + part, True)
    say("FILM FRAMES DONE", len(have())); no = [i for i in range(END) if not os.path.exists("%s/depth/depth.%04d.png" % (OUT, i))]
    if no: say("DEPTH MISSING for", len(no), "frames, first", no[0])
