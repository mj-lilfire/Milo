#!/usr/bin/env bash
# Set the sky of an already built level from the environment and save it; no picture. Usage: Tools/sky_only.sh <peak>
cd "$(dirname "$0")/.." || exit 2; ROOT=$(pwd -W); UE="C:/Users/matth/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"; export S8K_PEAK=$1 MSYS_NO_PATHCONV=1
for try in 1 2; do   # Unreal can crash while starting (memory short, or its own cache not ready): once more after a minute
rm -f Saved/S8K/apply_sky.txt; "$UE" "$ROOT/Summit8000.uproject" -ExecutePythonScript="$ROOT/Scripts/apply_sky.py" -unattended -nosplash -RenderOffscreen >/dev/null 2>&1 &
pid=$!; t=0; while kill -0 $pid 2>/dev/null; do sleep 3; [ -f Saved/S8K/apply_sky.txt ] && t=$((t+3)); [ $t -ge 90 ] && { MSYS_NO_PATHCONV= taskkill //PID "$(cat /proc/$pid/winpid)" //F >/dev/null 2>&1; break; }; done
[ -f Saved/S8K/apply_sky.txt ] && break; echo "$1 sky: Unreal stopped before it began (try $try)"; [ $try = 1 ] && sleep 60; done
echo "$1 sky: $(tail -4 Saved/S8K/apply_sky.txt | tr '\n' '|')"; grep -q "RESULT: OK" Saved/S8K/apply_sky.txt
