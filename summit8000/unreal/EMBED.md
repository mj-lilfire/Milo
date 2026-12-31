# The combined app: web panels docked in the Unreal window

Status, 30 December 2026. **Both layouts work in Unreal 5.9 on the owner's PC.** Built and run by the PC
session, latest at 903bfee (host code b053052, with the web page from the same pull):

- Self-test: 8 passes and no failures in each layout. Every hazard cell read and on the ground: Everest 1349,
  K2 350, Lhotse 1320.
- Areas from the page's Hazards tab are drawn, with both warning lines, while the Live layer is off.
- 142 frames a second docked and 139 with the floating glass, on average, at 1920 x 1080 (RTX 5090). Slowest
  frame 21 and 18 ms; 29 ms with hazard areas from the Hazards tab.
- Everest's summit is clear of feature names from the starting view and sits 28% down.
- Not seen yet: a refused hazard set, so its message is tested outside Unreal only.
- The glass blurs the mountain with clean rounded corners. The notes are clear of the panels, camp labels on
  K2 can be read, and solid and dashed hazard outlines can be told apart at the starting distance.
- Glass test (d5b0cd6): the page is transparent, tints are within 1 of 255, blur works. Chromium 147.
- `Fly.bat` is unchanged: it opens with no panels, notes or warnings.
- Pictures taken before the PC session's sun fix (4e8c1b6) have the wrong light: it could not turn.
- Not yet tried by a person: clicks through the clear area, the drop-down list, the keyboard, how
  flying feels.

Part by part. "Built" and "seen" come from the PC session's reports. Everything is also tested outside Unreal
(section 5), which finds faults in the logic but proves nothing about the picture.

| Part | Built in Unreal | Seen working there | Not seen there |
|---|---|---|---|
| Docked panels, peaks, clock, route, camps, picks (1) | yes, 903bfee and fe17212 | yes, self-test and pictures | by hand: open lists, keyboard, mouse feel |
| Floating glass (9) | yes, same builds | yes, self-test, glass test and pictures | by hand: clicks through clear glass, the Tinted setting |
| Clouds (8a) | yes, same builds | yes, all five looks, on Everest and K2 | other peaks: no cloud material yet |
| Hazard areas and warnings | yes, same builds | yes, three peaks | a refused hazard set |
| Opens on the page's first screen, or the named mountain | yes, 91022d5 | no report yet | |
| Cover while a mountain loads, hazard key with nothing drawn, night light note | no report yet (c5dba1a) | no | all of it |
| `level`, `routeId` and `peakId` null (1) | no (8efb4f1) | no | all of it |
| Flyovers (11), page views through the page's lens | no (7a64297) | no | all of it |
| Globe over the 3D view (10) | page only, nothing to build | no report yet | all of it |
| Launcher: own server and port, stops with the viewer (3) | nothing to build | yes, on Windows | |
| Launcher: glass as the default, `Summit 8000.bat`, second double-click (3) | nothing to build | no, tested on Linux only | all of it on Windows |

While a level is open in a viewer, the build scripts cannot save that level. Close the combined app
before rebuilding the same peak. From Git Bash, `cmd /c Combined.bat` fails; double-click it or use
PowerShell.

The code was written by the integration session, which has no access to Unreal.

## 1. What it does

The web tool's panels sit at the edges of the Unreal window and the 3D view fills the space left.

- Choosing a peak in the top panel opens that peak's level. Opening a level from Unreal makes the
  panels follow it.
- The scenario clock moves the sun (through `AS8KSkyController::SetTime`).
- The route line, camps and team markers are placed on this viewer's own ground and drawn over the
  3D view. Altitudes appear only in labels. What is behind a ridge is drawn faint.
- A short left click on the mountain sends that point to the panels. Moving the camera updates the
  panels' camera readout.

**In the docked layout the peak and route selectors are only in the `top` panel**, so name at least
`right+top`; a right panel alone cannot change the peak. With no layout named, the floating glass opens (section 9).

Each peak starts at a view chosen for it where `embed-viewpoints.json` has one (Everest and K2 so far),
low enough to see cloud layers. Other peaks start at the panel's overview of the route. Add a peak to
that file to change its starting view; no compiling is needed. `fov` is the lens: it opens to the
normal 90 degrees over the first 3 km flown.

