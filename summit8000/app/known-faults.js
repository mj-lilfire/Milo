// One plain warning, for as long as known faults in Live, Plan and Weather are being put right. It
// cannot be closed. Take this file and its three uses out when the corrected version has passed its retest.
import { el } from './ui.js';

export const FAULT_TEXT = 'Known faults are being fixed. Do not rely on this for a real climb: use the tracker\u2019s own service and a full forecast.';

const realForecast = (series) => Boolean(series) && series.sample !== true && series.meta?.sample !== true;
const importedTracks = (scenario) => Object.values(scenario?.fixSources ?? {}).includes('user');

/** Shown where a real forecast is loaded, and in Live also once a track is imported. */
export const faultsApply = (st, { tracks = false } = {}) => realForecast(st.weatherSeries) || (tracks && importedTracks(st.scenario));

/** The line itself; `update` shows or hides it with the data on the screen. */
export function faultNote(store, opts) {
  const node = el('p', { class: 'glass-well-thick known-faults', role: 'alert' });
  const update = () => { const on = faultsApply(store.get(), opts); if (node.hidden === on || !node.textContent) { node.hidden = !on; } if (on && !node.textContent) node.textContent = FAULT_TEXT; };
  node.hidden = true;
  update();
  return { node, stop: store.subscribe(update) };
}
