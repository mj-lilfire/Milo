# Bridge protocol: web tool <-> Unreal viewer

For the session building the Unreal side on the PC. The web side is `summit8000/app/bridge.js`
(owned by the cloud session; do not edit it from the PC, note problems in `unreal/NOTES.md`).

Status when written: the web side passes its unit tests in Node, and a small test page using
the bridge was exercised in headless Chrome inside `app/embed/mock-host.html`, a browser stand-in
for Unreal (both the fake binding and `BroadcastChannel`). Nothing here has been run inside
Unreal. The app shell now uses the bridge (section 8); that wiring was exercised in headless Chrome
against the same mock host, in both layouts, and likewise has not been run inside Unreal.

## 1. What is verified and what is not

Verified from Epic's documentation (dev.epicgames.com, Unreal Engine 5.9 pages):

- `SWebBrowser::BindUObject(Name, Object, bIsPermanent)` exposes a UObject to the page as
  `window.ue.{name}`. "All object names, function names, and property names will be converted to
  lower case when bound on the javascript side."
- `SWebBrowser` / `UWebBrowser::ExecuteJavascript(ScriptText)` runs script in the page.
- `OnConsoleMessage` reports page console output.

Not verified. The design does not depend on any of these; confirm each on the PC and record the
answer in `unreal/NOTES.md`:

1. Whether the browser widget can be transparent over the 3D viewport, and whether mouse input
   over a transparent area reaches the viewport. `embed=overlay` needs both. `embed=panel` needs
   neither: start with it.
2. How a bound function returns a value to JavaScript. The page ignores return values.
3. Any WebSocket server inside Unreal. Not needed for the embedded app. The linked two-window mode
   needs a relay that forwards each text frame to the other clients; nothing provides one yet.
   (A page retries a lost relay after 0.5 s, doubling to 15 s; the delay returns to 0.5 s only
   after a connection has stayed open for 10 s.)
4. Which UFUNCTION signature a bound function needs for one string argument, and the largest
   string that survives the call. The page sends up to 1,048,576 characters per message (large
   ones are `hazardCells`, up to about 900,000 characters, and `route`). If the call cannot carry
   that much, tell the cloud session the real limit: the page's limits must be lowered to match.
5. The largest script `ExecuteJavascript` accepts, and the Chromium version of the widget (the
   call form in section 3 needs Chrome 66 or later).
6. How the packaged app serves the web files. The tool is ES modules plus `fetch`; in Chrome these
   do not load from `file://`. Not checked for Unreal's browser. Expect to need `http://127.0.0.1`.
7. Whether `window.ue` exists before the page's scripts run. The page copes either way: it checks
   every 250 ms until the binding appears.
8. Whether several browser widgets share one browser context (so `BroadcastChannel` works between
   them). The page does not rely on it: Unreal relays between widgets (section 4, rule 5).
9. Whether `window.devicePixelRatio` in the widget matches Unreal's DPI scale. Needed to convert
   `viewportRect` to physical pixels.
10. Axis orientation of the imported Landscape (which Unreal axis is north). See section 6.

## 2. Layouts and URLs

`<base>` is wherever the web files are served from (open item 6).

| Layout | Widgets | URL |
| --- | --- | --- |
| Docked panels | one widget per edge | `<base>/index.html?embed=panel&panel=left` (also `right`, `bottom`, `top`) |
| Overlay | one widget over the whole window | `<base>/index.html?embed=overlay` |
| Standalone browser | none | `<base>/index.html` |

In both embedded layouts the page does not create its own 3D view. In overlay the page reports
where its centre hole is with `viewportRect`. Use only the panels you want; each is a full page.
What each panel shows, and which page sends the scene data, is in section 8.

In overlay the page opens on its globe unless the address has `start=live`, `route=`, `peak=` or a view
(`EMBED.md`, section 10).

Optional query: `bridge=auto|ue|broadcast|websocket|none` (default `auto`: embedded pages use
`window.ue` and also `BroadcastChannel`), and `ws=ws://host:port/path` with `bridge=websocket`.

## 3. Exact JavaScript names

Page to Unreal. Bind one object under the name `summit8000` with one function taking one string:

```js
window.ue.summit8000.postmessage(jsonText)   // lower case, as Unreal binds it
```

A UObject bound as `Summit8000` with a function `PostMessage` gives exactly these names.

Unreal to page. Run this through `ExecuteJavascript`, with the message JSON pasted in as an object
literal (no quoting or escaping needed):

