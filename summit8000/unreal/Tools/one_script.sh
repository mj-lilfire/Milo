#!/usr/bin/env bash
# Run one editor script (Scripts/<name>.py) and print its report. Usage: Tools/one_script.sh <name>     Settings come from the environment.
cd "$(dirname "$0")/.." || exit 2; ROOT=$(pwd -W); UE="C:/Users/matth/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"; export MSYS_NO_PATHCONV=1
bash Tools/wait_for_app.sh; . Tools/ue_start.sh; for try in $(seq $UE_TRIES); do
rm -f Saved/S8K/$1.txt; python Tools/ue_desktop.py "$UE" "$ROOT/Summit8000.uproject" -ExecutePythonScript="$ROOT/Scripts/$1.py" -unattended -nosplash -RenderOffscreen >/dev/null 2>&1 &
pid=$!; t=0; while kill -0 $pid 2>/dev/null; do sleep 3; [ -f Saved/S8K/$1.txt ] && t=$((t+3)); [ $t -ge 90 ] && { MSYS_NO_PATHCONV= taskkill //PID "$(cat /proc/$pid/winpid)" //F >/dev/null 2>&1; break; }; done
[ -f Saved/S8K/$1.txt ] && break; lost_start || break; sleep 3; done
echo "$1: material failures $(grep -c 'Failed to compile Material' Saved/Logs/Summit8000.log)"; cat Saved/S8K/$1.txt; echo; grep -q "RESULT: OK" Saved/S8K/$1.txt
