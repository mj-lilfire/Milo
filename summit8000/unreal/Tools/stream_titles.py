"""Draw the titles in one pass and feed each frame straight to the encoders, so no titled frames pile up on the disk.
stream_titles.py <camera.json> <plan.json> <finished frames pattern> <mattes pattern> <clouds pattern> <output name>   Output: Renders/movies/<name>_titled.mp4 and <name>_titled_phone.mp4
Sets --repaired-ground. Keeps the frames listed in S8K_KEEP_FRAMES (a,b,c) as Renders/realism/<name>_<frame>.png for looking at. Never writes over a film."""
import glob, json, os, shutil, subprocess, sys, time
import cv2
U = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace("\\", "/"); os.chdir(U); cam, plan, plates, mattes, clouds, name = [os.path.abspath(a).replace("\\", "/") for a in sys.argv[1:6]] + [sys.argv[6]]
N = len(json.load(open(cam))["frames"]); D = N / 24; keep = {int(k) for k in os.environ.get("S8K_KEEP_FRAMES", "").split(",") if k}; out = U + "/Renders/titled_" + name; outs = ["Renders/movies/%s_titled%s.mp4" % (name, x) for x in ("", "_phone")]
for f in outs: assert not os.path.exists(f), f + " exists; give the film a new name"
for g in (plates, mattes): assert len(glob.glob(g)) == N, "%s: %d files for %d frames" % (g, len(glob.glob(g)), N)
assert glob.glob(clouds), "no cloud masks"; shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
log = open("Generated/%s_titles.log" % name, "w"); o = subprocess.Popen([sys.executable, "overlay.py", "--camera", cam, "--plan", plan, "--plates", plates, "--mattes", mattes, "--clouds", clouds, "--repaired-ground", "--out", out], cwd=U + "/../films", stdout=log, stderr=log)
vf = "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p"; W = H = None; P = []
def enc():
    a = ["ffmpeg", "-n", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", "%dx%d" % (W, H), "-framerate", "24", "-i", "-", "-i", "Generated/music/summit8000_theme.wav"]; af = ["-c:a", "aac", "-b:a", "192k", "-af", "afade=t=in:d=2,afade=t=out:st=%g:d=3" % (D - 3), "-t", "%g" % D, "-movflags", "+faststart"]; t = ["-color_range", "tv"]
    return [subprocess.Popen(a + ["-vf", v, "-c:v", "libx264", *q, *t, *af, f], stdin=subprocess.PIPE) for f, v, q in ((outs[0], vf, ["-crf", "17", "-preset", "medium"]), (outs[1], "scale=1920:1080:flags=lanczos," + vf, ["-b:v", "5500k", "-maxrate", "9000k", "-bufsize", "12000k", "-preset", "slow"]))]
for k in range(N):
    f, nx = out + "/%05d.png" % k, out + "/%05d.png" % (k + 1)
    while not os.path.exists(nx) and o.poll() is None: time.sleep(.1)                        # a frame is whole once the next one has begun, or the drawing has ended
    im = cv2.imread(f) if os.path.exists(f) else None
    if im is None: o.kill(); [p.kill() for p in P]; sys.exit("STOPPED: titled frame %d is missing; see %s" % (k, log.name))
    if not P: H, W = im.shape[:2]; P = enc()
    for p in P: p.stdin.write(im.tobytes())
    if k in keep: shutil.copy(f, "Renders/realism/%s_%04d.png" % (name, k))
    os.remove(f)
for p in P: p.stdin.close()
bad = [p.wait() for p in P] + [o.wait()]; shutil.rmtree(out, ignore_errors=True); assert not any(bad), "exit codes %s" % bad
print("TITLED DONE", N, *["%s %.0f MB" % (f, os.path.getsize(f) / 1e6) for f in outs])