Hazard areas are drawn as lightly coloured ground when the Hazards layer is on. How serious the ground is
shows in the outline (solid for level 0.8 and up, dashed from 0.5, dotted below) and in the strength of the
fill. Colour is the class of ground, as in the web tool, once each cell in `hazardCells` carries its class
as a fifth entry: `[x, y, alt, level, "avalanche"]`, or `runout`, `fall`, `lee`. If any cell lacks one, all
are drawn on a scale from yellow to red. Areas behind a ridge are left out. Grid steps are smoothed for
drawing by at most a quarter of a cell.

The wording is safety text shared with the web tool; change both or neither.

- Always on screen: "Hazard areas from slope shape only. Not an avalanche forecast." and "Colour: type of
  ground. Outline: how serious, not how likely." Only when areas are drawn whose class is not known does the
  second read "Redder and solid outline: more serious ground, not more likely.", because their colour is then
  a scale.
  Both show whenever the layer is on, even with nothing to draw. The host promises this with `hazardNotes`
  in `hello`, and the page then leaves out its own copy.
- After a click on those lines: the method, "Outline: solid most serious, dashed middle, dotted least.",
  the names of the colours when there are classes, and the cell size.

Whenever the layer is on and there is nothing to draw, the screen says "Hazard areas could not be shown. This
does not mean there is no hazard." (for the first 20 seconds, that it is waiting for the web tool). If only
some cells can be drawn it says how many could not. The host's `hello` lists `hazardClass`: it reads the
fifth entry of a cell.

The host also reads an optional `status` in `hazardCells`: `working`, `ready` or `failed`, with an optional
short `reason`. `ready` with no cells shows "No ground here meets the slope limits. This does not mean there
is no hazard." Without `status`, an empty set counts as a failure after 20 seconds. With the layer off, an
empty set says nothing.

Optional fields say how far the checking can be trusted. Three lists of short texts name sections of the
route: `notChecked`, `estimated` (checked only beside an estimated line, because a camp's position has no
source) and `straight` (checked along a straight line between camps). `sections` is how many the route has.
With the warning lines, and never behind a click, the host then shows for example "Not checked: 3 of 6
sections. Estimated line: 2. This does not mean there is no hazard.", with the names on a click.

A list left out is never taken for an empty one: without `notChecked` the line reads "Some sections may not have
been checked.", and with it but without `estimated` it adds "Some sections may follow an estimated line."
Nothing is said only when all three lists are there and empty. The wording is in `S8KEmbedHazards.h`.

When a set is refused, partly unreadable or partly without ground here, the host says so on screen and sends
an `error` with the code `hazard-cells` and a message that names `hazardCells`, once per set.

While another mountain loads, the old picture is covered with "Opening Nanga Parbat" in large letters, until the
new one is drawn. If it cannot be shown, the cover stays and says "No 3D view of ..." and why: the picture under
it is of another mountain, and its camps and hazards would be drawn in the wrong place.

The host tells the page in a message `level`: `{ "peakId", "status": "opening" | "ready" | "failed", "reason" }`,
`reason` only with `failed`. It is listed in `hello`, and sent on every change, again to a page that connects,
and again when the same peak is chosen once more. `ready` means drawn: a run of 20 quick frames with nothing left
to compile, or 20 seconds at most. The cover goes before `ready` is sent, so a page that lifts its own screen on
`ready` never uncovers it. When `routeId` is null no line and no camps are drawn; when `peakId` is null nothing is
opened and the page is left where it is.

While the
sky controller's night light is on (`bNightLightOn`), the standing note begins "Illustrative cloud and night
light, not a forecast."

Named features such as Hillary Step are marked only from within 4 km, so that they do not crowd the summit.

Not in this version: any packaged build.

Routes and camps come from the web tool. Only placed camps and mapped lines are drawn, and the notes say
how many camps were left out.

## 2. Build it (PC session)

New files only: `Source/Summit8000/Embed/`, `Combined.bat`,
`combined_app.py`, `Tests/embed/`, `embed-credits.json`
(the terrain and snow credits shown on screen), `embed-viewpoints.json` (starting views) and this file.
No existing file was changed. Two steps are needed:

