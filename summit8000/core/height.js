// A waypoint can be without a height: altM is then null, because no page gives one. Nothing stands in
// for it: no figure is worked out from it, and every view says so in these words.
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export const NO_HEIGHT = 'no height given';
/** The words beside a waypoint that is not placed because it has no height. */
export const NOT_PLACED_NO_HEIGHT = 'not placed on the terrain: no height is given for it, so its position cannot be checked against the ground';

/** For a waypoint of a route file. */
export const hasHeight = (w) => isNum(w?.altM?.typical);
/** The typical listed height of a waypoint of a route file, or null. */
export const typicalM = (w) => (hasHeight(w) ? w.altM.typical : null);
/** For a waypoint of a placement or a polyline, whose altM is a number or null. */
export const withoutHeight = (p) => Boolean(p) && !isNum(p.altM);
