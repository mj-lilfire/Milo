// Replay view logic without the DOM: wording for certainty and outcome, grouping by day, the place
// of an entry and the teams its account places, map markers, source links with or without their
// address, and the "what if" form, its plan and its summary rows.
// Nothing here judges an event: it restates the case file and the simulator's output.

const DAY_MS = 86400000;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const DASH = '\u2013';
const MINUS = '\u2212';

export const WHAT_IF_HEADING = 'Simulator output for a different input';
export const NOT_STATED_HEADING = 'Teams not named in this entry';
export const SHOW_NAMES_LABEL = 'Show names';
export const NO_VALUE_TEXT = 'no sourced value';

/** Certainty in words; the word is always shown, colour is never the only carrier. */
export const CERTAINTY_WORDS = Object.freeze({
  reported: Object.freeze({ word: 'Reported', title: 'The sources give this time.' }),
  approximate: Object.freeze({ word: 'Approximate', title: 'The sources give this time as approximate, or it is read from a looser statement.' }),
  disputed: Object.freeze({ word: 'Disputed', title: 'Published accounts differ on when this happened. The tool does not choose between them.' }),
});

/** The case file's own outcome class, in words. */
export const OUTCOME_WORDS = Object.freeze({
  success: 'Success',
  accident: 'Accident',
  mixed: 'Mixed',
});

export const KIND_WORDS = Object.freeze({
  movement: 'Movement', decision: 'Decision', incident: 'Incident', weather: 'Weather', rescue: 'Rescue', outcome: 'Outcome',
});

/** Playback moves entry by entry; 1x is one entry every BASE_STEP_MS. */
export const SPEEDS = Object.freeze([0.5, 1, 2, 4]);
export const BASE_STEP_MS = 2400;
export const playbackIntervalMs = (speed) => Math.round(BASE_STEP_MS / (SPEEDS.includes(speed) ? speed : 1));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function dateParts(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date));
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  return { y, mo, d, weekday: new Date(Date.UTC(y, mo - 1, d)).getUTCDay() };
}

/** "1996-05-10" -> "10 May 1996"; with weekday "Friday 10 May 1996". */
export function fmtCaseDate(date, { weekday = false, year = true } = {}) {
  const p = dateParts(date);
  if (!p) return String(date ?? '');
  return `${weekday ? `${WEEKDAYS[p.weekday]} ` : ''}${p.d} ${MONTHS[p.mo - 1]}${year ? ` ${p.y}` : ''}`;
}

/** A step's time of day as shown in the list. */
export function stepTimeText(step) {
  return step.timePrecision === 'minute' ? step.time.slice(11, 16) : 'Time of day not stated';
}

/** "10 May 1996, 14:30" or "10 May 1996, time of day not stated". */
export function stepWhenText(step) {
  return `${fmtCaseDate(step.localDate)}, ${step.timePrecision === 'minute' ? step.time.slice(11, 16) : 'time of day not stated'}`;
}

/** Short codes for teams, in case order: A, B, ... Z, then A2, B2, ... */
export function teamCodes(replay) {
  const codes = new Map();
  replay.teams.forEach((t, i) => {
    const letter = String.fromCharCode(65 + (i % 26));
    codes.set(t.id, i < 26 ? letter : `${letter}${Math.floor(i / 26) + 1}`);
  });
  return codes;
}

/** Steps grouped by local day, in replay order. */
export function groupByDay(replay) {
  const days = [];
  for (const step of replay.steps) {
    const last = days[days.length - 1];
    if (last && last.date === step.localDate) last.steps.push(step);
    else days.push({ date: step.localDate, label: fmtCaseDate(step.localDate, { weekday: true }), steps: [step] });
  }
  return days;
}

/** Where a step is, in words, as the account gives it. */
export function placeText(step) {
  const alt = isNum(step.place.altM) ? `, ${Math.round(step.place.altM).toLocaleString('en-GB')} m in the account` : '';
  return `${step.place.description}${alt}`;
}

const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function positionLabel(position) {
  if (position.waypointName) return position.waypointName;
  if (isNum(position.altM)) return `${Math.round(position.altM).toLocaleString('en-GB')} m along the route`;
  return 'a point along the route';
}

/** Said wherever a point is placed by altitude and not at a waypoint. */
export const APPROXIMATE_POINT = 'placed by altitude on the line joining two waypoints; approximate';
const pointLabel = (position) => (position.waypointName ? position.waypointName : `${positionLabel(position)} (${APPROXIMATE_POINT})`);

/** Shown with the place of an entry, wherever teams are listed beside it. */
export const PLACE_NOTE = 'The numbered marker is the place of the event. A lettered marker is a team, drawn only where the account of this entry places that team and gives a waypoint or an altitude for it. A team said to be at a place the account gives only relative to another place is listed in words and not drawn. Every other team is listed below as not placed. Nothing is carried over from an earlier entry.';

/** Wording used in place of the map wording when a 3D host draws the picture (embedded page). */
export const HOST_MAP_NOTE = 'In this layout the 3D host draws the picture. It is not sent the place of this entry or the teams of this case, so neither is shown in it. The sample team is taken off the picture while Replay is open; if any team marker is still there, it belongs to the live sample scenario, not to this case. The places are given here in words only.';
export const HOST_PLACE_NOTE = 'The place of the event and the teams the account places are listed in words. Nothing is carried over from an earlier entry.';
export const HOST_ON_MAP_HEADING = 'Teams the account places at a point';
export const HOST_IN_WORDS_HEADING = 'Placed in words only';

