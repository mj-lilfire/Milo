# Summit 8000 cinematic fly-throughs: research report

30 December 2026. Prices are US dollars before tax unless stated.

**How far to trust each claim.** Tags are used throughout:

- **[R]** read on the provider's own page today
- **[S]** from search results only; the page itself was not opened
- **[P]** reported by the PC session today
- **[M]** computed here from the project's own terrain and route files
- **[J]** my judgement

Only Epic's documentation and the npm font packages could be opened from this environment. **Every price, music licence, platform rule and AI-tool term below is therefore [S] and must be checked before money is spent or a film is monetised.** The hosts to open are in section 10. Full links are in `sources.md`.

---

## 1. Recommendations

1. **Make the whole pilot in Unreal first, with nothing bought.** The look depends more on light, camera distance and cloud than on plugins. The first purchase worth considering is Ultra Dynamic Sky ($49.99 [S]), and only after the free cloud settings in section 2 have been tried.
2. **Keep the camera 4 km or more from what it is looking at, 8 to 10 km where possible.** Terrain holds from 8 to 10 km, is acceptable at 4 to 6 km on 8 m data, and goes soft under 2 to 3 km [P]. No plugin fixes this: the missing detail is not in the data. Hide near ground with cloud.
3. **Build the plume as real volume inside the engine's cloud material**, not as planes. Reasons in section 2.
4. **Open each film with the name standing in the sky behind the summit, lit by the same low sun**, with the height below. It appears once, in the first 8 seconds. The owner chose the tall lettering on 30 December.
5. **Draw full base-camp-to-summit routes for three routes only:** Everest South Col, Everest North Col, and Manaslu. Those are the only mapped lines that reach a summit (section 6). The other films should be made without a complete route.
6. **Music: use Scott Buckley's CC BY tracks for the pilot (free), and move to one paid library for the series.** Epidemic Sound or Artlist both fit; compare their current business terms first.
7. **Do not generate climbers inside route shots.** At the distances where the terrain looks real, a climber is 1 to 4 pixels tall in 4K [M]. Use a line of head torches at dawn, made in Unreal and labelled illustrative. For close human shots, license real Everest footage (about $69 to $89 a clip [S]) before trying Higgsfield.
8. **Label every film "3D visualisation"**, and turn on the platform AI label whenever any generated image is used.

**Cost of the pilot:** free version $0. Best-quality version roughly $500 to $900 in the first month, of which about $345 is one-off software (section 9).

---

## 2. Unreal tools for the look

### What the project has now [P]

Only two plugins are enabled (Python and Editor Scripting). Films use Movie Render Queue; Movie Render Graph is untested. Cloud is the engine's stock Volumetric Cloud. The plume is crossed translucent planes that look flat, uniform and hard-edged, and ignore the sun. The first Everest film was rendering when I asked: 24 seconds, 1080p, path-traced, 16 samples, about 1 second a frame. It looks painterly from the denoiser, with noise in the sky.

### Free changes to try first, in order

| Change | Why it should help | Evidence |
|---|---|---|
| Use the **NFOR temporal denoiser** instead of the default | It reads neighbouring frames and is described as more stable for animation. The default treats each frame alone, which could explain the "painterly" look. Set `r.PathTracing.SpatialDenoiser.Type 1`. Whether it works together with Reference Motion Blur is not stated, so test both | [R] Path Tracer page |
| Turn on **Reference Motion Blur**; set spatial samples to 1 and put all samples into temporal | Epic recommends exactly this split. All samples are then taken before denoising, and motion blur becomes real | [R] Path Tracer page |
| Raise to **64 samples** a pixel | The PC session expects 48 to 64 | [P] |
| Set `r.PathTracing.CloudMultipleScatterMode 2` | Turns on true light scattering inside clouds. The default is an approximation. This targets the "softer and flatter" clouds directly. Epic warns it can greatly increase render time | [R] Path Tracer page |
| Turn on cloud shadows on the sun light | In the path tracer clouds only shade the ground if this is set | [R] Path Tracer page |
| For Lumen tests: `r.VolumetricRenderTarget 0`, `r.VolumetricCloud.HighQualityAerialPerspective 1`, more view and shadow samples, per-sample atmospheric transmittance | Epic's own steps for cinematic cloud | [R] Volumetric Cloud page |

### The plume