1. In `Source/Summit8000/Summit8000.Build.cs`, add this line after the
   `PublicDependencyModuleNames` line:

   ```csharp
   PrivateDependencyModuleNames.AddRange(new string[] { "WebBrowser", "Slate", "SlateCore", "Json", "Landscape" });
   ```

2. Close every running viewer window (they lock the module), then build as usual:
   `Build.bat Summit8000Editor Win64 Development -project=C:\Milo\summit8000\unreal\Summit8000.uproject`

No change to `Summit8000.uproject` should be needed: the code uses the engine's `WebBrowser` module
directly, not the Web Browser plugin. If the build or the log says otherwise, enable the plugin and
write that down here.

If it does not compile, please send the first errors word for word. Without `-S8KEmbed` the code
stays idle, so `Fly.bat`, the renders and the build scripts should behave as before.

## 3. Run it

Double-click `Summit 8000.bat` (or `Combined.bat`, which does the same): the floating glass, on the globe.
Name a mountain to open on it instead, and a layout for the docked panels: `Combined.bat K2`,
`Combined.bat K2 right+top+left`. The page gets `start=live` in its address only when a mountain was named.

Unreal shows nothing for a while after the double-click. A second one in that time, or later while the app is
open, says so and closes by itself after six seconds. A start with words after it, as in the tests, may run beside
another.

It starts a web server
for the panels and then the viewer (`combined_app.py`), and stops that server when the viewer closes. Keep
its small black window open while you use the app.

The server takes the first free port from 8000 up, answers only on this PC, serves only this folder, and
lets the browser keep nothing, so an old page with old hazard screens cannot come back. It never joins a
server that is already running, not even one with this page: that one may be from another folder, may let
old pages be kept, and may stop at any moment. It says which ports it passed over and leaves them alone.
Plans and settings saved in the app belong to the port they were saved on, so on another port they are not
shown; they come back when the app is on that port again.

| In the 3D view | |
|---|---|
| Hold a mouse button and move | look round |
| W A S D, E, Q, wheel, Left Shift | fly, as in `Fly.bat` (click the 3D view first if a panel has the keyboard) |
| Short left click | pick a point |

Console: `s8k.Embed.Open`, `s8k.Embed.Close`, `s8k.Embed.Reload`,
`s8k.Embed.ShrinkView 0` (3D view full size behind the panels), `s8k.Embed.DrawUnplaced 1`.
Command line: `-S8KEmbed`, `-S8KPanels=right+top`, `-S8KWebUrl=http://127.0.0.1:8000/summit8000/`.
Log lines start with `LogS8KEmbed`; page errors are included.

## 4. Test checklist

Do them in order; each depends on the ones before.

1. It compiles. Note any change that was needed.
2. `Fly.bat` still works as before.
3. `Combined.bat Everest right+top`: the two panels show the web tool, and the 3D view fills the rest, undistorted.
4. The top panel says "3D HOST CONNECTED". This proves messages in both directions, including the
   JSON string through the bound function.
5. The peak list in the top panel opens. The panel is only 64 high, so the list must be able to
   extend below it.
6. Choose K2. The notice appears, the level opens, the panels survive the load, and within about 10
   seconds the top panel says connected again.
7. Start with `Combined.bat K2`: the panels switch to K2 rather than the viewer switching to Everest.
8. Choose Lhotse from Everest: no level loads, and the camera moves to Lhotse.
9. With `right+top+bottom`, move the clock. The sun moves. For Everest at 12:00 Nepal time it is
   roughly south.
10. `s8k.Embed.DrawUnplaced 1`, then choose another route and come back: line and camps sit on the
    ground, stay there as the camera moves, and go faint behind ridges.
11. Short click on a slope west of the summit: the top panel shows a pick with "km W".
12. Look, fly, then type in a panel's text box, then click the 3D view and fly again.
13. Frame rate with and without `-S8KEmbed`, at the same camera position.
14. Double-click `Summit 8000.bat`: floating glass, on the globe. Double-click again: the second window says that
    it is already open and goes away, with one viewer and one server running. Close the app: nothing is left.
