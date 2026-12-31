# Summit 8000: user guide

Updated 30 December 2026.

Summit 8000 shows the fourteen 8,000 m mountains: their routes, hazards, weather, ascent plans, history and past expeditions. You can use it in three ways:

- **The web tool** runs in a browser on the PC, a phone or a tablet. It has everything except the photoreal picture.
- **The combined app** runs on the Windows PC only. It puts the web tool's panels over, or beside, the photoreal Unreal view.
- **The Fly files** run on the Windows PC only. They show the mountain and nothing else.

## 1. Read this first

- **Not a safety device. Check against the tracker's own service and a real forecast.**
- **It is for rehearsal, briefing and debrief only.** It never gives a go or no-go. Decisions stay with the people on the mountain and their forecaster.
- **The team and the forecast you see first are invented.** The amber words **SAMPLE DATA** mark them.
- **Hazard areas come from the shape of the ground only.** They are not an avalanche forecast. The tool cannot see crevasses, seracs (ice towers), the snowpack or cornices, and it holds no snow or avalanche report for any date.
- **"Not checked" does not mean safe.** It means the tool could not look there. See Hazards, below.
- **"No sourced value" means no figure was found.** The tool does not fill the gap with a guess.
- **Positions are approximate and the maps are not for navigation.**
- **Live forecasts and live tracker feeds are not proven.** Neither has yet been shown working with a real service. Loading a tracker file you already have does work.
- **Saving files is blocked in the copy shown inside Claude.** Plans and GPX routes can be copied there as text. Pictures and videos can only be shown on the page. To save files, open the tool on your own computer.
- **Parts of the combined app have not been tried in Unreal yet.** Section 5 says which.

## 2. Start the web tool

### On the PC

1. Open the `C:\Milo\summit8000` folder in File Explorer.
2. Double-click **`Summit 8000 web tool.bat`**. A black window opens, and then the tool opens in your browser.

Keep the black window open while you use the tool. Closing it stops the tool. Nothing outside this PC can reach it. If the window says that Python was not found, install Python from the Microsoft Store.

This start file has been tested on another kind of computer, but not yet on the PC. If it does not work, use the steps for a phone below, and open `http://localhost:8000/summit8000/` on the PC.

The address is the same each time, so what you save stays with it. If you open the tool twice, the second one gets another address and does not show it. Close the second one.

If the tool looks older than this guide, ask the Claude session on the PC to bring the folder up to date.

### On a phone or tablet

There is no public web address for the tool, and the start file above works on the PC only. The phone must be on the same Wi-Fi as the PC.

1. On the PC, open the `C:\Milo` folder. Click the address bar at the top, type `cmd` and press Enter. Then type `python -m http.server 8000` and press Enter. Keep this window open.
2. Open a second black window, type `ipconfig` and press Enter. Look for "IPv4 Address", for example `192.168.1.40`.
3. On the phone, open `http://192.168.1.40:8000/summit8000/`, using your own number.

Windows may ask whether to let Python through the firewall. Choose private networks only. While it runs, anyone on that Wi-Fi can open the folder.

## 3. Find your way around

**The globe** is the first screen.

1. Press a mountain on the globe or in the list. You can also search, or choose a range.
2. Choose a route on its card, if there is more than one.
3. Press the **Open** button on the card. The picture flies down to the mountain and the Live screen opens. Any key or a tap skips the flight.

To come back to the globe, press **SUMMIT 8000** at the top left. On a phone, press **More**, then **Peaks**.

The labels in the list say what there is for each mountain. **Route partly mapped** means the drawn line stops short of the summit. The globe draws heights taller than they are, and its snow is drawn from height, not observed.

**The bar at the top** changes the mountain, the route and the screen. The clock is the tool's own clock, not the time now. **References**, or a small page button where there is less room, opens the sources. The half-filled circle changes how clear the panels are: Clear, Tinted or Solid.