The key constraint: Epic lists **Heterogeneous Volumes** (the engine's VDB and fluid renderer) as only partly supported in the path tracer, with "Sky Atmosphere not yet supported" [R]. Volumetric Clouds **are** supported with Reference Atmosphere since 5.6 [R]. So:

- **Plan A, recommended [J]:** add the plume as an extra density term in the cloud material, anchored to the summit and stretched downwind. It should then get sunlight, self-shadowing and haze for free. The existing noise code in `build_plume.py` can be reused. Each peak needs its own width, length and gustiness. Risk: the cloud's step size may be too coarse for something 100 m thick. Not tested.
- **Plan B:** simulate or buy a VDB, render it in the normal (deferred) renderer as a separate layer, and composite it over the path-traced plate. The Desert & Snow VDB Collection on Fab has snowstorm volumes; whether it includes a ridge plume is unknown [S].
- **Near spindrift:** Niagara particles, only for shots within about 1 km. The pilot has none.

### Tools compared

| Tool | What it does | Cost | Unreal 5.9 | Helps our weak points? | Verdict |
|---|---|---|---|---|---|
| Sky Atmosphere, Volumetric Cloud | Physical sky, haze, cloud, shadows | Free | Built in [R] | Clouds, yes | **Use** |
| Cloud-material plume | See above | Free | Built in | Plume, probably | **Use** |
| Heterogeneous Volumes, Sparse Volume Textures | Real VDB clouds and smoke | Free, marked Experimental | Built in [R] | Hero clouds in Lumen only | Second choice |
| Niagara Fluids | Smoke and gas simulation | Free | Plugin in engine [R] | Plume, small scale | Only if A and B fail |
| Ultra Dynamic Sky | Weather and cloud presets | $49.99 [S] | Reported ready for 5.8 and 5.9 [S] | Better cloud shapes quickly. It uses the engine's own single cloud layer [S], so not a different renderer. It could conflict with the project's C++ sky controller [J] | Buy only if free cloud fails |
| SkyScape | Similar | $19.99 [S] | Not confirmed | Unknown | Skip |
| trueSKY | Third-party cloud renderer | Not found | Not found | Unknown | Skip: no current evidence |
| Free VDB clouds (CGHEVEN) | Ready-made clouds | Free, CC0 [S] | Imports as VDB | A hero cloud near camera | Useful for plan B |
| EmberGen | Fast smoke simulation, for a custom plume | About $20 a month or $300 a year for indies [S] | VDB export not confirmed in this search | Plume plan B | Only if needed |
| Cesium for Unreal | Streams world terrain | Plugin free; data plans not checked | v2.30 lists 5.6 to 5.8 [S] | No. Our terrain is better, and Google's tiles are already excluded by the project | Skip |
| MetaHuman, Mass crowds | People | Free with engine | Yes; some parts Experimental [R] | Not at our distances | Skip for pilot |
| NVIDIA DLSS | Faster frames | Free | Manual found lists up to 5.7 [S] | No: an Epic community guide advises against it in Movie Render Queue because of artefacts [S] | Skip |
| Topaz Video | Upscaling | From $299 a year [S] | n/a | Invents detail on a real mountain | Skip |
| Frame interpolation | Fewer frames to render | Various | n/a | Smears cloud and ridgelines [J] | Skip |

**Licence.** Unreal 5.9's new terms reportedly make rendered films free of seat fees at any company size [S].

### Camera

- **Keep the scripted paths.** Camera Rig Rail and Sequencer keyframes do the same job by hand [R]; a script is easier to repeat across peaks.
- **Speed.** The South Col line is 12.4 km long on the map [M]. Flying it in 25 seconds is about 500 m a second, which makes the mountain look like a model. Move slowly and let the *line* travel instead.
- **Shake.** Very slight, slow drift only. No handheld shake.
- **Height.** The current path stays 350 m above ground. That puts soft terrain in the foreground. For films use at least 2 km clear, or cover the foreground with cloud [J].

### Render settings and time

Estimates scaled from the PC session's own timings (1 s at 1080p/16 samples; 40 to 50 s at 4K/96 samples). They assume cost grows with pixels times samples, and do **not** include true cloud scattering, which will add more.

| Output | Frames | Per frame at 64 samples | Total |
|---|---|---|---|
| Horizontal, 75 s, 3840x2160 | 1,800 | 16 to 30 s | 8 to 15 hours |
| Vertical, 30 s, 2160x3840 | 720 | 16 to 30 s | 3 to 6 hours |

Stay with Movie Render Queue for the pilot because it already works. Movie Render Graph becomes worthwhile when separate layers are needed: it has per-layer renderers and a temporal denoiser switch [R].

### Colour, grain, lens

- Render 16-bit linear EXR, not PNG. Turning on OCIO in Color Output disables the engine's tone curve automatically [R], so the look is made once, in the grade.
- Grade in **DaVinci Resolve**. The free version exports up to UHD at 60 fps; film grain is a Studio feature ($295 one-off) [S]. In the free version, add grain in Unreal or skip it.
- Grade target: warm sun, cool shadow, lifted haze, no crushed blacks. Very light grain also hides banding in the sky.
- Lens effects: a trace of bloom on snow. No lens flares or chromatic aberration; they read as computer graphics.

---

## 3. Reference films

I have **not watched** these; video sites are blocked here. Descriptions are from search results, except Taranaki, which the project had already studied.

| Reference | What is known about how it was made | What to take |
|---|---|---|
| [Mt Taranaki 1:1 Replica](https://www.therookies.co/projects/62784), Leo Li | Unreal 5.3, real terrain and land-cover data | Low sun, layered haze, cloud passing in front. The PC session's breakdown is in `BRIEF.md` |
| [OXYGEN 2](https://greenlife.video/cases/oxygen2), Green Life Cinema | Unreal 5.3, Gaea, Cinema 4D, After Effects, for a documentary about an Everest team | The closest match to this project. Graphics are finished in After Effects, not in the engine |
| [Everest VR](https://www.unrealengine.com/developer-interviews/unreal-engine-4-summits-mount-everest), Sólfar and RVX, 2016 | Photogrammetry from a reported 300,000 photos, then Unreal 4 | Close-ups work only with photographs of the actual ground. This is why ours are soft |
| [National Geographic 2019 mapping](https://storymaps.arcgis.com/stories/c87bc0a59c0144008e25d50a5dd1b192) | Helicopter lidar plus drone photogrammetry of the Khumbu | Same lesson. The project treats this data as reference only |
| [3D RealityMaps / DLR Everest](https://www.dlr.de/rd/en/desktopdefault.aspx/tabid-7224/12028_read-30710/), 2011 | Satellite stereo imagery at about 0.5 m | Base-camp-to-summit narrative over real data |
| [NYT "Snow Fall"](https://en.wikipedia.org/wiki/Snow_Fall), 2012 | Lidar elevation plus satellite imagery, animated | One slow continuous move; the line and labels tell the story. I could not find how any NYT Everest piece was made |
| [DJI Everest flights](https://petapixel.com/2024/07/18/drone-captures-29000-foot-climbing-route-to-summit-of-mount-everest), 2022, 2024, 2025 | Real drone footage up the route | **Best realism check:** compare our light, haze and speed with these |
| Google Earth Studio map videos | [Two renders, with and without the line](https://coconote.app/notes/20af480b-058d-4f29-b4ba-a945e57cf85a), then the line is revealed in After Effects | The same two-layer method for our route |
| FATMAP | App closed 1 October 2024; the technology went into Strava | Clean single-colour line on natural terrain |
| fern (YouTube) | Its tools are not public | No reliable making-of found |

Existing Everest route videos to compare: [South Col animated map](https://www.youtube.com/watch?v=jd0e5I3HMvM), [3D guide to the summit route](https://www.youtube.com/watch?v=J2Yqp89dsTo).

**Do not use Google Earth Studio footage.** Google says it does not license the imagery for commercial applications, although monetised entertainment or educational YouTube videos with credit appear to be allowed [S]. Our own terrain avoids the question.

**Shot pattern to follow [J]:** title over cloud; slow orbit; route draws; rise to the summit; pull away. Three to six long shots, no fast cuts.

---

## 4. Format

| | YouTube film | YouTube Shorts | Instagram Reels |
|---|---|---|---|
| Shape | 16:9 | 9:16 | 9:16 |
| Deliver | 3840x2160, 24 fps | 1080x1920, 24 fps (sources disagree on whether 4K is accepted) | 1080x1920; many guides say 30 fps |
| Length limit | n/a | 3 minutes | 3 minutes to be recommended to non-followers |
| Our length | 60 to 90 s | **30 s; never over 60 s** | 30 s |

All platform figures are [S]. Three points matter:

- **Keep Shorts at 60 seconds or less.** Most sources say a Short over one minute with an active Content ID claim is blocked worldwide. One says this ended in September 2026. Staying under a minute avoids the issue.
- **Length studies disagree.** For Reels they variously favour 7 to 30 seconds, 45 to 60 seconds, and 90 seconds to 3 minutes. Test 20 and 40 second cuts of the same film.
- **First two seconds:** open on the mountain, not on black or a logo [J].

**Safe area for vertical.** Published numbers conflict. The box that satisfies both Google's reported overlay (840x960, centred) and Meta's reported ad margins (14% top, 35% bottom, 6% sides) is **x 120 to 960, y 480 to 1248** on a 1080x1920 frame. Keep all text inside it. The vertical mock-up does.

**One flight, two formats.** Do not crop. Use one flight path and one timing with two cameras: horizontal filmback 36 x 20.25 mm, vertical 20.25 x 36 mm, each with its own lens and aim. The PC session confirms the filmback must be swapped with the output size [P]. The title stills use horizontal angles of view of 33 and 21 degrees from the same position.

**Export.** H.264 High, BT.709, 4:2:0, AAC stereo 384 kbps. YouTube's listed 4K rate at 24 fps is 35 to 45 Mbps [S]; upload higher, about 60 to 80 Mbps, because it is re-encoded. The project's existing `libx264 -crf 17` is fine if bitrate lands there.

---

## 5. The opening title

Third version, after the owner twice asked for much better lettering and after the creative director's critique. **The owner has chosen Tall (Anton) for all films, and to keep the project's own music.**

| | Look | Files in `mockups/` |
|---|---|---|
| **A. Wide** (my recommendation for 16:9) | Archivo Expanded, bold, widely spaced. Modern documentary | `title-A-wide-16x9.jpg`, `title-A-wide-9x16.jpg` |
| **B. Serif** | Cinzel, widely spaced. Classic cinema | `title-B-serif-16x9.jpg` |
| **C. Tall** | Anton. The boldest; strongest on a phone | `title-C-tall-16x9.jpg`, `title-C-tall-9x16.jpg` |

![A](mockups/title-A-wide-16x9.jpg)

These come from a small custom renderer using the project's 8 m Everest heights. They show design and light. They are **not** Unreal renders; their snow, rock detail and cloud are invented.

**The owner picked out C (Tall) in the vertical Everest picture, as I read their message, and asked for much better quality.** Tall is now used in both shapes. The vertical C has wider letter spacing. The peak now sits clear of the R in both.

Improved picture: `title-tall-v2-9x16.jpg`. Further quality now comes from real Unreal frames, not from the preview renderer.

**K2, the second film:** `k2-title-A-wide-16x9.jpg`, `k2-title-C-tall-9x16.jpg`, and a route layout, `k2-route-16x9.jpg`.

**What makes it work: light, not effects**

- **Sunset.** From the west, the last sun is on the summit while the valley is in blue shade. The letters take the same light: warm at the top, cooler and thinner at the feet.
- No glow, bevel, outline or drop shadow on the name. Bevelled letters were tried and looked like office clip art.
- The name stands about 5 km behind the summit. The mountain hides its feet between two letters.
- The name is slightly dimmer than sunlit snow, so the mountain stays the brightest thing in frame.
- Width: 54 to 62% of a horizontal frame, about 80% of a vertical one, with open sky above.
- The height sits in the dark valley, in Archivo Expanded.

**The light, so Unreal can repeat it**

| | Sun direction (0 = north) | Sun height | Stands for | Title camera |
|---|---|---|---|---|
| Everest | 239.8° | 5.5° | About 16:33 Nepal time, 21 December | 11.8 km west and 0.75 km south of the summit, 6,900 m |
| K2 film | 113° | 27° | About 08:05 Pakistan time, 25 September | From the south, 13.4 km closing to 12.2 km, about 7,200 m |
| K2 sunrise | 90.8° to 93.1° | -0.5° to 2.8° | 05:46 to 06:02 Pakistan time, 25 September | From the south, about 15.6 km, drifting from bearing 176° to 180.5°, 7,100 to 7,250 m |

- Dates and times are calculated from the sun's position, to within a few minutes.
- The first sunset stills used 233°, a direction the sun never has at that height there. Options B and C 16:9 still show it; the difference is small.
- The edge between lit summit and shaded valley is partly my choice: about 6,950 m on Everest and 5,400 m on K2, on top of shadows cast by the terrain. In Unreal, let real shadows decide.
- On Everest, winter light goes with a March snow map. Say so if a date is ever shown.

**Movement and timing (designed, not yet animated)**

- The camera barely moves. The light moves: shadow climbs the face during the shot.
- The name does not slide or rise. Haze clears to reveal it over about 2.5 seconds, starting at 1.3 s.
- It dissolves by 8.1 s in 16:9 and by about 6 s in 9:16. The flight then continues with no title.

**Checks for every peak**

- The named peak must be clearly the highest thing in frame. From the west, a wide shot puts Nuptse above Everest. Positions for all fourteen peaks are in `title-viewpoints.md`.
- Every letter must still read. Covering too much of the R turned it into a B.

**The owner's reference video is not identified.** The Mt Taranaki film was assumed, but the creative director stepped through frames of it and found no title. What it does show is a nearly fixed view in which the light changes, and that is used here.

**Typefaces**

| Typeface | Licence | Notes |
|---|---|---|
| **Anton** (option C) | SIL OFL 1.1 [R, licence file] | Heaviest and most legible on a phone; long names such as KANGCHENJUNGA still fit |
| Big Shoulders 900 | SIL OFL 1.1 [R] | More character; second choice |
| Barlow Condensed | SIL OFL 1.1 [R] | Dropped: Archivo does this job |
| Oswald 700 | SIL OFL 1.1 [R] | Neutral |
| **Archivo** (option A, all heights and route labels) | SIL OFL 1.1 [R] | Wide and calm at its Expanded width |
| Cinzel (option B) | SIL OFL 1.1 [R] | Classic film serif |
| Bebas Neue | SIL OFL 1.1 [R] | Overused, and has no lower-case m |
| Druk Wide (paid) | $200 family, about $50 a style; the standard licence is reported to cover film titles and social posts [S] | The premium option |

Comparison sheet: `mockups/typefaces.png`. Prices for Knockout, Monument Extended and Trajan were not found.

**How to build it**

1. **In the scene (preferred).** Text 3D actor with the chosen font file; the plugin is Experimental [R]. Place it about 5 km behind the summit, facing the title camera. At that depth the word must be about 5 km wide to fill 60% of the horizontal frame. Use an emissive material with a warm-to-cool gradient from top to foot, and no shadow casting. The renderer then adds real haze, and cloud can pass in front.
2. **Fallback.** Render a sky matte, then place the text between sky and mountain in Resolve. Add a slight haze tint and blur at the foot of the letters.

The height should always be an overlay, so it stays sharp.

---

## 6. Routes, camps and altitudes

### What may be drawn [M, from `camp-positions/`]

| Route | Mapped line | Camps with a sourced position | In a film |
|---|---|---|---|
| Everest South Col | Complete, 611 points | Base camp and C1 to C4 | **Full route** |
| Everest North Col | Complete, 1,020 points, with one 118 m gap | All 6 | **Full route.** Leave the gap visible |
| Manaslu NE Face | Reaches the summit, 58 points | BC, C1, C3, C4; C2 derived | Full route, C2 marked derived. Built summit is 126 m low, so avoid close summit shots |
| Broad Peak | Stops 388 m from the summit, 10 points | BC only; 4 derived | Line to where it ends |
| Lhotse | Shared with Everest to C3 | BC to C3 | To C3 only |
| K2 Abruzzi | Base camp to C1 only; its position is marked as estimated | C1, C2; BC and C3 do not match the terrain | To C1, with an on-screen note that nothing above is mapped. Camera 12.5 km south at 8,000 m sees all of it and the skyline |
| Gasherbrum I and II | Glacier approach only | None sourced | No route |
| Annapurna I | Lower part; its identity is an inference | BC only | No route |
| Nanga Parbat, Makalu, Dhaulagiri | None | BC only | No route |
| Kangchenjunga, Cho Oyu, Shishapangma | None | None | No route |

**K2 needs a decision before it is promised as a route film.** It will be the most requested after Everest.

### Where to put the camera

I tested line of sight from 360 degrees around Everest at several distances and heights [M]. A camera **8 km from the summit on a bearing of 255 degrees (west-south-west), at 10,500 m**, sees 100% of the South Col line, with the nearest point 5.6 km away. At 9,500 m it sees 97%. For the North Col, 12 km out on a bearing of 15 degrees at 10,500 m sees 100%. Lower cameras lose parts behind Nuptse or the West Shoulder.

### Style

- One warm colour (amber or signal orange) with a thin dark edge. White vanishes on snow.
- Constant width on screen: about 8 px on a 1080-wide vertical frame, 10 px in 4K horizontal.
- The line draws in time with the music and stops briefly at each camp.
- Camp labels: name and height only, "Camp 2  6,400 m". At least 44 px tall on a 1080-wide frame. One new label at a time on vertical.
- Hidden parts of the line are faded or dashed, not drawn through the mountain as if visible.
- Use the route file's listed heights, not terrain heights, and show them as approximate.

### Honesty rules

- Draw mapped lines and sourced camps only. Leave gaps as gaps.
- Mark derived camps with a hollow symbol and "position estimated".
- Base camp's marker is 617 m from where the line starts. Do not join them.
- On screen while a route shows: "Route: OpenStreetMap contributors. Approximate. Not for navigation."

### How to build it

The project's current labels do not turn to face a moving camera [P], so films use a separate script instead: `summit8000/films/overlay.py`. It takes clean frames plus a camera position for each frame, and draws the line, labels, captions and credits. It applies the honesty rules above by itself. Tested on preview frames; not yet on an Unreal frame.

---

## 7. Music

### What reference films use

Orchestral and restrained, not trailer music. [14 Peaks](https://www.classical-music.com/features/tv-and-film-music/14-peaks-on-netflix-behind-the-scenes-with-the-composer-of-the-documentarys-orchestral-score) (Nainita Desai) used the London Contemporary Orchestra at Abbey Road with raspy, Central Asian-style solo strings. *Mountain* (2017) used Richard Tognetti and the Australian Chamber Orchestra with classical works. *Sherpa* (2015) was scored by Antony Partos. **These are style references only. None may be used without a licence.**

Brief for our track: 60 to 80 bpm, low drone, slow strings, one swell timed to the title, then space. Wind underneath.

### Sources (all [S] except where noted)

| Source | Price | After you cancel | Content ID | Business use | Suitable titles found in listings |
|---|---|---|---|---|---|
| **Scott Buckley** | Free, CC BY 4.0 | Permanent | Runs a Content ID system; the exact credit reduces claims | Allowed with credit | *Aphelion*, *Uprising*, *Titan*, *Cirrus*, *Hyperion* |
| **Kevin MacLeod** | Free, CC BY 4.0 | Permanent | Claims usually come from a missing credit; reported release within 72 hours | Allowed with credit | Not searched by title |
| **Epidemic Sound** | Creator about $9.99 a month yearly or $17.99 monthly; Business about $30 a month, billed yearly | Films published while subscribed stay cleared permanently; new ones do not | Connect the channel first | Business plan is aimed at brands and client work | Hampus Naeselius *Away*, *Last Frontier*; Jo Wandrini *Dance of Creation* |
| **Artlist** | Social about $9.99 a month yearly; Pro about $16.58 a month yearly | Same: published projects stay licensed, new ones do not | Add channels to the Clearlist while subscribed | Social covers your own channels, not paid ads; client work needs Pro or Business | Ian Post *The Dawning of a New Age*; Adam Dib *Where the Light Returns* |
| **Musicbed** | Conflicting: $16.99 to $29.99 a month personal, $49 to $99.99 commercial | Reported to stay covered | Not confirmed | Needs a higher plan | Luke Atencio *Cascade*; Slow Meadow *A Small Balloon and a Great Mountain* |
| **Soundstripe** | Pro $39.99 a month or $239 a year | Conflicting; keep the proof of licence | Pro clears up to 5 YouTube channels | Pro | Not searched |
| **Audio Network** | Per track, reported from about $10 to $30; no public list | One-off fee | Not confirmed | Creator or business licence | Not searched |
| **YouTube Audio Library** | Free | n/a | Safe on YouTube | **Standard tracks may not be usable on Instagram;** CC BY ones are | Not searched |
| **Project's own piece** | Free | Permanent | Nothing to claim | Yes | Made by `make_music.py`; nobody has listened to it yet [P] |

I have not heard any of these tracks. The choice needs human ears.

**Instagram.** Business accounts are reported to have only Meta's Sound Collection or music they have licensed themselves. The Sound Collection covers Meta platforms only. So put the licensed music **inside the video file** and do not use Instagram's music picker.

**Recommendation.** Pilot: listen to *Aphelion* and *Cirrus* first. Series: one paid library, since each peak should have different music. YouTube's spam policy gives channels using the exact same background music with repetitive AI imagery as an example of abuse [S].

---

## 8. Climbers and camps

### The scale problem

Height in pixels on a 3840-wide frame [M]:

| Lens and distance | Climber, 1.8 m | Tent, 3 m |
|---|---|---|
| 35 mm, 5 km | 1.3 | 2.2 |
| 50 mm, 5 km | 1.9 | 3.2 |
| 100 mm, 5 km | 3.8 | 6.4 |
| 200 mm, 5 km | 7.7 | 12.8 |

Detailed people are wasted here. Close enough to see a person is also close enough to see the soft terrain.

### (a) In Unreal: best first step

- **Dawn head-torch line.** Small lights moving up the mapped South Col line above Camp 4. Lights stay visible at a distance where bodies do not. Cheap, moving and honest when labelled.
- **Tents** as simple coloured dome meshes with a warm glow, at sourced camps only. No good high-altitude tent or down-suit climber turned up on Fab; [one rigged climber](https://superhivemarket.com/products/explorer-mountain-climber-rigged) is sold on Superhive [S].
- MetaHuman is not worth using beyond about 50 m.

### (b) Generative video tools (all [S])

| Tool | Useful for us | Price | Limits and terms |
|---|---|---|---|
| **Runway Aleph 2.0** | **Best fit:** adds an object to an *existing* clip and aims to leave the rest alone | $0.28 a second by API; plans about $15, $35, $95 a month | Up to 1080p and 30 s. Commercial terms not found |
| Runway Gen-4.5 | Still to video | $0.12 a second | 720p, 2 to 10 s |
| **Kling 3.0** | Still to video at higher resolution | About $0.112 a second at 1080p; plans from about $7 to $9 a month | Commercial use on paid plans only; free output is watermarked |
| Seedance 2.5 | First and last frame control, up to 30 s | About $1.70 to $1.84 a second at 4K | One seller says 4K is upscaled. Rights position not found |
| Google Gemini Omni Flash and Veo 3.1 Lite | Still to video; Lite takes start and end frames | About $0.07 a second at 720p (Omni) | Google retired most Veo 3.1 options in Flow in December 2026. Invisible SynthID mark. Commercial terms not found |
| Luma Ray 3.2 | Restyles video; HDR and EXR output suits grading | $30 a month | HDR with EXR reportedly triples the cost |
| **Higgsfield** | One account for many of these models, with camera presets | $19, about $59, $129 a month | Paid plans allow commercial use and it does not claim ownership. In 2026 it drew complaints over billing and marketing, and its X account was suspended |
| OpenAI Sora | None | n/a | **Shut down:** app 26 April 2026, API 24 September 2026 |

**Expected faults [J].** The mountain changes shape between frames, ridges and ropes flicker, climbers slide or merge, gear is wrong, and people appear where nobody could stand. The first fault is the serious one: a film that sells itself on real data cannot let a model redraw the peak.

On **Higgsfield**: it is a reasonable place to try several models for one month. It is a shop front for other companies' models, so going direct to one is cheaper once a winner is known.

### (c) Compositing

1. Render the Unreal plate and lock it.
2. Send only a small crop to the tool.
3. Take back **only the people**, using a mask. Put them over the untouched plate, matching grain, blur and haze.
4. Compare the terrain outside the mask with the original. It must be identical.

**Better: real footage.** Elia Saikaly licenses Everest clips, including climbing sequences and the Icefall, at about $69 for HD and $89 for 4K [S]. A two-second real climber between Unreal wides will beat a generated one. Caption the place correctly, and check the licence covers monetised social video and identifiable people.

### Disclosure

- **YouTube** asks for disclosure of realistic generated or altered content, including a realistic scene that did not happen. Clearly unrealistic animation is exempt. It also labels photorealistic AI content itself since May 2026. [S]
- **Instagram** requires the AI label on photorealistic video made or altered with AI. Several sources say unlabelled content stops being recommended. [S]
- **EU AI Act Article 50** disclosure duties for deepfakes have applied since 2 August 2026, with lighter treatment for evidently artistic work. [S] Whether they reach these films needs a lawyer.
- The rules found speak about AI. None said plainly whether a photoreal **non-AI** Unreal render must be labelled. Label it anyway.

| Content | On screen | Description | Platform AI label |
|---|---|---|---|
| Unreal only | "3D visualisation from satellite data" at the start | How it was made | Optional; recommended on first uploads |
| In-engine lights, tents | "Climbers and tents illustrative" during the shot | Same | As above |
| Any generated people | "AI-generated climbers" during the shot | Tool and shots named | **Yes, always** |
| Licensed footage | "Archive footage: name" | Credit | No |

Never show a generated climber or tent at a real accident site, in a named team's clothing, or resembling a real person.

---

## 9. Pipeline and pilot plan

**Pipeline:** Unreal plate (Movie Render Queue, EXR) → overlay script for route and labels → Resolve for grade, height line, music and credits → two exports.

**Current plan (30 December, after the owner's decision to finish the fly-through first and then try AI finishing):** K2 first (28 s), then Everest (24 s, later 80 s). Camera files, titles and route plans are in `summit8000/films/`, storyboards in `mockups/storyboard-first-films-*.jpg`, stories in `stories.md`. This replaces the timings in Films A and B below, which are kept for their notes.

**AI finishing** (for example with Higgsfield, or open models from Hugging Face run on the PC): the AI works on clean frames only. Then `check_ridges.py` rejects any clip in which the skyline or main ridges moved, a person watches it for invented detail, and the title, route and credits go on last. Such a film needs the AI label on YouTube and Instagram and an on-screen note.

### Film A: vertical, 30 seconds

| Time | Shot |
|---|---|
| 0 to 9 s | Opening title over the cloud tops, an almost still view from the west at sunset; music swell as haze clears from the name |
| 9 to 10 s | Text gone; the camera keeps climbing |
| 10 to 23 s | High west-south-west view; South Col line draws; camp labels small and brief, one at a time |
| 23 to 27 s | Line reaches the summit; plume in low sun |
| 27 to 30 s | Pull away; "Full film on YouTube"; short credit |

### Film B: horizontal, 75 seconds

| Time | Shot | Camera |
|---|---|---|
| 0 to 9 s | Opening title at sunset | About 11.8 km west, 6,900 m, about 61 mm; almost still while the light changes |
| 9 to 18 s | The camera begins to move, no text; last light on the summit | Climbing to about 8,500 m |
| 18 to 30 s | Slow arc across the south-west face | 9 to 10 km |
| 30 to 52 s | Route draws from base camp to summit | 8 km, bearing 255 degrees, 10,500 m; drift only |
| 52 to 60 s | Before dawn: head torches above Camp 4, labelled illustrative | 100 to 200 mm, 6 km or more |
| 60 to 68 s | Summit and plume against the sun | 200 mm, 8 km |
| 68 to 75 s | Rise and pull away; credits | |

The title viewpoint has nearer ridges in the bottom of the frame, and `NOTES.md` already flags dark foreground slopes near there. Cover them with valley cloud.

At 200 mm the terrain is magnified as if closer, so the last two close shots may look soft. Test one still of each before rendering. If soft, use 85 mm.

### What the PC session must build, in order

1. Denoiser, motion blur, samples and cloud-scattering test on one 2-second shot.
2. EXR output and the vertical camera.
3. Cloud-sea reveal with cloud between camera and mountain.
4. Plume in the cloud material.
5. Title in the scene.
6. Export of camera position, angle and lens per frame, for the overlay script.
7. Head torches along the line.
8. Low-resolution preview of both films for the owner **before** the overnight render.

The overlay script is written: `summit8000/films/`. It needs a camera export from the PC session in the format its README describes.

### Costs

| | Free only | Best quality |
|---|---|---|
| Engine, terrain, Megascans | $0 | $0 |
| Sky | Built in | Ultra Dynamic Sky $49.99, if needed |
| Edit and grade | Resolve free | Resolve Studio $295 |
| Music | Scott Buckley or own piece | Epidemic Sound or Artlist, about $10 to $30 a month, some billed yearly |
| Typeface | Anton | Anton, or Druk Wide $50 to $200 |
| Plume | Cloud material | Same, or EmberGen about $20 for a month |
| People | Head torches | Two real clips, about $180; or Runway or Kling for a month, $10 to $35 |
| **First month** | **$0** | **About $500 to $900** |

The upper figure allows for a yearly music plan and Druk. All prices are [S].

**What "best quality" really buys:** easier cloud presets, better grain and noise tools, more music, and real human footage. It does not buy sharper mountains.

### Reuse for the other peaks

Reusable unchanged: camera script, both formats, title style, plume and cloud materials, overlay script, grade, credits, export. New for each: viewpoint, sun and season, music, wording, and a check that the named peak looks highest.

Suggested order [J]: Everest South, Everest North, K2 (no full route), Nanga Parbat, Manaslu. Leave **Dhaulagiri, Annapurna and Kangchenjunga** until last: they are mostly 30 m data and look soft from much further away [P].

Give each film its own facts, script and shots. YouTube's monetisation policy excludes templated series with little narrative or educational value [S], and fourteen near-identical films would be at risk.

---

## 10. Rights, risks and checks

### Credits needed

Short on-screen credit (3 seconds): "Terrain: NASA HMA (Shean 2017), Copernicus DEM. Imagery: Copernicus Sentinel. Route: © OpenStreetMap contributors."

In the description:

> High Mountain Asia 8 m DEM: Shean, D. (2017), NASA NSIDC DAAC, doi:10.5067/KXOVQ9L172S2.
> Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
> Contains modified Copernicus Sentinel data 2025.
> Route, camp and glacier data © OpenStreetMap contributors, ODbL, openstreetmap.org/copyright.
> [Music credit exactly as the composer asks.]

The Sentinel year changes by peak: see the table in `NOTES.md`. The outer ring uses the 90 m Copernicus product; check whether its notice needs separate wording.

- **Megascans:** commercial renders are reported as allowed, with no attribution mentioned. The source files must not be shared [S].
- **OpenStreetMap:** a film is a "produced work": credit is required, but the film itself need not be shared [S].

### Needs legal review before monetising

1. **HMA 8 m data.** NASA's catalogue says "openly shared, without restriction" [S], but the data was made from commercial satellite images. Commercial reuse is not confirmed.
2. **Route lines traced from Strava.** The mapped Everest and Annapurna lines cite Strava's heatmap; the North Col line also cites 2bulu. OpenStreetMap has informal permission from Strava to trace into OpenStreetMap only [S]. Using the resulting OpenStreetMap data is normal practice, but this is worth one question to a lawyer.
3. Any generative tool's commercial terms and indemnity.
4. EU and UK disclosure duties for generated people.
5. Whether the channel is a business, which decides the music plan.

### Sensitivity

Everest is a place where people have died, including Sherpa workers. No dramatised accidents, no bodies, no "death zone" sensationalism, and no names of recent casualties. Use local names alongside: Sagarmatha and Qomolangma. Credit Sherpa work where climbers appear.

A smooth line can also make the route look easy or usable for navigation. The "approximate, not for navigation" caption is essential.

### Pages for the owner to open

None of these could be opened from here. The first six decide the pilot.

| Host | To check |
|---|---|
| `scottbuckley.com.au` | Credit wording, Content ID |
| `epidemicsound.com`, `artlist.io` | Current price, business plan, cancellation |
| `support.google.com` | AI disclosure, Shorts length and claims, encoding |
| `help.instagram.com`, `transparency.meta.com` | AI label, business music |
| `fab.com` | Fab licence; Ultra Dynamic Sky price and 5.9 support |
| `unrealengine.com` | 5.9 licence for films |
| `nsidc.org`, `earthdata.nasa.gov` | HMA commercial use |
| `dataspace.copernicus.eu`, `osmfoundation.org` | Exact credit wording |
| `runwayml.com`, `klingai.com`, `higgsfield.ai` | Commercial terms, only if generation is wanted |
| `licensing.eliasaikaly.com` | Clip licence |
| `blackmagicdesign.com`, `commercialtype.com` | Resolve limits, Druk licence |

---

## 11. Decisions for the owner

1. Start with the free pilot? **Recommended: yes.**
2. Head torches in Unreal, real licensed clips, or generated climbers? **Recommended: head torches first.**
3. Is the channel personal or run by a business? This sets the music plan and Instagram rules.
4. Is a K2 film without a complete route acceptable?
