#!/usr/bin/env bash
# Render a clean film plate from an already built level: PNG frames, depth and the camera of every frame.
# Usage: Tools/film.sh <peak> <name>        Output: Renders/films/<name>/
# From the environment: S8K_FLY_QUALITY (spatial, nfor, mblur, nfor+mblur), S8K_SAMPLES, S8K_FLY_RANGE (240-288),
# S8K_FLY_SECONDS (24), S8K_DEPTH (1). The sky is whatever Tools/look_test.sh or apply_sky.py last set.
cd "$(dirname "$0")/.." || exit 2
ROOT=$(pwd -W 2>/dev/null || pwd); UE="C:/Users/matth/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"
FREE=$(df -BG /c | tail -1 | awk '{print int($4)}'); [ "$FREE" -lt ${S8K_MIN_FREE_GB:-95} ] && { echo "only $FREE GB free; not rendering"; exit 1; }
export S8K_PEAK=$1 S8K_FLY=1 S8K_CLEAN=1 S8K_PATHTRACE=1 S8K_SAMPLES=${S8K_SAMPLES:-48} MSYS_NO_PATHCONV=1
rm -f Saved/S8K/render_mrq.txt; T0=$(date +%s)
"$UE" "$ROOT/Summit8000.uproject" -ExecCmds="py $ROOT/Scripts/render_mrq.py" -nosplash -RenderOffscreen -ResX=1920 -ResY=1080 >/dev/null 2>&1
V=Renders/$(ls Renders | grep '^v' | tail -1); OUT=Renders/films/$2; mkdir -p "$OUT"
grep -q "RESULT: OK" Saved/S8K/render_mrq.txt || { echo "$2: FAILED"; tail -5 Saved/S8K/render_mrq.txt; exit 1; }
mv "$V"/* "$OUT"/ && rmdir "$V"
[ "${S8K_DEPTH:-1}" = 1 ] && python Tools/depth_convert.py "$OUT"
echo "$2: $(ls "$OUT" | grep -c 'png$') frames, $(ls "$OUT/depth" 2>/dev/null | grep -c 'png$') depth, $(( $(date +%s) - T0 )) s, $(du -sm "$OUT" | cut -f1) MB"