**On a phone** the panels are in a sheet at the bottom. Drag it up or down, or press its arrows. 3D view, Plan, History and References are under **More**.

**On the mountain picture**, drag to turn, use the wheel or pinch to zoom, and press the house to return to the first view. **Sources**, at the edge of the picture, lists what the picture is made from.

### Camp marks

Each camp has one of these marks. The list "Waypoints on the terrain" gives the reasons.

- **Sourced** (solid): the position was read from a named map or page. It does not mean surveyed.
- **Derived**: worked out from a mapped line and the camp's listed height. It is an estimate.
- **Unverified** (dashed): no source was found.
- **Not placed**: the position does not match the ground, so the camp is not drawn. It stays in the list with the reason.

A dashed line between camps is a **straight link, not the route**. Six routes have no mapped line at all: Cho Oyu, Dhaulagiri, Kangchenjunga, Makalu, Nanga Parbat and Shishapangma.

Finer ground, about 16 m between points, is live for eleven peaks. Kangchenjunga, Annapurna I and Dhaulagiri use 30 m ground.

## 4. The screens

### Live

**Not a safety device. Check against the tracker's own service and a real forecast.**

Live opens with an invented team. You can put your own in its place.

- **Team:** height, oxygen left and time of the last position for each person. A dash means the figure is not known.
- **Turnaround:** the time left, and when each climber might reach the target, as a range. This is projected from their pace, not measured.
- **Forecast:** wind and temperature at each camp.
- **Forecaster:** a place to paste your paid forecaster's text. The tool shows it exactly and does not interpret it.
- **Log:** write down decisions. Single entries cannot be changed. They are kept in this browser for this route. **Export log** saves a copy. **Clear the log** asks first.

**To enter your own team:**

1. Press **Team and turnaround**, then **Add a person**.
2. Enter the name, the number on the map and what the person is doing.
3. Enter the oxygen, if you know it: bottles, flow, and any readings of what is left. Choose **Litres** or **Bar** first (see below). Leave out what you do not know.
4. Press **Save this person**. **Take out all sample people** removes the invented ones.

Each person is marked **Entered by you** or **Sample**. While there are some of both, the heading says it is a mix. The two are never compared.

**To enter your turnaround time:** press **Set the turnaround**. The tool never fills in a time. Once anyone in the team is yours, the sample time goes and the panel says "No turnaround time entered" until you type one.

If a fix is near the route on the map but its height does not fit there, the person's row says "Position does not fit the route" and gives no section and no arrival: check with the climber. "One reading so far" means that it rests on the newest fix alone. The alert stays until you dismiss it, and the tool writes both to the log; the limits (300 m on a mapped line, 800 m along a straight link) are this tool's own.

Arrival times for your own people appear only when you have entered the turnaround time, the start, the target and the planned hours, and loaded a tracker file. Without a tracker there is "No fix" and no place on the map.

**Use the time now** changes the clock to the real time. It appears once something is your own. The sample forecast is for other dates, so it does not fit the real time.

**Clear and go back to the sample** removes your team and turnaround. **Undo** brings them back. Your log stays.

All this is kept in this browser, at this address, for this route. It is never sent anywhere. Tracker positions are not kept: load the file again after closing the page. To move or keep the team, turnaround and log, open **Team and turnaround**, then **File**, and press **Save this expedition to a file**. The file can hold names, and you can leave them out.

To load a tracker file:

1. Press **Import tracker**, above the team.
2. Choose which person it belongs to, then choose the file. Garmin inReach files (KML) and GeoJSON files work.
3. Press **Import fixes**.

#### Oxygen in bar

Choose **Bar** if you read a gauge. Nothing is filled in for you.

1. Enter the number of bottles, the **bottle size** (the water volume marked on the bottle, in litres) and the **full pressure** in bar. Without the size and full pressure, no litres and no hours are shown, and the row says what is missing.
2. Press **Add a reading**. Enter the time, what the gauge shows, and how many full bottles are left, not counting this one. A gauge shows one bottle only, so enter 0 if there are no others.
3. If the gauge is higher than at the reading before, the tool asks whether the bottle was changed.

