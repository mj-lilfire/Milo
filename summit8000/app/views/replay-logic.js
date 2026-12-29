// Replay view logic without the DOM: wording for certainty and outcome, grouping by day, where
// each team is at a step, map markers, and the "what if" form, its plan and its summary rows.
// Nothing here judges an event: it restates the case file and the simulator's output.

const DAY_MS = 86400000;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const DASH = '\u2013';
const MINUS = '\u2212';

export const WHAT_IF_HEADING = 'Simulator output for a different input';
export const NOT_STATED_HEADING = 'Teams not named in this entry';
export const NO_VALUE_TEXT = 'no sourced value';

/** Certainty in words; the word is always shown, colour is never the only carrier. */
export const CERTAINTY_WORDS = Object.freeze({
  reported: Object.freeze({ word: 'Reported', title: 'The sources give this time.' }),
  approximate: Object.freeze({ word: 'Approximate', title: 'The sources give this time as approximate, or it is read from a looser statement.' }),
  disputed: Object.freeze({ word: 'Disputed', title: 'The case marks this entry as disputed: published accounts differ on when it happened, or on whether or where it did. The tool does not choose between them.' }),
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
  if (isNum(position.altM)) return `${Math.round(position.altM).toLocaleString('en-GB')} m on the route line`;
  return 'a point on the route line';
}

/** Shown with the place of an entry, wherever teams are listed beside it. */
export const PLACE_NOTE = 'An entry gives the place of the event and names every team it involves. It does not say that each named team was at that place, so no team is drawn on the map: the marker is the place of the entry.';

// Wording by which a place description gives more than one place, a span, or a place only loosely.
const LOOSE_PLACE = /\b(or|another|between|towards?|to|and|then|either|differ(?:s|ent)?|one (?:account|source|report)|some reports|near|above|below|beneath|descending|descent|down|observed|seen|somewhere)\b|\/|;(?!\s*the source gives\b)/i;

/**
 * Why the drawn point is only one reading of an entry's place: [] when the entry gives one place
 * and nothing about it is marked disputed. The tool does not choose between versions; it says
 * that the point drawn is one of them.
 */
export function placeDoubts(step) {
  const out = [];
  if (LOOSE_PLACE.test(step.place.description)) out.push('the entry gives more than one place, a span, or a place relative to another');
  if (step.timeCertainty === 'disputed') out.push('the case marks this entry as disputed');
  if (step.disputedIndexes.length) out.push('a disputed point is linked to this entry');
  return out;
}

/**
 * What the map and the list beside it show at one step: the place of the entry (where the account
 * gives one that can be drawn), the teams the entry names, and the teams it does not name. No
 * team is given a position: the case files hold the place of each event, not of each team.
 * Nothing is interpolated between entries and nothing is carried forward onto the map.
 */
export function positionsAtStep(replay, stepIndex) {
  const step = replay.steps[stepIndex];
  const codes = teamCodes(replay);
  if (!step) return { step: null, place: null, noPlaceReason: null, named: [], notNamed: [] };
  const team = (t) => ({ teamId: t.id, code: codes.get(t.id), label: t.label });
  const doubts = placeDoubts(step);
  const place = step.position ? {
    stepIndex: step.index,
    xKm: step.position.xKm, yKm: step.position.yKm, altM: step.position.altM,
    where: positionLabel(step.position), basis: step.positionBasis,
    oneReading: doubts.length > 0, doubts,
    note: step.position.waypointId ? 'Route waypoint; its position is not verified.' : 'Placed by altitude along a straight route line; approximate.',
    disputedIndexes: [...step.disputedIndexes],
  } : null;
  const named = replay.teams.filter((t) => step.teamIds.includes(t.id)).map((t) => ({
    ...team(t), text: 'Named in this entry. Where this team was is not stated for it.',
  }));
  const notNamed = replay.teams.filter((t) => !step.teamIds.includes(t.id)).map((t) => {
    const last = [...replay.steps.slice(0, stepIndex)].reverse().find((x) => x.teamIds.includes(t.id)) ?? null;
    return {
      ...team(t),
      text: last ? 'Not named in this entry.' : 'Not named in this entry or in any entry before it.',
      lastNamed: last ? { stepIndex: last.index, when: stepWhenText(last), place: last.position ? positionLabel(last.position) : null } : null,
    };
  });
  return { step, place, noPlaceReason: place ? null : sentence(step.noPositionReason), named, notNamed };
}

/** The one marker of a step for the shared terrain view: the place of the entry, never a team. */
export function markersFor(positions) {
  const { place, named } = positions ?? {};
  if (!place) return [];
  const names = named.length ? `Teams named in the entry: ${named.map((t) => `${t.code} ${t.label}`).join('; ')}. The entry does not say each of them was here.` : 'The entry names no team.';
  return [{
    id: `replay:entry-${place.stepIndex}`,
    xKm: place.xKm, yKm: place.yKm, altM: place.altM,
    label: String(place.stepIndex + 1),
    // Drawn dashed where the point is one of several readings of the place.
    kind: place.oneReading ? 'event-reading' : 'event',
    oneReading: place.oneReading,
    title: `${place.oneReading ? 'One reading of the place' : 'Place'} of entry ${place.stepIndex + 1}: ${place.where}${place.oneReading ? ` (${place.doubts.join('; ')})` : ''}. ${names}`,
  }];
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
    const summitDoubt = !available || !c.highPointEntryDisputed ? null
      : c.highPointEntryDisputeBasis === 'marked' ? `${what} entry is disputed in the case`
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
    adjustments.push(`The simulator models a push to the summit, so the summit is the high point of ${fmtCaseDate(summitRow.date)}. ${wp ? `The case's highest waypoint for this team that day is ${wp.name}` : 'The case gives no waypoint for this team that day'}; it has no entry naming the team at the summit.`);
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
    label: context.reachedSummitInCase ? 'First entry naming the team with the summit as its place' : 'Highest waypoint entry naming the team',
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
