# Summit 8000: user guide

Written 30 December 2026. It describes what works today and says plainly what does not yet.

Summit 8000 has two parts:

- **The web tool** — route review, hazards, weather, live tracking, ascent plans and case replays. It runs in a browser on any device.
- **The Unreal viewer** — photoreal 3D views of the fourteen peaks. It runs only on the Windows PC (ENG-SAOIRSE-UK), because that is where Unreal Engine and the large terrain files live.

They are designed to join into one window, with the web tool's panels floating over the Unreal view. **That join is not working yet** (see section 3). Today you use them side by side.

---

## 1. The web tool

### Start it (on the PC)

1. Open the `C:\Milo` folder and make sure it is up to date (`git pull` on branch `claude/stoic-johnson-s018me`).
2. In that folder, open a terminal and run: `python -m http.server 8000`
3. In Chrome or Edge, go to: `http://localhost:8000/summit8000/`

Leave the terminal open while you use the tool. Closing it stops the tool.

If `python` is not installed, install it from the Microsoft Store, or ask the PC session to start the tool for you.

### Open it on your phone or iPad

There is no public web address yet. While the PC is running step 2 above, and the phone is on the same Wi-Fi:

1. On the PC, find its local address (run `ipconfig`, look for "IPv4 Address", for example `192.168.1.40`).
2. On the phone, open `http://192.168.1.40:8000/summit8000/` using that address.

Windows may ask once whether to allow Python through the firewall; choose private networks.

### What you see

**Peaks, the opening screen.** The tool opens on a globe of High Asia with every mountain and a list beside it. Search by name, range or country, or filter by range. Press a mountain in the list or on the globe to see its card, choose a route if it has more than one, then press **Open**: the picture flies down to it and the Live view opens. Skip, any key or a tap ends the flight, and there is none if your device asks for less motion. To come back, press **SUMMIT 8000** at the top left, choose "All peaks on the globe" in the peak list, or on a phone press **More**, then **Peaks**.

The labels in the list say what is ready: **3D terrain** ("finer" where the finer grid is used), **Route mapped** or **Route partly mapped** (the line stops short of the summit), **Live team** (you have loaded a real tracker file in this browser; the sample team never counts), or **Planned** (nothing is built yet). The relief on the globe is drawn taller than it is, so that it shows. The pale ground is high ground, not observed snow.

**Top bar.** Choose a **Peak** and a **Route**. The tabs switch views. The amber **SAMPLE DATA** label means the team positions and forecast on screen are invented examples, not a real expedition. The clock shows local time for that route.

| Tab | What it is for |
|---|---|
| **Live** | The route on terrain, team positions, projected summit arrival against your turnaround time, and a wind strip. You can import a tracker feed file (Garmin inReach KML or a GeoJSON track). |
| **Hazards** | Section-by-section hazards from the research, a terrain-derived slope and fall-line overlay, and an elevation profile along the route. |
| **Weather** | Wind and temperature at altitude from free forecast models, how far the models agree, and candidate windows under a wind limit you set. |
| **3D view** | A browser preview of the terrain: stand at a camp, change time of day, check line of sight between two points. This is a preview, not the photoreal viewer. |
| **Plan** | Build an ascent plan night by night, add a summit push and team members, simulate it, play it back, and compare two plans. |
| **Replay** | Six real expeditions played entry by entry, with decision points, disputed accounts, lessons, and a "what if" that runs a changed plan through the simulator. A **Show names** switch shows or hides the names of the people involved. |

### How to read what it tells you

- **Figures are ranges.** A single number appears only where the source gives a single number, and it says so.
- **"No sourced value"** means the research found no figure. The tool does not fill the gap with a guess.
- **Each camp position carries one of three marks.** The waypoint list in each view gives the source, its date and any caveat.
  - **Sourced** (solid dot): read from a named map object or page. It does not mean surveyed. Some are one mapper's estimate, and the list says so.
  - **Derived** (square dot): worked out from a mapped route line and the camp's listed height. It is an estimate.
  - **Unverified** (dashed ring): no source was found. The position is general knowledge.
- **Not placed** means the camp is left off the terrain because the ground at its position is more than 150 m from its listed height, even if the position is sourced. It stays in the list with the reason. The main summit is the one exception: it is drawn from its cited position, and a note says when the terrain reads low there.
- **A mapped route line can have breaks and straight joins.** Nothing is drawn across a break. Where a camp lies off the line, the note gives the length of the straight stretch used to reach it.
- **Terrain heights are model values**, not surveyed heights. Each view states the terrain source, its spacing and an allowance. On the finer terrain the allowance is at least the amount by which the two terrain models differ at 95% of measured points within 5 km of the summit. It is not a measured accuracy.
- **Line of sight reads "Not settled"** unless the result clears the 30 m model's allowance for that peak (or the difference between the two models, if larger).
- **Nothing in the tool is a go or no-go decision.** It is for planning, briefing, rehearsal, logging and debrief. Decisions stay with the people on the mountain and their forecaster.

### What does not work yet in the web tool

- **Live forecasts and live tracker feeds have not been proven.** The forecast service refused requests from the build machine, and no real tracker has been connected. Importing a feed file works and was tested against real sample feeds.
- **Routes other than the normal route** are not in the tool yet. Route history for all fourteen peaks is being researched.
- **Finer terrain** (NASA 8 m data at about 16 m spacing) is live for eleven peaks. Kangchenjunga, Annapurna I and Dhaulagiri stay on 30 m data.
- **The glass redesign** exists as design boards only. The tool still has its original dark look.