15. With it open, start `Combined.bat K2 right+top`: this one says port 8000 is in use, takes 8001, and works.

**Self-test.** `Combined.bat Everest right+top selftest` runs by itself for a few minutes and writes
`SELF TEST PASS` or `FAIL` lines to the log, then `SELF TEST finished`. It covers items 4, 6, 8, 9
and 11, checks that every route point finds the ground, flies the camera, and measures the frame rate.
It changes the peak through the page's own list. Still for a person: how it looks, whether the
drop-down list opens fully (5), the keyboard and mouse themselves (12), and the starts (14, 15).

The self-test also saves pictures in `Saved/S8K/`: `embed-k2-collar.png` on K2, then on Everest
`embed-hazards.png`, `embed-wisps.png`, `embed-collar.png`, `embed-sea.png`, `embed-closed-in.png` and `embed-clear.png`.
In the overlay layout the names start with `overlay-`.

**Glass test.** `Combined.bat Everest glasstest` floats one see-through web page over the 3D view
instead of the docked panels, and after about 8 seconds saves `Saved/S8K/embed-glass.png`.

| Question | How to tell |
|---|---|
| Is the page transparent? | The mountain shows between the panels |
| Is the tint right? | Near the top of each upper panel, the left third is over white and the middle third over black. The colours should match the values printed on that panel, within 3 of 255 |
| Does blur work? | In the lower row the edge between white and black is soft |
| Do clicks in the clear area reach the mountain? | By hand: a short click there logs `Picked ...`; "Click me" adds to the page's count |
| Which Chromium? | Printed on the page, and in the log after `GLASS page:` |

## 5. What was checked, and where

- `node --test summit8000/unreal/Tests/embed/embed.test.mjs` compiles the real
  `S8KEmbedProtocol.cpp` and the headers `S8KEmbedMath.h`, `Hazards`, `Level` and `Flight` with stand-in Unreal types and runs them against the
  web tool's real `bridge.js`. Seventeen tests passed on Linux on 30 December 2026: handshake, state both
  ways, two panels, page reload, bad messages, sun angles (largest error 0.2 degrees over a year at
  Everest and K2), Lhotse's position, hazards, opening a mountain, and flyovers. It needs Node and g++.
- `python -m unittest summit8000/unreal/Tests/embed/test_combined_app.py`: eight tests of the launcher, passed on
  Linux. An earlier version with fewer tests also passed on the owner's PC. There, with 13 old servers on port 8000, it took 8001, left nothing behind after
  closing, and two at once took two ports. That was with a stand-in for the viewer.
- The same host code was run by hand against the whole web app in headless Chromium, top and right
  panels. A host already on K2 pulled the panels to K2; choosing Everest delivered the route, five
  markers, camera and sun; a pick appeared in the top bar.
- The other files were only type-checked against hand-written stubs. That finds typing mistakes. It
  does not show that they compile against Unreal, and nothing about how they behave.
- Most class and function names were read in Epic's 5.9 API pages. Not found there, so from
  memory: `FJsonSerializer`'s functions, default arguments, and all behaviour listed below.

## 6. Unknowns to answer on the PC

| Question | If the answer is no |
|---|---|
| Does a bound `UFUNCTION` taking an `FString` receive the page's text unchanged, up to 1 MB? | Tell both other sessions the real limit |
| Do Slate widgets added to the viewport survive `OpenLevel`? | `Tick` adds them again when they have lost their parent; check that works |
| Does changing `SplitscreenInfo` shrink the view without artefacts? | `s8k.Embed.ShrinkView 0` |
| Does the browser's drop-down list draw outside its own widget? | Make the top panel taller |
| Is mouse look limited to a held button, with the cursor visible? | Tell the integration session what happens |
| Does a click on the 3D view take the keyboard back from a panel? | As above |
| Does `ALandscapeProxy::GetHeightAtLocation` work in `-game`? | Points are not drawn and the log says so |
| Is the 3 m clearance enough to keep lines out of the ground close up? | Raise it in `DrapeAll` |

## 7. Requests to the other sessions

To the PC session (its answers of 30 December 2026 are built in):

1. Route actors are tagged `S8KRoute` and `S8KRouteLabel`; the combined app hides both when a level
   opens. The fly camera's R and T keys can bring them back, which would draw the route twice.
