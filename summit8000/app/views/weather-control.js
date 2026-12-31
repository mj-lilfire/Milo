// The play of weather in the 3D view: its controls in the Cloud and weather pane, and one small control over the
// picture while it runs, with the note that goes with every look. Pictures only (weather-play.js).

import { el, fill } from '../ui.js';
import { icon } from '../glass.js';
import { PLAY_NOTE, PLAY_SPEEDS, looksIllustrative } from '../weather-play.js';

const GLYPHS = { play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>', pause: '<path d="M8 5.5v13M16 5.5v13"/>' };
function glyph(name) { const n = icon('close', 18); n.innerHTML = GLYPHS[name]; return n; }

/** createPlayControl({ store, play }) -> { box, plate, show(), stop() }. play(): the running weather-play, or null. */
export function createPlayControl({ store, play }) {
  const press = () => { const p = play(); if (!p) return; if (p.state?.playing) p.pause(); else p.play(); };
  const button = (cls) => el('button', { type: 'button', class: cls, 'data-weather-play': '', onClick: press });
  const go = button('glass-button-primary wplay__go'), small = button('glass-button wplay__go');
  const end = () => el('button', { type: 'button', class: 'glass-button', 'data-weather-stop': '', onClick: () => { play()?.stop(); if (go.getClientRects().length) go.focus({ preventScroll: true }); } }, 'Stop');
  const stopHere = end(), stopThere = end();
  const speeds = el('div', { class: 'seg seg--line', role: 'group', 'aria-label': 'Speed of the weather' },
    PLAY_SPEEDS.map((s) => el('button', { type: 'button', class: 'glass-tab', 'data-weather-speed': String(s.id), onClick: () => { play()?.speed(s.id); show(); } }, s.label)));
  // On the small control one button goes round the speeds.
  const turn = el('button', { type: 'button', class: 'glass-button', 'data-weather-turn': '', onClick: () => { const p = play(), i = PLAY_SPEEDS.findIndex((s) => s.id === p?.speedNow); p?.speed(PLAY_SPEEDS[(i + 1) % PLAY_SPEEDS.length].id); show(); } });
  const phaseHere = el('p', { class: 'wplay__phase', role: 'status' }), phaseThere = el('span', { class: 'wplay__phase' }), why = el('span', { class: 'wplay__why' });
  const box = el('div', { class: 'glass-well-thick fl-well wplay__box' },
    el('div', { class: 'fl-row' }, el('h2', { class: 'fl-h' }, 'Changing weather'), el('span', { class: 'glass-label-safety' }, PLAY_NOTE)),
    el('div', { class: 'wplay__row' }, go, stopHere, phaseHere),
    speeds,
    el('p', { class: 'fine' }, 'Clear, building, storm, clearing and round again. It stops when you choose a look or a scenario, another peak or another view, and it waits when an alert comes or the page is hidden. No figure in this tool is read from it.'));
  const row = el('div', { class: 'wplay__row' }, small, phaseThere, turn, stopThere), note = el('p', { class: 'wplay__note' }, PLAY_NOTE);
  const plate = el('div', { class: 'glass-plate wplay', role: 'group', 'aria-label': 'Changing weather', hidden: true }, row, why, note);
  let was = '';
  function show() {
    const st = store.get(), now = st.weatherPlay, can = st.hostWeather === true, speed = PLAY_SPEEDS.find((s) => s.id === (play()?.speedNow ?? 1)).label;
    const words = JSON.stringify([now, can, speed, looksIllustrative(st)]);
    if (words === was) return;
    was = words;
    box.hidden = !can && !now;
    const label = now?.playing ? 'Pause' : now ? 'Go on' : 'Play';
    for (const b of [go, small]) if (b.dataset.label !== label) { b.dataset.label = label; fill(b, glyph(now?.playing ? 'pause' : 'play'), el('span', {}, label)); b.setAttribute('aria-label', `${label}: changing weather`); }
    go.disabled = small.disabled = !can;
    stopHere.hidden = !now;
    const held = now && !now.playing ? (now.why ? `Weather paused: ${now.why}` : 'Paused') : '';
    phaseHere.textContent = now ? [now.name, held].filter(Boolean).join('. ') : '';
    phaseThere.textContent = now?.name ?? '';
    why.textContent = held; why.hidden = !held;
    for (const b of speeds.children) b.setAttribute('aria-pressed', String(b.textContent === speed));
    fill(turn, speed, el('span', { class: 'wplay__long' }, ' speed'));
    turn.setAttribute('aria-label', `Speed of the weather: ${speed}. Press for the next one`);
    row.hidden = !now;
    plate.hidden = !now && !looksIllustrative(st);
  }
  return { box, plate, show, stop: () => play()?.stop() };
}
