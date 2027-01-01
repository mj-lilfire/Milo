#!/usr/bin/env bash
# Finish a film plate: sky mattes from depth, title/route/credits overlay (summit8000/films/overlay.py), music, MP4s.
# Usage: Tools/finish_film.sh <plate name> <plan json> <output name>    Output: Renders/movies/<output>_clean.mp4 and _titled.mp4
# Titles are drawn in ONE pass from the first frame: the overlay remembers where it put each label (S8K_TITLE_JOBS above 1 can make labels jump).
# S8K_FILMS: another folder of film plans, from Tools/films_copy.sh; blank = ../films.
cd "$(dirname "$0")/.." || exit 2
U=$(pwd -W 2>/dev/null || pwd); P=$U/Renders/films/$1; M=Generated/music/summit8000_theme.wav
CAM=$(ls "$P"/*_camera.json | head -1); STEM=$(basename "$CAM" _camera.json); N=$(ls "$P"/$STEM.*.png | wc -l); D=$(python -c "print($N/24)")
# Lhotse is filmed in the Everest level but its plan has a map of its own: put the camera back on that map before drawing the route.
PEAK=$(cd "${S8K_FILMS:-../films}" && python -c "import json,sys;print(json.load(open(sys.argv[1],encoding='utf-8'))['peak'])" "$2") || exit 1
if [ "$PEAK" = lhotse ]; then python Tools/scene_camera.py "$CAM" lhotse everest "$P/plan_map.json" --back || exit 1; CAM=$P/plan_map.json; fi
MAT=""
if [ -f "$P/depth/depth.json" ]; then
  python - "$P" <<'PY'
import cv2, glob, os, sys
from concurrent.futures import ThreadPoolExecutor
p = sys.argv[1]; os.makedirs(p + "/matte", exist_ok=True)
def one(f): cv2.imwrite(p + "/matte/" + os.path.basename(f), ((cv2.imread(f, -1) == 65535) * 255).astype("uint8"))
with ThreadPoolExecutor(12) as e: list(e.map(one, glob.glob(p + "/depth/*.png")))
PY
  # Snow blowing off the summit passes in front of the title: S8K_CLOUD_PLUME as given to the render, S8K_PLUME_AT "<summit z> <km east> <km north>".
  if [ -n "$S8K_CLOUD_PLUME" ]; then
    TF=${S8K_TITLE_FRAMES:-192}; [ "$TF" -gt "$N" ] && TF=$N; rm -rf "$P/pm"; mkdir -p "$P/pm"
    # Three at a time: each one needs several GB of memory.
    for a in $(seq 0 24 $((TF-1))); do b=$((a+24)); [ $b -gt $TF ] && b=$TF; echo "$a $b"; done | xargs -P ${S8K_MATTE_JOBS:-3} -L 1 bash -c 'python Tools/plume_matte.py "$0" "$1" $2 "$3/pm" $4 $5 "$3/matte" >/dev/null' "$CAM" "$S8K_CLOUD_PLUME" "$S8K_PLUME_AT" "$P"
    [ "$(ls "$P"/pm/*.png | wc -l)" = "$TF" ] || { echo "STOPPED: snow mattes missing"; exit 1; }
    i=0; for f in $(ls "$P"/matte/*.png | head -$TF); do mv "$P/pm/$(printf %05d $i).png" "$f"; i=$((i+1)); done; rmdir "$P/pm"; echo "snow plume in front of the title for $TF frames"
  fi
  [ "$(ls "$P"/matte/*.png | wc -l)" = "$N" ] && MAT="--mattes $P/matte/*.png"
  [ "$S8K_SMOOTH_SKY" = 1 ] && [ ! -f "$P/sky_smoothed.txt" ] && { python Tools/smooth_sky.py "$P" || exit 1; }
  [ -f "$P/sky_smoothed.txt" ] && [ ! -f "$P/sky_dots.json" ] && { python Tools/sky_dots.py "$P" || exit 1; }
fi
for x in $([ "$S8K_HAVE_CLEAN" = 1 ] || echo clean) titled titled_small; do [ -e "Renders/movies/$3_$x.mp4" ] && { echo "STOPPED: Renders/movies/$3_$x.mp4 exists; give the film a new name"; exit 1; }; done
mkdir -p "$P/titled" Renders/movies; rm -f "$P"/titled/*.png; K=${S8K_TITLE_JOBS:-1}; STEP=$(( (N + K - 1) / K ))
CL=""; [ -d "$P/clouds" ] && { [ "$(ls "$P"/clouds/*.png | wc -l)" = "$N" ] || { echo "STOPPED: a cloud mask is missing"; exit 1; }; CL="$P/clouds/*.png"; }      # Tools/film_masks.py
for k in $(seq 0 $((K-1))); do a=$((k*STEP)); b=$((a+STEP)); [ $b -gt $N ] && b=$N; [ $a -ge $N ] && continue
  ( cd "${S8K_FILMS:-../films}" && python overlay.py --camera "$CAM" --plan "$2" --plates "$P/$STEM.*.png" $( [ -n "$MAT" ] && printf '%s ' --mattes ) ${MAT:+"$P/matte/*.png"} ${CL:+--clouds} ${CL:+"$CL"} --out "$P/titled/part$k" --frames $a:$b >"$P/titled/log$k.txt" 2>&1 ) & done; wait
mv "$P"/titled/part*/*.png "$P/titled/" 2>/dev/null; rmdir "$P"/titled/part* 2>/dev/null
echo "titled frames: $(ls "$P"/titled/*.png | wc -l) of $N; matte: ${MAT:+yes}"
enc() { ffmpeg -n -loglevel error -framerate 24 -start_number $3 -i "$1" -i "$M" -c:v libx264 -crf ${4:-17} -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -af "afade=t=in:d=2,afade=t=out:st=$(python -c "print(max($D-3,0))"):d=3" -t $D -movflags +faststart "$2" && echo "wrote $2"; }
S0=$(ls "$P"/$STEM.*.png | head -1 | sed 's/.*\.\([0-9]*\)\.png/\1/' | sed 's/^0*\(.\)/\1/')
[ "$S8K_HAVE_CLEAN" = 1 ] || enc "$P/$STEM.%04d.png" "Renders/movies/$3_clean.mp4" $S0 & enc "$P/titled/%05d.png" "Renders/movies/$3_titled.mp4" 0 & enc "$P/titled/%05d.png" "Renders/movies/$3_titled_small.mp4" 0 21 & wait
