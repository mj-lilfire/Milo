# Grand Line — A Pirate's Log

A first-person 3D pirate adventure that runs in the browser, built for iPad.

Sail a caravel across an open sea, make landfall on sixteen islands from the East
Blue to the edge of the New World, walk each one in first person, talk your way through the
people who live there, fight when you have to, and gather a crew.

The crossing is not a loading screen. Weather turns as you sail — a squall
builds into a storm that triples the size of the sea and shoves your bow off
course — and things come out of that water. Sea kings rear up alongside;
Marine patrols give chase and open fire. You have cannons of your own, aimed
wherever you look.

Everything is generated at runtime — the islands, the ship, the people, the
waves, even the sound effects. There are no model files, no textures and no
audio to download. The whole game is about 800 KB, most of which is the 3D
engine.

<p align="center">
  <em>East Blue → Reverse Mountain → the Grand Line</em>
</p>

---

## Playing it on an iPad

It is live here:

### **https://mj-lilfire.github.io/Milo/**

Open that in Safari on the iPad. Every push to this branch redeploys it, via
the workflow in `.github/workflows/pages.yml` — there is no build step, the
repository root is the site.

> Saw a 404 before Pages finished its first build? Safari caches those. Pull
> down to refresh, or open `https://mj-lilfire.github.io/Milo/?v=2` once.

### Or serve it yourself

Useful for developing, and it needs nothing published. On a computer on the
same network as the iPad:

```sh
git clone https://github.com/mj-lilfire/Milo.git
cd Milo
python3 -m http.server 8000
```

Find that machine's local address (`ipconfig getifaddr en0` on a Mac,
`hostname -I` on Linux) and open `http://<that-address>:8000` in Safari. Any
other static host works too — Netlify, Vercel, Cloudflare Pages, an S3 bucket.

### Either way, make it feel like an app

In Safari on the iPad, tap **Share → Add to Home Screen**, then launch it from
the icon. It opens full screen in landscape with no browser chrome, and it
keeps working offline after the first load.

> Safari needs WebGL, which is on by default. If the game reports that it could
> not set out, check **Settings → Apps → Safari → Advanced**.

---

## Also in this repository: Battle of Rage

A second, separate game in [`village/`](village/index.html), live at
**https://mj-lilfire.github.io/Milo/village/**. Open it in Safari on the iPad,
then **Share → Add to Home Screen** to get a full-screen app button.

A village battle game drawn as a 3D isometric board (pinch to zoom, drag to
pan). Build gold mines, farms, barracks, a gold vault, towers, cannons, mortars,
ballistas, flame towers and walls; train an army; and lead four heroes, each
with a fierce pet: the Captain and Fang the raptor, the Ranger and Ember the
dragon, the Sage and Viper the cobra, and Ironheart and Rex the T-rex. Raid
rival villages, fight through 20 bandit camps, and hold off raiders led by
enemy heroes and their beasts. Every Great Hall upgrade moves the village into a
new age, ten in all, from Village Age to Galaxy Age, with buildings up to
level 10. Everything is drawn and generated in one self-contained HTML file.

On GitHub Pages the game saves on the device; the save code under
**How to play → Your save** moves a village between devices.

## Also in this repository: Badger Downhill

A small sledging game in [`badger/`](badger/index.html), live at
**https://mj-lilfire.github.io/Milo/badger/**. Drag to steer, dodge the trees and
collect mince pies. The workshop under the game adds your own objects to the
hill: pick a shape, a colour and what it does.

One self-contained HTML file, written without newer browser features so it runs
on iPads that haven't been updated. Changes and best score save on the device.

## Also in this repository: Kickabout

A five-a-side football game in [`kickabout/`](kickabout/index.html), live at
**https://mj-lilfire.github.io/Milo/kickabout/**. You play the computer on one of
four levels, from Beginner to World Class. It does not go online.

It is drawn in full 3D with the vendored three.js: lit grounds with shadows, 3D
players that run and slide, and a camera that follows the ball. **Graphics →
Simple** on the menu switches to a lighter drawn look for older iPads, and the
game falls back to it by itself if 3D cannot start.

Winning the league or the cup earns a trophy, which the whole team lifts
together after the last match. It is then kept in the **Trophy gallery**.

**Pitch size** switches between the normal five-a-side pitch and a big one,
twice as long and twice as wide, played nine-a-side. Players celebrate goals and wins.

**League season** offers the Premier League, Championship, League One, League
Two, La Liga, the Bundesliga, Serie A and
Ligue 1, each with its own saved season (20 clubs in the Premier League, 24 in
the other English divisions, 12 abroad). It plays your club against the others once each, makes up the
other results, and keeps a league table that is saved on the device.

