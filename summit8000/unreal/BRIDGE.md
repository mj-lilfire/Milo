# Bridge protocol: web tool <-> Unreal viewer

For the session building the Unreal side on the PC. The web side is `summit8000/app/bridge.js`
(owned by the cloud session; do not edit it from the PC, note problems in `unreal/NOTES.md`).

Status when written: the web side passes its unit tests in Node, and a small test page using
the bridge was exercised in headless Chrome inside `app/embed/mock-host.html`, a browser stand-in
for Unreal (both the fake binding and `BroadcastChannel`). Nothing here has been run inside
Unreal. The app shell does not call the bridge yet; that wiring is a separate step.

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
  `ui-4f9k2x1a` or `panel-7c0d93bq` and change on every page load. A source is data: `__proto__`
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
   app shell is to write these to the page console once it is wired). If a change made in Unreal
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
or `summit`. Waypoint positions in the route data are approximate and flagged unverified. The
numbers in this example are illustrative.

`markers` (page to Unreal). Replaces the previous set. At most 500.

```json
{ "time": "2026-05-20T03:00:00.000Z",
  "markers": [{ "id": "m2", "label": "Member 2", "positionKm": [-1.2, 0.8], "altM": 7900, "estimated": true, "fixTime": "2026-05-20T02:42:00.000Z", "selected": true }] }
```

`estimated: true` means the position is interpolated or extrapolated, not a received fix. Draw it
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

`error` (both ways). Informational. Never reply to an `error`.

```json
{ "code": "unsupported-version", "message": "this peer speaks protocol version 1 only" }
```

`ping` / `pong` (both ways): `{ "id": 7 }`; the `pong` copies the `ping` payload.

## 6. Coordinates

Local kilometres, `x` = east, `y` = north, origin at the peak summit. Altitude in metres above sea
level (the DEM's vertical datum), carried separately. Positions are `[xKm, yKm]` plus `altM`.

Unreal converts to its own units and axes: at the default 1 unit = 1 cm, 1 km = 100,000 units and
1 m of altitude = 100 units, plus the Landscape's own offset. **The axis orientation of the imported Landscape is unverified.**
`terrain/unreal/everest_unreal.json` has `conventionVerified: false`. Before trusting any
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
