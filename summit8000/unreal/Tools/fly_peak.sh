#!/usr/bin/env bash
# Render a fly-through for one peak's built level and encode it with the generated music.
# Usage: Tools/fly_peak.sh <peak>      (S8K_FLY_SECONDS, default 24; S8K_ROUTE=1 shows the route overlay)
# Output: Renders/vNNN/<Peak>_fly.mp4. The level must already be built (Tools/build_peak.sh).
cd "$(dirname "$0")/.." || exit 2
PEAK=$1; ROOT=$(pwd -W 2>/dev/null || pwd)
UE="C:/Users/matth/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"
LOG=Generated/logs/$PEAK.fly.log
export S8K_PEAK=$PEAK S8K_FLY=1 S8K_PATHTRACE=1 S8K_SAMPLES=${S8K_SAMPLES:-16}
: > "$LOG"
if [ -n "$S8K_ROUTE" ]; then
  python Tools/route_mesh.py "$PEAK" >>"$LOG" 2>&1
  rm -f Saved/S8K/build_route.txt
  "$UE" "$ROOT/Summit8000.uproject" -ExecutePythonScript="$ROOT/Scripts/build_route.py" -unattended -nosplash -RenderOffscreen >/dev/null 2>&1 &
  pid=$!; done_for=0
  while kill -0 $pid 2>/dev/null; do
    sleep 5
    if [ -f Saved/S8K/build_route.txt ]; then done_for=$((done_for+5)); else done_for=0; fi
    [ $done_for -ge 120 ] && { taskkill //PID "$(cat /proc/$pid/winpid)" //F >/dev/null 2>&1; break; }
  done
  wait $pid 2>/dev/null
  cat Saved/S8K/build_route.txt >>"$LOG" 2>/dev/null
fi
rm -f Saved/S8K/render_mrq.txt
"$UE" "$ROOT/Summit8000.uproject" -ExecCmds="py $ROOT/Scripts/render_mrq.py" -nosplash -RenderOffscreen -ResX=1920 -ResY=1080 >/dev/null 2>&1
cat Saved/S8K/render_mrq.txt >>"$LOG" 2>/dev/null
V=Renders/$(ls Renders | grep '^v' | tail -1)
N=$(ls "$V"/*_fly.*.png 2>/dev/null | wc -l)
echo "$PEAK: $N frames in $V; $(tail -1 Saved/S8K/render_mrq.txt 2>/dev/null)"
[ "$N" -gt 1 ] || exit 1
NAME=$(basename "$(ls "$V"/*_fly.*.png | head -1)" | sed 's/\.[0-9]*\.png$//')
MUSIC=Generated/music/summit8000_theme.wav
[ -f "$MUSIC" ] || python Tools/make_music.py >>"$LOG" 2>&1
DUR=$(python -c "print($N/24.0)")
ffmpeg -y -loglevel error -framerate 24 -start_number 0 -i "$V/$NAME.%04d.png" -i "$MUSIC" \
  -c:v libx264 -crf 17 -preset slow -pix_fmt yuv420p -c:a aac -b:a 192k \
  -af "afade=t=in:d=2,afade=t=out:st=$(python -c "print(max($DUR-3,0))"):d=3" -t "$DUR" -movflags +faststart "$V/$NAME.mp4" >>"$LOG" 2>&1 \
  && mkdir -p Renders/movies && cp "$V/$NAME.mp4" Renders/movies/ && echo "$PEAK: wrote Renders/movies/$NAME.mp4" && rm -f "$V"/$NAME.*.png