Litres are size times pressure: 4 L × 300 bar = about 1,200 L. This is approximate. A gauge reads lower in the cold for the same oxygen, and gas at high pressure does not follow the rule exactly. The range takes off a further 5 to 10 % of all the oxygen entered, an unverified planning allowance. It does not measure the cold.

Changing between **Litres** and **Bar** converts nothing. Each reading stays in the unit you entered. An expedition file with bar in it cannot be opened by an older copy of the tool; older files open in this one.

An emergency flag anywhere in the file is shown at the top of Live, even if a later fix says it is off. Any words with SOS or emergency in the event, type, status, state or alert of an entry count the same, for example "SOS initiated from device", also if the emergency field of that entry is missing or says False. Then both are said. So does a message that begins with SOS or mayday, or is nothing but "help". If the whole field says that an SOS was cancelled, cleared, ended, closed or resolved, the alert quotes that entry and its message, for example: SOS sent 09:05 "two buried"; at 09:15 the file says "SOS cancelled", "all fine, sorry". You judge what it means. It does not end the alert: only you can. A test ("SOS test") is never put on an SOS. It has a line of its own, lower down, and so has a cancellation with no SOS before it. Anything less clear, such as "SOS cancel denied", stays a real SOS. If there is no flag but the file has words of an emergency, it says "Possible emergency" and shows the words as they stand. Several of these are behind one button, below every flag and drop. "This file does not say" means the tool cannot tell you there was no emergency. While an emergency is open, no arrival time is given for that person.

To end an alert, press **Dismiss**, then **Yes, dismiss it**. Each signal is dismissed by itself. **Bring it back** takes the last one back, and it is also in the person's row. Loading a file again raises its emergencies again. The alert then says when you dismissed it before.

If someone has not moved for 45 minutes, the row says so and no arrival is given. A height lost faster than a person goes down on foot is an alert of its own. "The limits Live uses", below, says how both are judged and what is not caught.

**The bar at the top of every screen** shows who may need somebody, the most serious first:

1. an emergency flag in a tracker file,
2. a drop with little or no movement after it, then any other drop,
3. somebody who has not moved for hours; below that drops of more than 24 hours ago after which they moved,
4. messages that mention an emergency, all in one line, then an SOS test, or a cancellation with no SOS before it,
5. one low height reading, a height that does not fit the route (on the screens with the mountain), somebody far off the route, and who is not drawn in the picture and why.

Everybody with a flag, a drop or hours without movement has a line of their own. On a phone each person has one short line. If they do not all fit, the bar says for example "3 people: scroll". Press a line to go to that person in Live. An alert can be dismissed only there.

A dismissed emergency flag comes back with a new file. A dismissed drop does not, unless the person has not moved since, or the drop has become more than 100 m larger. A new drop is a new alert. No drop goes away by itself: the tool cannot tell skis from somebody being carried.

**Words of an emergency are looked for in English only**, for example SOS, mayday, rescue, evacuation, "need help", "cannot move", a broken leg or arm, "I fell", unconscious, bleeding, CPR, "send helicopter", "out of oxygen", HAPE, HACE and avalanche. **The list is never complete: read the messages themselves.** A message in another language raises nothing. "No emergency" and "this is not an SOS" raise nothing either.

#### The limits Live uses

**These are this project's own choices, not a rescue standard.**