```js
window.summit8000Receive&&window.summit8000Receive({"v":1,"type":"ready","seq":3,"source":"unreal","time":1798560000000,"payload":{}});
```

`summit8000Receive` also accepts the JSON as a string. The guard matters: the function exists only
after the page's bridge has started, so do not send anything to a widget before that widget has
sent its first message.

Page console output (`OnConsoleMessage`) is for logs only, never for messages.

## 4. Envelope and rules

Every message, both directions, UTF-8 JSON:

```json
{ "v": 1, "type": "state", "seq": 42, "source": "unreal", "time": 1798560000000, "payload": {} }
```

- `v`: protocol version, the integer 1. Ignore any other value.
- `type`: one of section 5. Ignore types you do not know. Ignore unknown fields.
- `seq`: integer from 0 to 2^50 (1,125,899,906,842,624). **Before sending, set
  `seq = max(own last seq, highest seq accepted) + 1`.** A sender's numbers must never repeat or
  go down. A received `seq` more than 2^32 (4,294,967,296) above your own counter is not
  believed: drop that message and do not adopt its number (rule 1). Without this, one bad number
  would push every counter to the ceiling and stop all sync until everything is reloaded.
- `source`: sender id, 1-64 characters of `A-Z a-z 0-9 _ . : -`. Use `unreal`. Page ids look like
  `ui-4f9k2x1a` or `panel-left-7c0d93bq` (a docked panel's id names its panel) and change on every page load. A source is data: `__proto__`
  and `constructor` match the pattern, so keep peers in a real map, never as fields of an object.
- `time`: sender clock, milliseconds since 1970-01-01 UTC, a number.
- `payload`: an object.

Rules for the Unreal side:

1. Parse with a JSON parser. Never execute received text. Drop anything over 1,048,576 characters,
   anything that does not parse, any message whose `source` is your own or does not match the
   pattern above, and any message whose `seq` is not an integer from 0 to 2^50 or is more than
   2^32 above your own counter. Pages apply the same checks to what Unreal sends.
2. Handshake. On `hello` with `reply` not true: send `hello` with `"reply": true`, then `ready`.
   On `hello` with `reply: true`: nothing. Unreal does not need to speak first; it may send its own
   `hello` (with `reply: false`) and `ready` after a level reload so pages send everything again.
3. After Unreal's `ready`, a page sends a `state` snapshot plus its newest `route`, `markers`,
   `hazardCells` and `viewportRect`, then changes as they happen. A page sends nothing but
   `hello`, `ready`, `ping`, `pong` and `error` before it has seen a `ready`. Send `role: "viewer"`
   in every `hello`: when another page becomes ready (role `ui` or `panel`) a page sends only the
   `state` snapshot, so with four panels a joining host receives each page's scene data once and a
   joining panel causes no scene data to be re-sent. Each page that holds scene data sends its
   own copy; Unreal keeps the newest of each type. A peer that says `ready` without ever having
   said `hello` has no known role and is sent the scene data too.
4. Answer every `ping` with `pong` carrying the same payload. Pages ping every 5 s and forget a
   peer that has been silent for more than 16 s (they then stop sending until it says `hello` again).
   A page knows the 3D host is present from a peer with role `viewer`; other pages being alive
   does not count. A page remembers at most 16 peers and, when full, forgets the one heard from
   longest ago that is not a `viewer`.
5. Hub duty with more than one widget: pass every message received from one widget, unchanged, to
   every other widget (`ExecuteJavascript` on each). Pages drop duplicates and never re-send a
   patch they received, so this cannot loop.
6. State is last-writer-wins per key. Keep `(seq, source)` for each key. Apply a value only if its
   stamp is greater: higher `seq`, or equal `seq` and `source` later in plain string order. The
   stamp is `payload.stamps[key]` when it is a valid `[seq, source]` with `seq` from 0 to the
   envelope's `seq`, otherwise the envelope's `seq` and `source`. A page that receives an older
   stamp keeps its value and raises an `ignored` event with reason `stale` and both stamps (the
   app shell writes these to the page console at info level). If a change made in Unreal
   does not show in the pages, the usual cause is that Unreal skipped the `seq` rule.
7. Never send a `state` patch in response to one you received. Send `state` only for a value the
   user changed inside Unreal. For camera movement use `cameraChanged`.
8. Pages validate everything. A message with a wrong shape is dropped whole; an invalid key in a
   `state` patch is dropped on its own.
9. Size. A whole message is at most 1,048,576 characters. A page refuses to send a payload whose
   JSON is longer than 1,048,320 characters (256 are kept for the envelope); the page that tried
   is told at once and the previous `route`, `markers`, `hazardCells` or `viewportRect` stays in
   force.

## 5. Message types

Payloads only; wrap each in the envelope. Positions follow section 6.

`hello` (both ways)

```json
{ "role": "viewer", "capabilities": ["pick", "cameraChanged", "viewportRect"], "protocol": 1, "reply": false, "app": "summit8000-unreal" }
```

`role` is `ui`, `panel` or `viewer` (Unreal is `viewer`). `capabilities` is informational.

`ready` (both ways): `{}`

`state` (both ways). A patch: only the keys that changed. Any key except `layers` may be `null`;
`layers` is always an object.

```json
{ "patch": {
    "peakId": "everest",
    "routeId": "everest-south-col",
    "now": "2026-05-20T03:00:00.000Z",
    "selectedMemberId": "m2",
    "layers": { "route": true, "tracks": true, "hazards": false, "wind": false, "camps": true },
    "camera": { "positionKm": [-6.0, -2.0], "altM": 9600, "targetKm": [0, 0], "targetAltM": 8000 },
    "sun": { "azimuthDeg": 95.0, "elevationDeg": 12.5 },
    "weatherScenario": "jet-return" } }
```

`now` is the scenario clock, ISO 8601 UTC in exactly the form `YYYY-MM-DDTHH:MM:SSZ` or with one
to three decimals of seconds (`2026-05-20T03:00:00.000Z`); no other offset or layout is accepted,
and the same holds for `time` and `fixTime` in `markers` (an invalid one is left out). The id and
name strings are 1-64 characters without control characters. `sun.azimuthDeg` is degrees clockwise from north,
`elevationDeg` is degrees above the horizon (-90 to 90). `layers` maps layer name to on/off (at
most 32 names, each a lower-case letter followed by up to 31 letters, digits or `-`); the names
above are the web tool's current set and more may appear. Snapshots add
`"snapshot": true` and `"stamps": { "peakId": [17, "ui-4f9k2x1a"], ... }` (rule 6).

`route` (page to Unreal). Replaces the previous route. `routeId: null` with empty arrays clears it.

```json
{ "routeId": "everest-south-col", "peakId": "everest", "name": "South Col / Southeast Ridge (Nepal)",
  "polyline": [[-5.21, 2.38, 5364], [-2.87, 0.59, 6065], [0, 0, 8849]],
  "waypoints": [{ "id": "c1", "name": "Camp 1 (top of Khumbu Icefall)", "kind": "camp", "positionKm": [-2.87, 0.59], "altM": 6065 }] }
```

`polyline` points are `[xKm, yKm, altM]`, at most 10,000. `kind` is `basecamp`, `camp`, `feature`
or `summit`.

`waypoints` holds only waypoints whose position is sourced or derived and that stand on the web
tool's terrain, each with `placed: true`, `placement` (`"sourced"`: read from a named map object or
page, not surveyed; `"derived"`: an estimate worked out on a mapped line), `positionVerified` and
`position`. Every other waypoint is in `notPlaced` with `id`, `name`, `kind`, `altM` and `reason`
and no position; do not draw it at a guessed place. `lines` holds the mapped route line as one `{
"kind": "mapped", "points": [...] }` per unbroken piece. Draw each piece on its own and never join
two pieces, or two waypoints, with a line. `polyline` repeats the longest piece for a viewer that
reads only that field. `linePlaced` is false and both are empty when no line is mapped. `basis` is
the line's description and credit; show it. The numbers in this example are illustrative.

