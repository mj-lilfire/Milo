# Everest South Col: what each kind of cloud would do from this camera

## Chosen

30 December: the creative director reports that the owner approved any of the drafts, and chose the **bank behind the mountain and round the left shoulder, with low warm mist between the near ridges and a summit plume**. The numbers are in `cloud_layers` in the plan, and match the PC session's final settings in `unreal/Tools/everest_cloud_looks.json` (look B without its right shoulder, plus look C's mist). The final stills may still change the choice.

Checked every 4 s through the shot, both shapes, on plain ground data:

- **Route and summit:** the banks never cover the drawn route. At most their highest billows touch 1% of the summit pyramid.
- **Mist:** up to about three quarters of the visible route is seen through it late in the shot. It is thin (density 0.05), so keep it that thin.
- **4 s, title:** no bank reaches the sky behind the letters. The **plume does**: blowing to 148 degrees it runs right from the summit and widens until, by about 1.5 km out, it is as tall as the letters. Unless it is thin by then it could hide much of the right half of the word, even with a perfect matte. The title is placed from the shape of the ground, so the letters would be painted over the plume. Either give overlay.py a sky matte that treats the plume as "not sky" (`--mattes`), or keep the plume faint until the title has gone at 7.5 s (5.5 s on the phone version).
- **4 s, phone:** the bank fills only about 2% of the tall frame. **Agreed:** the phone render uses a top of 9,200 m (`top_9x16` in the plan), which gives about 5% at an average billow, still off the route.
- **20 s:** clear. The bank fills the sky behind the mountain, and mist crosses only the lower ground.
- **33 s and later:** at 148 degrees the plume still reads well, about a fifth of the frame wide in the wide version.

Film `everest-south-col`, 40 s, stills at 4, 20 and 33 s. Percentages are the share of the picture where that cloud would show, measured on plain ground data with flat-topped cloud. In Unreal a layer's "top" is its highest billow and most tops are lower, about 82% of the depth on average. To get the flat top named here, set the layer higher: for the bank behind, base 5,200 and top 8,400 m gives about 7,800 m.

| Cloud | In frame, wide: start / middle / end | In frame, phone | Route hidden at 33 s |
|---|---|---|---|
| Valley sea, top 5,300 m | 0% / 2% / 3% | 0% / 1% / 2% | nothing |
| Valley sea, top 5,600 m | 1% / 5% / 4% | 0% / 8% / 8% | Icefall (Base Camp to Camp 1): 32% |
| Valley sea, top 6,000 m | 1% / 18% / 19% | 0% / 19% / 18% | Icefall (Base Camp to Camp 1): 70% |
| Bank in front, 5,800 to 6,600 m, 5 to 8 km out | 0% / 29% / 26% | 12% / 24% / 24% | Icefall (Base Camp to Camp 1): 100%; Western Cwm (Camp 1 to 2): 56% |
| Bank behind the mountain, top 7,800 m | 8% / 17% / 20% | 2% / 6% / 8% | nothing |
| Mist on near ridges, top 5,800 m, beyond 8.5 km | 0% / 0% / 0% | 0% / 0% / 0% | nothing |
| Mist on near ridges, top 6,300 m, beyond 8.5 km | 0% / 0% / 0% | 0% / 9% / 5% | Icefall (Base Camp to Camp 1): 18% |
| Summit plume, downwind to the east-southeast | 7% / 2% / 2% | 6% / 2% / 2% | nothing |
| Mix: sea 5,300, bank behind 7,800, mist 5,800 | 8% / 17% / 20% | 2% / 7% / 9% | nothing |

## What this means

- **Valley sea alone is not enough.** At the start no low ground is in the picture, so it cannot show behind the title. A top at 5,300 m stays off the route but hardly shows; from 5,600 m it begins to cover the Icefall.
- **A bank behind the mountain** is the safest way to get cloud into every still. It shows behind the title and never touches the route.
- **A bank in front**, like K2's, hides the whole Icefall and about half of the Western Cwm. If the owner chooses it, let the line fade behind it as in the K2 film; Unreal cannot yet make a bank clear during a shot.
- **The plume** shows most at the start, when little else is moving, and hides nothing.
- **Mist on the near ridges** only shows with a top near 6,300 m, and then mostly in the phone version.
- **Best mix for this camera:** bank behind to about 7,800 m, plume, and low mist in the Khumbu valley to 5,300 m.
- The near ridges at the bottom fall into real shadow during the shot: only about a fifth of the ground at 5,000 to 6,000 m still has sun at the end. Blue haze there would help too.
