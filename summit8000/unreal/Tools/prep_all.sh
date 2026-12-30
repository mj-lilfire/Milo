#!/usr/bin/env bash
# Data preparation only (no editor): 8 m terrain, masks, satellite, outer ring for every peak.
cd "$(dirname "$0")/.." || exit 2
mkdir -p Generated/logs
for P in "$@"; do
  L=Generated/logs/prep_$P.log; : > $L
  T=$(python -c "
import json,sys,os
t=json.load(open('Generated/hma_tiles_bbox.json'))['byPeak'][sys.argv[1]]
print(','.join('Generated/hma/'+x for x in t if os.path.exists('Generated/hma/'+x)))" "$P")
  [ -f Generated/${P}_hma_4033.f32 ] && [ "$P" != k2 ] && [ "$P" != kangchenjunga ] || python Tools/hma_terrain.py "$T" "$P" >>$L 2>&1 || echo "$P FAILED hma"
  python Tools/detail_terrain.py "$P" >>$L 2>&1 || echo "$P FAILED detail"
  python Tools/satellite_auto.py "$P" >>$L 2>&1 || echo "$P FAILED satellite"
  [ -f Generated/${P}_outer.obj ] || python Tools/outer_terrain.py "$P" >>$L 2>&1 || echo "$P FAILED outer"
  echo "$P: $(grep -oE '"real8mPercent": [0-9.]+' $L | tail -1) | $(grep -E '^scene ' $L | tail -1 | cut -c1-110) | $(grep -oE 'snow cover [0-9.]+%' $L | tail -1)"
done
