# Glass panels for Summit 8000: engineering research notes

Written 2026-12-30. Scope: how to build floating frosted-glass panels on the web that stay legible
over bright snow, dark rock and night scenes, stay fast over a WebGL canvas, and still work inside
Unreal's embedded Chromium browser widget.

## 0. How far to trust this

- **No source page could be fetched.** developer.mozilla.org, www.w3.org, developer.chrome.com and
  www.joshwcomeau.com all failed to resolve (outside this session's allowed network domains).
  **Every sourced claim below comes from web-search result snippets only**, not from reading the
  page. Each is tagged `[snippet]`.
- `[computed]` = figures I calculated here with the WCAG 2 relative-luminance formula
  (scripts: `/tmp/claude-0/s/254526353871/scratchpad/glass/contrast.py` and
  `/tmp/claude-0/s/254526353871/scratchpad/glass/contrast2.py`). Alpha blending was done on sRGB
  values, which is how browsers composite. These are exact for a flat backdrop; they are the worst
  case for a real one.
- `[inference]` = my own engineering reasoning, not stated by a source. `[recall]` = from my own
  knowledge of the platform, not confirmed by a snippet in this session; check before relying on it.
- Nothing here was tested in a browser or in Unreal.

## 1. The single most important finding

**Blur cannot be the thing that makes text readable.** Three independent reasons:

1. Inside Unreal, with a transparent page over the 3D viewport, the page has no pixels of the
   scene. `backdrop-filter` filters "the pixels painted behind an element, up to the nearest
   ancestor that is a backdrop root" `[snippet, W3C Filter Effects 2 / MDN]`. The 3D scene is not
   painted by the page, so there is nothing to blur or dim: the panel is then just its tint colour
   at its alpha over raw terrain `[inference; a search summary reached the same conclusion and
   also marked it unconfirmed]`.
2. Blur lowers local detail, not brightness. A blurred sunlit snow slope is still near-white. The
   worst case behind a panel stays pure white whatever the radius `[inference]`. NN/g and others say
   the same in words: "Don't rely on the blur to create enough separation for text legibility. Add
   a semi-opaque backing layer" `[snippet, secondary article]`; NN/g: low-opacity glass "reduces
   text contrast and makes [the] background overly distracting" `[snippet]`.
3. Users and operating systems switch blur off (reduced transparency, forced colours, software
   rendering). The panel must already be legible at that point.

So: **contrast comes from the tint (a guaranteed minimum alpha), blur is decoration on top.**
Design every panel so it passes with `backdrop-filter: none`.

## 2. Guaranteed-contrast numbers `[computed]`

Tint colour = the app's current `--bg` `#0A0D10`. Backdrop = pure white (sunlit snow, worst case
for a dark panel). Over black rock or night every figure is higher, so white is the only case that
needs checking for a dark glass.

Minimum tint alpha for each current token to reach a WCAG ratio over pure white:

| Token (current value) | 3:1 | 4.5:1 | 7:1 | On opaque tint |
| --- | --- | --- | --- | --- |
| white `#FFFFFF` | 0.44 | 0.57 | 0.69 | 19.5 |
| `--text` `#E8EDF2` | 0.49 | 0.61 | 0.73 | 16.5 |
| `--weather` `#7FD6FF` | 0.59 | 0.70 | 0.82 | 12.0 |
| `--positive` `#6BE3B5` | 0.58 | 0.69 | 0.81 | 12.3 |
| `--accent` `#FFA23A` | 0.65 | 0.76 | 0.88 | 9.7 |
| `--muted` `#9FACB9` | 0.69 | 0.79 | 0.92 | 8.4 |
| `--alert` `#FF7A5C` | 0.71 | 0.82 | 0.96 | 7.6 |

Ratios at fixed alpha over pure white:

