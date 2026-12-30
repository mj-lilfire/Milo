#!/usr/bin/env bash
# Draw a film's title, route line and credits on one finished still.
# Usage: Tools/title_still.sh <still.png> <shot name, e.g. k2-clear-16x9> <frame number> <output.png>
cd "$(dirname "$0")/../../films" || exit 2
( cd /c/Milo && git pull --no-rebase -q ) || echo "pull failed: captions may be old"
S=$(python -c "print($3/24)"); T=$(mktemp -d)
python overlay.py --camera build/$2-camera.json --plan shots/$2-plan.json --plates "$1" --plate-start $S --out "$(cygpath -m "$T")" && mv "$T/00000.png" "$4" && echo "wrote $4"
rm -rf "$T"
