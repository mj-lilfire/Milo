# Glass interfaces: current practice, numbers and failure modes

Research notes for the Summit 8000 "floating glass" restyle. Compiled 2026-12-30.

Evidence grades used below:
- **[READ]** page fetched and read in full in this session.
- **[SNIPPET]** known only from search-result snippets or a search summary; wording and numbers not checked against the page.
- **[CALC]** my own arithmetic (WCAG 2.x contrast formula, sRGB compositing), not a published figure.
- **[JUDGEMENT]** my synthesis; no single source.

Hosts that could not be fetched from this session (blocked by network policy): www.nngroup.com, learn.microsoft.com,
fluent2.microsoft.design, www.joshwcomeau.com, and the Dribbble shot. Everything attributed to them is [SNIPPET].
The Dribbble reference ("AI SaaS Website", shot 26250936) was not seen; nothing here describes it.

---

## 1. Apple: Liquid Glass (2025) and what happened to it

### 1.1 Rules from Apple's own guidance

Source: HIG Materials, developer.apple.com/design/human-interface-guidelines/materials.md [READ]; HIG Color,
.../color.md [READ]; WWDC25 session 219 "Meet Liquid Glass" [READ via page summary, not the raw transcript].

- Glass is a **functional layer for controls and navigation that floats above content**. "Don't use Liquid Glass in the
  content layer." Tables, lists and reading surfaces are not glass. [READ, HIG]
- "Use Liquid Glass effects sparingly ... Limit these effects to the most important functional elements." [READ, HIG]
- **Two variants, never mixed in one interface** (WWDC 219):
  - *Regular*: blurs and adjusts luminosity of the background to keep text legible. "Use the regular variant when
    background content might create legibility issues, or when components have a significant amount of text, such as
    alerts, sidebars, or popovers." [READ, HIG]
  - *Clear*: highly translucent, no adaptive behaviour, for components over photos and video. Only when all three hold:
    it sits over media-rich content; that content is not harmed by a dimming layer; and what sits on the glass is bold
    and bright. [READ, WWDC 219 summary]
- **Dimming layer: "If the underlying content is bright, consider adding a dark dimming layer of 35% opacity."** Not
  needed over sufficiently dark content. [READ, HIG]. Small elements can use localised dimming so less of the scene is
  darkened. [READ, WWDC 219 summary]
- **No glass on glass.** Things placed on a glass surface use fills, transparency and vibrancy, not a second sheet of
  the material. [READ, WWDC 219 summary]
- **Larger glass is more opaque**: "Liquid Glass appears more opaque in larger elements like sidebars to preserve
  legibility over complex backgrounds and accommodate richer content." Small elements (toolbars, tab bars) flip between
  light and dark with the content beneath; large ones (menus, sidebars) adapt but do not flip, because flipping a big
  surface is distracting. [READ, HIG Color + WWDC 219 summary]
- Larger glass also simulates a thicker material: deeper, richer shadows and softer light scattering. Shadow opacity
  rises over text and falls over plain light backgrounds. [READ, WWDC 219 summary]
- **Colour**: glass has no colour of its own. "Apply color sparingly ... reserve it for elements that truly benefit from
  emphasis, such as status indicators or primary actions. To emphasize primary actions, apply color to the background
  rather than to symbols or text ... Refrain from adding color to the background of multiple controls." Over colourful
  or visually rich content "prefer a monochromatic appearance for toolbars and tab bars". [READ, HIG Color]
- Do not put an opaque solid fill on a glass control; tint it instead. [READ, WWDC 219 summary]
- **Resting state must be legible**: content may scroll under controls, but "its default or resting state ... maintains
  clear legibility." Avoid content and glass intersecting in steady states. [READ, HIG Color + WWDC 219]
- **Scroll edge effect**: content dissolves (blur plus reduced opacity) as it passes under floating glass; a "hard"
  uniform style for pinned headers. [READ]
- Motion: glass "materialises" by modulating the light effect rather than fading; menus grow out of the button that
  opened them; touch lights the material from the touch point. [READ, WWDC 219 summary]
- Concentric corners: glass controls nest into the rounded corners of their container. [READ, WWDC 219 summary]
- **Accessibility settings and what each does** [READ, WWDC 219 summary]:
  - Reduce Transparency: glass becomes frostier and hides more of what is behind it.
  - Increase Contrast: elements become predominantly black or white with a contrasting border.
  - Reduce Motion: weaker effects, elastic behaviour off.

