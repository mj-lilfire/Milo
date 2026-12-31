// Weather that changes by itself in the 3D view: the steps, the one clock, and what the 3D host is told
// (unreal/EMBED.md, section 8b). A picture of weather for the eye: nothing here comes from a forecast, and no
// number in the tool may be read from it (tests/weather-play.test.js proves that). No DOM.

export const PLAY_NOTE = 'Illustrative, not a forecast';
export const PHASES = Object.freeze({ clear: 'Clear', building: 'Building', storm: 'Storm', clearing: 'Clearing' });
export const PLAY_SPEEDS = Object.freeze([{ id: 0.5, label: 'Half' }, { id: 1, label: 'Normal' }, { id: 2, label: 'Double' }]);
export const WIND_FROM_DEG = 270; // always the same, and not from any forecast

const step = (at, phase, look, amount, snow, wind, grey, over) => Object.freeze({ at, phase, look, amount, snow, wind, grey, over });
/** One cycle at normal speed: from `at` seconds on the sky goes to these values, in `over` seconds. */
export const CYCLE = Object.freeze({ seconds: 120, steps: Object.freeze([
  step(0, 'clear', 'clear', 0.5, 0, 0.2, 0, 12),
  step(30, 'building', 'collar', 0.5, 0, 0.4, 0.3, 12),
  step(45, 'building', 'sea', 0.5, 0, 0.4, 0.3, 12),
  step(60, 'storm', 'closed-in', 0.7, 0, 0.7, 0.3, 12), // the cloud first,
  step(66, 'storm', 'closed-in', 0.7, 0.8, 0.7, 0.9, 6), // then snow and grey in it
  step(90, 'clearing', 'collar', 0.5, 0, 0.8, 0.9, 6), // the snow ends before the sun is back
  step(96, 'clearing', 'collar', 0.5, 0, 0.8, 0.2, 8),
  step(105, 'clearing', 'wisps', 0.5, 0, 0.8, 0.2, 12),
]) });
/** With reduced motion: one slow change for each picture, and each held for a long time. */
export const CALM_CYCLE = Object.freeze({ seconds: 360, steps: Object.freeze([
  step(0, 'clear', 'clear', 0.5, 0, 0.2, 0, 30),
  step(90, 'building', 'collar', 0.5, 0, 0.4, 0.3, 30),
  step(135, 'building', 'sea', 0.5, 0, 0.4, 0.3, 30),
  step(180, 'storm', 'closed-in', 0.7, 0.8, 0.7, 0.9, 30),
  step(270, 'clearing', 'collar', 0.5, 0, 0.8, 0.2, 30),
  step(315, 'clearing', 'wisps', 0.5, 0, 0.8, 0.2, 30),
]) });

const TICK_MS = 1000;
const SLEPT_MS = 10000; // a longer time between two ticks: the page slept. The weather waits then, and its clock does not jump
export const SLEPT = 'the page was asleep';

/** The message for a step, whole. seconds: how long the host has for it, at the present speed. */
export function lookMessage(s, seconds, baseM) {
  return {
    phase: s.phase, look: s.look, amount: s.amount, ...(Number.isFinite(baseM) ? { baseM } : {}),
    snow: s.snow, wind: s.wind, windFromDeg: WIND_FROM_DEG, grey: s.grey, overSeconds: Math.min(120, Math.max(0, Math.round(seconds * 10) / 10)),
  };
}

/** What stands on the picture and in everything saved from it: true while this plays or waits, or a look or a scenario is chosen. */
export const looksIllustrative = (st) => Boolean(st.weatherPlay || st.cloudLook || (st.weatherScenario && st.weatherScenario !== 'clear'));

/**
 * createWeatherPlay({ send, baseM, reduced, onChange, now, timers }) -> { state, play(), pause(why), stop(), speed(v), joined(), calmChanged() }
 *   send(payload)   a weatherLook message to the 3D host
 *   baseM()         the height of the cloud base the user has set, or undefined
 *   reduced()       whether this system asks for less motion
 *   onChange(state) null when it is off, else { playing, phase, name, speed, why }
 * It sends only at a change of step, speed, pause or stop. It never starts, and never goes on, without play().
 */
export function createWeatherPlay({ send, baseM = () => undefined, reduced = () => false, onChange = () => {}, now = () => performance.now(), timers = globalThis }) {
  let on = false, playing = false, why = null, rate = 1, pos = 0, index = 0, calm = false, last = 0, timer = null;
  const cycle = () => (calm ? CALM_CYCLE : CYCLE), current = () => cycle().steps[index];
  const state = () => (on ? { playing, phase: current().phase, name: PHASES[current().phase], speed: rate, why } : null);
  const tell = () => onChange(state());
  // The same target with the seconds that are left of its change.
  const target = () => send(lookMessage(current(), Math.max(0, current().at + current().over - pos) / rate, baseM()));

  function wait() {
    timers.clearTimeout(timer);
    timer = null;
    if (!playing) return;
    const { steps, seconds } = cycle(), next = (steps[index + 1]?.at ?? seconds) - pos;
    timer = timers.setTimeout(tick, Math.min(TICK_MS, Math.max(5, next / rate * 1000)));
  }
  function count() {
    const t = now(), passed = Math.max(0, t - last);
    last = t;
    if (passed > SLEPT_MS) return false;
    pos += passed / 1000 * rate;
    return true;
  }
  function tick() {
    if (!count()) { hold(SLEPT); return; }
    const before = index, { steps, seconds } = cycle(), phase = current().phase;
    let round = false;
    if (pos >= seconds - 1e-6) { pos %= seconds; if (seconds - pos < 1e-6) pos = 0; index = 0; round = true; }
    while (index + 1 < steps.length && pos >= steps[index + 1].at - 1e-6) index += 1;
    if (round || index !== before) { target(); if (current().phase !== phase) tell(); }
    wait();
  }
  function hold(reason) {
    const next = cycle().steps[index + 1]?.at ?? cycle().seconds;
    pos = Math.min(pos, next - 1e-3); // a step that has not been told does not begin while it waits
    playing = false; why = reason;
    wait();
    send({ hold: true });
    tell();
  }
  const me = {
    get state() { return state(); },
    get speedNow() { return rate; },
    play() {
      if (playing) return;
      if (!on) { calm = reduced(); pos = 0; index = 0; }
      on = playing = true; why = null; last = now();
      target(); wait(); tell();
    },
    /** why: what the page says of it when it was not the user, or null. */
    pause(reason = null) {
      if (!playing) return;
      const awake = count(); // the seconds since the last tick belong to it
      hold(awake || reason === null ? reason : SLEPT);
    },
    /** The sky goes back to the look or the scenario the user had chosen. */
    stop() {
      if (!on) return;
      on = playing = false; why = null;
      wait();
      send({});
      tell();
    },
    speed(v) {
      if (!PLAY_SPEEDS.some((s) => s.id === v) || v === rate) return;
      if (playing) count();
      rate = v;
      if (playing) { target(); wait(); }
      if (on) tell();
    },
    /** A host has come, or has started anew. One that finds a held sky has nothing to hold: it is given the picture first. */
    joined() {
      if (!on || playing) return;
      send(lookMessage(current(), 0, baseM()));
      send({ hold: true });
    },
    /** The system asks for less motion, or no longer does: the same phase goes on in the other cycle. */
    calmChanged() {
      if (!on || reduced() === calm) return;
      const phase = current().phase;
      calm = reduced();
      index = cycle().steps.findIndex((s) => s.phase === phase); pos = current().at; last = now();
      if (playing) { target(); wait(); }
      tell();
    },
  };
  return me;
}
