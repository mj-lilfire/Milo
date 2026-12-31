#!/usr/bin/env bash
# Build one peak end to end: 8 m terrain, masks, satellite snow, outer ring, level, sky,
# free-fly start and three path-traced stills.   Usage: Tools/build_peak.sh <peak-id>
# Run from Git Bash in summit8000/unreal. Needs the peak's HMA tile in Generated/hma/
# (see Generated/hma_tiles_bbox.json) and the Megascans folders. Each step logs to Generated/logs/<peak>.log
# and a failed step does not stop the later ones, so the log says exactly what is missing.
PEAK="$1"
[ -z "$PEAK" ] && { echo "usage: build_peak.sh <peak-id>"; exit 2; }
cd "$(dirname "$0")/.." || exit 2
ROOT="$(pwd -W 2>/dev/null || pwd)"
UE="C:/Users/matth/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"
mkdir -p Generated/logs
LOG="Generated/logs/$PEAK.log"
: > "$LOG"
say() { echo "[$(date +%H:%M:%S)] $PEAK: $*" | tee -a "$LOG"; }
export S8K_PEAK="$PEAK" MSYS_NO_PATHCONV=1
# S8K_ICE=1 (Everest only so far): build the illustrative Khumbu Icefall mesh; otherwise it is left out.
[ "$S8K_ICE" = 1 ] && [ "$PEAK" = everest ] || export S8K_NO_ICEFALL=1

if [ -z "$S8K_SKIP_PREP" ]; then
TILES=$(python -c "
import json,sys,os
t=json.load(open('Generated/hma_tiles_bbox.json'))['byPeak'][sys.argv[1]]
print(','.join('Generated/hma/'+x for x in t if os.path.exists('Generated/hma/'+x)))" "$PEAK" 2>>"$LOG")
if [ -n "$TILES" ]; then
  say "8 m terrain from $TILES"; python Tools/hma_terrain.py "$TILES" "$PEAK" >>"$LOG" 2>&1 || say "FAILED hma_terrain (falls back to the 30 m data with synthetic detail)"
else
  say "no HMA tile on disk: using the 30 m data with synthetic detail"
fi
say "masks";            python Tools/detail_terrain.py "$PEAK" >>"$LOG" 2>&1 || say "FAILED detail_terrain"
say "satellite";        python Tools/satellite_auto.py "$PEAK" >>"$LOG" 2>&1 || say "FAILED satellite"
say "outer ring";       python Tools/outer_terrain.py "$PEAK" >>"$LOG" 2>&1 || say "FAILED outer_terrain"

python Tools/glaciers.py "$PEAK" >>"$LOG" 2>&1 || say "FAILED glaciers"
fi
# Fine maps come from data already on disk, so they are rebuilt every time.
python Tools/despike.py "$PEAK" >>"$LOG" 2>&1 || say "FAILED despike"
python Tools/smooth_snow.py "$PEAK" >>"$LOG" 2>&1 || say "FAILED smooth_snow"
python Tools/fine_maps.py "$PEAK" >>"$LOG" 2>&1 || say "FAILED fine_maps"
if [ -z "$S8K_NO_ICEFALL" ]; then python Tools/ice_features.py >>"$LOG" 2>&1 || say "FAILED ice_features"; else rm -f "Generated/${PEAK}_4033_sunk.f32"; fi

. Tools/ue_start.sh
editor() {   # one step, tried again while Unreal dies at the start; if it never ran, stop: never build on an old step
  local n; for n in $(seq $UE_TRIES); do editor_once "$1"; [ -f "Saved/S8K/$1.txt" ] && return; lost_start || break; sleep 3; done
  say "STOPPED: $1 did not run"; exit 1
}
editor_once() {   # one-shot editor script; result text is in Saved/S8K/<name>.txt
  rm -f "Saved/S8K/$1.txt"
  python Tools/ue_desktop.py "$UE" "$ROOT/Summit8000.uproject" -ExecutePythonScript="$ROOT/Scripts/$1.py" -unattended -nosplash -RenderOffscreen >/dev/null 2>&1 &
  local pid=$! done_for=0
  while kill -0 $pid 2>/dev/null; do      # the editor sometimes finishes the script and then never exits
    sleep 5
    if [ -f "Saved/S8K/$1.txt" ]; then done_for=$((done_for+5)); else done_for=0; fi
    if [ $done_for -ge 120 ]; then say "$1: editor did not exit after finishing; stopped it"; taskkill //PID "$(cat /proc/$pid/winpid)" //F >/dev/null 2>&1; break; fi
  done
  wait $pid 2>/dev/null
  say "$1: $(tail -1 "Saved/S8K/$1.txt" 2>/dev/null || echo 'no result file'); material compile failures $(grep -c 'Failed to compile Material' Saved/Logs/Summit8000.log)"
  cat "Saved/S8K/$1.txt" >>"$LOG" 2>/dev/null; echo >>"$LOG"
}
[ -z "$S8K_FAST" ] && editor import_terrain      # S8K_FAST=1: material, sky, cameras and plume only
editor build_scene
[ -z "$S8K_NO_ICEFALL" ] && editor build_ice
[ -n "$S8K_ROUTE" ] && python Tools/route_mesh.py "$PEAK" >>"$LOG" 2>&1
editor build_route                               # S8K_ROUTE=1 places the overlay; otherwise removes it
editor build_outer
export S8K_DAY=${S8K_DAY:-121} S8K_HAZE=${S8K_HAZE:-0.42}        # the time of day comes from Scripts/s8k_views.py
editor apply_sky
editor setup_game
[ "$S8K_PLUME" = 1 ] && editor build_plume

export S8K_PATHTRACE=1 S8K_SAMPLES=${S8K_SAMPLES:-96}
rm -f Saved/S8K/render_mrq.txt
for n in $(seq $UE_TRIES); do python Tools/ue_desktop.py "$UE" "$ROOT/Summit8000.uproject" -ExecCmds="py $ROOT/Scripts/render_mrq.py" -unattended -nosplash -RenderOffscreen -ResX=1920 -ResY=1080 >/dev/null 2>&1; lost_start || break; sleep 3; done
say "render: $(tail -1 Saved/S8K/render_mrq.txt 2>/dev/null || echo 'no result file') in $(ls Renders | grep '^v' | tail -1)"
cat Saved/S8K/render_mrq.txt >>"$LOG" 2>/dev/null

say "done"