`markers` (page to Unreal). Replaces the previous set. At most 500.

```json
{ "time": "2026-05-20T03:00:00.000Z",
  "markers": [{ "id": "m2", "label": "Member 2", "positionKm": [-1.2, 0.8], "altM": 7900, "estimated": true, "fixTime": "2026-05-20T02:42:00.000Z", "selected": true }] }
```

`estimated: true` means the position is interpolated or extrapolated, not a received fix, or that it
is a sample position made from a waypoint whose own position nobody could source. Draw it
visibly differently. A marker without the field is treated as estimated.

`hazardCells` (page to Unreal). Replaces the previous set. At most 30,000 cells, all in one
message (there is no chunking; a larger grid has to be thinned by the page before sending).

```json
{ "kind": "avalanche", "cellSizeKm": 0.03, "basis": "geometry-only, 30 m terrain, not an avalanche forecast",
  "cells": [[-1.23, 0.81, 6420, 0.7], [-1.20, 0.81, 6431, 0.4]] }
```

Each cell is `[xKm, yKm, altM, level]`, centre of a square of `cellSizeKm`, `level` from 0 to 1.
The page rounds every cell to 0.001 km, 1 m of altitude and 0.01 of level, which is what keeps
30,000 cells inside the message limit (about 900,000 characters at most). Show `basis` wherever
the cells are shown.

