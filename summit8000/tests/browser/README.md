# Browser tests

Serve the repository root, then run the scripts against it.

```
cd /home/user/Milo && python3 -m http.server 8747
```

All scripts:

```
cd /home/user/Milo/summit8000 && BASE=http://127.0.0.1:8747/ SHOTS=/tmp/summit8000-shots node tests/browser/run-all.js
```

One script:

```
cd /home/user/Milo/summit8000 && BASE=http://127.0.0.1:8747/ SHOTS=/tmp/summit8000-shots node tests/browser/03-live.js
```

Final desktop screenshots to a separate folder (`final-<view>.png`):

```
cd /home/user/Milo/summit8000 && BASE=http://127.0.0.1:8747/ SHOTS=/tmp/summit8000-shots FINAL_SHOTS=/tmp/summit8000-final node tests/browser/06-wording-layout.js
```

Unit tests:

```
cd /home/user/Milo/summit8000 && node --test tests/*.test.js
```

Scripts `08-terrain-all-peaks.js` (every peak's terrain and opening camera) and `09-embed.js`
(the app inside `app/embed/mock-host.html`, docked panels and overlay, and the standalone page
unchanged) run with the rest. `09-embed.js` also writes `mock-host-panels.png` and
`mock-host-overlay.png` to `FINAL_SHOTS` (or `SHOTS`).

`08-terrain-all-peaks.js` also opens every route in the Live view and the 3D view and checks
what is on screen: each waypoint label whole inside the map, no waypoint under the caption,
the buttons or a panel. `strayValues` in `lib.js` (used by 06, 08 and 09) fails a view that
writes out a bare "null", "false", "undefined" or "NaN".