| Limit | What happens |
|---|---|
| Height 150 m or more from the drawn route | A plain line says so. An arrival is given only "if on the route". |
| Height 300 m from a mapped line, or 300 m outside the section's listed heights | Alert: "Position does not fit the route". No section and no arrival. |
| Height 800 m from a straight link between two places | The same alert. The limit is wider because the real way can be far from a straight link. |
| Height lost faster than on foot: more than 30 m in 2 minutes, 90 m in 6, 100 m in 10, 250 m in 20, 400 m in 30 or 850 m in 60, plus a margin of 60 m, or of 4.9 times the scatter of the heights if that is more | Alert: "Dropped 412 m in 10 minutes", with the times and heights. No arrival. If there is little or no movement after it, it stands at the top beside an emergency flag. The tool does not know the cause. |
| Such a drop ended more than 24 hours before the person's newest fix, and they moved on within 2 hours after it, and they are not lying still now | All of those drops of a person are one alert, low in the order: "3 earlier drops, the latest ...". It does not hold back the arrival. You dismiss them together, and they stay dismissed in later files. |
| The newest height is that low and nothing has come after it | "One reading so far". No arrival until the next reading. |
| A height that comes back faster than a person can | Counted and shown as an odd height reading. No alert. |
| Height lost of 200 m or more, at 250 m an hour or more, over 30 minutes to 3 hours without a height | A plain line. No alert. |
| Height down by 100 m or more, at 10 m a minute or more, and no alert; or up by 300 m or more within 30 minutes | A plain line, for an hour. |
| More than 1 km from the route on the map | "4.3 km off the route line: is this the right mountain?", in the bar at once. Another 8,000 m summit is named if the fix is nearer to it and within 20 km of it. No section and no arrival. It is not asked at a camp of the route. |
| No movement for 20 minutes | "No movement measured since", or "Little or no movement since" where a very slow climb (under 35 m an hour) cannot be excluded. The arrival stays. |
| No movement for 45 minutes | "Not moving since", or "Little or no movement since". No arrival. Time before the planned start does not count. |
| No movement now for 2 hours or more, and a drop before it that nobody has dismissed | The latest drop is a full alert, however old it is and also near a camp: "Dropped 434 m in 10 minutes ... Little or no movement since 08:45 (38 h 50 min)". Somebody resting at base camp after a ski run gets this once. Dismissed, it does not come back for that drop. |
| No movement for 2 hours, and not at a camp or base camp of the route, nor marked as holding | It goes into the bar and to the front of the person's line in the table, with the full time, for example "Not moving since 13:05 (26 h)". Time before the planned start counts. Not said more than 300 m below base camp. |
| No movement for 12 hours above 7,000 m | The same, also at a camp or while holding. |
| Within 500 m of a camp on the map and 150 m in height | Counts as at the camp. Where the camp is not placed on the terrain, the map alone decides. Somebody who lies still there below 7,000 m is said in their row only, not in the bar. |
| Within 2 km of base camp or advanced base camp on the map and 200 m in height | Counts as at that camp. |
| Several people at one camp above 7,000 m, not moving for 12 hours or more | One line for all of them, for example "6 people at Camp 4 not moving for 12 h or more", with who has been there longest and without "Check with the climber". |
| Within 30 m of the target on the map and 150 m in height, in a fix at most 30 minutes old | "Reached". An older fix is "last fix near", with its age. |
| Last fix more than 30 minutes old | "Stale". No arrival, and the marker stays where it was. |
| Forecast fetched more than 12 hours ago | It is called old. |

**What is not caught.** The more often the tracker reports, the smaller the fall it can show. The table gives how many of 100 made-up falls above 5,800 m raised a drop alert, with six fixes after the fall and heights that scatter by 12 m. They are simulations by this project, not real falls.

| Height lost | Fix every 2 min | every 7 min | every 10 min | every 12 min | every 30 min |
|---|---|---|---|---|---|
| 150 m | 99 | 12 | 6 | 1 | 0 |
| 220 m | 100 | 93 | 88 | 51 | 0 |
| 300 m | 100 | 100 | 100 | 99 | 0 |
| 420 m | 100 | 100 | 100 | 100 | 1 |
| 650 m | 100 | 100 | 100 | 100 | 100 |

With a poorer signal more are missed. **No alert does not mean that nobody has fallen.** This tool has not yet read a file from a real current tracker.

### Hazards

