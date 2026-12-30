#!/usr/bin/env bash
# A separate copy of the film plans and what they read, from any pushed commit, without touching the working folder (or the app's page in it).
# Usage: Tools/films_copy.sh <commit> <shot> [name]    Copy: Generated/films_copy[_name]/summit8000/films     Stops if the shot's camera is not the present one,
# unless S8K_NEW_CAMERA=1 says a new camera is expected (new stills must follow, never titles on old pictures).
cd "$(dirname "$0")/.." || exit 2; C=$1; D=Generated/films_copy${3:+_$3}; G=$(git rev-parse --show-toplevel)
git cat-file -e "$C^{commit}" 2>/dev/null || { echo "STOPPED: $C is not here; fetch first"; exit 1; }
rm -rf $D; mkdir -p $D; X=; R="research_notes/8000m peaks simulator research foundation/camp-positions"
git -C "$G" cat-file -e "$C:$R" 2>/dev/null && X=$R
git -C "$G" archive "$C" summit8000/films summit8000/data summit8000/terrain ${X:+"$X"} | tar -x -C $D || exit 1
git rev-parse --short "$C" > $D/commit.txt
( cd $D/summit8000/films && python make_camera.py shots/$2.json --out build/ >/dev/null ) || { echo "STOPPED: the camera could not be made"; exit 1; }
for s in 16x9 9x16; do python - "../films/build/$2-$s-camera.json" "$D/summit8000/films/build/$2-$s-camera.json" $s <<'PY' || BAD=1
import json, sys
a, b = (json.load(open(p))["frames"] for p in sys.argv[1:3])
d = max((abs(x - y) for p, q in zip(a, b) for x, y in zip(p["pos"] + [p["yaw"], p["pitch"], p["hfov"]], q["pos"] + [q["yaw"], q["pitch"], q["hfov"]])), default=9e9)
ok = len(a) == len(b) and d < 0.01; print(sys.argv[3], "camera:", "the same" if ok else "DIFFERENT (%d and %d frames, by up to %.3f)" % (len(a), len(b), d)); sys.exit(not ok)
PY
done; [ -n "$BAD" ] && [ "$S8K_NEW_CAMERA" = 1 ] && { BAD=; echo "new camera, as expected"; }; [ -z "$BAD" ] && echo "copy of $(cat $D/commit.txt) ready: $D/summit8000/films" || { echo "STOPPED: use the present plan"; exit 1; }
