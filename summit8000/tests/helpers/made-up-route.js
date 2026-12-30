// A made-up route on Everest's ground, for tests only: no camp, height or time here is a claim about any
// mountain. Camps 1 and 2 have no height (altM null). Camp 2's position is a mapped one, so that it is the
// missing height, and not the position, that keeps it off the map.
import { readJson } from './terrain-files.js';

export function madeUpRoute({ bare = ['c1', 'c2'], hours = true } = {}) {
  const e = readJson('data/routes/everest-south-col.json');
  const at = (id) => e.waypoints.find((w) => w.id === id);
  const keep = ['bc', 'c1', 'c2', 'c3', 'c4', 'summit'];
  const section = (from, to, up) => ({ id: `${from}-to-${to}`, name: `${from} to ${to}`, from, to, hazards: [], hoursUp: hours && up ? { min: up, max: up + 2 } : null, hoursDown: hours && up ? { min: 1, max: 2 } : null, fixedRope: null });
  return {
    ...e, id: 'made-up-route', name: 'Made-up route (test)', flags: ['made-up: for tests only'],
    waypoints: keep.map((id) => ({ ...structuredClone(at(id)), name: { bc: 'Low Camp', c1: 'Camp 1', c2: 'Camp 2', c3: 'Camp 3', c4: 'Camp 4', summit: 'Summit' }[id], ...(bare.includes(id) ? { altM: null } : {}) })),
    sections: [section('bc', 'c1', 3), section('c1', 'c2', 2), section('c2', 'c3', 3), section('c3', 'c4', 3), section('c4', 'summit', 8)],
  };
}