2. The Landscape is up to about 40 m low under the icefall mesh, so points there rely on tracing the
   mesh. Whether it can be traced is not tested: check that a point in the icefall sits on the ice.
3. Traces pass through every static mesh except the icefall, so the plume and the outer ring cannot
   block a pick whatever collision they have.

Agreed order from the creative director, 30 December 2026: routes and camps, then the floating glass
layout, then hazard cells. The marks and notes follow `design/glass/tokens.css` and its instructions:
circles are people, squares are camps, hollow means estimated or derived.

From the web tool session, in place since 30 December 2026 (protocol version still 1). The host reads:

- `route.waypoints[]`: `placed`, `positionVerified`, `placement` (`sourced`, `derived`, `unverified`).
  Anything without `placed: true` is not drawn. Anything but `sourced` is drawn hollow. Sourced does
  not mean verified.
- `route.lines[]`: each piece is drawn on its own and never joined to the next. `kind: "mapped"` is
  drawn as the route; any other kind as thin grey dashes. `linePlaced` and `polyline` are used only
  when `lines` is missing.
- `route.notPlaced[]`: counted for the "camps not shown" note. `basis` and `attribution` appear in the
  full credits.
- `markers[].sample`: drives the SAMPLE DATA note, which goes when no marker is a sample.

Mapped lines exist for Everest (both routes), Lhotse to Camp 3, Manaslu, K2, Broad Peak, Annapurna and
Gasherbrum I and II, some of them only part of the way. The other six routes have none.

Still for BRIDGE.md: after `hello` the host also sends a `state` snapshot with the original stamps, so a
page that reloads alone recovers; and it passes messages to `summit8000Receive` as a JSON string, which
section 3 allows, so page text is never run as script. For review: `cloudLook` (section 8a) and
`glassRects` (section 9).

## 8. Packaged version (design, not built)