`viewportRect` (page to Unreal, overlay layout). Sent whenever the hole moves or resizes.

```json
{ "x": 320, "y": 56, "width": 1280, "height": 800, "dpr": 1.5, "windowWidth": 1920, "windowHeight": 1080, "visible": true }
```

CSS pixels from the top-left of the page; multiply by `dpr` for device pixels (open item 9).
`visible: false` means there is no hole at the moment.

`pick` (Unreal to page). The user clicked terrain in the 3D view.

```json
{ "positionKm": [-1.2, 0.8], "altM": 6400, "button": 0 }
```

`cameraChanged` (Unreal to page). Send while the camera moves (10 per second is plenty) and once
with `moving: false` when it stops. Pages store it as `state.camera` and do not send it back.

```json
{ "positionKm": [-6.0, -2.0], "altM": 9600, "targetKm": [0, 0], "targetAltM": 8000, "moving": false }
```

`level` (Unreal to page, optional; list `level` in `hello`). The peak whose level is open, being opened, or could
not be opened. See `EMBED.md`, section 10.

```json
{ "peakId": "k2", "status": "ready" }
```

`error` (both ways). Informational. Never reply to an `error`.

```json
{ "code": "unsupported-version", "message": "this peer speaks protocol version 1 only" }
```

`ping` / `pong` (both ways): `{ "id": 7 }`; the `pong` copies the `ping` payload.

## 6. Coordinates

