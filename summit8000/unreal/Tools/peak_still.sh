#!/usr/bin/env bash
# Rebuild one peak's level on the newest ground, snow and cloud, then render its film's test still, plain and with the route drawn on.
# Usage: Tools/peak_still.sh <peak> <shot> <day of year> <solar time> <cloud look> <cloud level> [frame, default 408]
cd "$(dirname "$0")/.." || exit 2
ROOT=$(pwd -W); F=${7:-408}; CAM=C:/Milo/summit8000/films/build/$2-16x9-camera.json
( cd /c/Milo && git pull --no-rebase -q ) || echo "pull failed"
( cd ../films && python make_camera.py shots/$2.json --out build | grep -i "fail" )
export S8K_SKIP_PREP=1 S8K_CLEAN=1 S8K_DAY=$3 S8K_TIME=$4 S8K_CLOUD_LOOK=$5 S8K_CLOUD_LEVEL=$6 S8K_CAMERA_STILL=$CAM S8K_CAMERA_STILL_FRAME=$F S8K_SHOTS=film_first
python Tools/detail_terrain.py $1 > Generated/logs/$1_masks.txt 2>&1 || echo "$1: masks FAILED"
S8K_SAMPLES=16 bash Tools/build_peak.sh $1
S8K_SAMPLES=160 bash Tools/look_test.sh $1 $2 film_first
bash Tools/title_still.sh $ROOT/Renders/tests/$2_film_first.png $2-16x9 $F $ROOT/Renders/tests/$2_route.png
