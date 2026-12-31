// Two lines that cannot be closed. In Live, a plain warning until a real tracker file has been tried; then FAULT_TEXT
// and its use go. In Plan and Weather a quiet line that stays for good: their forecast was checked against real answers.
import { el } from './ui.js';

export const FAULT_TEXT = 'Known faults are being fixed. Do not rely on this for a real climb: use the tracker\u2019s own service and a full forecast.';
export const AID_TEXT = 'Planning aid only. Check a full forecast and people who know the mountain.';

const realForecast = (series) => Boolean(series) && series.sample !== true && series.meta?.sample !== true;
const importedTracks = (scenario) => Object.values(scenario?.fixSources ?? {}).includes('user');

/** Shown where a real forecast is loaded, and in Live also once a track is imported. */
export const faultsApply = (st, { tracks = false } = {}) => realForecast(st.weatherSeries) || (tracks && importedTracks(st.scenario));

/** The line itself: `quiet` is the lasting one. `update` shows or hides it with the data on the screen. */
export function faultNote(store, { quiet = false, ...opts } = {}) {
  const text = quiet ? AID_TEXT : FAULT_TEXT;
  const node = el('p', quiet ? { class: 'known-faults known-faults--quiet' } : { class: 'glass-well-thick known-faults', role: 'alert' });
  const update = () => { const on = faultsApply(store.get(), opts); if (node.hidden === on || !node.textContent) { node.hidden = !on; } if (on && !node.textContent) node.textContent = text; };
  node.hidden = true;
  update();
  return { node, stop: store.subscribe(update) };
}