**Nations Cup** is a 16-country tournament: four groups, then quarter-finals,
semi-finals and a final. Pitches are chosen on a world map by flying a private
jet to one of ten cities.

Pick a team (140 clubs or 32 countries, by
name and kit colour, each with five real player names), who you play against, a pitch (the Rooftop Cage has walls the ball bounces
off; Sandy Cove slows the ball down) and a match length. A draw goes to a
golden goal. A slide tackle that hits the player before the ball is a foul:
free kick, or a penalty in the box, with yellow cards and a red for the second.
At kick-offs, goal kicks, kick-ins, corners and free kicks the other team has to
stand off until the ball is played.

Touch: drag on the left to run; the two buttons pass and shoot (tap, or hold for
power; shots aim at the goal for you), and without the ball they switch player
and slide tackle. Keyboard: arrows or WASD, X and Space.

## The controls

On a touchscreen:

| Control | What it does |
| --- | --- |
| **Left thumb, anywhere on the left of the screen** | Walk. The stick appears wherever you put your thumb down, so you don't have to find it. |
| **Drag on the right of the screen** | Look around. |
| **USE** | Talk, board, open chests, take the helm, drop anchor. |
| **STRIKE / FIRE** | Swing a blade ashore; fire a cannon at sea, along your line of sight. |
| **JUMP** / **RUN** | As they say. |
| **Log** | The captain's log: your route, your crew, your purse. |

**At the wheel**, the left stick changes job: push forward to set the sails,
left and right to steer. The sails *stay where you trim them* when you let go —
so set your canvas once and steer with your thumb. A ship with no way on barely
answers her helm, which is the point.

With a keyboard: `WASD` move, mouse look, `E` use, `F` strike/fire, `Space` jump,
`Shift` run, `M` log, `Esc` pause.

## The voyage

Eleven islands, each with its own climate, terrain, cast and quest chain.
The Log Pose on the HUD points at the next one and tells you how far.

| | Island | Sea | |
| --- | --- | --- | --- |
| 1 | Foosha Village | East Blue | A windmill town where every voyage starts |
| 2 | Shells Town | East Blue | A Marine garrison with something tied up in its yard |
| 3 | Orange Town | East Blue | Emptied by a circus crew with cannons and a grudge |
| 4 | Syrup Village | East Blue | Sleepy, wealthy, and about to be robbed blind |
| 5 | Baratie | East Blue | A restaurant that floats, staffed by former pirates |
| 6 | Arlong Park | East Blue | A fortress of fish-men taxing a village to the bone |
| 7 | Loguetown | East Blue | The last port before the Grand Line |
| 8 | Reverse Mountain | The Gate | Where four seas climb a mountain |
| 9 | Whisky Peak | Grand Line | A town that welcomes every crew with a feast |
| 10 | Drum Island | Grand Line | A winter island with no doctors left |
| 11 | Alabasta | Grand Line | A desert kingdom three years without rain |
| 12 | Jaya | Grand Line | A lawless port where the wrong question gets you thrown through a window |
| 13 | Skypiea | The White Sea | An island floating on cloud, ten thousand metres up |
| 14 | Water Seven | Grand Line | A city of canals and shipwrights, slowly sinking |
| 15 | Thriller Bark | Grand Line | Permanent fog, and nothing on it casts a shadow |
| 16 | Sabaody Archipelago | Grand Line | Mangroves the size of mountains, and the last stop |

Nine crewmates can be recruited along the way. Once aboard they stand on deck,
have something to say, and hit harder alongside you ashore.

Progress saves automatically — on landfall, on departure, at every quest beat,
and whenever you switch away from the tab.

## Out on the water

**Weather** moves through calm, a fair breeze, squall and storm, and it moves
in a ring — a storm always arrives through a squall and leaves through one, so
you get a minute of warning and a real choice about whether to run for the
island or ride it out. The swell grows to nearly three times its calm height,
rain comes on in wind-leaning streaks, lightning cracks with thunder delayed by
its distance, and in the worst of it the ship loses way and wanders off course.

**Sea kings** rear out of the water and come for the hull. **Marine patrols**
chase you down and exchange fire. Both can be beaten, and both can simply be
outrun — the sea is meant to be dangerous, not a wall.

**Your cannon** fires wherever you are looking, from anywhere on deck, on a
reload you can feel. **Your hull** takes damage separately from your own
health, and being holed does not end the voyage: the crew get her to the
nearest safe landfall, and it costs Berries rather than progress.

Which is what Berries are for. Every port of any size has a chandler selling
meals, repairs, and three levels each of rigging, gunnery and hull plating.

## Your crew come with you

Everyone you have recruited walks off the ship at every landfall. They keep
loose station in a ring around you as you explore, push apart rather than
stacking up, and break formation to go and fight anything that comes at you.
They are still people you can stop and talk to.

