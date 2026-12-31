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

`14-glass.js` checks the glass shell on Live and Hazards, desktop and phone: text contrast
measured from the drawn pixels (terrain, pure white and near-black scenes; blur on, off, tinted
and solid), how much of the window the panels cover, control size, sideways scroll, the saved
panel setting, the bottom sheet, and that nothing for hazards, windows or camps is green.
`GLASS_JSON=<file>` writes the figures. Long explanations are folded in the glass panels: `words`
in `lib.js` reads folded text too, and `memberRow`, `liveTab`, `openWind` and `hazardTable` open
what a check needs in view.

`15-peaks.js` checks the opening globe (list, search, keyboard, labels that never overlap, the
flight and its skips, reduced motion, no WebGL, 500 made-up mountains, contrast) and the framing of
the Live and Hazards maps. `GLOBE_SHOTS=<folder>` writes the owner's pictures at double size. The
measuring helpers it shares with `14-glass.js` are in `glass-measure.js`. The start view is the
globe: a script that needs another view boots it by its hash (`boot(page, 'live')`).

Scripts `08-terrain-all-peaks.js` (every peak's terrain and opening camera) and `09-embed.js`
(the app inside `app/embed/mock-host.html`, docked panels and overlay, and the standalone page
unchanged) run with the rest. `09-embed.js` also writes `mock-host-panels.png` and
`mock-host-overlay.png` to `FINAL_SHOTS` (or `SHOTS`).

`08-terrain-all-peaks.js` also opens every route in the Live view and the 3D view and checks
what is on screen: each waypoint label whole inside the map, no waypoint under the caption,
the buttons or a panel. `strayValues` in `lib.js` (used by 06, 08 and 09) fails a view that
writes out a bare "null", "false", "undefined" or "NaN".

`13-terrain-hma.js` checks Everest on the finer terrain file (`terrain/hma/everest.*`) beside a
30 m peak (K2): the fine grid loads, captions name the right source and spacing, both credits
are shown, the mesh stays at the 1,152-node triangle count, a failed fine file falls back to
the 30 m file with a visible note, and an index entry cannot reach outside `terrain/`. It
prints a `TIMINGS` line and, with `HMA_SHOTS=<folder>`, writes `everest-live.png`,
`everest-hazards.png` and `everest-view3d.png` there. A machine without a GPU draws every tile
coarser (software WebGL); the script expects the matching figures in either case.

`16-history.js` checks the History view (`#/history`): the counts shown against `data/history`, filters,
an open route, sources, the link to Live, the names switch (nothing that holds a name is fetched or in
the page when it is off, and Replay follows), phone sizes, control size, keyboard, and text contrast
measured from the drawn pixels. The data is built by `node tools/build_history.mjs`.

`17-references.js` checks the References page (`#/references`): the ways in, counts against
`data/references.json`, the peak it starts on, filters, credit lines word for word, the names switch,
phone sizes, control size, speed with every source shown, and text contrast measured from the drawn
pixels. The data is built by `node tools/build_references.mjs`; run it again after any change to the
routes, cases, histories, terrain files, licence notes or research notes.

`18-flyover.js` checks the flyover of the 3D view and "Save or share": play, pause, speed, scrubber, a drag
that pauses, the words where the mapped line stops or breaks, pictures and videos in three shapes with their
burned-in words read back from the saved pixels, a frame that may not save (a sandboxed iframe), less motion,
links and their privacy, phone sizes, contrast, and the camera of the mock 3D host. `FLY_SHOTS=<folder>` keeps
the pictures and videos it makes. It records about 20 seconds of video, which takes a minute or two without a GPU.

`19-overlay-globe.js` checks the globe inside a 3D host against the mock host, which behaves as
Unreal does: a level is always open and named at once, nothing is read or sent while another
loads. Mock host options: `?start=live`, `?globe=flat`, `?route=`, `?view=`, `?peak=` (level at the
start), `?load=<ms>`, `?missing=<peak>`, `?says=level`, `?late=<ms>`, `?hosts=2` (`peak2`, `load2`).
`OVERLAY_SHOTS=<folder>` writes pictures. `09-embed.js` starts its overlay pages with `start=live`.

`20-picture-notes.js` checks what a picture says about the mapped line: the words fit at full size within 46 % of
the picture on all 15 routes in every shape, and are read back from the saved pixels for K2 and Annapurna in three
shapes and from video frames. It checks the light choices beside the save buttons, the line said in poor light, and the
light written on the picture. It also checks that Sources in the credit strip is in reach on every route at 12
window sizes. `NOTE_SHOTS=<folder>` keeps the pictures. The pixel reader is in `burned.js`.

`21-gpx.js` checks the GPX export (read back with the browser's own XML reader) and the import of a track: files
that are refused, a track far away, its label on the map, in flight and in a picture, kept after a reload, gone
after Remove, no request sent and nothing of it in the link.

`22-host-flight.js` checks smooth flyovers in the 3D host (unreal/EMBED.md, section 11) against the mock host, whose
flight (`app/embed/mock-flight.js`) is the C++ written again: `tests/flight.test.js` compares the two. It covers play, pause, speed,
place, the end, a round, a click on the mountain, refusals, a host that goes, restarts or comes late, two hosts, hosts
without `flight`, another peak or view, and less motion. Mock host options: `?flight=0`, `?flight2=0`, `?lift=<metres>`,
`?late2=1` (the second host is not there until `comeBack()`).

Two 3D hosts at once have only ever been run against mock hosts, never with two real Unreal viewers.
Two hosts that do not list `level` can, about one time in fourteen, leave the globe's cover up after a peak is chosen; it says so and
offers Live. One host, or hosts that list `level`, are not affected.

`26-live-alerts.js` checks what an independent review of Live found: an emergency flag in a tracker file, "reached", somebody who has stopped, missing heights and feet, fixes later than the clock, two people of one name, and that a clean track raises nothing. It also checks the order of the alerts, a phone of 375x667 and of 390x844 with one to six alerts at once (every Dismiss is reached and pressed), words of an emergency in one line, lying still, another mountain, and that nothing reached is spoken of after a drop. Desk, phone and docked panels.
`23-own-team.js` checks Live with the user's own team: people, oxygen (in litres and in bar), turnaround, log and clock entered in place
of the sample, that nothing left out is filled in, what survives a reload, clearing with its Undo and its question,
the expedition file, the phone, and a docked panel.

`24-no-height.js` gives the page an Everest route whose Camps 1 and 2 have no height (the file is changed on its way to
the browser, not in `data/`) and checks every tab for the words, the dashes, and that nothing is drawn or worked out.

`25-forecast-honesty.js` checks what the page says where a forecast has nothing to say: hours without
data, a model that falls silent, an old fetch, windows that are over, the sample limit, the sample sign,
a turnaround on the next day and oxygen nobody entered; then the docked panels and two phone sizes. It
answers the forecast request itself and also checks that good data brings no warning.

`27-known-faults.js`: the two lines of app/known-faults.js that cannot be closed: the warning about known faults in Live, until a real tracker file has been tried, and the lasting "Planning aid only" in Plan and Weather; when they show, and that they are in view on a desk, on phones and in docked panels.

`27-known-faults.js`: the warning about known faults in Live, Plan and Weather (app/known-faults.js): when it shows, that it cannot be closed, and that it is in view on a desk, on phones and in docked panels. It goes together with that file.

`28-weather-play.js`: weather that changes by itself in the 3D view (app/weather-play.js, unreal/EMBED.md section 8b), against the
mock host on a fast clock: order and timing, what holds it and what ends it, the note on the picture and in a saved one, hosts that
cannot, come late or start anew, the keyboard, phones, and less motion. `WEATHER_SHOTS=<folder>` keeps pictures.