export const NOT_PLACED_HEADING = 'Not placed by the account';
export const IN_WORDS_HEADING = 'Placed in words only, not drawn';
export const ON_MAP_HEADING = 'Teams on the map';

/** How the account gives the place of an entry, in words. */
export const PLACE_CERTAINTY_WORDS = Object.freeze({
  stated: Object.freeze({ word: 'One place', title: 'The account gives one place for this entry.' }),
  span: Object.freeze({ word: 'A span', title: 'The account gives a stretch of the route or several places for this entry, not one place.' }),
  alternatives: Object.freeze({ word: 'More than one way', title: 'The place of this entry is given in more than one way. Where the case marks the place as disputed the accounts differ on it. The tool does not choose between them.' }),
  relative: Object.freeze({ word: 'Relative', title: 'The account gives the place only relative to another place, so no point is drawn.' }),
  'not-stated': Object.freeze({ word: 'Not stated', title: 'The account gives no place for this entry.' }),
});

/** What an entry can be disputed about, as the case file marks it. */
export const DISPUTE_WORDS = Object.freeze({ time: 'time', place: 'place', event: 'event', outcome: 'outcome' });

/** "time, place and outcome" for an entry's disputeAbout; '' when nothing is marked. */
export function disputeText(step) {
  const w = (step.disputeAbout ?? []).map((d) => DISPUTE_WORDS[d] ?? d);
  return w.length <= 1 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`;
}

const ROLE_WORDS = Object.freeze({ from: 'from', to: 'to', alternative: 'or, in another account' });
const letter = (i) => String.fromCharCode(97 + (i % 26));
const altText = (m) => `${Math.round(m).toLocaleString('en-GB')} m`;

/**
 * The place of an entry as the map and the text beside it show it: one solid mark for one
 * stated place, a dashed mark for each part of a span or each differing version that can be
 * placed, and no mark for a place that is relative or not stated. Nothing is chosen between
 * versions: every one that can be drawn is drawn.
 */
export function placeAtStep(step) {
  const n = step.index + 1;
  const { certainty, options } = step.place;
  // Whether the case itself marks the place of this entry as disputed (its disputeAbout).
  const disputed = (step.disputeAbout ?? []).includes('place');
  const marks = [];
  const parts = options.map((o) => ({
    letter: letter(o.index), role: o.role, roleWord: o.role ? ROLE_WORDS[o.role] : null, description: o.description, basis: o.basis, basisNote: o.basisNote,
    drawn: Boolean(o.position || o.rangePositions),
    where: o.position ? positionLabel(o.position) : o.rangePositions ? `${altText(o.altRangeM.min)} to ${altText(o.altRangeM.max)} along the route` : null,
    notDrawnReason: o.position || o.rangePositions ? null : o.noPositionReason,
  }));
  if (certainty === 'stated' && step.position) {
    // One place in this entry, but the case marks the place as disputed: dashed, and said.
    marks.push({ id: `replay:entry-${step.index}`, xKm: step.position.xKm, yKm: step.position.yKm, altM: step.position.altM, label: String(n), letters: [], kind: disputed ? 'event-disputed' : 'event', dashed: disputed,
      title: `Place of entry ${n}: ${pointLabel(step.position)}.${disputed ? ' The case marks the place of this entry as disputed; this is the place the entry gives, and the tool does not choose between the accounts.' : ''}` });
  } else if (certainty === 'span' || certainty === 'alternatives') {
    const what = certainty === 'span' ? 'Part of the span' : disputed ? 'One version of the place' : 'One of the ways the account gives the place';
    // Options that fall on the same point share one mark, so no version sits on top of another.
    const groups = new Map();
    const add = (pos, o, end = null) => {
      const key = `${pos.xKm.toFixed(4)},${pos.yKm.toFixed(4)}`;
      if (!groups.has(key)) groups.set(key, { pos, items: [] });
      groups.get(key).items.push({ o, end });
    };
    for (const o of options) {
      if (o.position) add(o.position, o);
      else if (o.rangePositions) { add(o.rangePositions[0], o, 'lower end'); add(o.rangePositions[1], o, 'upper end'); }
    }
    for (const g of groups.values()) {
      const letters = [...new Set(g.items.map((it) => letter(it.o.index)))];
      // One letter for one option; "37×3" where three options share the point (the label has to stay short).
      marks.push({ id: `replay:entry-${step.index}-${letters.join('')}${g.items[0].end ? `-${g.items[0].end.split(' ')[0]}` : ''}`, xKm: g.pos.xKm, yKm: g.pos.yKm, altM: g.pos.altM,
        label: letters.length === 1 ? `${n}${letters[0]}` : `${n}\u00d7${letters.length}`, letters, kind: 'event-option', dashed: true,
        title: `${what} of entry ${n}, ${g.items.map((it) => `${letter(it.o.index)}${it.o.role ? ` (${ROLE_WORDS[it.o.role]})` : ''}${it.end ? `, ${it.end}` : ''}: ${it.o.description}`).join('; ')}. ${certainty === 'span' ? 'The entry covers more than this one point.' : disputed ? 'Accounts differ; the tool does not choose between them.' : 'The case does not mark the place as disputed; the tool does not choose between them.'}` });
    }
  }
  const reason = certainty === 'stated' ? step.noPositionReason
    : marks.length ? null
      : certainty === 'span' || certainty === 'alternatives' ? `${step.noPositionReason}, and none of them names a waypoint or an altitude that can be drawn` : step.noPositionReason;
  return {
    stepIndex: step.index, certainty, word: PLACE_CERTAINTY_WORDS[certainty]?.word ?? certainty,
    description: step.place.description, drawn: marks.length > 0, marks, parts, disputed,
    where: certainty === 'stated' && step.position ? positionLabel(step.position) : null,
    basis: certainty === 'stated' ? step.positionBasis : null,
    note: certainty === 'stated' && step.position ? (step.position.waypointId ? ({ sourced: 'Route waypoint; its position is sourced: read from a named map object or page, not surveyed.', derived: 'Route waypoint; its position is derived: an estimate worked out on a mapped line.' }[step.position.positionSourcing] ?? 'Route waypoint; no source was found for its position.') : 'Placed by altitude on the line joining two waypoints; approximate.') : null,
    noMarkReason: marks.length ? null : sentence(reason),
  };
}

/** The line under an entry in the timeline saying how its place is given and whether it is drawn. */
export function placeDrawnText(step, { map = true } = {}) {
  const p = placeAtStep(step);
  const k = p.parts.length;
  const drawn = p.parts.filter((x) => x.drawn).length;
  // Without a map of its own (a 3D host draws the picture) the line says how the place is given and no more.
  if (!map) {
    if (p.certainty === 'stated') return p.drawn ? `one place: ${p.basis}${p.disputed ? '; the case marks it disputed' : ''}` : `one place, with no point: ${step.noPositionReason}`;
    if (p.certainty === 'span') return `a span in ${k} part${k === 1 ? '' : 's'}`;
    if (p.certainty === 'alternatives') return p.disputed ? `accounts differ, ${k} version${k === 1 ? '' : 's'}` : `given in ${k} way${k === 1 ? '' : 's'}; the case does not mark the place as disputed`;
    if (p.certainty === 'relative') return 'given only relative to another place';
    return 'not stated by the account';
  }
  if (p.certainty === 'stated') return p.drawn ? `one place, drawn ${p.disputed ? 'dashed (the case marks the place as disputed) ' : ''}at ${p.basis}` : `one place, not drawn: ${step.noPositionReason}`;
  if (p.certainty === 'span') return `a span in ${k} part${k === 1 ? '' : 's'}; ${drawn ? `${drawn} drawn dashed` : 'none can be drawn'}`;
  if (p.certainty === 'alternatives') {
    return p.disputed ? `accounts differ, ${k} version${k === 1 ? '' : 's'}; ${drawn ? `${drawn} drawn dashed, each as one version` : 'none can be drawn'}`
      : `given in ${k} way${k === 1 ? '' : 's'}, not marked as disputed; ${drawn ? `${drawn} drawn dashed` : 'none can be drawn'}`;
  }
  if (p.certainty === 'relative') return 'given only relative to another place; not drawn';
  return 'not stated by the account; not drawn';
}

/** The one line under the pinned map on narrow screens; kept short, it must fit two or three lines on a phone. */
export function pinCaption(positions, { map = true } = {}) {
  const p = positions.place;
  const n = p.stepIndex + 1;
  const ds = map ? ' dashed' : '';
  const eventPart = p.certainty === 'stated' ? (p.drawn ? `${p.where}${p.disputed ? ' (place disputed)' : ''}` : 'one place, no point')
    : p.certainty === 'span' ? (map ? `a span, ${p.marks.length}${ds} marker${p.marks.length === 1 ? '' : 's'}` : `a span, ${p.marks.length} point${p.marks.length === 1 ? '' : 's'}`)
      : p.certainty === 'alternatives' ? `place given ${p.parts.length} ways, ${p.marks.length}${map ? ' drawn' : ' with a point'}`
        : p.certainty === 'relative' ? `relative place${map ? ', not drawn' : ''}` : 'no place stated';
  const teams = positions.onMap.length ? `teams${map ? '' : ' at a point'}: ${positions.onMap.map((t) => (t.part ? `${t.code} (part)` : t.code)).join(', ')}` : (map ? 'no team drawn' : 'no team at a point');
  return `Entry ${n}: ${eventPart} \u00b7 ${teams}`;
}

/**
 * What the map and the lists beside it show at one step: the place of the event, the teams the
 * account of this entry places (drawn where it gives a waypoint or an altitude, listed in words
 * where it does not), the teams it names without placing, and the teams it does not name.
 * A team's place comes only from this entry's own teamPlaces: nothing is interpolated between
 * entries and nothing is carried forward from an earlier one.
 */
export function positionsAtStep(replay, stepIndex) {
  const step = replay.steps[stepIndex];
  const codes = teamCodes(replay);
  if (!step) return { step: null, place: null, noPlaceReason: null, onMap: [], inWords: [], notPlaced: [], named: [], notNamed: [] };
  const team = (t) => ({ teamId: t.id, code: codes.get(t.id), label: t.label });
  const place = placeAtStep(step);
  const onMap = [];
  const inWords = [];
  const notPlaced = [];
  for (const tp of step.teamPlaces) {
    const t = replay.teams.find((x) => x.id === tp.teamId);
    const base = { ...team(t), at: tp.at, part: tp.part, description: tp.description, basis: tp.basis, basisNote: tp.basisNote };
    if (tp.placed) {
      // A point placed by altitude says so in the row and in the marker title, as the event marker does.
      onMap.push({ ...base, xKm: tp.position.xKm, yKm: tp.position.yKm, altM: tp.position.altM, where: pointLabel(tp.position), approximate: !tp.position.waypointId, positionBasis: tp.positionBasis,
        text: `${tp.at === 'elsewhere' ? 'The account puts this team away from the place of this entry' : 'The account puts this team at the place of this entry'}: ${pointLabel(tp.position)}.` });
    } else if (tp.located && tp.at !== 'not-stated') {
      inWords.push({ ...base, text: `${tp.at === 'elsewhere' ? 'The account puts this team away from the place of this entry' : 'The account puts this team at the place of this entry'}. Not drawn: ${tp.notPlacedReason}.` });
    } else {
      notPlaced.push({ ...base, basis: null, basisNote: null, located: tp.located, locatedNote: tp.located ? null : tp.locatedNote,
        text: tp.located ? 'Named in this entry. The account does not say where this team was.' : 'Named in this entry. Never drawn: this label covers several separate parties and has no single position.' });
    }
  }
  const notNamed = replay.teams.filter((t) => !step.teamIds.includes(t.id)).map((t) => {
    const last = [...replay.steps.slice(0, stepIndex)].reverse().find((x) => x.teamIds.includes(t.id)) ?? null;
    return {
      ...team(t),
      text: last ? 'Not named in this entry.' : 'Not named in this entry or in any entry before it.',
      lastNamed: last ? { stepIndex: last.index, when: stepWhenText(last) } : null,
    };
  });
  return { step, place, noPlaceReason: place.noMarkReason, onMap, inWords, notPlaced, named: [...onMap, ...inWords, ...notPlaced], notNamed };
}

/**
 * Markers of a step for the shared terrain view: the place of the event (solid for one stated
 * place, dashed for each part of a span or each version), then one marker for each team the
 * account of this entry places with a waypoint or an altitude. No other team is drawn.
 */
export function markersFor(positions) {
  const { place, onMap } = positions ?? {};
  if (!place) return [];
  const teams = onMap.map((t) => ({
    id: `replay:team-${t.teamId}`,
    xKm: t.xKm, yKm: t.yKm, altM: t.altM,
    // The letter only, so markers at one point can sit side by side; a part is marked by the dashed
    // ring and the word "part" under it (replay.css), and said in the title and in the list.
    label: t.code,
    kind: t.part ? 'team-part' : 'team',
    teamId: t.teamId, part: t.part, basis: t.basis, basisNote: t.basisNote,
    title: `Team ${t.code}${t.part ? `, part of it only (${t.part})` : ''}: placed by the account ${t.at === 'elsewhere' ? 'away from the place of this entry, ' : ''}at ${t.where}. ${t.basis ? `Words of the account: \u201c${t.basis}\u201d` : `What the account says, in our own words: ${t.basisNote}`}`,
  }));
  return [...place.marks.map(({ dashed, ...mk }) => ({ ...mk, oneReading: dashed })), ...teams];
}

/**
 * Parts of a text for printing with names. A possessive stays with its role phrase, so the name
 * follows it: "the son's (Name) account", not "the son (Name)'s account". The words are unchanged.
 */
export function nameParts(parts) {
  const out = parts.map((p) => ({ ...p }));
  for (let i = 0; i < out.length - 1; i++) {
    const m = out[i].names ? /^['\u2019]s(?![A-Za-z])/.exec(out[i + 1].text) : null;
    if (!m || out[i + 1].names) continue;
    out[i].text += m[0];
    out[i + 1].text = out[i + 1].text.slice(m[0].length);
  }
  return out.filter((p) => p.names || p.text !== '');
}

/** The site a source address belongs to, for showing a link without its address. */
export function siteName(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'source'; }
}

/**
 * How a source link is written. With names shown the address is printed in full under the link.
 * With names hidden every source is shown by its site name only, with no address and no link
 * target (href is null): an address can carry a person's name, and with names hidden the names
 * file is not read, so the tool cannot tell which addresses do.
 */
export function sourceLinkText(url, { showNames }) {
  if (!showNames) return { text: siteName(url), href: null, printedUrl: null, note: null };
  // "#POST:ExpList=..." is this project's way of writing a record that a site serves only from a
  // search form: the address opens the form, and the part after #POST: is what to send with it.
  const post = /#POST:(.+)$/.exec(String(url));
  return {
    text: siteName(url), href: url, printedUrl: url,
    note: post ? `This address opens the site\u2019s search form, not the record itself. The record is reached by sending the form with ${post[1]}.` : null,
  };
}

/** Said beside the names switch while names are hidden. */
export const NAMES_HIDDEN_NOTE = 'They are hidden now: the names file is not read, and each source is shown by its site name only. A source address can contain a person\u2019s name, so addresses are neither printed nor linked while names are hidden; turn the switch on to follow a source.';

/** Where the Show names choice is kept between visits. */
export const SHOW_NAMES_KEY = 'summit8000.replay.showNames';
export function readShowNames(storage) {
  try { const v = storage?.getItem(SHOW_NAMES_KEY); return v === '0' ? false : v === '1' ? true : null; } catch { return null; }
}
export function writeShowNames(storage, on) {
  try { storage?.setItem(SHOW_NAMES_KEY, on ? '1' : '0'); return true; } catch { return false; }
}

/** The chip beside a time: its certainty, and a time dispute the case marks without calling the time itself disputed. */
export function timeChipText(step) {
  const word = (CERTAINTY_WORDS[step.timeCertainty]?.word ?? step.timeCertainty).toLowerCase();
  const part = step.timeCertainty !== 'disputed' && (step.disputeAbout ?? []).includes('time');
  return `Time: ${word}${part ? '; part disputed' : ''}`;
}

/** A stable text for comparing two marker sets. */
export const markerSignature = (markers) => markers.map((m) => `${m.id}=${m.label}`).sort().join('|');

// ---------- what if ----------

/** Every team with whether a summit day is read for it (and so whether a what-if can be built). */
export function whatIfTeams(casesCore, caseData, route, peak) {
  return caseData.teams.map((team) => {
    const plan = casesCore.caseToPlanInput(caseData, route, peak, team.id);
    const available = plan.context.summitDate !== null && plan.planInput.itinerary.length > 0;
    const reason = available ? null : plan.leftToUser.find((l) => l.field === 'itinerary')?.reason ?? 'the case reads no summit day for this team';
    const c = plan.context;
    // Said in the team picker: the day is read from an entry the case itself marks disputed.
    const what = c.reachedSummitInCase ? 'summit' : 'high-point';
    const about = c.highPointEntryDisputeAbout?.length ? ` (${c.highPointEntryDisputeAbout.map((d) => DISPUTE_WORDS[d] ?? d).join(', ')})` : '';
    const summitDoubt = !available || !c.highPointEntryDisputed ? null
      : c.highPointEntryDisputeBasis === 'marked' ? `${what} entry is disputed in the case${about}`
        : `a disputed point is linked to its ${what} entry`;
    return { teamId: team.id, label: team.label, available, reason, plan, summitDoubt };
  });
}

function addDays(date, n) {
  const p = dateParts(date);
  return new Date(Date.UTC(p.y, p.mo - 1, p.d) + n * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The simulator accepts years 2000 to 2198. An earlier date is moved forward by whole 28-year
 * cycles, which keeps the calendar day and the leap-year pattern; only daylight uses the date.
 */
export function simulatorStartDate(date) {
  const p = dateParts(date);
  if (!p || p.y >= 2000) return { date, shifted: false, years: 0 };
  const years = Math.ceil((2000 - p.y) / 28) * 28;
  return { date: `${p.y + years}${String(date).slice(4)}`, shifted: true, years };
}

/**
 * The form the user completes. Values the case states are filled and marked; everything else
 * starts empty. The night before the summit day takes the case's departure camp when the case
 * gives one and no sleeping place, and says so.
 */
export function initialWhatIfForm(planResult, route) {
  const { planInput } = planResult;
  const it = planInput.itinerary;
  const summitDay = it.length - 1;
  const summitWp = route.waypoints[route.waypoints.length - 1];
  const sp = planInput.summitPush;
  const nights = it.map((row, i) => {
    let sleep = row.sleepWaypointId ?? '';
    let sleepBasis = row.sleepWaypointId ? 'case' : null;
    if (!sleep && sp.fromWaypointId && it.length > 1 && i === summitDay - 1) { sleep = sp.fromWaypointId; sleepBasis = 'departure'; }
    const isSummitDay = i === summitDay;
    return {
      index: i,
      date: addDays(planInput.startDate, i),
      isSummitDay,
      sleep, sleepBasis,
      // '' = not filled, 'same' = no higher than the sleeping place, else a waypoint id.
      high: isSummitDay ? summitWp.id : (row.highWaypointId ?? ''),
      highBasis: isSummitDay ? 'summit' : (row.highWaypointId ? 'case' : null),
      caseHigh: row.highWaypointId ?? null,
      note: row.note,
    };
  });
  return {
    nights,
    summitDay,
    from: sp.fromWaypointId ?? '',
    fromStated: sp.fromWaypointId !== null,
    startTime: sp.startTimeLocal ?? '',
    startStated: sp.startTimeLocal !== null,
    // 'reported' | 'approximate' | 'disputed' for the case's own start time; null when it gives none.
    startCertainty: sp.startTimeLocal !== null ? (planResult.context.departureTimeCertainty ?? null) : null,
    startDay: Number.isInteger(sp.dayIndex) ? sp.dayIndex : summitDay,
    turnaroundMode: '', // '' | 'time' | 'none'
    turnaroundTime: '',
    residenceAltM: '',
    priorAcclimatisation: '',
    oxygenMode: '', // '' | 'none' | 'bottles'
    oxygen: { bottleCount: '', litresPerBottle: '', flowClimb: '', flowSleep: '', startAt: '' },
  };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const numIn = (v, min, max) => v !== '' && v !== null && isNum(Number(v)) && Number(v) >= min && Number(v) <= max;

/** What is still to be filled before the simulator can run: [{ field, label }]. */
export function missingFields(form) {
  const out = [];
  const need = (field, label) => out.push({ field, label });
  const noSleep = form.nights.filter((n) => !n.sleep).length;
  const noHigh = form.nights.filter((n) => !n.high).length;
  if (noSleep) need('itinerary[].sleepWaypointId', `Sleeping place for ${noSleep} of ${form.nights.length} nights`);
  if (noHigh) need('itinerary[].highWaypointId', `High point for ${noHigh} of ${form.nights.length} days`);
  if (!form.from) need('summitPush.fromWaypointId', 'Camp the push starts from');
  if (!HHMM.test(form.startTime)) need('summitPush.startTimeLocal', 'Start time of the push');
  if (form.turnaroundMode === '' || (form.turnaroundMode === 'time' && !HHMM.test(form.turnaroundTime))) need('summitPush.turnaroundTimeLocal', 'Turnaround time (or the choice to set none)');
  if (!numIn(form.residenceAltM, 0, 6000)) need('team[0].residenceAltM', 'Residence altitude, 0 to 6,000 m');
  if (!form.priorAcclimatisation) need('team[0].priorAcclimatisation', 'Prior acclimatisation');
  if (form.oxygenMode === '') need('team[0].oxygen', 'Supplemental oxygen (or the choice of none)');
  else if (form.oxygenMode === 'bottles') {
    const o = form.oxygen;
    const ok = numIn(o.bottleCount, 1, 40) && Number.isInteger(Number(o.bottleCount)) && numIn(o.litresPerBottle, 1, 10000)
      && numIn(o.flowClimb, 0, 20) && numIn(o.flowSleep, 0, 20) && Boolean(o.startAt);
    if (!ok) need('team[0].oxygen', 'Supplemental oxygen: bottles, litres each, both flow rates and where its use starts');
  }
  return out;
}

/**
 * The simulator plan for a completed form, with every adjustment the tool made to the case's
 * figures written out. Call only when missingFields(form) is empty.
 */
export function buildPlanFromForm(planResult, form, route) {
  const { planInput } = planResult;
  const adjustments = [];
  const start = simulatorStartDate(planInput.startDate);
  if (start.shifted) {
    adjustments.push(`The simulator accepts dates from 2000. The run uses the same calendar days ${start.years} years on (start ${fmtCaseDate(start.date)}); only the daylight times depend on the date.`);
  }
  const summitWp = route.waypoints[route.waypoints.length - 1];
  const summitRow = form.nights[form.summitDay];
  if (summitRow.caseHigh !== summitWp.id) {
    const wp = route.waypoints.find((w) => w.id === summitRow.caseHigh);
    adjustments.push(`The simulator models a push to the summit, so the summit is the high point of ${fmtCaseDate(summitRow.date)}. ${wp ? `The case's highest waypoint for this team that day is ${wp.name}` : 'The case gives no waypoint for this team that day'}; it has no entry placing the team on the summit.`);
  }
  if (form.nights.some((n) => n.sleepBasis === 'departure')) {
    adjustments.push('The night before the summit day is set to the camp of the case\'s departure entry; the case does not state the sleeping place separately.');
  }
  const o = form.oxygen;
  const plan = {
    route: planInput.route,
    peak: planInput.peak,
    startDate: start.date,
    utcOffsetMinutes: planInput.utcOffsetMinutes,
    itinerary: form.nights.map((n) => ({
      sleepWaypointId: n.sleep,
      highWaypointId: n.high === 'same' ? null : n.high,
      note: n.note,
    })),
    summitPush: {
      fromWaypointId: form.from,
      startTimeLocal: form.startTime,
      turnaroundTimeLocal: form.turnaroundMode === 'time' ? form.turnaroundTime : null,
      dayIndex: form.startDay,
    },
    team: [{
      id: planInput.team[0].id,
      label: planInput.team[0].label,
      residenceAltM: Number(form.residenceAltM),
      priorAcclimatisation: form.priorAcclimatisation,
      oxygen: form.oxygenMode === 'bottles' ? {
        bottles: Array.from({ length: Number(o.bottleCount) }, () => ({ litres: Number(o.litresPerBottle) })),
        flowLpmClimb: Number(o.flowClimb),
        flowLpmSleep: Number(o.flowSleep),
        startAtWaypointId: o.startAt,
      } : null,
    }],
    weatherSeries: null,
    thresholdKmh: null,
  };
  return { plan, adjustments };
}

/** Where the form's input differs from what the case states, and what the user supplied. */
export function inputDifferences(planResult, form, route) {
  const sp = planResult.planInput.summitPush;
  const name = (id) => route.waypoints.find((w) => w.id === id)?.name ?? id;
  const changed = [];
  const supplied = [];
  const kept = [];
  const loose = startCertaintyNote(planResult);
  if (sp.startTimeLocal !== null && form.startTime !== sp.startTimeLocal) changed.push(`Start time ${form.startTime} in place of ${sp.startTimeLocal} in the case`);
  else if (sp.startTimeLocal !== null && loose) kept.push(`Start time ${sp.startTimeLocal} is kept. ${loose}`);
  else if (sp.startTimeLocal === null) supplied.push(`start time ${form.startTime}`);
  if (sp.fromWaypointId !== null && form.from !== sp.fromWaypointId) changed.push(`Push from ${name(form.from)} in place of ${name(sp.fromWaypointId)} in the case`);
  else if (sp.fromWaypointId === null) supplied.push(`starting camp ${name(form.from)}`);
  if (Number.isInteger(sp.dayIndex) && form.startDay !== sp.dayIndex) changed.push(`Push starts on ${fmtCaseDate(form.nights[form.startDay]?.date)} in place of ${fmtCaseDate(form.nights[sp.dayIndex]?.date)} in the case`);
  const caseNights = form.nights.filter((n) => n.sleepBasis === 'case').length;
  const changedNights = planResult.planInput.itinerary.filter((row, i) => row.sleepWaypointId && form.nights[i].sleep !== row.sleepWaypointId).length;
  if (changedNights) changed.push(`Sleeping place changed on ${changedNights} night${changedNights === 1 ? '' : 's'} the case states`);
  supplied.push(`sleeping place on ${form.nights.length - caseNights + changedNights} of ${form.nights.length} nights`);
  supplied.push(form.turnaroundMode === 'time' ? `turnaround ${form.turnaroundTime}` : 'no turnaround time');
  supplied.push(`residence altitude ${Number(form.residenceAltM).toLocaleString('en-GB')} m`, `prior acclimatisation "${form.priorAcclimatisation}"`);
  supplied.push(form.oxygenMode === 'bottles'
    ? `oxygen: ${form.oxygen.bottleCount} bottle${Number(form.oxygen.bottleCount) === 1 ? '' : 's'} of ${form.oxygen.litresPerBottle} L, ${form.oxygen.flowClimb} L/min climbing, ${form.oxygen.flowSleep} L/min sleeping, from ${name(form.oxygen.startAt)}`
    : 'no supplemental oxygen');
  return { changed, supplied, kept };
}

/**
 * What to say beside a start time taken from the case when the case does not give it as a plain
 * reported time; null when it is reported or the case gives none.
 */
export function startCertaintyNote(planResult) {
  const t = planResult.planInput.summitPush.startTimeLocal;
  const c = planResult.context.departureTimeCertainty;
  if (t === null || !c || c === 'reported') return null;
  return c === 'disputed'
    ? `${t} is one of the versions in the case: the departure entry is marked disputed, and another account gives a different time.`
    : `${t} is marked approximate in the case.`;
}

// ---------- simulator output as rows ----------

const num = (v, digits = 0) => {
  const s = Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (v < 0 && Number(v.toFixed(digits)) !== 0 ? MINUS : '') + s;
};

/** "6.0–9.5 h" from { min, max }; null when either end is missing. */
export function rangeText(range, unit, digits = 0) {
  if (!range || !isNum(range.min) || !isNum(range.max)) return null;
  const a = num(range.min, digits), b = num(range.max, digits);
  const body = a === b ? a : (range.min < 0 || range.max < 0 ? `${a} to ${b}` : `${a}${DASH}${b}`);
  return unit ? `${body} ${unit}` : body;
}

const clock = (t) => (t && typeof t.local === 'string' ? t.local.slice(11, 16) : null);

/** "05:30–09:10" from { earliest, latest } of { local }; adds the day when it is not the summit date. */
export function clockRangeText(span, summitDate = null) {
  if (!span || !span.earliest || !span.latest) return null;
  const a = clock(span.earliest), b = clock(span.latest);
  const dayOf = (t) => t.local.slice(0, 10);
  const tag = (t) => (summitDate && dayOf(t) !== summitDate ? ` (${fmtCaseDate(dayOf(t), { year: false })})` : '');
  return a === b && dayOf(span.earliest) === dayOf(span.latest) ? `${a}${tag(span.earliest)}` : `${a}${tag(span.earliest)}${DASH}${b}${tag(span.latest)}`;
}

/**
 * Rows for the output column: [{ label, value, isRange, note }]. A figure the simulator could
 * not give is written "no sourced value" with the reason; it is never shown as zero.
 */
export function summariseSimulation(result, route, { startNote = null } = {}) {
  const rows = [];
  const name = (id) => route.waypoints.find((w) => w.id === id)?.name ?? id;
  const add = (label, value, note = null) => rows.push({ label, value: value ?? NO_VALUE_TEXT, isRange: value !== null && value !== undefined && /\d\s*(?:\u2013| to )\s*[\u2212\d]/.test(value), note });
  const sd = result.summitDay;
  if (!sd) {
    add('Summit day', null, result.summitDayNote ?? 'the simulator gave no summit day for this input');
    return rows;
  }
  const summitDate = result.days[sd.dayIndex]?.date ?? null;
  const legWords = (leg) => String(leg).split(' to ').map(name).join(' to ');
  const missing = (list) => (list && list.length ? `No duration in the route data for: ${list.map(legWords).join('; ')}.` : null);
  add('Push starts', `${clock(sd.start)}${sd.eveningStart ? ' the evening before' : ''}, from ${name(sd.fromWaypointId)}`, `From the input.${startNote ? ` ${startNote}` : ''}`);
  for (const leg of sd.ascent.legs) {
    const hours = rangeText(leg.hours, 'h', 1);
    const arrive = clockRangeText(leg.arrival, summitDate);
    add(`${name(leg.fromWaypointId)} to ${name(leg.toWaypointId)}`, hours ? `${hours}${arrive ? `; arrival ${arrive}` : ''}` : null,
      hours ? (leg.singleFigure ? 'One listed figure in the route data; the spread is not known.' : leg.hoursSource === 'route' ? 'Duration range from the route data.' : 'Duration from an assumed vertical rate.') : 'The route data holds no duration for this leg.');
  }
  add('Ascent to the summit, total', rangeText(sd.ascent.totalHours, 'h', 1), sd.ascent.complete ? null : missing(sd.ascent.missingLegs) ?? sd.ascent.note);
  add('Summit arrival', clockRangeText(sd.arrival, summitDate), sd.arrival ? (sd.ascent.singleFigureOnly ? 'One figure, not a range: the route data lists one duration for each leg, and the spread is not known.' : 'Earliest to latest, from the duration ranges.') : sd.ascent.note);
  if (sd.turnaround) {
    add('Turnaround time minus summit arrival', rangeText(sd.turnaroundMarginMinutes, 'min'), sd.turnaroundMarginMinutes ? `Turnaround ${clock(sd.turnaround)} is the time entered here. A negative figure means arrival after it.` : sd.turnaroundMarginNote);
  } else add('Turnaround', 'none set', 'No turnaround time was entered, so no margin is computed.');
  add(`Descent to ${name(sd.descent.toWaypointId)}, total`, rangeText(sd.descent.totalHours, 'h', 1), sd.descent.complete ? 'No time at the summit, queues or rests are included.' : missing(sd.descent.missingLegs));
  if (sd.descent.impliedByRoundTripHours) add('Descent implied by the route\'s round-trip figure', rangeText(sd.descent.impliedByRoundTripHours, 'h', 1), 'Round-trip range minus ascent range; wide by construction.');
  add(`Back at ${name(sd.descent.toWaypointId)}`, clockRangeText(sd.descent.back, summitDate), sd.descent.back ? null : 'Needs a duration for every leg of the ascent and the descent.');
  if (sd.daylight.sunriseLocal && sd.daylight.sunsetLocal) add('Sunrise and sunset on the summit day', `${sd.daylight.sunriseLocal} and ${sd.daylight.sunsetLocal}`, 'Flat sea-level horizon at the peak position.');
  else add('Sunrise and sunset on the summit day', sd.daylight.withheld ? 'withheld' : 'none this day', sd.daylight.withheld ? `Withheld: ${sd.daylight.withheldReason}.` : 'The sun does not both rise and set on a flat horizon within this local day.');
  if (sd.daylight.backBeforeSunsetMinutes) add('Sunset minus return to camp', rangeText(sd.daylight.backBeforeSunsetMinutes, 'min'), 'A negative figure means a return after sunset.');
  const member = result.summary.members[0];
  const push = sd.members[0];
  if (member) {
    add('Hours above 8,000 m over the whole itinerary', rangeText(member.hoursAbove8000M, 'h', 1), `Envelope of the listed figures, not a statistical interval.${result.summary.exposure?.note ? ` It ${result.summary.exposure.note}.` : ''}`);
    add('Acclimatised altitude at the end', rangeText(member.acclimatisedAltAtEndM, 'm'), 'Population-level model, unvalidated above about 5,500 m.');
  }
  if (push?.oxygen) {
    add('Oxygen at the start of the push', rangeText(push.oxygen.litresAtPushStart, 'L'), 'Ideal arithmetic on the bottles and flows entered here.');
    add('Oxygen supply minus round-trip use', rangeText(push.oxygen.litresMargin?.roundTrip, 'L'),
      push.oxygen.litresMargin?.roundTrip ? 'A negative figure means the use computed exceeds the supply entered.' : push.oxygen.note);
  } else if (push) add('Supplemental oxygen', 'none in this input', 'The input has no supplemental oxygen. That is the input, not a statement about the case.');
  add('Wind and temperature over the push', null, 'No forecast series exists for the case dates, so the simulator gives no weather figures.');
  return rows;
}

/** What the case records for this team around its summit day: [{ label, value, certainty, stepIndex }]. */
export function recordedForTeam(replay, planResult) {
  const { context } = planResult;
  const rows = [];
  const step = (i) => (Number.isInteger(i) ? replay.steps[i] : null);
  const dep = step(context.departureStepIndex);
  const high = step(context.highPointStepIndex);
  rows.push({
    label: 'Departure for the summit',
    value: dep ? `${stepWhenText(dep)}: ${dep.event}` : 'The case has no timed entry saying this team left a camp for the summit.',
    certainty: dep ? dep.timeCertainty : null, stepIndex: dep ? dep.index : null,
  });
  rows.push({
    label: context.reachedSummitInCase ? 'First entry placing the team, or part of it, on the summit' : 'Highest waypoint at which an entry places the team',
    value: high ? `${stepWhenText(high)}: ${high.event}` : 'None.',
    certainty: high ? high.timeCertainty : null, stepIndex: high ? high.index : null,
  });
  const later = high ? replay.steps.filter((s) => s.index > high.index && s.teamIds.includes(context.teamId)) : [];
  rows.push({
    label: 'Later entries naming the team',
    value: later.length ? `${later.length} in the timeline, the last on ${fmtCaseDate(later[later.length - 1].localDate)}.` : 'None in the timeline.',
    certainty: null, stepIndex: later.length ? later[0].index : null,
  });
  rows.push({ label: 'Outcome class of the whole case', value: OUTCOME_WORDS[replay.outcome] ?? replay.outcome, certainty: null, stepIndex: null });
  return rows;
}

/** Field paths of caseToPlanInput in plain words, for the list of what the case does not state. */
export const FIELD_WORDS = Object.freeze({
  startDate: 'Start date',
  itinerary: 'Itinerary',
  'itinerary[].highWaypointId': 'High point of each day',
  'itinerary[].sleepWaypointId': 'Sleeping place of each night',
  'summitPush.fromWaypointId': 'Camp the push starts from',
  'summitPush.startTimeLocal': 'Start time of the push',
  'summitPush.dayIndex': 'Day the push starts',
  'summitPush.turnaroundTimeLocal': 'Turnaround time',
  'team[0].residenceAltM': 'Residence altitude',
  'team[0].priorAcclimatisation': 'Prior acclimatisation',
  'team[0].oxygen': 'Supplemental oxygen',
  weatherSeries: 'Weather series',
  thresholdKmh: 'Wind threshold',
  utcOffsetMinutes: 'UTC offset',
  'team[0].id': 'Team id',
  'team[0].label': 'Team label',
});

/** Fields the simulator can run without; the view lists them as left out, with the consequence. */
export const LEFT_OUT_FIELDS = Object.freeze({
  weatherSeries: 'Left out of the run: there is no numeric forecast for the case dates, so the output has no wind or temperature figures.',
  thresholdKmh: 'Left out of the run: it applies only to a weather series.',
});

/** Blame and dramatic wording the tool's own text must not use (case quotes are the sources' words). Used by the tests. */
export const WORDING_BLOCKLIST = Object.freeze([
  /\bblame[sd]?\b/i, /\bfault\b/i, /\bnegligen/i, /\breckless/i, /\bfoolish/i, /\bshould have\b/i, /\bought to have\b/i, /\bmistake[ns]?\b/i,
  /\btragic|\btragedy/i, /\bdoomed\b/i, /\bfatal error\b/i, /\bcatastroph/i, /\bhorrif/i, /\bdeadly\b/i,
  /\bwould have (?:survived|lived|died|summited|made it)\b/i, /\bto blame\b/i, /\bcaused by (?:the )?(?:leader|guide|client|sherpa)/i,
]);
