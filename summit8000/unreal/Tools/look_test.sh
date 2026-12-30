#!/usr/bin/env bash
# One look test on an already built level: set the sky, render chosen shots, copy them to Renders/tests/.
# Usage: Tools/look_test.sh <peak> <test-name> <shot-prefix[,shot-prefix]>
# Everything else comes from the environment: S8K_TIME, S8K_DAY, S8K_CLOUD_LOOK, S8K_CLOUD_LEVEL, S8K_RES, S8K_SAMPLES.
cd "$(dirname "$0")/.." || exit 2
ROOT=$(pwd -W 2>/dev/null || pwd); UE="C:/Users/matth/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"
export S8K_PEAK=$1 S8K_SHOTS=$3 S8K_PATHTRACE=1 S8K_SAMPLES=${S8K_SAMPLES:-64} S8K_RES=${S8K_RES:-1920x1080}
export S8K_DAY=${S8K_DAY:-121} S8K_HAZE=${S8K_HAZE:-0.42} MSYS_NO_PATHCONV=1
if [ -n "$S8K_CAMERA_STILL" ]; then      # a camera drawn on another map than this level's is moved first (Lhotse in the Everest level)
  PLAN=$(basename "$S8K_CAMERA_STILL" | sed 's/-\(16x9\|9x16\)-camera.json//'); PLAN=$(python -c "import json,sys;print(json.load(open('../films/shots/'+sys.argv[1]+'.json',encoding='utf-8'))['peak'])" "$PLAN") || exit 1
  python Tools/scene_camera.py "$S8K_CAMERA_STILL" "$PLAN" "$1" "$ROOT/Generated/still_camera_$2.json" || exit 1; export S8K_CAMERA_STILL="$ROOT/Generated/still_camera_$2.json"
fi
while [ -f Generated/HOLD ]; do sleep 3; done      # another job (an app build) has asked for the graphics card
rm -f Saved/S8K/apply_sky.txt Saved/S8K/render_mrq.txt
"$UE" "$ROOT/Summit8000.uproject" -ExecutePythonScript="$ROOT/Scripts/apply_sky.py" -unattended -nosplash -RenderOffscreen >/dev/null 2>&1 &
pid=$!; t=0
while kill -0 $pid 2>/dev/null; do
  sleep 3; [ -f Saved/S8K/apply_sky.txt ] && t=$((t+3))
  [ $t -ge 90 ] && { MSYS_NO_PATHCONV= taskkill //PID "$(cat /proc/$pid/winpid)" //F >/dev/null 2>&1; break; }
done
echo "$2: $(tail -4 Saved/S8K/apply_sky.txt 2>/dev/null | tr '\n' '|'); material failures $(grep -c 'Failed to compile Material' Saved/Logs/Summit8000.log)"
grep -q "RESULT: OK" Saved/S8K/apply_sky.txt 2>/dev/null || exit 1
"$UE" "$ROOT/Summit8000.uproject" -ExecCmds="py $ROOT/Scripts/render_mrq.py" -nosplash -RenderOffscreen -ResX=1920 -ResY=1080 >/dev/null 2>&1
V=Renders/$(ls Renders | grep '^v' | tail -1); mkdir -p Renders/tests
for f in "$V"/*.png; do [ -f "$f" ] && cp "$f" "Renders/tests/$2_$(basename "$f")" && echo "Renders/tests/$2_$(basename "$f")"; done
for f in "$V"/*_camera.json; do [ -f "$f" ] && cp "$f" "Renders/tests/$2_$(basename "$f")"; done
cp "$V/manifest.json" "Renders/tests/$2_manifest.json" 2>/dev/null
