// Minimal observable store. State is replaced, never mutated, so subscribers can compare
// fields by identity to decide what to redraw.

export function createStore(initial = {}) {
  let state = { ...initial };
  const subscribers = new Set();
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      if (!next || typeof next !== 'object') return state;
      const changed = Object.keys(next).some((k) => !Object.is(next[k], state[k]));
      if (!changed) return state;
      const prev = state;
      state = { ...state, ...next };
      // Copy first: a subscriber may unsubscribe (or subscribe) while being notified.
      for (const fn of [...subscribers]) {
        if (!subscribers.has(fn)) continue;
        try { fn(state, prev); } catch (err) { console.error('store subscriber failed', err); }
      }
      return state;
    },
    subscribe(fn) {
      if (typeof fn !== 'function') throw new TypeError('subscribe needs a function');
      subscribers.add(fn);
      return () => { subscribers.delete(fn); };
    },
  };
}

export const DEFAULT_LAYERS = Object.freeze({ route: true, tracks: true, hazards: false, wind: false, camps: true });

/**
 * What the user has built up on the open route: the scenario (with typed log entries and
 * imported fixes), the clock and the loaded forecast. Kept per route id while the page is
 * open, so looking at another route and coming back discards nothing.
 */
export function routeSessionOf(state) {
  if (!state?.route || !state.scenario) return null;
  return { scenario: state.scenario, now: state.now, weatherSeries: state.weatherSeries, sampleData: state.sampleData };
}

/**
 * Store patch for opening a route. session is that route's saved routeSessionOf (or null for
 * a first visit, when buildScenario() supplies the sample). The wind limit is the sample's until
 * the person sets or empties it (thresholdIsSample false); from then on it is carried across
 * routes unchanged, an empty one (null) too.
 */
export function routePatch(state, { route, peak, terrain, buildScenario }) {
  const sessions = { ...(state.routeSessions ?? {}) };
  const leaving = routeSessionOf(state);
  if (leaving) sessions[state.route.id] = leaving;
  const saved = sessions[route.id] ?? null;
  const scenario = saved?.scenario ?? buildScenario();
  const own = state.thresholdIsSample === false;
  return {
    peak, route, terrain, scenario,
    now: saved?.now ?? scenario.now,
    selectedMemberId: null,
    weatherSeries: saved ? saved.weatherSeries : scenario.forecast,
    thresholdKmh: own ? state.thresholdKmh : scenario.thresholdKmh,
    thresholdIsSample: !own,
    sampleData: saved ? saved.sampleData : true,
    routeSessions: sessions,
    restoredSession: Boolean(saved),
  };
}

export const store = createStore({
  peaks: [],
  peak: null,
  route: null,
  terrain: null,
  scenario: null,
  now: null,
  selectedMemberId: null,
  layers: { ...DEFAULT_LAYERS },
  weatherSeries: null,
  thresholdKmh: null,
  thresholdIsSample: true,
  hostWeather: false, // the 3D host draws weather that changes by itself
  weatherPlay: null, // while it does: { playing, phase, name, speed, why } (weather-play.js). Never kept, sent as state or put in a link
  sampleData: true,
  routeSessions: {},
  restoredSession: false,
});