| Tint alpha | text | muted | accent | weather | alert | positive |
| --- | --- | --- | --- | --- | --- | --- |
| 0.60 | 4.36 | 2.22 | 2.56 | 3.17 | 2.00 | 3.25 |
| 0.66 | 5.42 | 2.76 | 3.19 | 3.94 | 2.49 | 4.04 |
| 0.72 | 6.80 | 3.46 | 4.00 | 4.94 | 3.12 | 5.06 |
| 0.76 | 7.92 | 4.03 | 4.65 | 5.76 | 3.64 | 5.90 |
| 0.80 | 9.21 | 4.69 | 5.41 | 6.70 | 4.23 | 6.86 |
| 0.82 (today's `--scrim`) | 9.92 | 5.05 | 5.83 | 7.21 | 4.56 | 7.39 |
| 0.84 | 10.67 | 5.43 | 6.27 | 7.76 | 4.90 | 7.94 |
| 0.88 (today's `--scrim-label`) | 12.24 | 6.23 | 7.19 | 8.90 | 5.62 | 9.11 |
| 0.92 | 13.83 | 7.04 | 8.13 | 10.06 | 6.35 | 10.30 |

Reading the table:

- **0.84 is the lowest single alpha at which every current token, including `--alert`, clears
  4.5:1 over pure white** (alert 4.90; at 0.82 it is 4.56, a 0.06 margin, too thin given section 6).
- A panel that is only 0.60 to 0.66 alpha is legible for primary text and nothing else. That is the
  "pretty glass" range most Dribbble shots use; it fails muted, accent and alert text over snow.
- 7:1 for primary text needs 0.73; 7:1 for all tokens is not reachable below 0.96.
- A lighter secondary colour buys little: `#CBD5DF` still needs 0.67 for 4.5:1 `[computed]`.

**Two-layer rule (keeps the glass look and the guarantee).** Alphas of stacked layers of the same
tint combine as `1 - (1-a1)(1-a2)` `[computed]`:

| Outer glass | Inner text plate | Effective |
| --- | --- | --- |
| 0.55 | 0.60 | 0.82 |
| 0.55 | 0.70 | 0.865 |
| 0.60 | 0.60 | 0.84 |
| 0.60 | 0.70 | 0.88 |
| 0.66 | 0.60 | 0.864 |

So the panel shell can be visibly see-through (0.60) at its rim, padding and header, while any
region that carries small text, figures, caveats or status colours sits on an inner plate of 0.60
to 0.70, giving 0.84 to 0.88 effective. The shell alone at 0.60 is only good for decoration and
for large white headings (white is 5.13:1 at 0.60).

**Pre-darkening with `backdrop-filter: brightness()`** lowers the alpha needed, but only where the
backdrop is page content (the browser build's own WebGL canvas). With the backdrop capped at 70 %
brightness: text needs 0.41 for 4.5:1, muted needs 0.75. At 60 %: text 0.30, muted 0.70
`[computed]`. Muted and alert colours barely benefit, so this does not remove the need for the
inner plate, and it does nothing in the Unreal overlay. Treat it as a look, not a guarantee.

**Light glass (white tint, dark text) is the wrong direction for this tool.** Worst case flips to
black rock and night. Ink `#0E1116` needs white alpha 0.49 for 4.5:1; a mid slate `#475569` needs
0.78 `[computed]`. A white panel at those alphas over a night scene is a glare source and competes
with the terrain. Stay with dark glass.

## 3. Edges, borders, focus: non-text contrast `[computed]` + WCAG

WCAG 2.2 points, all `[snippet]`:

- 1.4.3 Contrast (Minimum), AA: 4.5:1; 3:1 for large text, defined as at least 18 pt, or 14 pt
  bold (about 24 px / 18.66 px bold `[recall]`).
- Text on a varying background: G18 says shade the background around the letters so they "maintain
  a 4.5:1 contrast ratio with the background behind them"; F83 says check against the lightest
  part (for light text) first. A halo "that provides the necessary contrast ratio" is an accepted
  method. "If a page is very light on one edge and fades to very dark on the other edge, there is
  no color that can run across the page and meet the contrast guidelines on both edges": that is
  exactly bare text over terrain, so bare text is not allowed.
- 1.4.11 Non-text Contrast, AA: 3:1 against adjacent colours for what is needed to identify a
  control or its state, and for parts of graphics needed to understand them. Focus indicators must
  be visible (2.4.7) and 3:1 against adjacent colours.
- 2.4.11 Focus Not Obscured (Minimum), AA: a focused control must not be entirely hidden, which
  matters for floating panels that overlap.
- 2.4.13 Focus Appearance is AAA (2 px perimeter, 3:1 change). Often mislabelled AA.
- 2.5.8 Target Size (Minimum), AA: 24 x 24 px. The tool's own 44 px rule is stricter and stays.
- Xbox Accessibility Guideline 102: measure against the lowest-contrasting part of a non-solid
  background; offer a high-contrast mode with at least 7:1 for all UI. XAG 101: outline pixels
  count only if their own contrast to the background exceeds 2:1. Game Accessibility Guidelines:
  plain backing first, "prominent outlines and shadows" only where that is impossible.

Computed consequences for glass:

- **No single mid-tone passes 3:1 against both snow and rock.** Against white a colour needs
  luminance at most 0.30; against black at least 0.10. A saturated blue such as `#2F6BFF` sits in
  that window (4.50 vs white, 4.67 vs black) but is only 4.16 against the dark tint and reads
  poorly as a hairline. The current focus colour `--weather` is 1.69 vs white: fine on a panel
  (12:1 vs tint), invisible if the ring spills over snow.
  **Rule: draw every focus ring inside the panel, or as a two-tone ring** (2 px light inner line
  plus 2 px dark outer line, e.g. `outline: 2px solid #7FD6FF; box-shadow: 0 0 0 4px #0A0D10`), so
  one of the two always has 3:1 against whatever is next to it.
- **The panel edge cannot rely on a faint white hairline.** A dark panel (0.72) against white
  snow is 7.6:1 on its own, but against dark rock it is 1.1 to 1.5:1: the panel vanishes into the
  scene. A white border at alpha 0.12 is 1.35:1 against the panel; it takes alpha 0.40 for 3.8:1
  against the panel over black. Over mid-grey rock a white 0.40 border is 3.5:1 against the panel
  but 1.0:1 against the rock.
  **Rule: edge = light inner line + dark outer line.** 1 px inner `rgba(255,255,255,0.28-0.40)`
  plus a 1 px outer `rgba(0,0,0,0.5)` ring and a soft drop shadow. The decorative top highlight
  can stay at 0.12 to 0.18 because it is not the thing identifying the panel. Strictly, 1.4.11
  does not require a panel (a non-control container) to have a 3:1 boundary `[recall]`, but
  controls and their states do, and a safety tool should not have panels that dissolve at night.
- **Control boundaries inside a panel** are measured against the panel, which is stable once the
  plate rule holds. On an effective 0.84+ surface: a white-alpha 0.50 border gives 3.2:1 or more;
  0.30 gives 2.1:1 (fails). Use fills rather than hairlines to show pressed/selected state.

## 4. Text halos and shadows

- Accepted by WCAG G18 as a way to get the ratio `[snippet]`, but only if the halo itself forms a
  solid local background. A soft `text-shadow: 0 1px 2px rgba(0,0,0,.3)` does not. Acquia's
  guidance: avoid faint shadows, use something like `2px 2px 4px rgba(0,0,0,0.8)` `[snippet]`.
- For labels that must sit directly on terrain (peak names, camp tags, route markers) the reliable
  order is: (1) a small pill plate at alpha 0.88 or more (the current `--scrim-label` value, which
  gives white 14.4:1 and muted 6.2:1 over snow); (2) if a plate is impossible, a stacked halo:
  `text-shadow: 0 0 2px #000, 0 0 4px #000, 0 0 8px rgba(0,0,0,.8)` or `paint-order: stroke` with
  `-webkit-text-stroke: 3px #0A0D10` on white text, minimum 14 px semibold `[inference/recall]`.
  Never coloured or muted text with a halo only.
- `text-shadow` and `box-shadow` are forced to `none` in forced-colours mode `[snippet, MDN]`, so a
  halo-only label becomes bare text there. Plates survive (as system `Canvas`). Another reason to
  prefer plates.

## 5. backdrop-filter: support, mechanics, cost

Support `[snippet]`:

- Chrome 76, Edge 79, Firefox 103, Safari unprefixed 18 (earlier Safari needs
  `-webkit-backdrop-filter`). MDN lists it Baseline 2024 (newly available since 2024-09-16).
  **Always write both `-webkit-backdrop-filter` and `backdrop-filter`.**
- web.dev: when unsupported, fall back to a static image or plain colour, not a polyfill.
  Pattern: `@supports (backdrop-filter: none)` / `@supports not (...)`.

Mechanics that cause bugs `[snippet]`:

- The filter sees only what lies between the element and its nearest **backdrop root**. An
  ancestor with `opacity < 1`, a `filter`, a mask, a blend mode, `will-change` on those, or its own
  `backdrop-filter` becomes a root, so a child's blur then sees only the parent's content. Typical
  symptoms: a fade-in animation on a parent kills the child's blur; a glass menu inside a glass
  panel does not blur the scene. Browsers disagree on the nested case (Interop 2025 bug list).
- Fix: do not nest glass in glass. Put the blur on a `::before` layer of the outermost floating
  surface only; popovers, tooltips and menus are rendered as siblings at the top of the document
  (portal), not inside a panel; fade panels by animating the tint, not `opacity` on a wrapper.
- The element's own background must be partly transparent or the effect is invisible `[recall]`.
- Josh Comeau's refinement: the blur only samples what is exactly behind the element, so glass
  looks more real if the blurred layer is extended beyond the visible box and cropped back with
  `mask-image`, plus a thin second layer for the bright rim. (Exact values not retrieved.) This
  costs extra filtered area; use it on the nav pill at most.

Cost `[snippet]` unless marked:

- Over a static page the browser can cache the blurred result; over a canvas that redraws every
  frame the blur is recomputed every frame, once per panel.
- A Babylon.js user traced high CPU to one small `backdrop-filter: blur(5px)` navbar over the
  scene. A glass-UI portfolio was fixed mainly by removing backdrop blur over the canvas.
- Only hard measurement found: a Firefox bug comparing a full-page backdrop filter (16 fps) with a
  plain translucent background (60 fps) on a software renderer. It shows the shape of the risk in
  software rendering, not a Chrome GPU figure.
- Rules of thumb from blogs, no benchmark behind them: 8 to 16 px radius is the usual frosted
  range; cost rises with radius and with blurred area; "3 to 5 simultaneous blurred elements" on
  phones.
- Cost scales with blurred pixels times kernel size, and a moving canvas invalidates every blurred
  region every frame `[inference]`. Budget rules derived from that:
  - Blur radius 12 to 20 px. No more than 24.
  - At most 4 to 6 blurred surfaces on screen; total blurred area under about 35 to 40 % of the
    viewport while the 3D view is animating. Data-heavy side panels are the big ones: they already
    need 0.84+ effective tint, where blur is nearly invisible, so they can drop blur first.
  - Never animate the blur radius. Never put blur on scrolling rows, table cells, chips or list
    items: one blurred shell per floating surface.
  - No `backdrop-filter` on the full-screen layer or on anything that covers the canvas edge to
    edge.
  - Provide a quality switch (`data-glass="full|lite|solid"` on `<html>`): `lite` removes blur and
    raises tint; drop to `lite` automatically if the 3D view's frame time stays above about 24 ms
    for 2 s `[inference]`.
- The WebGL canvas needs nothing special for the blur to see it in Chrome `[recall]`; keeping the
  page background opaque under the canvas avoids an extra blended layer.

## 6. Inside Unreal (CEF browser widget)

Facts found `[snippet]`, all from Epic forum/issue-tracker posts, none from official docs:

- **Chromium version.** UE 5.5 logs "Loaded CEF3 version 90.6.7". UE 5.6 ships CEF 128 binaries
  but defaults to 90; turning on the experimental 128 crashed for several users. An Epic reply
  said 128 was planned as default in 5.7. I could not confirm what 5.7 or later actually ship.
  BRIDGE.md cites UE 5.9 docs and lists the widget's Chromium version as open item 5, so **the
  version is unknown: design for Chromium 90, enhance upward.**
- **Transparency.** `bSupportsTransparency` makes the widget surface transparent; the page must
  also set a transparent body background. Known problems: semi-transparent colours render "muddy"
  / with dark fringes (suspected premultiplied-alpha error; goes away when transparency is off);
  rounded corners on a transparent page get a dark halo line (BLUI/CEF report); one third-party
  plugin lists "semi-transparent regions render fully opaque black" on Mac UE 5.7; browser output
  is sRGB where some widget paths expect linear, giving washed-out or darkened colour (UE-50653,
  Won't Fix; mainly 3D widget components).
- **UMG Background Blur** is the engine's own way to blur the viewport behind a widget. Reports:
  opaque inside 3D widget components (UE-41001, no fix planned); in 5.7 turns grey on Mac and
  vanishes in packaged builds when corner radius is above 0.
- CEF off-screen rendering has a GPU shared-texture path and a software path that hands over a
  full CPU bitmap each frame with no dirty regions. Which one Unreal's widget uses was not found.

What follows `[inference]`:

1. In `embed=overlay`, `backdrop-filter` blurs nothing of the scene (section 1). Do not ship a
   look that depends on it. The glass in Unreal is: tint + border + highlight + shadow + optional
   fine noise, with no blur, unless Unreal supplies the blur.
2. If real frosted glass is wanted in Unreal, Unreal has to do it: the page already reports
   rectangles through the bridge (`viewportRect`); the same mechanism could report panel
   rectangles so the Unreal side draws a Background Blur (or a post-process blur mask) under the
   transparent browser widget. That is new protocol work for the PC session, and the 5.7
   Background Blur bugs above mean it needs testing in a packaged build. Treat as optional phase 2.
3. Because alpha may be composited wrongly (premultiplied/gamma), **the alpha that reaches the
   screen in Unreal may not be the CSS alpha.** The 0.84 guarantee must be re-measured there: add
   a calibration card to the mock host / Unreal test page (panels at 0.60, 0.72, 0.84, 0.92 over a
   pure-white and a pure-black scene patch; screenshot; compute ratios from the pixels). Until
   that is done, use 0.90 to 0.92 effective for text plates in overlay mode (alert 6.0 to 6.4:1,
   muted 6.6 to 7.0:1 if alpha is honoured; leaves room for error).
4. In `embed=panel` (docked, opaque widgets) there is no scene behind the page at all. Glass there
   is purely cosmetic over the page's own background: use near-opaque tint (0.92 to 1.0), keep the
   radius, borders and highlights so the two modes look like one product.
5. Rounded-corner dark fringes: avoid semi-transparent anti-aliased outer edges where possible in
   overlay mode (a 1 px solid dark outer ring hides the fringe), and avoid large soft outer shadows
   that fade through many low-alpha pixels; keep shadows short (blur at most 12 to 16 px) or drop
   them in overlay mode.
6. Each blurred or filtered layer costs more if the widget is on the software path. In overlay
   mode default to `data-glass="lite"`.

CSS available at Chromium 90 `[recall, versions partly confirmed by snippets: container queries
105, color-mix and oklch 111, nesting 112-120, prefers-reduced-transparency 118]`:

- Safe at 90: custom properties, `backdrop-filter` (76), flex `gap` (84), `inset` (87),
  `aspect-ratio` (88), `:is()`/`:where()` (88), `:focus-visible` (86), `clamp()/min()/max()` (79),
  `forced-colors` (89), `@supports`, `conic-gradient`, `mask-image` with `-webkit-` prefix.
- **Not available at 90:** `:has()` (105), `accent-color` (93), `@layer` (99), `@container` (105),
  `color-mix()` (111), `oklch()` (111), CSS nesting (112+), `dvh` units (108), `light-dark()`
  (123), `prefers-reduced-transparency` (118), individual `translate/scale/rotate` (104),
  `text-wrap: balance` (114), `@starting-style`, anchor positioning, `popover`.
- The current CSS already uses two of these: `:has()` three times in
  `/home/user/Milo/summit8000/app/views/view3d.css` (lines 49, 53, 54) and `accent-color` on five
  range inputs (hazards.css:39, live.css:111, plan.css:161, replay.css:111, view3d.css:60). On
  Chromium 90 the `:has()` rules are dropped whole (layout of two-line buttons changes) and
  sliders fall back to the default blue. A glass restyle should not add more: write tints as
  literal `rgba()` tokens, not `color-mix()`; no nesting; no `@layer`.

## 7. Fallbacks

Build order (additive, so the safe state is the default):

```css
/* 1. Base: works everywhere, no blur. This is what Unreal overlay and old engines get. */
.glass      { background: rgba(10,13,16,.90); border: 1px solid rgba(255,255,255,.30);
              box-shadow: 0 0 0 1px rgba(0,0,0,.5), 0 8px 24px rgba(0,0,0,.35); border-radius: 16px; }
.glass__plate { background: rgba(10,13,16,.60); }   /* text regions */

/* 2. Enhance only where blur exists and the user has not asked for less. */
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  html:not([data-glass="lite"]):not([data-glass="solid"]) .glass {
    background: rgba(10,13,16,.60);
    -webkit-backdrop-filter: blur(16px) saturate(1.3);
            backdrop-filter: blur(16px) saturate(1.3);
  }
  html:not([data-glass="lite"]):not([data-glass="solid"]) .glass__plate { background: rgba(10,13,16,.62); } /* 0.60 + 0.62 = 0.848 */
}

/* 3. User asked for less transparency. */
@media (prefers-reduced-transparency: reduce) {
  .glass, .glass__plate { background: #0F1419; -webkit-backdrop-filter: none; backdrop-filter: none; }
}
@media (prefers-contrast: more) { /* same solid treatment, borders to 2px */ }

/* 4. Forced colours. */
@media (forced-colors: active) {
  .glass { background: Canvas; color: CanvasText; border: 1px solid CanvasText;
           -webkit-backdrop-filter: none; backdrop-filter: none; }
}
```

Facts behind this `[snippet]`:

- `prefers-reduced-transparency`: Chrome/Edge 118+; **Safari and iOS Safari: not supported**;
  Firefox: caniuse pages conflict (one says unsupported through 151, one says supported from 159),
  historically behind a flag. Follows OS settings (macOS: Accessibility > Display > Reduce
  transparency). Chrome's advice: start from the safe opaque style and add glass under
  `no-preference`.
  Because Safari ignores it and Unreal's Chromium 90 predates it, **also ship an in-app
  "Solid panels" switch** (persisted, sets `data-glass="solid"`); the media query alone does not
  reach those users. `[inference]`
- Forced colours: `box-shadow` and `text-shadow` are forced to `none`; most `background-image` is
  dropped; colours are replaced by system colours; use `border`/`outline` with system colour
  keywords for anything a shadow was conveying; keep focus as a real `outline` (a `box-shadow`
  ring disappears). No source said what happens to `backdrop-filter` there: switch it off
  explicitly. Panels drawn with shadow-only edges lose their edge: every panel needs a real
  `border`, which can be `1px solid transparent` in normal mode `[recall: transparent borders
  become visible in forced colours]`.
- Apple's own retreat is the precedent: after legibility complaints about Liquid Glass, iOS 26.1
  added a Clear / Tinted choice; "Tinted increases opacity and adds more contrast", and Reduce
  Transparency / Increase Contrast replace glass with solid colour.
- `prefers-reduced-motion`: already handled in style.css; glass adds hover lifts and sheen
  animations, which must sit under the same query.

## 8. Adaptive tint from scene luminance

Minimum tint alpha by flat backdrop grey level `[computed]`:

| Backdrop (sRGB grey, luminance) | text 4.5 | text 7 | accent 4.5 | muted 4.5 |
| --- | --- | --- | --- | --- |
| 255 (1.00) sunlit snow | 0.61 | 0.73 | 0.75 | 0.79 |
| 230 (0.79) | 0.57 | 0.70 | 0.72 | 0.77 |
| 200 (0.58) | 0.50 | 0.65 | 0.68 | 0.73 |
| 170 (0.40) | 0.40 | 0.58 | 0.62 | 0.68 |
| 140 (0.26) shaded snow / light rock | 0.26 | 0.48 | 0.53 | 0.60 |
| 110 (0.16) | 0.03 | 0.32 | 0.38 | 0.48 |
| 80 (0.08) dark rock | 0 | 0.02 | 0.11 | 0.24 |
| 50 and below, night | 0 | 0 | 0 | 0 |

What this says: adaptation only pays off below about grey 140. Any daylight snow needs within
0.05 to 0.10 of the full worst-case alpha. On an 8,000 m peak in daylight most of the frame is
snow, so the saving is small exactly when the scene is most often shown.

Recommendation `[inference]`:

- **Do not adapt the text plates.** Fixed worst-case alpha; a floor that never moves cannot be
  wrong, and a panel whose darkness changes as the camera turns reads as a status change in a tool
  where nothing may look like a verdict.
- If adaptation is used at all, apply it only to the outer shell (0.50 at night to 0.66 on snow),
  driven by a value the app already knows rather than by reading pixels: the Sun elevation from
  `app/solar.js` and the day/night state, or in Unreal a scene-luminance number sent over the
  bridge. Reading pixels back from WebGL (`readPixels`) every frame stalls the GPU; if sampled at
  all, use a 16 x 16 downsample at 2 Hz or less, take the brightest region behind each panel (not
  the mean), ease over 300 ms or more, and add hysteresis.
- Never go below the fixed floor when the signal is missing: default = snow.

## 9. Data-dense panels on glass

Sources here are thin (general dark-dashboard articles `[snippet]`); the rules are mostly
`[inference]` from the numbers above.

- Tables, charts, forecasts and hazard figures sit on an inner plate at 0.84 to 0.92 effective.
  At that opacity the scene no longer shows through behind the numbers; the "glass" is carried by
  the shell rim, radius, highlight and the gap between floating panels. That is the right trade:
  one guide notes a palette that works in a marketing screenshot "often fails on a 40-row table".
- One surface per panel. No glass cards inside glass panels (backdrop-root bug, compounding alpha
  that is hard to reason about, and visual noise). Group with spacing and 1 px dividers.
- Dividers and grid lines are decoration, not information: white alpha 0.08 to 0.12 (1.3 to
  1.4:1 against the plate) `[computed]`. Zebra rows: white alpha 0.04 to 0.06; text stays above
  14:1 and muted above 7.4:1 on the zebra row over an opaque plate `[computed]`.
- Chart marks that carry meaning (series lines, range bands' edges, threshold lines, markers) need
  3:1 against the plate (1.4.11). All current tokens reach that at 0.71 effective or more
  `[computed]`; at 0.84 the weakest (`--alert`) is 4.9:1. Line width at least 2 px; do not
  rely on a glow for separation (glow is a shadow: gone in forced colours, muddy in Unreal alpha).
- Range bands (the tool shows ranges, not point values): fill at alpha 0.20 to 0.30 of the series
  colour with a solid 1.5 to 2 px edge at full colour, so the band's extent meets 3:1 even though
  the fill does not.
- Colour never alone: status and series need a text label or shape as well (1.4.1), and labels
  such as "Sample data", "Unverified" and the source line must be text at 4.5:1 or better on the
  plate, not low-alpha watermark text. On an 0.84 plate, `--muted` is 5.4:1: usable for these
  labels at 12 to 13 px; do not go dimmer than `--muted`.
- Numbers: keep the existing tabular mono figures; minimum 13 px for figures, 12 px for labels;
  thin weights (300 and below) break up over translucent backgrounds, use 400 to 600.
- Sticky table headers inside a scrolling plate: solid colour, not a second blurred layer.
- Scroll containers: the blurred shell stays fixed and only the content scrolls, so the blur is
  not recomputed for the scroll itself (it still is for the moving 3D scene behind).
- Charts drawn on `<canvas>` inside a panel: clear to transparent and let the plate show through,
  or fill with the plate's opaque equivalent; do not draw text on the canvas without the plate.
- A perceptual check worth running besides WCAG: APCA rates light-on-dark differently from the
  WCAG 2 ratio; its guide values are Lc 75 minimum / Lc 90 preferred for body text, Lc 60 for
  larger text `[snippet]`. Not a conformance requirement; use it as a second opinion on the muted
  and alert colours.

## 10. Test matrix (what "done" means)

For each of: browser build over WebGL; Unreal `embed=panel`; Unreal `embed=overlay`.
Scenes: sunlit snow (as near white as the renderer gets), mid rock, night.
States: full glass, `lite`, `solid`, reduced transparency, forced colours, 200 % zoom.

1. Screenshot, sample the actual pixels behind each text style, compute the ratio. Pass: every
   text style 4.5:1 or better (3:1 only for text of 24 px+, or 18.66 px+ bold), every meaningful
   chart mark and control boundary 3:1 or better, every focus ring 3:1 against what it touches.
2. Blur off (`backdrop-filter: none` forced): results of step 1 must not change class.
3. Frame time of the 3D view with all panels open versus all closed: regression under 2 ms at
   1080p on the target GPU, else reduce blurred area or switch to `lite`.
4. Chromium 90 pass: open in the Unreal widget (or an old Chromium) and confirm nothing depends on
   `:has()`, `color-mix()`, nesting, `@layer`, `dvh`.

## Sources (search-result snippets only; none of these pages was opened)

Platform and standards
- MDN, backdrop-filter: https://developer.mozilla.org/docs/Web/CSS/backdrop-filter
- caniuse, backdrop-filter: https://caniuse.com/css-backdrop-filter
- web-features explorer, backdrop-filter: https://web-platform-dx.github.io/web-features-explorer/features/backdrop-filter
- web.dev, Create OS-style backgrounds with backdrop-filter: https://web.dev/articles/backdrop-filter
- W3C Filter Effects Module Level 2: https://www.w3.org/TR/filter-effects-2/
- Josh W. Comeau, backdrop-filter: https://joshwcomeau.com/css/backdrop-filter (via a dev.to summary: https://dev.to/er-raj-aryan/next-level-frosted-glass-with-backdrop-filter-k9m)
- Nested backdrop-filter problem: https://dev.to/huzaifaabbasi/backdrop-filter-blur-not-working-the-nested-element-problem-5anl ; Interop 2025 list: https://bugzilla.mozilla.org/show_bug.cgi?id=1952103 ; WebKit: https://bugs.webkit.org/show_bug.cgi?id=282581
- Chrome, CSS prefers-reduced-transparency: https://developer.chrome.com/blog/css-prefers-reduced-transparency
- caniuse, prefers-reduced-transparency: https://caniuse.com/mdn-css_at-rules_media_prefers-reduced-transparency ; https://caniuse.com/wf-prefers-reduced-transparency
- MDN, forced-colors: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors
- Chrome CSS Wrapped 2023 (feature versions): https://developer.chrome.com/blog/css-wrapped-2023 ; web.dev State of CSS 2022: https://web.dev/blog/state-of-css-2022

Contrast and legibility
- WCAG 2.2 Understanding Non-text Contrast: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast
- WCAG techniques G18, G145, failure F83: https://www.w3.org/WAI/WCAG22/Techniques/general/G18.html ; https://www.w3.org/WAI/WCAG22/Techniques/general/G145.html ; https://www.w3.org/WAI/WCAG22/Techniques/failures/F83
- What's New in WCAG 2.2: https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
- Sara Soueidan, focus indicators: https://sarasoueidan.com/blog/focus-indicators/
- Acquia, text over image/gradient/backdrop-filter: https://docs.acquia.com/web-governance/text-top-image-gradient-or-backdrop-filter-should-have-minimum-contrast
- NN/g, Glassmorphism: https://www.nngroup.com/articles/glassmorphism/ ; NN/g, Text over images: https://www.nngroup.com/articles/text-over-images/
- Axess Lab, Glassmorphism meets accessibility: https://axesslab.com/?p=5111
- Smashing Magazine, Accessible text over images: https://smashingmagazine.com/2023/08/designing-accessible-text-over-images-part1
- Xbox Accessibility Guidelines 101/102: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102
- Game Accessibility Guidelines, contrast: https://gameaccessibilityguidelines.com/provide-high-contrast-between-text-ui-and-background
- APCA: https://github.com/myndex/apca-introduction
- Liquid Glass Tinted option: https://tidbits.com/2025/10/21/ios-26-1-to-add-optional-opacity-to-liquid-glass/ ; https://www.macrumors.com/2025/09/17/ios-26-liquid-glass-critiques/ ; https://developer.apple.com/forums/thread/811219

Performance
- Babylon.js forum (blurred navbar over scene): https://forum.babylonjs.com/t/any-tricks-for-reducing-photodome-cpu-usage/18495
- Making a 3D glass portfolio fast: https://dev.to/ankushyadavdev/making-a-3d-glass-portfolio-fast-1ik8
- Firefox bugs with measurements: https://bugzilla.mozilla.org/show_bug.cgi?id=1867791 ; https://bugzilla.mozilla.org/show_bug.cgi?id=1769944
- OpenReplay, blurred backgrounds: https://blog.openreplay.com/creating-blurred-backgrounds-css-backdrop-filter/

Unreal / CEF
- CEF version in UE 5.5/5.6, plan for 5.7: https://forums.unrealengine.com/t/request-for-guidance-on-updating-cef-in-unreal-webbrowser-plugin/2617726 ; https://forums.unrealengine.com/t/cef-roadmap-for-future-ue-versions/2657854 ; https://forums.unrealengine.com/t/windows-supported-for-cef-128-4-shipped-with-unreal-5-6-1/2657521 ; https://forums.unrealengine.com/t/web-browser-widget-cannot-open-figma-pages/2665804
- Transparent browser widget problems: https://forums.unrealengine.com/t/320820 ; https://issues.unrealengine.com/issue/UE-61554 ; https://forums.unrealengine.com/t/in-the-unreal-four-engine-when-using-the-web-browser-plugin-you-need-to-make-the-web-page-transparent/456912 ; https://echoulen.github.io/UnrealReactBridge/guide/transparent-hud ; BLUI halo: https://forums.unrealengine.com/t/blui-open-source-html5-js-css-hud-ui/20338/502
- sRGB/linear mismatch: https://forums.unrealengine.com/t/web-browser-plugin-color-in-srgb-when-3d-widget-expects-linear/404501 ; https://issues.unrealengine.com/issue/UE-50653
- UMG Background Blur and its bugs: https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/UMG/UBackgroundBlur ; https://issues.unrealengine.com/issue/UE-41001 ; https://forums.unrealengine.com/t/background-blur-turns-grey-in-ue-5-7/2706165 ; https://forums.unrealengine.com/t/ue5-7-regression-umg-background-blur-with-corner-radius-becomes-invisible-in-packaged-builds-ue5-6-ok/2694843
- CEF off-screen rendering paths: https://cefview.github.io/QCefView/md_docs_205-_rendering.html ; https://github.com/twobrainsgmbh/cef-mixer
