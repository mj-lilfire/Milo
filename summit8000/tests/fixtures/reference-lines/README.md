# Reference lines for the terrain tests

These are the route files as they stood on 2026-12-29, before the waypoint positions were
re-researched (see `data/ROUTES-LICENCE-NOTE.md` and the `positions-2026-12-30` flag on each route).

`tests/terrain-hma.test.js` measures terrain figures along a fixed line and compares them with
figures recorded earlier (`tests/fixtures/*-baseline.json` and the numbers written in the tests).
Those figures test the terrain code, not the route data, so the line they are measured on is
frozen here. Nothing in the app reads this folder. The positions in these files are the earlier
general-knowledge positions; do not use them for anything else.