Deliberately loose: they hold a slot they are allowed to drift out of, and they
give up a chase that takes them too far from their captain. Tight
formation-keeping looks robotic, and makes a narrow jetty impassable.

## Running it locally

No build step, no dependencies to install. Serve the folder over HTTP (ES
modules won't load from `file://`):

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

To play it on an iPad on the same Wi-Fi, use your machine's LAN address instead
of `localhost`.

## How it's built

Plain ES modules and a vendored copy of [three.js](https://threejs.org) r160.
Nothing is transpiled or bundled, so what is in the repository is exactly what
the browser runs.

```
index.html            the page
style.css             the HUD, tuned for touch and safe-area insets
sw.js                 offline cache
vendor/               three.js r160 (MIT)
src/
  core/    engine, input, HUD, procedural audio, saves, math
  world/   ocean, sky, ship, terrain, props, characters, creatures, islands
  game/    player, sailing, exploring, weather, encounters, dialogue,
           quests, combat
  data/    the route, the crew and the traders — pure data
tests/                browser tests that play the game
```

A few things worth knowing if you want to change it:

**Adding an island is a data change.** `src/data/islands.js` describes each one
— terrain shape, palette, what grows there, who lives there, what they want —
and the generators in `src/world` turn that into somewhere you can walk around.
No modelling required. Skypiea's sea of cloud is the same ocean shader with a
white palette; Thriller Bark's permanent night is a sky entry and nothing else.

**The sea is one surface.** A disc of water centred on the viewer, with rings
spaced geometrically so it is dense underfoot and coarse at the horizon. The
fragment shader derives its normals analytically from world position rather than
from the mesh, so distant water keeps its detail on very few triangles.

**The waves are defined once.** `WAVES` in `src/world/ocean.js` is the single
source of truth: the GLSL is generated from that table, so the hull floats on
exactly the water you can see. Storm swell scales through one shared value for
the same reason — a hull running calm-weather buoyancy through storm-sized
waves would sink straight through them.

**The sea king follows its own head.** Its body samples where the head has
been, by arc length rather than by frame count, so the spine stays the same
length whether it is charging or hanging still in the water. Sampling by frame
count is what makes a creature like this telescope into its own skull the
moment it slows down.

**An island is a couple of draw calls.** Every prop is baked down to merged,
vertex-coloured buffers sharing one material — a whole island of palms, houses,
crates and rocks costs two draw calls rather than several hundred. That is most
of the difference between 60fps and a slideshow on a tablet.

**Resolution flexes, frame rate doesn't.** The renderer watches frame cost and
sheds pixel ratio before it sheds frames.

**The shadow frustum travels with you.** Stretching one shadow map over a
400-metre island leaves no resolution for the things you are standing next to,
so the cast frustum is a box that follows the viewer — snapped to a grid, or
the shadow edges crawl as you walk.

### A known loose end

Leaving an island releases everything that island allocated; the route test
audits this per island and names anything that survives. But *absolute*
resident geometry across a full sixteen-island run climbs higher than the sea
scene's own contents account for, and repeated measurements of it disagree with
each other. It is bounded and harmless at these numbers — a page reload clears
it — but it is not fully explained, so the test reports and bounds it rather
than pretending to assert it precisely.

## Testing

Two browser tests drive the real game in a real browser — no mocks, no build
step, the same files a player loads. See [`tests/README.md`](tests/README.md).

```sh
npm install playwright
python3 -m http.server 8099 &
node tests/smoke.js       # one voyage: sail, dock, walk, talk, save, resume
node tests/route.js       # all sixteen islands, every quest stage, teardown audited
node tests/crew.js        # the party disembarks, follows, fights, still talks
node tests/weather.js     # every sea state, and that the hull rides it
node tests/encounters.js  # cannons, sea kings, patrols, hull damage
node tests/shop.js        # prices, affordability, upgrades taking effect
```

`smoke.js` fails on any console error and audits every island's places,
islanders, chests, beacons, buildings and enemy camps for anything sitting
underwater or on a cliff face. `route.js` visits all sixteen islands, steps
through each quest stage to confirm gated enemies appear on cue, lands a hit on
one, and — by hooking geometry disposal — verifies that leaving an island
releases everything it allocated except the ship.

## A note on what this is

This is an original, non-commercial fan prototype, made for the fun of it. It
is inspired by *One Piece* — the island names, the shape of the voyage and the
crew are affectionate nods to the series and its live-action adaptation — but
every asset here is generated from the numbers in this repository. No art,
audio, models or text from any published work is included or reproduced.

*One Piece* is created by Eiichiro Oda; all rights belong to their respective
owners. Nothing here is endorsed by or affiliated with them.

The code is MIT-licensed; three.js is vendored under its own MIT licence in
`vendor/THREE-LICENSE.txt`.