### 1.2 Standard materials (pre-Liquid-Glass, still current for content)

[READ, HIG Materials]

- Four thicknesses: ultra-thin, thin, regular (default), thick. "Thicker materials, which are more opaque, can provide
  better contrast for text and other elements with fine features. Thinner materials ... help people retain their context."
- Text on materials uses "vibrant" label colours with levels: label, secondary, tertiary, quaternary. "Avoid using
  quaternary on top of the thin and ultraThin materials, because the contrast is too low."
- Illustrated wrong example: a mid-grey (systemGray3) symbol on a translucent material; right example: the vibrant
  primary label colour. Rule: never put a fixed mid-grey on glass.
- Apple gives no public blur radius, tint alpha or saturation figures for any of these. Any number quoted for
  "Apple's blur" on the web is someone's reverse engineering.

### 1.3 visionOS glass

[READ, HIG Materials + HIG Color]; WWDC23 sessions 10076/10073 [SNIPPET].

- The window material "limits the range of background color information so a window can continue to provide contrast
  for app content while becoming brighter or darker depending on people's physical surroundings". That is the key
  idea for a UI over uncontrolled imagery: clamp the dynamic range of what shows through, do not just blur it. [READ]
- No dark mode; the glass adapts to luminance behind it. [READ]
- Material roles inside a window: thin for interactive elements (buttons, selected items); regular to separate sections
  (sidebar, grouped table); thick for a dark element that must stay distinct on a regular background (text field). [READ]
- Three vibrancy levels only: label (standard text), secondary (footnotes, subtitles), tertiary "for inactive elements,
  and only when text doesn't need high legibility". [READ]
- "Use color sparingly, especially on glass ... Prefer using color in bold text and large areas. Color in lightweight
  text or small areas can make them harder to see." [READ]
- "avoid displaying a bright object on a very dark or black background, especially if the object flashes or moves." [READ]
- White text preferred on glass; body text is a heavier weight by default (semibold reported in community notes);
  stacking lighter materials on each other reduces contrast. [SNIPPET, WWDC23 10076 and community notes]