Local kilometres, `x` = east, `y` = north. The origin is `lat`/`lon` in `data/peaks.json` (the `lat0`/`lon0` of
that peak's terrain and heightmap JSON). It is only the origin of the ground and never moves. **It is not the
summit**, which can be hundreds of metres away: use the `route` message's waypoint of kind `summit`, never (0, 0). Altitude in metres above sea
level (the DEM's vertical datum), carried separately. Positions are `[xKm, yKm]` plus `altM`.

Unreal converts to its own units and axes: at the default 1 unit = 1 cm, 1 km = 100,000 units and
1 m of altitude = 100 units, plus the Landscape's own offset. **The axis orientation of the imported Landscape is unverified.**
Every `terrain/unreal/<peak>_unreal.json` has `axesVerified: false` (only the Z scale convention is
marked verified, `zScaleConventionVerified: true`). Before trusting any
position, confirm on the PC which Unreal axis is east and which is north (Unreal is left-handed,
so one axis is probably mirrored relative to x-east/y-north), then check with a known point: the
summit must land at `[0, 0]`, and `pick` on a feature west of the summit must give a negative x.

## 7. Steps for the Unreal side

API names beyond the three in section 1 are from memory; check each against the installed engine.

1. Enable the Web Browser plugin and add its modules to the project's build file. Confirm the
   module names for the installed version.
2. Create a `UObject` subclass, for example `USummitBridge`, with one `UFUNCTION()` named
   `PostMessage` that takes one `FString` (open item 4). In it: check the length, parse the JSON,
   and handle the message on the game thread following section 4. Keep peers and state stamps in
   `TMap`s keyed by the received strings.
3. Serve the web files (open item 6) and decide `<base>`.
4. Create the browser widgets: for the panel layout one `SWebBrowser` per edge docked around the
   viewport, each with its URL from section 2. Do not use overlay until open item 1 is answered.
5. On each widget call `BindUObject("summit8000", BridgeObject, true)`. Bind before or right after
   loading the URL; the page waits for the binding.
6. Hook `OnConsoleMessage` to the Unreal log so page errors are visible.
7. Implement sending: serialise the envelope to JSON, apply the `seq` rule, and call
   `ExecuteJavascript` with the exact form in section 3 on every widget.
8. Implement receiving in this order and test each against a page: `hello` -> reply `hello` +
   `ready`; `ping` -> `pong`; hub relay to the other widgets; `state` (rule 6); `route`; `markers`;
   `hazardCells`; `viewportRect`.
9. Implement `pick` (line trace from the click to the Landscape, convert to local km) and
   `cameraChanged`.
10. Check: change the peak in one panel and see the other panels and the 3D view follow; click
    terrain and see the page react; reload one widget and see it recover its state within a few
    seconds; reload the level and send `hello` + `ready` so the pages send everything again.

To see the expected message flow first, serve `summit8000/` over HTTP and open
`app/embed/mock-host.html?layout=panels` (or `layout=overlay`; add `transport=broadcast` to use
`BroadcastChannel` instead of the fake binding; `app=<path>` picks the page to load). It logs every
message. `createMockHost` in `app/embed/mock-host.js` is a complete host in about 100 lines of
plain JavaScript and is the reference for steps 7 and 8, including the `seq` checks of rule 1.

## 8. How the app shell uses the bridge

Written by the session that wired `app/main.js`. Checked in headless Chrome with
`tests/browser/09-embed.js` against the mock host; not run inside Unreal. The code is `app/main.js`
(start-up and events), `app/embed.js` (mappings, scene data, the stand-in for the 3D view) and
`app/camera.js` (camera poses).

### Start-up

1. `readEmbedMode(location.search)` runs before anything is drawn. The result is put on the page as
   `<html data-embed="standalone|panel|overlay" data-panel="left|right|bottom|top">`; the CSS for
   the layouts keys on those attributes.
2. In an embedded page the three.js view is never created and its module is never loaded. Where a
   view would have put it, the page puts an empty transparent element, `[data-viewport-hole]`.
3. An embedded page does not load a terrain `.bin`, with two exceptions, both because the figures
   are computed from the elevation model and cannot be had any other way: the Hazards tab (overlay
   only) loads the selected peak's tile for its tables and profile, and the page that sends scene
   data loads it while the Hazards layer is switched on, to compute the cells it sends. Nothing is
   drawn from it.
4. The bridge is created after the first route has been selected, so its start values are real:
   `createBridge({ store, transport: createAutoTransport({ embed }), role, sourceId, toShared,
   applyShared })`. `role` is `panel` for a docked panel and `ui` otherwise. A plain standalone page
   (no `embed`, no `window.ue`, no `ws=`) gets no transport and no bridge, and behaves as before.

### Shared state

`toShared` maps the store to the eight shared keys: `peakId` and `routeId` are the ids of the
selected peak and route, `now` the scenario clock, `selectedMemberId`, `layers`, `camera`, `sun`
and `weatherScenario` as they are in the store. `applyShared` writes a peer's patch back. A patch
with a new `routeId` (or only a new `peakId`, which opens that peak's first route) goes through the
page's own route selection, and the `now` that came with it is written in the same step, so a
page never answers a route change with a clock of its own.

`weatherScenario` is one of `clear`, `valley-cloud`, `jet-wind`, `storm` (the 3D view's weather
buttons, enabled only inside a host) or `null` until one is chosen. The page draws none of them.

### Which page sends what

Scene data, and the two values that follow from other state, come from one page only (the scene
page), so that four docked panels do not each send the same large messages:

- `route`, `markers` and `hazardCells`;
- `camera`, set to an opening pose computed from the route (every waypoint in frame) whenever the
  route changes;
- `sun`, the sun's position at the peak for the scenario clock, set whenever the clock moves. It
  stops following the clock while the 3D view's time-of-day control is on another time, and a sun
  the host sets stands until the clock next moves.

In the overlay layout and in a linked standalone page the one page is the scene page. Among docked
panels it is the first of `left`, `bottom`, `right`, `top` that is alive (the panel name is read from
the peer's source id; ties go to the lower id). A panel waits 1.5 s after its bridge starts before
taking the job, so its siblings can say hello first, and looks again every 4 s and on every `hello`,
`ready`, `ping` and `pong`, so a panel that goes away is replaced once the bridge has forgotten it
(16 s). Known limit: a page that held the job and then gave it up still holds the scene data it last
sent, and the bridge sends that copy again to a host that says `hello` afresh; the scene page's own
copy is sent in the same exchange, and the order between the two is not controlled. With all four
panels loaded together this does not arise, because the left panel takes the job first and keeps it.

When each is sent:

| Message | Sent when | Content |
| --- | --- | --- |
| `route` | the route changes | the mapped route line in unbroken pieces where one is mapped, the placed waypoints, and the list of waypoints left out; no straight legs. Waypoint altitudes are the route data's typical figures |
| `markers` | the clock, the fixes or the selected member change, or Replay or History opens or closes: an empty set while either is open, so that the sample team is not taken for the people of a case | one marker per team member with a position at the clock; `estimated` is true for a dead-reckoned position and for a sample position resting on an unsourced waypoint, and false for one drawn at a reported fix; `selected` marks the selected member |
| `hazardCells` | the Hazards layer is switched, the route changes, or the Hazards tab redraws its overlay | cells within 450 m of the route line: avalanche slope band (level 1) and runout exposure (level 0.6) for the layer; the classes switched on in the Hazards tab while that tab is open (fall consequence 0.33 to 1, lee loading 0.4). An empty set when there is nothing to show. `basis` always says geometry-only |
| `viewportRect` | overlay only: the hole moves or resizes, or the view changes | the hole's rectangle; `visible: false` on the Weather tab, which has no hole |

### From the host to the page

- `cameraChanged` is written to the store's `camera` by the bridge. The top bar shows it
  ("Camera 9,600 m, looking E") and the 3D view's altitude, bearing and distance-to-summit readouts
  are computed from it.
- `pick` is kept in the store (`hostPick`), shown in the top bar and in the 3D view's "Under
  cursor" readout as the host's height with no range, and passed to the open view as a terrain pick
  (the Hazards tab reads the point; the 3D view can use it as a line-of-sight end where it has
  terrain). On the scene page a pick within 200 m of a team marker selects that member.
- A `state` patch from the host is applied like any peer's. A `sun` set this way is shown by the 3D
  view as "set outside this page".
- The `viewer` event drives the "3D host connected" / "No 3D host" chip in the top bar. `ignored`
  events with reason `stale` and all `problem` events are written to the page console.

### Layouts

`embed=overlay`: the whole app, all four tabs, over the host's window. The page and the hole are
transparent and the hole takes no pointer events; everything else is opaque. The hole is the map
area of the Live and Hazards tabs and the whole view area of the 3D view tab. Whether the widget can
be transparent, and whether clicks on the hole reach the viewport, is open item 1.

`embed=panel`: each page shows one part of the Live screen and fills its widget. The other tabs
need the whole window and are not offered in this layout.

| Dock | Shows | Suggested size |
| --- | --- | --- |
| `top` | top bar: peak and route selectors, host readout, host chip, sample-data chip, scenario clock | full width, 64 px high |
| `left` | team rail: members, positions, projections with ranges, oxygen ranges, tracking source | 320 px wide |
| `right` | turnaround table, forecast now, professional forecast text, decision log | 320 px wide or more |
| `bottom` | map layer buttons, summit wind chart, the user's wind limit, the scenario clock and its scrubber | full width, 300 px high (it scrolls if lower) |

Limits of the panel layout, because the pages share only the eight keys above: the tracker import
is not offered (imported fixes would stay in one page), decision-log entries typed in the right
panel stay in that page, and the wind limit and a loaded forecast are not shared. The overlay
layout and the standalone page have none of these limits.

### Not done

- A linked standalone page (`bridge=websocket`) shares peak, route, clock, selection, layers and the
  3D view's sun, but not the camera of its own three.js view.
- The camera a page sends is a pose computed from the route's listed positions and altitudes, not
  from the elevation model (which an embedded page does not load), so "Stand here" stands at the
  listed altitude plus 1.7 m. The host should put the eye on its own terrain.
- Each terrain tile is centred on its peak. Everest's is 36 km across (1152 samples a side in the
  web tile), the others 32 km; the mock host's click-to-pick box assumes 32 km.



## 9. Coordinate mapping observed in Unreal 5.9 (reported by the PC session)

Status: observed on one machine by writing heights with `LandscapeEditorSubsystem.set_heightmap_data`. The native `.r16` importer is still untested, so `axesVerified` stays `false` in `terrain/unreal/*_unreal.json`.

- Heightmap rows written in file order (row 0 = north) give **+X east, +Y south**.
- Local km to Unreal cm: `X = x * 100000`, `Y = -y * 100000`, `Z = altitude_m * 100`.
- Check used: Lhotse appears at about 8,417 m roughly 3 km south of the Everest grid centre.

### Draping rule while the two terrains differ

The Unreal viewer may use a finer elevation source than the web tool (for Everest, NASA High Mountain Asia 8 m, whose high point is about 100 m above the web tool's GLO-30 grid). When drawing `route`, `markers` and `hazardCells`:

- take `x`/`y` from the message and place the item on the viewer's own terrain surface;
- show the message's altitude as a label only, never as the placement height;
- hazard cells are computed on the web tool's 30 m grid and are not re-derived from the finer terrain.