---

## 2. The Unreal viewer (the photoreal ranges)

This runs only on the PC. The built levels, textures and renders are on that machine and are deliberately not on GitHub: they are very large, and some materials are licensed for your use only.

### Fly around a peak

1. On the PC, open the folder `C:\Milo\summit8000\unreal`.
2. Double-click **`Fly.bat`** to open Everest. To open another peak, run it from a terminal with the level name, for example `Fly.bat K2`.

Level names: `Everest` (includes Lhotse and Nuptse), `K2`, `Kangchenjunga`, `Makalu`, `ChoOyu`, `Dhaulagiri`, `Manaslu`, `NangaParbat`, `AnnapurnaI`, `GasherbrumI`, `BroadPeak`, `GasherbrumIi`, `Shishapangma`.

Controls:

| Key | Action |
|---|---|
| W A S D | Move |
| Mouse | Look |
| E / Q | Up / down |
| Mouse wheel | Change speed |
| Left Shift (hold) | Five times faster |
| Alt + F4 | Quit |

The PC session reports that the fly camera starts correctly but **nobody has flown it by hand yet**. If a peak does not open, tell the PC session which one.

### Look at the finished stills

Open `C:\Milo\summit8000\unreal\Renders\review`. It holds the latest still of every peak as full-size images.

In `C:\Milo\summit8000\unreal\Renders` itself there are four overview sheets: `all_peaks_hero.jpg`, `all_peaks_wide.jpg`, `all_peaks_second.jpg` and `everest_sheet.jpg`.

The numbered folders (`v101` to `v114` and earlier) each hold one peak's render run, with a `manifest.json` listing the data credits. The highest number is only the most recent peak, not the best set.

### Open the project in the Unreal Editor

Double-click `C:\Milo\summit8000\unreal\Summit8000.uproject`. The levels are under **Content → Maps**. Use this only if you want to look around the editor; `Fly.bat` is the simpler way to view.

### What is real and what is not in the viewer

- **Real:** the shape of the ground (NASA 8 m elevation data where it exists, 30 m elsewhere), snow and rock extent from a dated satellite image, glacier outlines.
- **Approximate:** rock colours and rock-band heights.
- **Illustrative only:** fine snow texture, crevasse shading, cloud and the summit plume.
- **Not built yet:** icefalls and seracs as real geometry, routes and camps drawn on the mountain, fly-through films with music.
- **Best from a distance.** Views from about 10 km or more are close to photographic. Close-ups are soft, because nothing finer than 8 m data is free for most peaks.
- **Known wrong:** Manaslu's summit is 126 m low and Dhaulagiri is rounded, because neither has 8 m data at the top.

The current state of every peak is at the top of `summit8000\unreal\NOTES.md`.

---

## 3. How the two come together

### The intended package

One window on the PC: the Unreal view fills the screen, and the web tool's panels float over it. Choosing a peak, a camp or a time in the panels moves the Unreal camera and sun. Clicking the mountain tells the panels what was picked. The same web tool also runs on its own on a phone or tablet for people who are not at the PC.

### Where it stands today

- **The web side of the join is built and tested** against a stand-in for Unreal.
- **The Unreal side is not started.** Unreal's built-in browser has not yet been shown to display the panels transparently or pass messages. Until it has, the two do not talk to each other.

### See the intended layout now

With the web tool running (section 1), open:

`http://localhost:8000/summit8000/app/embed/mock-host.html?layout=panels`

This shows the docked-panel layout with a plain stand-in where the Unreal view will be. Change `panels` to `overlay` for the floating layout.

### Use both today

1. Start the web tool (section 1) and open it in a browser window on one half of the screen, or on a second screen or your iPad.
2. Run `Fly.bat` for the same peak on the other half.
3. Use the web tool for the route, hazards, weather, plan and replay, and the Unreal window for the photoreal view of the same ground.

They do not follow each other yet: choosing Camp 3 in the web tool will not move the Unreal camera.

### What is needed to finish the join

1. The PC session proves the Unreal browser panel: transparency, clicks passing through to the 3D view, and messages in both directions.
2. Routes and camps are drawn in the Unreal view from the web tool's data. Only camps with a sourced or derived position are sent to it.
3. A packaged build, so you start one program instead of two.

---

## 4. Where things are

| What | Where |
|---|---|
| This guide | `summit8000/USER-GUIDE.md` |
| Web tool | `summit8000/index.html`, `summit8000/app/` |
| Route, peak and case data | `summit8000/data/` |
| Terrain for the web tool | `summit8000/terrain/` |
| Unreal project | `summit8000/unreal/` |
| Unreal status, per peak | `summit8000/unreal/NOTES.md` |
| How the two parts talk | `summit8000/unreal/BRIDGE.md` |
| Research behind the data | `research_notes/`, `reports/` |
| Design boards, including the glass direction | https://claude.ai/artifact/HCUBorXkp1ag3YnRxmg5iJ |

## 5. Before sharing this with anyone else

- The GitHub repository is **public**. Do not put real expedition plans, team details or tracker feeds in it.
- Some data has conditions: the Himalayan Database needs written consent for reuse, OpenStreetMap positions must stay credited and shared on the same terms, the forecast service is free for non-commercial use only, and the Megascans materials in the Unreal viewer are licensed to you.
- Get a legal review before any distribution, paid or free.