- Eye-target minimum 60 pt, achievable by size plus spacing. [SNIPPET, WWDC23 10073]. (Summit 8000's own floor is 44 px.)

### 1.4 The backlash and Apple's retreat

- Beta 3 of iOS 26 (July 2025) already cut transparency; press described it as less striking but easier to read.
  [SNIPPET, heise, 9to5Mac, MacRumors]
- Nielsen Norman Group, "Liquid Glass Is Cracked, and Usability Suffers in iOS 26" (Raluca Budiu): text over
  translucent elements becomes hard or impossible to read (Mail, Messages with a background image); "anything placed
  on top of something else becomes harder to see"; also crowded tab bars and controls that appear, vanish and move.
  [SNIPPET; article not fetched]
- Apple Developer Forums thread 811219: glass "significantly reduce[s] text readability", lowers contrast, causes
  visual fatigue in prolonged use; Reduce Transparency and Increase Contrast help less than before. [SNIPPET]
- **iOS 26.1 (3 November 2025)** added Settings > Display & Brightness > Liquid Glass: Clear (default) or **Tinted**,
  which raises opacity and contrast. Two presets, no slider. Reviewers found the difference small ("only goes so
  far", Six Colors; no visible difference on macOS beta, TidBITS). [SNIPPET, several outlets agree]
- **iOS 27 (2026)** replaced the toggle with a **slider from clearest to most tinted**, with a live legibility preview;
  the midpoint is the default and MacStories reports the **new default is more tinted than iOS 26's Clear**.
  Reduce Transparency and Increase Contrast remain separate. [SNIPPET, 9to5Mac, MacStories, MacObserver, BGR, others]

What to take from this: the company with the most resources to make glass adaptive still had to move the default
toward more opaque and hand users a control. A product that cannot adapt per pixel should start from the tinted end.

---

## 2. Microsoft Fluent: Acrylic, Mica, Smoke

All [SNIPPET] (learn.microsoft.com and fluent2.microsoft.design blocked) plus general knowledge of the WinUI API.

- Acrylic recipe is a fixed stack: background, Gaussian blur, exclusion blend, colour/tint overlay, noise texture.
  A widely repeated reconstruction uses **30 px blur**. A third-party QML port defaults to blur 32, tint opacity 0.65,
  luminosity 0.01, **noise opacity 0.02**. Treat these as "about 30 px blur, about 60 to 80% tint, about 2% noise".
- WinUI AcrylicBrush exposes TintColor, TintOpacity, TintLuminosityOpacity and FallbackColor. The fallback solid
  colour replaces the material when transparency effects are off, in battery saver, on low-end hardware, and when
  the window is inactive (background acrylic). High contrast mode removes the material. (General knowledge of the
  documented behaviour; not re-read today.)
- Fluent 2 names four materials: solid, mica, acrylic, smoke. Mica: opaque, wallpaper-tinted, for long-lived base
  surfaces. Acrylic: translucent, for transient light-dismiss surfaces (menus, flyouts). Smoke: a dimming layer under
  modals. (Roles from general knowledge; the page itself was not read.)
- Microsoft's usage rule, as generally documented: acrylic for transient or supporting surfaces, not for the primary
  reading surface. Same conclusion as Apple's "not in the content layer".

The Fluent lesson: translucency is one parameter of a material that also has a tint, a luminosity clamp, grain and a
defined opaque fallback. The fallback is part of the design, not an afterthought.

---

## 3. Web implementation practice

### 3.1 Values seen in current recipes

[SNIPPET] from CodePen, DEV, AWS Builder Center, LogRocket, Figma resource library. These are blog and demo values,
useful as a range, not a standard.

| Property | Range seen | Notes |
|---|---|---|
| backdrop blur | 12 to 28 px common; 30 px in Acrylic reconstructions | several guides say 8 to 16 px is the cost/benefit sweet spot and that 12 px is hard to tell from 40 px |
| backdrop saturate | 140%, 150%, 170%, 180% | 180% is the usual "Apple-like" figure; purpose is to push colour back after blur greys it |
| fill, demo "dark glass" | rgba(255,255,255,0.08) and similar | this is the dated, illegible end: no protection over bright content |
| border | 1 px, white at 0.18 to 0.30 alpha; brighter top edge up to 0.40 | |
| inset top highlight | inset 0 1px or 1.5px 0, white at 0.4 to 0.85 | |
| outer shadow | 0 8px 32px rgba(0,0,0,0.2) typical | on dark UI the rim and highlight matter more than the shadow |

- `backdrop-filter` needs the `-webkit-` prefix alongside it. Wrap in `@supports` with a near-opaque fallback.
- CSS `backdrop-filter` cannot displace pixels, so true refraction/lensing needs an SVG displacement filter, which is
  Chromium-only in `backdrop-filter` and expensive. Not worth it here. [SNIPPET, DEV/LogRocket]
- Josh Comeau, "Next-level frosted glass": the blur only samples what is directly behind the element, so glass looks
  flat. Fix: extend the backdrop element beyond the visible box and crop it with `mask-image`, so nearby colour bleeds
  in; add a second thin blurred strip with raised brightness as a lit edge. [SNIPPET; article not fetched]

### 3.2 Performance

[SNIPPET] Chrome developer blog on animated blur, Mozilla bug reports, assorted guides.

- Each backdrop-filter element makes the browser capture, blur and composite what is behind it. Cost grows with
  blurred area and radius.
- Do not animate the blur radius. Animate opacity or transform of an already-blurred layer.
- Keep the count of simultaneous blurred surfaces low; guides say "a handful per viewport". No authoritative cap.
- Software rendering (no GPU) makes it laggy.

### 3.3 User preferences

- `prefers-reduced-transparency`: Chromium only (118 or 119 depending on the tracker), Firefox behind a flag or very
  recent, **Safari none**. MDN marks it limited availability. So the readable state must be the default and the media
  query an enhancement; also offer an in-app control. [SNIPPET, Chrome blog, caniuse, MDN]
- `prefers-contrast: more` and `forced-colors: active`: go solid with a visible border (mirrors Apple's Increase
  Contrast behaviour). `prefers-reduced-motion`: drop elastic/parallax motion.

### 3.4 Embedded over Unreal: a hard technical limit

- A CSS `backdrop-filter` blurs only what the browser itself painted. In an Unreal web-browser widget with a
  transparent page, the terrain is not in the page, so **the page cannot blur the terrain**; a "glass" panel there is
  a flat tint. [JUDGEMENT from how compositing works; the search found no direct statement]
- Unreal's own UMG Background Blur widget applies a post-process Gaussian blur to everything beneath it, so real frost
  over the 3D scene has to be drawn by the host behind each panel rectangle. Known issues: opaque inside 3D (world
  space) widget components; a UE 5.7 forum report of rounded-corner background blur vanishing in packaged builds.
  [SNIPPET, Epic docs and forums]
- summit8000/unreal/BRIDGE.md lists browser transparency over the viewport as open item 1 and says not to use the
  overlay layout until it is answered; docked panels are separate opaque browser widgets around the viewport.
  [READ, local file]
- Consequence: design the glass so it is fully legible as **tint only, no blur** (the embedded worst case), and treat
  blur as an enhancement where the page owns the pixels behind (standalone web with its own 3D canvas).

---

## 4. Text over uncontrolled imagery: maps, HUDs, camera feeds

- Sawyer et al., "Glanceable, legible typography over complex backgrounds", Ergonomics 2020 (PubMed 32425139):
  Gaussian blur and a semi-transparent scrim were the best middle layers for legibility; a combination of the two was
  then optimised; among letter-level treatments drop shadows did best. [SNIPPET, abstract only; no effect sizes seen]
- TU Delft thesis (2025) on on-screen text over complex backgrounds: a backing plate ("billboard") beat plain text;
  varying the plate's opacity made no significant difference in their range; drop shadow helped plain text. An older
  AR-label study found white text on a semi-transparent black plate best. [SNIPPET]
- Esri (Charlie Frye): satellite and aerial imagery is "the ultimate variable background"; halos are the standard fix;
  match the halo to the background rather than defaulting to white. EU Data Visualisation Guide: halo in the
  contrasting tone. [SNIPPET]
- Apple HIG: "Maps ... displays a light color scheme when in map mode but switches to a dark color scheme when in
  satellite mode." [READ]. Over photoreal terrain, dark chrome is the precedent.
- Xbox Accessibility Guideline 102 (Contrast): measure HUD text against the **lowest-contrast part** of a non-solid
  background; let players put a solid backing behind on-screen text and adjust its opacity (Sea of Thieves cited);
  high-contrast mode target 7:1 for all UI. [SNIPPET]
- US DOT/FHWA HUD symbology guidance: 3:1 minimum, 7:1 preferred symbol contrast. [SNIPPET]
- DJI Fly user forums: white telemetry over the camera view is "generally unreadable" against sky; pilots tilt the
  camera down to read it and ask for the dark backing the older Go 4 app had. [SNIPPET, forum posts, anecdotal]
- Nothing usable was found on Tesla, Mapbox Standard, ForeFlight or QGroundControl panel styling. Not covered.
- WCAG 2.x reference points (general knowledge): body text 4.5:1 (AA), 7:1 (AAA); large text 3:1; non-text UI and
  state indicators 3:1; target size 24 px (AA, 2.2) and 44 px (AAA).

---

## 5. Worked contrast numbers for a dark glass tint [CALC]

Setup: tint colour #0A101C (near-black blue), white text, WCAG 2.x ratio, sRGB alpha compositing. "Backdrop
brightness" is a `brightness()` term in the backdrop-filter applied to the scene before the tint. Blur does not lower
the worst case: a snowfield blurred is still a snowfield.

White text contrast over pure white (255) snow, by tint alpha:

| tint alpha | no dim | backdrop brightness 0.8 | 0.7 | 0.6 |
|---|---|---|---|---|
| 0.35 | 2.3 | 3.4 | 4.3 | 5.5 |
| 0.45 | 3.1 | 4.5 | 5.5 | 6.8 |
| 0.55 | 4.2 | 5.9 | 7.0 | 8.4 |
| 0.62 | 5.4 | 7.2 | 8.4 | 9.8 |
| 0.68 | 6.7 | 8.6 | 9.8 | 11.1 |
| 0.72 | 7.7 | 9.7 | 10.8 | 12.1 |
| 0.78 | 9.7 | 11.5 | 12.5 | 13.6 |
| 0.85 | 12.5 | 14.0 | 14.7 | 15.4 |

Minimum tint alpha over pure white snow to reach a threshold:

| text | target | no dim | brightness 0.8 | 0.7 | 0.6 |
|---|---|---|---|---|---|
| primary, white 100% | 4.5:1 | 0.57 | 0.46 | 0.37 | 0.25 |
| primary, white 100% | 7:1 | 0.70 | 0.62 | 0.55 | 0.47 |
| secondary, white 72% | 4.5:1 | 0.69 | 0.61 | 0.55 | 0.46 |
| secondary, white 72% | 7:1 | 0.84 | 0.79 | 0.76 | 0.72 |
| tertiary, white 55% | 4.5:1 | 0.81 | 0.76 | 0.72 | 0.67 |

Other backdrops at tint 0.62, no dim: sky blue 9.0, mid rock 12.8, night 19.3 (primary). Snow is the only binding case.

Two findings:
1. **Apple's 35% black dimming layer alone gives white text only 2.4:1 over pure white.** It is a helper for bold
   glyphs on clear glass, not a text-legibility guarantee. Do not copy "35%" as the panel tint.
2. The demo-style fill `rgba(255,255,255,0.08)` adds nothing over snow. A dark tint below about 0.55 fails AA for body
   text over snow without a brightness clamp.

Embedded caveat: where the page cannot filter the scene (section 3.4), only the "no dim" column applies.

---

## 6. What separates premium glass from dated glassmorphism [JUDGEMENT, with sources noted]

Dated (2020-21 Dribbble glassmorphism): white 8 to 15% fill, uniform 1 px white border all round, heavy blur over a
purple/pink gradient blob, one big soft shadow, glass on glass on glass, thin light-weight text, colour everywhere.
It only ever worked on a background the designer controlled.

Premium (Liquid Glass, visionOS, Acrylic done well):
1. **Glass is rationed.** Navigation, toolbars, floating controls, transient popovers. Reading surfaces are thicker or
   solid. (Apple, Microsoft)
2. **Thickness scales with content.** More text or larger area means more opaque. (Apple)
3. **Luminance is clamped, not just blurred.** A tint plus a brightness/dynamic-range limit so the worst backdrop
   cannot break contrast. (visionOS glass, Acrylic luminosity layer)
4. **Saturation is restored** after blurring so the panel does not go grey (140 to 180%).
5. **Directional edge light**, not a uniform outline: brighter top/leading edge, fading round the sides, plus a hairline
   dark outer edge so the panel still separates from snow. A commentary source puts it as "a uniform 1px semi-white
   stroke all the way round is glassmorphism"; a lit edge with direction reads as material. [SNIPPET]
6. **Layered shadows**: a tight contact shadow plus a wide ambient one, larger for larger panels. (Apple: bigger glass,
   deeper shadow)
7. **A trace of grain** (Acrylic's roughly 2% noise) to stop banding in large soft gradients and to make the surface
   read as a physical sheet. No source ranks grain as essential; it is a finishing touch.
8. **Monochrome chrome, one accent.** Colour is for status and the single primary action, applied as a fill. (Apple)
9. **Concentric radii**: inner radius = outer radius minus padding. (Apple concentricity; formula from a third-party
   blog [SNIPPET])
10. **Quiet motion**: surfaces grow from their trigger, 150 to 250 ms; no blur animation; no large parallax ("a
    few-pixel highlight drift feels premium, inch-wide parallax can induce vertigo" [SNIPPET]).
11. **A designed opaque fallback** and a user control over transparency. (Fluent fallback colour; iOS 26.1 toggle and
    iOS 27 slider)

---

## 7. Known failure modes to design against

| Failure | Where documented | Guard |
|---|---|---|
| Text unreadable over bright or busy content | NN/g on iOS 26; Apple forums; DJI Fly forums [SNIPPET] | tint floor from section 5; test over the worst snow frame |
| Thin or grey text on glass | HIG wrong-example; visionOS colour guidance [READ] | weight 500+ for small text; no fixed mid-greys; 3 text levels only |
| Glass stacked on glass | WWDC 219; WWDC23 [READ/SNIPPET] | one glass layer; inner groups are fills or hairlines |
| Colour on every control | HIG Color wrong-example [READ] | one accent fill per view |
| Light/dark flipping of large surfaces | WWDC 219 [READ] | fixed dark scheme (matches Apple Maps in satellite mode) |
| Controls that move, collapse, vanish | NN/g [SNIPPET] | fixed positions for safety-relevant controls and labels |
| Accessibility settings that barely help | iOS 26 press and forums [SNIPPET] | "solid" mode must be genuinely solid, not slightly frostier |
| Blur cost, jank | Chrome, Mozilla [SNIPPET] | few blurred surfaces, static blur, moderate radius |
| Blur unavailable (embedded host, no GPU, unsupported) | section 3.4 | tint-only state passes contrast on its own |
| Low-vision users, eye strain in long sessions | Fast Company, NN/g, forums [SNIPPET] | user transparency control; high-contrast mode |

---

## 8. Recommended starting numbers for Summit 8000 [JUDGEMENT, built on sections 1 to 5]

These are proposals to test against real frames (bright snow, dark rock, night), not verified values.

Material tiers (dark scheme only; tint base about #0A101C):

| Tier | Use | Tint alpha | Backdrop filter (where the page owns the backdrop) | Contrast over pure white snow, primary / 72% secondary |
|---|---|---|---|---|
| Thin (chrome) | pill nav, toolbar buttons, chips, map controls: short bold labels and icons | 0.62 | blur 20px saturate 160% brightness 0.8 | 7.2 / 4.7 with filter; 5.4 / 3.7 tint-only |
| Regular (panel) | side panels, cards with figures and short text | 0.74 to 0.78 | blur 24px saturate 150% brightness 0.8 | about 10 to 11.5 / 6.2 to 6.9 with filter; 8.2 to 9.7 / 5.2 to 6.0 tint-only |
| Thick (reading) | caveats, source notes, tables, long text, any warning copy | 0.86 to 0.90 | blur 28px saturate 140% | 12.5+ / 7.3+ tint-only |
| Solid | reduced-transparency, high-contrast, forced-colors, no backdrop-filter | 1.0 | none | full |

- Embedded tint-only rule: Thin may carry only primary-level (100% white), 14 px+ medium-weight labels; anything at
  secondary level sits on Regular or thicker. If the embedded host cannot blur, raise Thin to 0.70.
- Text levels: primary white at 0.95 to 1.0; secondary at 0.72 minimum; tertiary at 0.55 only on Thick and only for
  inactive items. "Sample data", "unverified", source labels and range caveats are never tertiary: secondary at
  minimum, on Regular or thicker, 4.5:1 guaranteed tint-only.
- Small text (under 14 px) weight 500 or more. Numerals tabular. No light weights on glass.
- Edge: 1 px inner border, white 0.14 to 0.18 overall with the top edge at 0.28 to 0.35 (gradient border or inset
  0 1px 0 highlight); plus 1 px outer ring rgba(0,0,0,0.35) so the panel edge survives on snow.
- Shadow: 0 1px 2px rgba(0,0,0,0.30) contact + 0 12px 32px rgba(0,0,0,0.28) ambient for panels; chrome pills
  0 1px 2px + 0 6px 16px at 0.22.
- Grain: 2 to 3% monochrome noise overlay on Regular and Thick only.
- Radii: panels 20 to 24 px; cards inside 14 to 16 px (outer minus padding); pills fully rounded; controls 12 px.
  Float margin from the window edge 12 to 16 px; gap between floating panels 12 px; panel padding 16 to 20 px.
- Controls: 44 px minimum height and width, 8 px minimum gap.
- Accent: one hue, used as a fill for the single primary action and the selected nav pill. Hazard and status colours
  keep their own meaning, always paired with a text label, never used as decoration or as a verdict.
- No glass inside glass: groups inside a panel are 1 px hairlines (white 0.10) or a flat fill (white 0.06), no blur.
- Limit blurred surfaces to about 4 to 6 on screen; never animate the blur; transitions 160 to 220 ms on opacity and
  transform; honour prefers-reduced-motion.
- Fixed dark scheme, no light/dark flipping with the scene.
- User setting "Panel transparency: Glass / Tinted / Solid", defaulting to the Tinted end (the direction Apple's
  default moved in iOS 27); also wired to prefers-reduced-transparency, prefers-contrast and forced-colors.
- Acceptance test: every text style measured against the brightest snow frame, tint-only, per the Xbox rule of
  measuring against the lowest-contrast part of the background.

---

## Sources

Read in full this session:
- Apple HIG, Materials: https://developer.apple.com/design/human-interface-guidelines/materials
- Apple HIG, Color: https://developer.apple.com/design/human-interface-guidelines/color
- Apple WWDC25 session 219, Meet Liquid Glass (page summary): https://developer.apple.com/videos/play/wwdc2025/219/
- Local: /home/user/Milo/summit8000/unreal/BRIDGE.md

Snippet only:
- NN/g, Liquid Glass Is Cracked, and Usability Suffers in iOS 26: https://www.nngroup.com/articles/liquid-glass/
- NN/g, Glassmorphism: https://www.nngroup.com/articles/glassmorphism/
- Commentary on the NN/g piece: https://anderegg.ca/2025/10/12/nielsen-norman-group-on-ios-26-usability ; https://www.osnews.com/story/143522/liquid-glass-is-cracked-and-usability-suffers-in-ios-26/
- Apple Developer Forums 811219: https://developer.apple.com/forums/thread/811219
- iOS 26.1 Tinted: https://www.macrumors.com/how-to/ios-26-1-reduce-liquid-glass-effects/ ; https://sixcolors.com/post/2025/11/soaping-up-liquid-glass-less-transparency-more-contrast/ ; https://tidbits.com/2025/10/21/ios-26-1-to-add-optional-opacity-to-liquid-glass/ ; https://www.engadget.com/mobile/smartphones/how-to-adjust-the-liquid-glass-effect-in-ios-261-203634681.html
- iOS 26 beta 3 toning down: https://9to5mac.com/2025/07/07/liquid-glass-in-ios-26-beta-3-is-much-less-dramatic-as-apple-optimizes-redesign-for-usability/
- iOS 27 slider: https://9to5mac.com/2026/06/15/ios-27-adds-new-liquid-glass-slider-on-iphone-heres-what-it-lets-you-do/ ; https://www.macstories.net/stories/ios-and-ipados-27-review/2/ ; https://www.macobserver.com/tips/round-ups/how-to-customize-liquid-glass-ios-27/
- WWDC23 visionOS: https://developer.apple.com/videos/play/wwdc2023/10076/ ; https://developer.apple.com/videos/play/wwdc2023/10073/
- Microsoft Acrylic: https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic ; AcrylicBrush: https://learn.microsoft.com/en-us/windows/windows-app-sdk/api/winrt/microsoft.ui.xaml.media.acrylicbrush ; Fluent 2 material: https://fluent2.microsoft.design/material
- Xbox Accessibility Guideline 102: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102
- Josh Comeau, backdrop-filter: https://www.joshwcomeau.com/css/backdrop-filter/
- Chrome, animated blur: https://developer.chrome.com/blog/animated-blur ; prefers-reduced-transparency: https://developer.chrome.com/blog/css-prefers-reduced-transparency ; MDN: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency ; https://caniuse.com/mdn-css_at-rules_media_prefers-reduced-transparency
- Sawyer et al. 2020, Ergonomics: https://pubmed.ncbi.nlm.nih.gov/32425139/
- TU Delft thesis: https://repository.tudelft.nl/record/uuid:b9e5e25d-08a2-4fae-ba1d-ec97f0da3601
- Esri on text over imagery: https://www.esri.com/arcgis-blog/products/product/mapping/can-you-read-me-now ; EU Data Visualisation Guide, text halos: https://data.europa.eu/apps/data-visualisation-guide/text-halos
- FHWA HUD contrast: https://www.fhwa.dot.gov/publications/research/safety/03065/03.cfm
- Unreal Background Blur: https://dev.epicgames.com/documentation/unreal-engine/using-the-background-blur-widget-in-unreal-engine ; UE-41001: https://issues.unrealengine.com/issue/UE-41001 ; UE 5.7 regression thread: https://forums.unrealengine.com/t/ue5-7-regression-umg-background-blur-with-corner-radius-becomes-invisible-in-packaged-builds-ue5-6-ok/2694843
- DJI Fly readability threads: https://mavicpilots.com/threads/cant-read-the-screen.83514 ; https://forum.dji.com/thread-222744-1-1.html
- CSS recipes: https://dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg-3m07 ; https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/ ; https://builder.aws.com/content/3JaXfmBTrdpdUBM2DOQFfpzJriU/building-an-apple-style-liquid-glass-ui-for-a-business-dashboard
- Glass vs glassmorphism commentary: https://setproduct.com/blog/liquid-glass-vs-glassmorphism ; https://tessl.io/registry/leefanv/build-liquid-glass/files/references/design-rules.md ; https://www.creativebloq.com/web-design/ux-ui/its-time-to-stop-the-apple-inspired-obsession-with-glass-ui-before-it-starts
