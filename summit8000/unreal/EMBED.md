# The combined app: web panels docked in the Unreal window

Status, 30 December 2026: **compiled and started in Unreal 5.9 by the PC session; not yet
used by a person.** Results so far:

- Compiled first time at commit 4825125 with only the `Build.cs` line in section 2. No `.uproject`
  change was needed.
- `Combined.bat Everest`: both panels loaded their pages, 14 peaks were read, one Landscape was
  found and 20 saved route actors were hidden.
- Messages pass both ways (read from the log, not from the screen): the page sent its route, which it
  does only after receiving the host's `ready`. All 9 route points were left out for want of a
  `placed` mark, as designed.
- Seen in a window capture (Everest, right and top): both panels draw cleanly, the 3D view fills the
  rest undistorted, the top panel says "3D HOST CONNECTED", and three sample team markers and the
  captions are drawn. Checklist items 1, 3 and 4 pass.
- While a level is open in a viewer, the build scripts cannot save that level. Close the combined app
  before rebuilding the same peak.
- Not yet checked: choosing a peak, the sun, picks, flying, frame rate, `Fly.bat`.
- From Git Bash, `cmd /c Combined.bat` fails. Double-click it or use PowerShell.

The code was written by the integration session, which has no access to Unreal. Section 5 says what
was tested elsewhere.

## 1. What it does

The web tool's panels sit at the edges of the Unreal window and the 3D view fills the space left.

- Choosing a peak in the top panel opens that peak's level. Opening a level from Unreal makes the
  panels follow it.
- The scenario clock moves the sun (through `AS8KSkyController::SetTime`).
- The route line, camps and team markers are placed on this viewer's own ground and drawn over the
  3D view. Altitudes appear only in labels. What is behind a ridge is drawn faint.
- A short left click on the mountain sends that point to the panels. Moving the camera updates the
  panels' camera readout.

**The peak and route selectors are only in the `top` panel**, so the default is `right+top`. A right
panel alone cannot change the peak.

Not in this version: the transparent overlay layout, hazard cells (received and counted on screen,
not drawn), and any packaged build.

**Routes will not appear yet.** Only waypoints marked `placed: true`, and a line marked
`linePlaced: true`, are drawn. The web tool does not send those marks yet (section 7). The screen
says how many points were left out. To test the drawing before then, type
`s8k.Embed.DrawUnplaced 1` in the console and choose another route or peak; those points are
labelled "NOT PLACED, test only".

## 2. Build it (PC session)

New files only: `Source/Summit8000/Embed/`, `Combined.bat`, `Tests/embed/` and this file.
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

`Combined.bat`, or `Combined.bat K2 right+top+left`. It starts the web server
(`python -m http.server 8000` in `C:\Milo`) and the viewer.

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
3. `Combined.bat`: the two panels show the web tool, and the 3D view fills the rest, undistorted.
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
14. Stop the web server, start the viewer, then start the server: the panels appear by themselves.

**Self-test.** `Combined.bat Everest right+top selftest` runs by itself for a few minutes and writes
`SELF TEST PASS` or `FAIL` lines to the log, then `SELF TEST finished`. It covers items 4, 6, 8, 9
and 11, checks that every route point finds the ground, flies the camera, and measures the frame rate.
It changes the peak through the page's own list. Still for a person: how it looks, whether the
drop-down list opens fully (5), the keyboard and mouse themselves (12), and the server starting
late (14).

The self-test also saves a picture of each weather look, with the marks and notes, as
`Saved/S8K/embed-clear.png`, `embed-valley-cloud.png`, `embed-jet-wind.png` and `embed-storm.png`.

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
  `S8KEmbedProtocol.cpp` and `S8KEmbedMath.h` with stand-in Unreal types and runs them against the
  web tool's real `bridge.js`. Six tests passed on Linux on 30 December 2026: handshake, state both
  ways, two panels, page reload, bad messages, sun angles (largest error 0.2 degrees over a year at
  Everest and K2) and Lhotse's position. It needs Node and g++.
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

For the overlay layout, later: whether the browser can be transparent, and whether clicks pass
through it to the 3D view.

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

To the web tool session, all additive, protocol version stays 1:

1. `route` waypoints: `placed` and `positionVerified` (booleans). Please also say what "placed" is to
   mean. If it means `positionVerified`, only four summits and no camps would be drawn.
   The creative director proposes: sourced or derived in the camp-positions research, and within
   150 m of the listed height on the ground. It does not mean verified. Please also send
   `placement`: `"sourced"` or `"derived"`; anything but `"sourced"` is drawn hollow.
2. `route`: `linePlaced` (boolean) and `basis` (short text: what the line is, and any credit it
   needs, such as OpenStreetMap's). `app/bridge.js` strips fields it does not know, so they are
   needed there as well as in `routeScene`.
3. `markers`: `sample` (boolean), so the 3D view can label sample positions itself.

Two host behaviours worth adding to BRIDGE.md: after `hello` the host also sends a `state` snapshot
with the original stamps, so a page that reloads alone recovers; and it passes messages to
`summit8000Receive` as a JSON string, which section 3 allows, so page text is never run as script.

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
