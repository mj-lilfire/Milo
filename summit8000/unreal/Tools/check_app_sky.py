"""Fails if a film job's sky could reach the app.

Film jobs save their cloud and haze in the same levels the app opens. The app must start every mountain from its own
material (S8K_M_CloudApp) and fixed values instead. This checks a log of the running app and the material file.
Usage: check_app_sky.py <Unreal log> [levels expected]"""
import re, subprocess, sys
bad, log = [], open(sys.argv[1], encoding="utf-8", errors="replace").read()
rows = re.findall(r"App sky: material (\S+), amount ([\d.]+), base ([\d.]+) km, depth ([\d.]+) km, haze ([\d.]+)", log)
want = int(sys.argv[2]) if len(sys.argv) > 2 else 1
if len(rows) < want: bad.append("%d levels started from the app's own sky, expected %d" % (len(rows), want))
allowed = {("0.690", "1.60"), ("0.320", "1.20"), ("0.900", "1.60")}      # Himalaya; Karakoram; Everest
for m, a, b, d, h in rows:
    if m != "S8K_M_CloudApp": bad.append("cloud material is " + m)
    if (a, d) not in allowed or h != "0.30": bad.append("opening cloud is not one of the app's own: amount %s, depth %s, haze %s" % (a, d, h))
f = "Content/Materials/S8K_M_CloudApp.uasset"
if subprocess.run(["git", "ls-files", "--error-unmatch", f], capture_output=True).returncode: print("note: the app's cloud file is not saved in git yet")
elif subprocess.run(["git", "diff", "--quiet", "HEAD", "--", f]).returncode: bad.append("the app's cloud file has changed since it was saved in git")
print("app sky: %d levels checked, %s" % (len(rows), "FAIL: " + "; ".join(sorted(set(bad))) if bad else "pass"))
sys.exit(bool(bad))