Two programs are needed today because the web tool cannot be opened as plain files: browsers refuse
ES modules and `fetch` from `file://` (known for Chrome, not tried in Unreal's browser).

Plan: serve the files from inside the app with the engine's `HttpServer` module.

- `FHttpServerModule::Get().SetListenerBindAddress(Port, "127.0.0.1")`, new in 5.9, keeps the server
  off the network. Then `GetHttpRouter(Port, true)`, one GET route, `StartAllListeners()`.
- Serve only `index.html`, `app/`, `core/`, `data/` and `terrain/`. Refuse any path containing `..`,
  and send the right content type: `text/javascript` for `.js`, or modules will not load.
- Try the next port if one is taken, and pass the result to the panels in place of `-S8KWebUrl`.
- Copy those folders into the package with `DirectoriesToAlwaysStageAsNonUFS`, and read
  `peaks.json` from there: `LoadPeaks` now reads `../data/peaks.json` beside the project.
- Terrain credits and licence terms must be checked before a package is given to anyone else.

Do this after checklist items 1 to 12 pass with the Python server.

## 8a. Cloud controls

Written for the owner's request of 30 December 2026: cloud like a photograph of K2 with a bank round
its middle, and a control for how much. Built and seen: all five looks
in both layouts, on Everest and K2. The looks and heights come from
`AS8KSkyController::SetCloudLook`; the host adds easing (about two seconds) and the message.

To try it before the page has controls: `s8k.Embed.Cloud collar 0.5` in the console. Looks: `clear`,
`wisps`, `collar`, `sea`, `closed-in`; the amount runs from 0 to 1.

### Message `cloudLook` (page to host)

Additive, protocol version stays 1. It replaces the last one; keep the newest and send it again to a
host that joins, as for `route`.

```json
{ "look": "collar", "amount": 0.5, "baseM": 6811, "depthM": 1000 }
```

- `look`: one of the five names. `amount`: how much of that look, 0 (none) to 1; 0.5 is the look as
  designed. A page slider can show it as 0 to 100 %.
- `baseM` and `depthM` are optional, in metres above sea level and metres. Leave them out when a look
  is picked: the host works them out from the peak's summit, and again when the peak changes. Send
  `baseM` only once the user moves the height slider, and drop it when they pick another look or peak.
- `{}` hands the cloud back to the weather scenario. Choosing a weather scenario does the same, so
  the page should then forget its `cloudLook` too and send `{}`.
- Weather scenarios use the same looks: `clear` is clear, `jet-wind` is wisps, `valley-cloud` is sea,
  `storm` is closed-in at 0.7.
- The host lists the capability `cloudLook`. Hide the controls when it is missing.

The bank round the summit needs the PC session's new cloud material: K2 first, the others later. The
note "Cloud and weather look are illustrative, not a forecast" is always on screen.

## 8b. Weather that changes by itself

**Agreed on 31 December 2026. The page side is built and tried with the mock host; the Unreal side is not
built.** Asked for by the owner. In the 3D view a play button moves
slowly through clear, building, storm, clearing and back. The page has the only clock; the host draws.
It is a picture of weather, never a forecast, and no number in the tool is read from it.

### Message `weatherLook` (page to host)

Additive, protocol version stays 1. The host lists the capability `weatherLook`; without it the page
shows no play button. Overlay layout only, not the docked panels.

```json
{ "phase": "storm", "look": "closed-in", "amount": 0.7, "baseM": 6400, "snow": 0.8, "wind": 0.6,
  "windFromDeg": 270, "grey": 0.9, "overSeconds": 6 }
```

- `phase`: `clear`, `building`, `storm` or `clearing`; a name to show, it decides nothing.
- `look`, `amount` and `baseM` as in `cloudLook` (section 8a). `baseM` is left out unless the user had
  set a height: the host works it out from the peak.
- `snow`, `wind` and `grey` run from 0 to 1. `windFromDeg` is where the wind comes from, 0 to 360; the
  page sends 270 always, not a value from any forecast. `overSeconds` is 0 to 120.
- **Blending.** The host goes evenly from what it shows at that moment to the new values, in
  `overSeconds`, whatever it was doing.
- **The page always sends the whole set.** If a value is missing all the same, the host keeps its last.
  A message with a value out of range or of the wrong kind is refused whole.
- **`{ "hold": true }`** freezes everything where it is, also in the middle of a change. The next
  message without it goes on from there. To go on, or at a new speed, the page sends the same target
  again with the seconds that are left.
- A hold is sent alone, without any other field. A host that joins while the weather is held is sent the
  present target with `overSeconds` 0 first, then the hold.
- **`{}`** hands the sky back to the newest `cloudLook`, else to the weather scenario, in about 2 s.
  Until then a `weatherLook` covers both: they are kept, not drawn. When the user picks a look, a
  scenario or moves a slider, the page sends `{}` first and then `cloudLook`.
- The page sends only at a change of step, speed, pause or stop, and repeats the newest message to a
  host that joins or reloads.

### The steps of one cycle at normal speed (120 s)

| At | Phase | Look, amount | Snow | Wind | Grey | Over |
|---|---|---|---|---|---|---|
| 0 s | clear | clear, 0.5 | 0 | 0.2 | 0 | 12 s |
| 30 s | building | collar, 0.5 | 0 | 0.4 | 0.3 | 12 s |
| 45 s | building | sea, 0.5 | 0 | 0.4 | 0.3 | 12 s |
| 60 s | storm | closed-in, 0.7 | 0 | 0.7 | 0.3 | 12 s |
| 66 s | storm | closed-in, 0.7 | 0.8 | 0.7 | 0.9 | 6 s |
| 90 s | clearing | collar, 0.5 | 0 | 0.8 | 0.9 | 6 s |
| 96 s | clearing | collar, 0.5 | 0 | 0.8 | 0.2 | 8 s |
| 105 s | clearing | wisps, 0.5 | 0 | 0.8 | 0.2 | 12 s |

Snow and grey begin when the closed-in cloud is about half there; the snow ends before the sun comes
back; the cloud thins from collar to wisps to clear. Half speed doubles every time, double speed halves it.
The figures are first guesses, to be judged by eye.

### Rules

- Off when the app opens; never started by a link or a saved state.
- An SOS or fall alert sends `hold`. The page shows "Weather paused: alert", and it goes on only by
  the person's click, never by itself.
- "Illustrative, not a forecast" stands on the picture while it plays, is paused or a look is chosen.
  The page puts it on the screen and into what the page saves; inside Unreal the page saves none itself. **A picture that the host saves must
  carry it too**, while a `weatherLook` or a `cloudLook` is in force.
- It also waits, and says why, when the page is hidden, after the computer slept and when the host is gone.
  It stops on another view or another peak.
- With "reduced motion" the page takes single slow steps, one round in 360 s, each change 30 s long: clear at
  0 s, collar 90, sea 135, storm 180 (snow 0.8 and grey 0.9 at once), collar 270, wisps 315.
- Later, not now: the same message driven by a real forecast, once the forecast check has passed.

## 9. The floating glass layout

This is what opens when no layout is named. `Combined.bat Everest overlay` shows one see-through page over the whole window
(`index.html?embed=overlay`). Built, and seen working in the
self-test and in pictures; not yet used by a person. The docked layout is unchanged.

- **Blur.** The page cannot blur a scene it does not paint, so Unreal draws a background blur under
  each glass shell, from rectangles the page sends.
- **Clicks.** A browser widget takes every click on its rectangle, clear or not. The host makes the
  page clickable only while the cursor is over one of the page's rectangles; elsewhere the mouse
  belongs to the 3D view. While a button is held nothing switches, so drags are not cut off.
- **Until the page sends rectangles**, the host uses `viewportRect`: everything outside the clear area
  is clickable, nothing is blurred.

### Message `glassRects` (page to host), sent by the web tool since 30 December 2026

Additive, protocol version stays 1. A host that does not know it ignores it. Sent when the page
becomes ready and whenever a shell appears, moves, resizes or goes away; it replaces the last one. The
page keeps the newest and sends it again to a host that joins, as it does for `viewportRect`.

```json
{ "windowWidth": 1920, "windowHeight": 1080,
  "rects": [ { "x": 24, "y": 24, "width": 860, "height": 56, "radius": 28, "blur": true } ],
  "notes": { "x": 24, "y": 1056 } }
```

- CSS pixels from the page's top left. At most 32 rectangles.
- `rects` must include **every** area that should take clicks, open menus and dialogs included. Use
  `blur: false` for areas without glass, such as plates.
- `radius` is the shell's corner radius. The page's own tint and edges are drawn by the page.
- `notes` is where the bottom left corner of the host's notes goes. Keep the area above it clear, about
  100 px high and as wide as you can (the floating layout uses two long lines, three with hazards): the notes must never be covered. They hold what applies now (sample
  data always first), the standing caution and the credits. Once the host is connected, please hide
  the page's own line "Terrain is drawn by the 3D host in this area", which sits in the same corner. Clicking the credits opens
  the full text above them for as long as the user wants it.
- The host's `hello` lists the capability `glassBlur`. The page can switch to `data-glass="full"` when
  it sees that, and stay on `lite` otherwise.
- Please do not send during an animation at full rate; ten a second is enough.

## 10. The globe in the floating glass layout

Overlay only; docked panels still open on Live. Written against the mock host, not yet run in Unreal.
The code is `app/hostCover.js`; `tests/browser/19-overlay-globe.js` plays every case below.

**When it opens.** `?embed=overlay` alone opens on the globe. `&start=live`, `&route=<id>`, `&peak=<id>` or an
address with a view (`#/hazards`) opens on the mountain instead. `&globe=flat` draws a flat map in the globe's
place; the page does so by itself without WebGL or when the browser takes the WebGL context away.

**What the host sees while it is open.** The page is opaque and wants every click.

| Message | Content |
|---|---|
| `glassRects` | one rectangle, the whole window, `blur: false` |
| `viewportRect` | `visible: false` |
| `route` | `routeId: null`, no line, no waypoints: this also clears a host from before `routeId: null` was read |
| `markers` | none |
| `hazardCells` | none, `status: "working"`, the reason that the layer is switched off, and `notChecked` |
| `state` | `routeId: null`: the host draws no line and no camps, and no page takes it for a choice, and `layers` with `hazards: false`. The user's own setting of the layer comes back on leaving |

**What does not close it.** The first `peakId` a host sends, every `state` with `"snapshot": true`, and the same
peak again, however late. **What does:** a `state` without `snapshot`, newer than what the page holds, with
another peak than this host named before. That is what `OnNewWorld` sends when a level is opened in Unreal.

**When a peak is chosen on it.** After the flight the page sends the new `peakId`, `routeId` and `now`, but not
its `camera`, then the route, the camps and the team. It stays opaque, saying "Opening K2...", until the host
stands on that peak. Then it sends its camera, and becomes see-through once the host has read that. After 30
seconds it says what is wrong and offers Live over an opaque ground; the picture comes through by itself if the
level arrives later. With more than one host it waits for all of them.

How the page knows, with a host that does not list `level`: it sends a `ping` after the choice. Once that is answered the host
has read the choice, and it sends no `cameraChanged` while a level loads, so the next one comes from the new
level. Lhotse and Everest share a level, so for them the answer to the `ping` is enough. **Keep both true:**
messages are answered in order, and `cameraChanged` is sent once a new level has settled unless a page's camera
was applied to it.

**A host that lists `level` in its `hello`** (section 1 describes the message) is taken at its word instead, and
the ping is not used to judge it. Only `ready` for the peak chosen on the globe uncovers the picture: the `ready`
for the level that is open at the start, or for any other mountain, does nothing. On `failed` the page stays
covered and shows the `reason`.

## 11. Flyovers

Agreed with the web tool session on its proposal of 30 December 2026. Written, not compiled. The example is
`app/embed/flight-example.json`. Additive, protocol version stays 1; `flight` is listed in `hello`.

`flight` (page to host):

```json
{ "id": "follow-everest-south-col-1", "peakId": "everest", "action": "play", "closed": false, "speed": 1,
  "fov": 38, "poses": [{ "t": 0, "positionKm": [-11.943, 1.7964], "altM": 6886.5, "targetKm": [-6.7623, 1.5222], "targetAltM": 5300.4 }] }
```

- `action` is `play`, `pause` or `stop`. `poses` come with a new `id` only: 2 to 400, `t` in seconds at speed 1,
  rising from 0, an hour at most. A bad list is refused whole.
- The same `id` without poses changes the running flight: `action`, `speed` (0.1 to 10) and `fromT`. `play` after the
  end starts again from the beginning.
- `closed` flights go round until they are stopped. If the last pose is not the same as the first, the way back
  takes one average step.
- `fov` (added by the host side, optional) is the lens up and down the view in degrees, 10 to 90. Without it 38 is
  used, which is what the page's own view has.
- The camera follows a smooth curve through the poses. The times carry the easing; none is added.

`flightAt` (host to page), four times a second while it plays and at every change:
`{ "id", "t", "state": "playing" | "paused" | "ended" | "stopped", "reason" }`. Reasons with `stopped`: `user` (the
mountain was clicked or a flying key pressed), `page`, or plain words, such as "its mountain is not open".

What the host adds:

- **Ground.** Before the start the whole path is checked against this viewer's own, finer terrain. Where it comes
  within 100 m the path is lifted, gently and ahead of time.
- **Start.** From within 3 km the camera glides onto the path in 1.5 seconds; from further away it cuts.
- **Notes.** The standing notes are drawn whatever the camera does, and stay all through a flight. Mountains can
  only be flown once their level is `ready`. Another view or mountain chosen during a flight stops it.
- `cameraChanged` goes on as usual during a flight.

Agreed with the web tool session on what the messages above leave open:

1. **Reloaded page.** The host may still hold an old flight, and new poses under an id it knows are ignored. The page
   puts random letters in every id. Only the first 64 characters of an id count, and `flightAt` gives back no more.
2. **`play` at the very end.** After `fromT` has placed a flight at its end, `play` alone ends at once, so the page
   sends `fromT: 0` with it. After a flight has `ended` by itself, `play` alone starts again.
3. **A host that joins or restarts in mid-flight.** The page sends the flight anew, with a new id and `fromT`. A host
   already flying glides onto it for 1.5 seconds. **Wait for that host's `level` `ready` for the same peak first.**
   Before that it answers `stopped`, "its mountain is not open", and by point 4 that would stop the other host too.
4. **Two hosts.** The page follows the first to answer, and a stop at either stops both. If only one lists `flight`,
   both are led by `state.camera`.
