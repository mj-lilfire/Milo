#!/usr/bin/env bash
# Render a clean film plate from an already built level: PNG frames, depth and the camera of every frame.
# Usage: Tools/film.sh <peak> <name>        Output: Renders/films/<name>/
# From the environment: S8K_FLY_QUALITY (spatial, nfor, mblur, nfor+mblur), S8K_SAMPLES, S8K_FLY_RANGE (240-288),
# S8K_FLY_SECONDS (24), S8K_DEPTH (1). The sky is whatever Tools/look_test.sh or apply_sky.py last set.
cd "$(dirname "$0")/.." || exit 2
ROOT=$(pwd -W 2>/dev/null || pwd); UE="C:/Users/matth/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"
FREE=$(python -c "import shutil,os;print(int(min(shutil.disk_usage(d).free for d in ('C:/',os.getcwd()))/2**30))"); [ "$FREE" -lt ${S8K_MIN_FREE_GB:-95} ] && { echo "only $FREE GB free; not rendering"; exit 1; }
export S8K_PEAK=$1 S8K_FLY=1 S8K_CLEAN=1 S8K_PATHTRACE=1 S8K_SAMPLES=${S8K_SAMPLES:-48} MSYS_NO_PATHCONV=1
if [ -n "$S8K_CAMERA_FILE" ]; then      # stops if the plan and the scene do not share a map centre; moves Lhotse's camera into the Everest level
  SHOT=$(basename "$S8K_CAMERA_FILE" | sed 's/-\(16x9\|9x16\)-camera.json//'); PLAN=$(python -c "import json,sys;print(json.load(open('../films/shots/'+sys.argv[1]+'.json',encoding='utf-8'))['peak'])" "$SHOT") || { echo "STOPPED: no film plan found for $SHOT"; exit 1; }
  python Tools/scene_camera.py "$S8K_CAMERA_FILE" "$PLAN" "$1" "$ROOT/Generated/film_camera_$2.json" || exit 1; export S8K_CAMERA_FILE="$ROOT/Generated/film_camera_$2.json"
fi
rm -f Saved/S8K/render_mrq.txt; T0=$(date +%s)
. Tools/ue_start.sh; for n in $(seq $UE_TRIES); do python Tools/ue_desktop.py "$UE" "$ROOT/Summit8000.uproject" -ExecCmds="py $ROOT/Scripts/render_mrq.py" -unattended -nosplash -RenderOffscreen -ResX=1920 -ResY=1080 >/dev/null 2>&1; lost_start || break; sleep 3; done; [ $n -gt 1 ] && echo "$2: Unreal began at try $n"
V=Renders/$(ls Renders | grep '^v' | tail -1); OUT=Renders/films/$2; mkdir -p "$OUT"
grep -q "RESULT: OK" Saved/S8K/render_mrq.txt || { echo "$2: FAILED"; tail -5 Saved/S8K/render_mrq.txt; exit 1; }
mv "$V"/* "$OUT"/ && rmdir "$V"
[ "${S8K_DEPTH:-1}" = 1 ] && python Tools/depth_convert.py "$OUT"
echo "$2: $(ls "$OUT" | grep -c 'png$') frames, $(ls "$OUT/depth" 2>/dev/null | grep -c 'png$') depth, $(( $(date +%s) - T0 )) s, $(du -sm "$OUT" | cut -f1) MB"
