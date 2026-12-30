#!/usr/bin/env bash
# Build every peak except Everest (Lhotse and Nuptse are part of the Everest level).
# Usage: Tools/build_all.sh [peak ...]   Summary: Generated/logs/summary.txt, sheet: Renders/all_peaks_sheet.jpg
cd "$(dirname "$0")/.." || exit 2
PEAKS=("$@")
[ ${#PEAKS[@]} -eq 0 ] && PEAKS=(k2 kangchenjunga makalu annapurna-i nanga-parbat broad-peak cho-oyu dhaulagiri manaslu gasherbrum-i gasherbrum-ii shishapangma)
mkdir -p Generated/logs
SUM=Generated/logs/summary.txt
echo "Batch started $(date)" > "$SUM"
for P in "${PEAKS[@]}"; do
  S8K_PLUME=${S8K_PLUME:-1} bash Tools/build_peak.sh "$P"
  {
    echo "== $P"
    grep -E 'FAILED|RESULT: FAILED|no result file|no HMA tile|failures [1-9]' "Generated/logs/$P.log" | sed 's/^/   problem: /'
    grep -oE '"coveredByTilePercent": [0-9.]+, "real8mPercent": [0-9.]+' "Generated/logs/$P.log" | tail -1 | sed 's/^/   terrain: /'
    grep -E '^scene ' "Generated/logs/$P.log" | tail -1 | cut -c1-150 | sed 's/^/   satellite: /'
    grep -E 'render: ' "Generated/logs/$P.log" | tail -1 | sed 's/^.*render: /   render: /'
  } >> "$SUM"
done
echo "Batch finished $(date)" >> "$SUM"
python - <<'PY'
import glob, os
from PIL import Image, ImageDraw
fs = {}
for f in sorted(glob.glob("Renders/v*/*_hero.png")):
    fs[os.path.basename(f)] = f            # the latest version of each peak wins
names = sorted(fs)
if names:
    w, h, cols = 960, 540, 3
    rows = (len(names) + cols - 1) // cols
    sheet = Image.new("RGB", (w * cols, h * rows))
    for i, n in enumerate(names):
        im = Image.open(fs[n]).convert("RGB").resize((w, h))
        ImageDraw.Draw(im).text((12, 10), n.replace("_hero.png", ""), fill=(255, 255, 0))
        sheet.paste(im, ((i % cols) * w, (i // cols) * h))
    sheet.save("Renders/all_peaks_sheet.jpg", quality=88)
    print("sheet with", len(names), "peaks")
PY
cat "$SUM"