Two separate things are shown, and they are never added into a score.

- **The list of route sections** gives documented hazards, with a listed severity from 1 to 3. A label says how far the list was checked at its sources, and the small **i** beside it gives the details. On most routes not everything was checked. The severity numbers are an editorial reading on every route, not sourced figures.
- **The coloured areas** are worked out from the shape of the ground. Colour is the type of ground. The outline is how serious it is, not how likely: solid is most serious, dashed is middle, dotted is least.

| Button | What it marks |
|---|---|
| **Slope band** | Ground at 30 to 45 degrees |
| **Runout** | Ground that a slide from such a slope could cross |
| **Fall** | Ground at or near steep drops |
| **Lee** | Slopes facing away from the wind you set |

Press a camp or the ground to read it. **Open table** shows every section together.

**What "Not checked" means.** To check a section, the tool must know where both ends are. If a camp's position does not match the ground, the sections next to it are not checked, or only in part. On K2 this is 3 of 6 sections. No colour there tells you nothing about the danger. The panel also counts sections checked along an **estimated line**, or along a **straight line between camps**, because climbers do not follow those lines exactly.

### Weather

1. Set the wind limit, in the field called **Sample wind limit** at first. It should be your own figure, agreed with your forecaster. The wind limit is a sample value until you enter your own. Leave the field empty for no limit; then no candidate windows are looked for.
2. Read the shaded band. It runs from the lowest to the highest weather model. The line is the middle.
3. Look for hatched areas. These are **candidate windows**: times when the wind is at or below the limit. They are not advice. A candidate window needs every model that has reported so far. If one stops, the page names it and gives no window from there on.
4. Check whether the models agree. Agreement is not certainty.
5. A loaded forecast shows when it was fetched and how old it is. After 12 hours it is called old.

When a model has no data for an hour, the page says so beside the figure, for example "Range from 2 of 3 models: NOAA GFS has no data for 09:00". The range is then narrower because a model is missing, not because the models agree.

The tabs give more: **Windows**, **Up the route**, **Pressure** and **Notes**.

**Load live forecast** shows the licence terms first. It would send the mountain's position and height to a free weather service. How its answers are read was checked against two real answers, on 31 December 2026. Neither had missing hours, so what the pages do with gaps has been tried with made-up data only.

With a real forecast, Plan and Weather say: "Planning aid only. Check a full forecast and people who know the mountain." That line stays.

### 3D view

- **Look round:** drag, or choose a camp and press **Stand here**. **Free orbit** goes back.
- **Light:** choose a low sun, midday or night, or move the clock.
- **Weather:** the browser draws clear weather only, and offers nothing else. Clouds are for the combined app.
- **Sight line:** choose two points to see whether the ground blocks the view between them. "Not settled" means the ground data is too coarse to say.
- **Fly:** press **Circle the peak** or **Follow the route**, then **Play**. Follow the route needs a mapped line. If your device asks for less motion, you step through instead.

**Save or share** opens four choices:

- **Picture:** choose a shape and a light, then **Save picture**. The name, height, credits and warnings are written on it.
- **Video:** choose a flight, speed and light, then **Record video**.
- **Link:** opens the same view again. It holds no team, plan or file. A link to `localhost` works only on your own PC.
- **GPX:** a file that maps and GPS tools can read. **Save GPX** saves the route with a note of where each position comes from. **Open a GPX track** draws a track of your own over the ground, marked "Imported track: not checked". It stays in your browser until you remove it, and is never sent anywhere.

### Plan

1. Under **Nights**, press a night to change where you sleep, the highest point that day and your note. The arrows move it, **+** adds a night and **×** removes it.
2. Under **Push**, set the start time and your turnaround time.
3. Under **Team**, add people and any oxygen. Oxygen starts empty: enter the bottles and both flows before you simulate. Under **Wind**, set the wind limit. **Assumptions** are off unless you turn them on.
4. Press **Simulate this plan**. The results are ranges: altitude, findings from the ascent rules, acclimatisation, hours up high, oxygen and the summit day.
5. Use the bar at the foot to play the planned summit day on the mountain. It appears only when the first part of the push has a sourced time.

A new plan starts from a template. It is a starting point, not a recommendation. Its dates are placeholders inside the season listed for the route. If you choose other dates, the tool may say "Outside the listed season". That is a fact about dates, not advice.

**To compare two plans:** open **Variant**, press **Duplicate**, change the copy, then press **Compare**. You can keep three plans for each route. The tool never says which is better.

**To keep or move plans:**

- Plans are kept in this browser, at this web address. Another browser, device or address will not show them.
- **Save plans to a file** saves this route or all routes. It says whether team names are included, and you can leave them out.
- **Load plans from a file** shows what is in the file first. Nothing you have is replaced unless you say so. **Undo the load** works until your next change.

### History

First ascents, winter ascents, routes, seasons, a timeline and disputes for each mountain. **Not found** lists what the research looked for and could not find. **Show names** switches people's names on or off.

### Replay

Six real expeditions, one entry at a time: Everest 1978 and 1996, K2 in 2008, winter 2020–21 and July 2022, and Manaslu 2012.

1. Choose a case. The tool moves to its mountain and route.
2. Press **Play**, or press an entry in the timeline.
3. Open **This entry** for what was happening, or **The case** for decisions, disputes, factors and lessons.

It is a **reconstruction** from published accounts, not a record made at the time. It is not a clock: many entries have no time of day. **Show names** works as in History. **What if** runs a changed plan. It does not say what would have happened.

### References

Every source, credit and licence. Press **References**, or the small page button, at the top right, or **More**, then **References** on a phone. **Reuse** gives the conditions. **Not read** lists what could not be opened. The project holds no quotations from the American Alpine Journal, ExplorersWeb, the Himalayan Database, 8000ers.com or Alan Arnette's site: the entries are in our own words, with links.

## 5. The combined app (Windows PC only)

### Start it

1. Open `C:\Milo\summit8000\unreal` in File Explorer.
2. Click the address bar, type `cmd` and press Enter.
3. Type one of these and press Enter.

| Type this | You get |
|---|---|
| `Combined.bat Everest overlay` | Everest, with the panels floating over the picture |
| `Combined.bat overlay` | The globe first, then the mountain you choose |
| `Combined.bat Everest` | Everest, with panels fixed at the top and right |

Double-clicking `Combined.bat` also gives Everest with fixed panels. The fixed panels show Live only, with no globe, Plan, History or Replay.

To open another mountain, use its name in place of Everest: `K2`, `Kangchenjunga`, `Makalu`, `ChoOyu`, `Dhaulagiri`, `Manaslu`, `NangaParbat`, `AnnapurnaI`, `GasherbrumI`, `BroadPeak`, `GasherbrumIi` or `Shishapangma`. Lhotse is part of Everest: open Everest, then choose Lhotse in the panels.

**Keep the small black window open.** It runs the panels, and it stops them by itself when you close the app.

### Move around

- Hold a mouse button and move to look round.
- W A S D to move, E and Q for up and down, the wheel to change speed, Left Shift to go faster. If the keys do nothing, click the mountain first.
- A short left click picks a point.

### If your saved plans are missing

The black window shows a **port** number, usually 8000. Plans, teams and logs belong to the port they were saved on. If 8000 is busy, the app takes the next free number, and your earlier plans are not shown. They are not lost.

To get them back: close the app, close any black window where you typed `python -m http.server 8000`, and start the app again. The start file for the web tool uses other numbers, so it does not get in the way. Saving your plans to a file also protects you, but saving from inside the combined app has not been tried.

### Hazard notices

With hazard areas on, the picture always shows "Hazard areas from slope shape only. Not an avalanche forecast." It also says how many sections were not checked. If it says "Hazard areas could not be shown", treat it as no information, not as no hazard.

### Clouds

With floating panels, open **3D view**, then **Cloud**. Choose Clear, Wisps, Cloud collar, Cloud sea or Closed in, then set the amount and height. If the tab says **Weather** instead, the viewer you have does not offer this yet. The newest cloud is made for Everest and K2 only. Clouds are illustrative, not a forecast.

### Changing weather

With floating panels, open **3D view**, then **Cloud**, and press **Play** under **Changing weather**. The sky moves slowly from clear to building, storm, clearing and back, about two minutes for one round. Choose half, normal or double speed. A small control over the picture lets you pause or stop it. If you see no Play button there, the viewer you have does not offer this yet.

- It is for the eye only. It is **illustrative, not a forecast**, and no figure in the tool is read from it.
- It pauses when an alert comes ("Weather paused: alert"), when the page is hidden, and after the computer has slept. It goes on only when you press **Go on**.
- It stops when you choose a cloud look or a weather scenario, another mountain or another view.
- If your system asks for less motion, the sky changes in a few slow steps.

### What has been tried in Unreal

**Seen working on the PC, in automatic tests:** both layouts, choosing a mountain, the sun following the clock, routes and camps on the ground, picking a point, and hazard areas.

**Not tried in Unreal yet:**

- the globe as the first screen
- the screen that covers the picture while a mountain loads
- the flights
- the changing weather
- the 3D view's own viewpoints
- the "Not checked" count over the picture
- Plan's file buttons

**Not tried by hand yet:** clicking and typing in the panels, and how flying feels.

Pictures, videos and GPX files cannot be saved from the combined app. Use the web tool for those. Planned positions from Plan are listed in words there, not drawn on the mountain.

## 6. The Fly files (Windows PC only)

These show the mountain only: no routes, camps, panels, hazard areas or warnings.

1. Open `C:\Milo\summit8000\unreal`.
2. Double-click the file for the mountain, for example **`Fly K2.bat`**.

There is one for each mountain except Lhotse, which is in `Fly Everest.bat`. The files start correctly, but nobody has yet reported flying by hand.

| Key | Action |
|---|---|
| W A S D | Move |
| Mouse | Look |
| E / Q | Up / down |
| Mouse wheel | Change speed |
| Left Shift (hold) | Five times faster |
| Alt + F4 | Quit |

The finished film of K2 is `C:\Milo\summit8000\unreal\Renders\movies\K2_final_titled.mp4`.

### What is real in the Unreal picture

- **Real:** the shape of the ground, how far snow and rock reach (from a dated satellite picture) and glacier outlines.
- **Approximate:** rock colours and the heights of rock bands.
- **Invented for looks:** fine snow and rock detail, crevasse shading, clouds and the plume at the summit.
- **Not built:** icefalls and seracs as solid shapes.
- **Best from a distance.** Close views are soft.
- **Known wrong:** Manaslu's summit is 126 m too low, and Dhaulagiri is rounded and 29 m too low.

## 7. If something goes wrong

| What you see | What to do |
|---|---|
| The browser cannot open the page | Check that the black window is still open |
| "Python was not found" | Install Python from the Microsoft Store |
| Your plans, team or log are missing | Use the same browser and address as before. For the combined app, see section 5 |
| A file does not save | Read the message beside the button. Open the tool on your own computer |
| No 3D picture | The browser cannot draw 3D. Try Chrome or Edge on another device |
| A mountain does not open in Unreal | Tell the Claude session on the PC which one, and copy what the black window says |

## 8. Before you share anything

- **The GitHub project is public.** Do not put real plans, team details or tracker files in it. Saved plan and expedition files can hold names.
- **8000ers.com and the Himalayan Database need written consent for reuse; it is being asked for.**
- OpenStreetMap positions must keep their credit and be shared on the same terms. This includes GPX files.
- The free weather service is for non-commercial use only.
- The Megascans materials in the Unreal picture are licensed to you.
- Get a legal review before you give the tool to others, paid or free.
