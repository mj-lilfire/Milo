import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as L from '../app/views/plan-logic.js';
import { validatePlan, simulatePlan } from '../core/simulate.js';
import { buildSampleScenario } from '../app/scenario.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const peaks = read('../data/peaks.json');
const routeOf = (id) => read(`../data/routes/${id}.json`);
const everest = routeOf('everest-south-col');
const choOyu = routeOf('cho-oyu-nw-ridge');
const manaslu = routeOf('manaslu-ne-face');
// Test fixtures, not route data. Each is a real route file with one thing changed, so the behaviour
// it exercises does not depend on which shipped route happens to have that property.
//   choOyuSingleFigure: the summit leg as one listed figure (min equal to max). The shipped file had
//     6 h here from one report until the re-check replaced it with a 4.5-9 h range.
//   choOyuNoOffset: no utcOffsetMinutes and no utcOffsetBasis. Every shipped route now states one.
const choOyuSingleFigure = {
  ...choOyu,
  sections: choOyu.sections.map((s) => (s.id === 'c3-to-summit' ? { ...s, hoursUp: { min: 6, max: 6 } } : s)),
};
const choOyuNoOffset = (() => { const { utcOffsetMinutes, utcOffsetBasis, ...rest } = choOyu; return rest; })();
const peakOf = (r) => peaks.find((p) => p.id === r.peakId);
const ok = (plan, route) => assert.deepEqual(validatePlan(plan, route), []);
const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, map: m };
};

test('the template plan is usable on every route and stays usable through each itinerary edit', () => {
  for (const file of fs.readdirSync(new URL('../data/routes/', import.meta.url))) {
    const route = routeOf(file.replace(/\.json$/, ''));
    let plan = L.newPlan(route, peakOf(route));
    ok(plan, route);
    const n = plan.itinerary.length;
    plan = L.addNight(plan, route, 0);
    assert.equal(plan.itinerary.length, n + 1, file);
    ok(plan, route);
    plan = L.moveNight(plan, route, 1, 1);
    ok(plan, route);
    plan = L.removeNight(plan, route, 2);
    assert.equal(plan.itinerary.length, n, file);
    ok(plan, route);
  }
});

test('the summit push follows its day when nights are added, removed or moved', () => {
  const plan = L.newPlan(everest, peakOf(everest));
  const at = L.summitDayOf(plan, everest);
  assert.deepEqual(at, { summitDay: 17, eveningStart: false });
  const added = L.addNight(plan, everest, 3);
  assert.equal(added.itinerary[4].sleepWaypointId, plan.itinerary[3].sleepWaypointId);
  assert.deepEqual(L.summitDayOf(added, everest), { summitDay: 18, eveningStart: false });
  assert.equal(added.summitPush.dayIndex, 18);
  const removed = L.removeNight(plan, everest, 0);
  assert.equal(removed.summitPush.dayIndex, 16);
  // Moving the summit day itself: the push goes with it and leaves from the new night before.
  const moved = L.moveNight(plan, everest, 17, -1);
  assert.equal(moved.summitPush.dayIndex, 16);
  assert.equal(moved.summitPush.fromWaypointId, moved.itinerary[15].sleepWaypointId);
  ok(moved, everest);
  assert.equal(L.moveNight(plan, everest, 0, -1), plan);
  assert.equal(L.removeNight({ ...plan, itinerary: [plan.itinerary[0]] }, everest, 0).itinerary.length, 1);
});

test('the push starting point is derived from the night before the summit day', () => {
  const plan = L.newPlan(everest, peakOf(everest));
  const changed = L.setNight(plan, everest, 16, { sleepWaypointId: 'c3' });
  assert.equal(changed.summitPush.fromWaypointId, 'c3');
  ok(changed, everest);
  const evening = L.setPush(plan, everest, { eveningStart: true, startTimeLocal: '22:30', turnaroundTimeLocal: '13:00' });
  assert.deepEqual(evening.summitPush, { fromWaypointId: 'c4', startTimeLocal: '22:30', turnaroundTimeLocal: '13:00', dayIndex: 16 });
  assert.deepEqual(L.summitDayOf(evening, everest), { summitDay: 17, eveningStart: true });
  ok(evening, everest);
  assert.equal(L.setPush(plan, everest, null).summitPush, null);
  const back = L.setPush(L.setPush(plan, everest, null), everest, { summitDay: 17 });
  assert.equal(back.summitPush.dayIndex, 17);
  assert.equal(back.summitPush.fromWaypointId, 'c4');
});

test('taking the summit off the summit day leaves a problem that names the place, not a silent fix', () => {
  const plan = L.setNight(L.newPlan(everest, peakOf(everest)), everest, 17, { highWaypointId: null });
  assert.equal(L.summitDayOf(plan, everest), null);
  const problems = L.describeProblems(plan, everest);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].where, 'Summit push');
  assert.match(problems[0].message, /neither night 18 nor the day after has the summit as its high point/);
  assert.deepEqual(L.summitDays(plan, everest), []);
});

test('editing the itinerary takes the template label off; a note alone does not', () => {
  const plan = L.newPlan(everest, peakOf(everest));
  assert.equal(plan.template.isTemplate, true);
  assert.equal(L.setNight(plan, everest, 2, { note: 'rest' }).template.isTemplate, true);
  const edited = L.setNight(plan, everest, 2, { sleepWaypointId: 'c1' });
  assert.equal(edited.template.isTemplate, false);
  assert.equal(simulatePlan(edited, { route: everest }).isTemplate, false);
  const open = L.openPlaceholders(plan);
  assert.equal(open.length, 5);
  assert.ok(open.every((t) => !/\brecommended\b/i.test(t)));
  const filled = L.setMember(L.setPush({ ...edited, startDate: '2027-04-10' }, everest, { startTimeLocal: '23:00', turnaroundTimeLocal: '13:00' }), 0, { label: 'Lead guide', residenceAltM: 1400 });
  assert.deepEqual(L.openPlaceholders(filled), []);
});

test('problems carry form names for nights, members and bottles', () => {
  let plan = L.newPlan(everest, peakOf(everest));
  plan = L.setOxygen(plan, 0, {}, everest);
  ok(plan, everest);
  assert.deepEqual(plan.team[0].oxygen, { bottles: [{ litres: 1200 }], flowLpmClimb: 0, flowLpmSleep: 0, startAtWaypointId: 'c4' });
  plan = L.addBottle(plan, 0);
  plan = L.setBottle(plan, 0, 1, null);
  plan = L.setMember(plan, 0, { residenceAltM: null, label: 'Lead guide' });
  plan = L.setNight(plan, everest, 2, { highWaypointId: 'bc' });
  plan = { ...plan, startDate: '' };
  const by = Object.fromEntries(L.describeProblems(plan, everest).map((p) => [p.path, p.where]));
  assert.equal(by['team[0].oxygen.bottles[1].litres'], 'Lead guide, oxygen bottle 2');
  assert.equal(by['team[0].residenceAltM'], 'Lead guide, residence altitude');
  assert.equal(by.startDate, 'Start date');
  assert.equal(L.removeBottle(plan, 0, 1).team[0].oxygen.bottles.length, 1);
  assert.equal(L.removeBottle(L.removeBottle(plan, 0, 1), 0, 0).team[0].oxygen.bottles.length, 1);
  assert.equal(L.setOxygen(plan, 0, null, everest).team[0].oxygen, null);
  const high = L.describeProblems(L.setNight(L.newPlan(everest), everest, 5, { highWaypointId: 'bc' }), everest);
  assert.equal(high[0].where, 'Night 6, high point');
});

test('team edits keep ids unique and never drop the last member', () => {
  let plan = L.newPlan(everest, peakOf(everest));
  plan = L.addMember(L.addMember(plan));
  assert.deepEqual(plan.team.map((m) => m.id), ['member-1', 'member-2', 'member-3']);
  plan = L.addMember(L.removeMember(plan, 1));
  assert.equal(new Set(plan.team.map((m) => m.id)).size, 3);
  ok(plan, everest);
  const one = L.removeMember(L.removeMember(plan, 0), 0);
  assert.equal(L.removeMember(one, 0), one);
});

test('optional assumptions are off by default and invalid until the user fills them in', () => {
  const plan = L.newPlan(everest, peakOf(everest));
  assert.equal(plan.options, undefined);
  const on = L.setOption(plan, 'assumedVerticalRateMPerHour', { up: { min: null, max: null }, down: { min: null, max: null } });
  assert.ok(L.describeProblems(on, everest).some((p) => p.where === 'Optional assumption, vertical rate'));
  const filled = L.setOption(plan, 'assumedVerticalRateMPerHour', { up: { min: 80, max: 150 }, down: { min: 250, max: 500 } });
  const out = L.runPlan(filled, { route: everest, peak: peakOf(everest) });
  assert.equal(out.ok, true);
  assert.equal(out.result.summitDay.ascent.complete, true);
  assert.equal(out.result.assumedVerticalRate.applied, true);
  assert.equal(L.setOption(filled, 'assumedVerticalRateMPerHour', null).options, undefined);
});

test('runPlan returns problems instead of throwing, and passes on only a parsed forecast', () => {
  const plan = L.newPlan(everest, peakOf(everest));
  const bad = L.runPlan({ ...plan, team: [] }, { route: everest });
  assert.equal(bad.ok, false);
  assert.equal(bad.problems[0].where, 'Team');
  assert.equal(L.planForRun(plan, { weatherSeries: { nonsense: true }, thresholdKmh: -3 }).weatherSeries, undefined);
  assert.equal(L.planForRun(plan, { weatherSeries: null, thresholdKmh: -3 }).thresholdKmh, undefined);
  const scenario = buildSampleScenario(everest, peakOf(everest));
  const run = L.planForRun(plan, { weatherSeries: scenario.forecast, thresholdKmh: 50 });
  assert.equal(run.weatherSeries, scenario.forecast);
  assert.equal(run.thresholdKmh, 50);
  assert.equal(plan.weatherSeries, undefined);
});

test('rangeText keeps both ends, says "upper bound only" and never prints a missing value as zero', () => {
  assert.equal(L.rangeText({ min: 3, expected: 4.5, max: 6 }, { unit: 'h', digits: 1 }), '3.0\u20136.0 h (expected 4.5)');
  assert.equal(L.rangeText({ min: 6, expected: 6, max: 6 }, { unit: 'h', digits: 1 }), '6.0 h');
  assert.equal(L.rangeText({ min: null, expected: null, max: 2400 }, { unit: 'L' }), 'at most 2,400 L (upper bound only)');
  assert.equal(L.rangeText({ min: 4000, expected: null, max: 5000 }, { unit: 'm' }), '4,000\u20135,000 m');
  assert.equal(L.rangeText({ min: -53, expected: null, max: -46 }, { unit: '\u00b0C' }), '\u221253 to \u221246 \u00b0C');
  assert.equal(L.rangeText(null), L.NO_SOURCED);
  assert.equal(L.rangeText({ min: null, expected: null, max: null }), L.NO_SOURCED);
  assert.equal(L.cellText(null, 1), L.NO_SOURCED);
  assert.equal(L.marginWords(90), '1 h 30 min before');
  assert.equal(L.marginWords(-35), '0 h 35 min after');
  assert.equal(L.marginWords(null), L.NO_SOURCED);
  assert.equal(L.fmtStamp({ utc: 'x', local: '2027-01-18T03:00:00+05:45' }), '03:00 on 18 Jan');
  assert.equal(L.fmtOffset(345), 'UTC+05:45');
  assert.equal(L.dayDate('2027-01-01', 31), '2027-02-01');
  assert.equal(L.dayDate('', 3), null);
});

test('the altitude chart puts every day inside the plot with the 5,500 m and 8,000 m lines', () => {
  const result = simulatePlan(L.newPlan(everest, peakOf(everest)), { route: everest, peak: peakOf(everest) });
  const g = L.altitudeChart(result, { width: 900, height: 340 });
  assert.equal(g.days.length, 19);
  assert.deepEqual(g.lines.map((l) => l.altM), [5500, 8000]);
  assert.ok(g.yMin <= 5000 && g.yMax >= 8849, `${g.yMin}..${g.yMax}`);
  for (const d of g.days) {
    assert.ok(d.cx > g.plot.left && d.cx < g.plot.right);
    assert.ok(d.sleep.yTop <= d.sleep.yTypical && d.sleep.yTypical <= d.sleep.yBottom);
    assert.ok(d.sleep.yTop >= g.plot.top && d.sleep.yBottom <= g.plot.bottom);
    if (d.high) assert.ok(d.high.yTop >= g.plot.top - 0.01 && d.high.yBottom < d.sleep.yTop);
  }
  const summit = g.days.find((d) => d.isSummitDay);
  assert.equal(summit.index, 17);
  assert.equal(summit.high.name, 'Summit');
  assert.ok(g.lines[1].y < g.lines[0].y);
  assert.match(g.summary, /19 days/);
  // A plan that never leaves base camp still shows both lines.
  const flat = simulatePlan({ ...L.newPlan(everest), itinerary: [{ sleepWaypointId: 'bc' }], summitPush: null }, { route: everest });
  const f = L.altitudeChart(flat);
  assert.ok(f.yMax >= 8000 && f.yMin < 5334);
});

test('night rows group members who share a finding and keep the first night apart by member', () => {
  let plan = L.addMember(L.newPlan(everest, peakOf(everest)));
  plan = L.setMember(plan, 1, { label: 'Climber B', priorAcclimatisation: 'recent', residenceAltM: 1400 });
  plan = L.setNight(plan, everest, 1, { sleepWaypointId: 'c3' });
  const result = simulatePlan(plan, { route: everest });
  const rows = L.nightRows(result);
  assert.equal(rows[0].gainText, 'differs by member');
  // From sea level the first night breaks two rules; the member with prior exposure is not checked.
  assert.deepEqual(rows[0].findings.map((f) => f.rule), ['low-to-above-2750-in-one-day', 'gain-over-500-above-3000']);
  assert.ok(rows[0].findings.every((f) => f.who === 'Member 1 (template)'));
  assert.equal(rows[0].unchecked[0].who, 'Climber B');
  const jump = rows[1];
  assert.equal(jump.sleepName, 'Camp 3');
  assert.equal(jump.gainText, '+1,836 m');
  assert.equal(jump.findings.length, 1);
  assert.equal(jump.findings[0].who, 'All members');
  assert.equal(jump.findings[0].rule, 'gain-over-500-above-3000');
  assert.match(jump.findings[0].detail, /up 1836 m to 7200 m/);
  assert.equal(rows[3].findings.length, 0);
  assert.equal(rows[17].isSummitDay, true);
  assert.equal(rows[17].highName, 'Summit');
});

test('member rows carry ranges, and oxygen with an unknown leg is an upper bound only', () => {
  let plan = L.newPlan(everest, peakOf(everest));
  plan = L.setOxygen(plan, 0, { bottles: [{ litres: 1200 }, { litres: 1200 }, { litres: 1200 }], flowLpmClimb: 2, flowLpmSleep: 0.5 }, everest);
  const result = simulatePlan(plan, { route: everest });
  const [m] = L.memberRows(result);
  assert.equal(m.oxygen.litresTotal, 3600);
  assert.equal(m.oxygen.upperBoundOnly, true);
  assert.match(L.rangeText(m.oxygen.remainingEnd, { unit: 'L' }), /^at most [\d,]+ L \(upper bound only\)$/);
  assert.ok(m.hoursAbove8000.min < m.hoursAbove8000.max);
  assert.ok(m.acclimatisedEnd.min < m.acclimatisedEnd.max);
  assert.equal(m.series.timesMs.length, 19);
  assert.equal(m.series.acclimatised.min.length, 19);
  assert.equal(m.series.timesMs[1] - m.series.timesMs[0], 86400000);
  // The band stops where use becomes unknowable: null, not zero.
  assert.equal(m.series.oxygen.min.at(-1), null);
  assert.ok(m.series.oxygen.max.every((v) => typeof v === 'number'));
  assert.match(m.priorText, /starts at the residence altitude, 0 m/);
});

test('the summit model lists every leg; a missing duration stays "no sourced value" and gives no margin', () => {
  const plan = L.setPush(L.newPlan(everest, peakOf(everest)), everest, { turnaroundTimeLocal: '13:00' });
  const sm = L.summitModel(simulatePlan(plan, { route: everest }), everest);
  assert.deepEqual(sm.rows.filter((r) => r.part === 'ascent').map((r) => r.to), ['Balcony', 'South Summit', 'Hillary Step', 'Summit']);
  const gap = sm.rows.find((r) => r.to === 'Hillary Step');
  assert.deepEqual(gap.hours, { min: L.NO_SOURCED, expected: L.NO_SOURCED, max: L.NO_SOURCED, single: false });
  assert.equal(gap.arrival, null);
  assert.equal(sm.rows.find((r) => r.to === 'Balcony').arrival.expected, '04:30 on 18 Jan');
  assert.equal(sm.margin, null);
  assert.match(sm.marginNote, /no sourced ascent duration/);
  assert.equal(sm.turnaround, '13:00 on 18 Jan');
  assert.equal(sm.rows.filter((r) => r.part === 'descent').length, 4);
  assert.equal(L.summitModel(simulatePlan(L.setPush(plan, everest, null), { route: everest }), everest), null);
});

test('with every leg timed the margin against the turnaround is a range with both ends stated', () => {
  let plan = L.setPush(L.newPlan(everest, peakOf(everest)), everest, { eveningStart: true, startTimeLocal: '22:00', turnaroundTimeLocal: '11:00' });
  plan = L.setOption(plan, 'assumedVerticalRateMPerHour', { up: { min: 60, max: 120 }, down: { min: 250, max: 500 } });
  const result = simulatePlan(plan, { route: everest });
  const sm = L.summitModel(result, everest);
  assert.ok(sm.margin.min < sm.margin.max);
  assert.equal(sm.margin.text, `${L.marginWords(sm.margin.min)} to ${L.marginWords(sm.margin.max)}`);
  assert.equal(sm.margin.facts.length, 2);
  assert.match(sm.margin.facts[1], /longest listed durations/);
  assert.match(sm.rows.find((r) => r.to === 'Hillary Step').source, /your vertical rate \(an assumption\)/);
  assert.equal(sm.rows.find((r) => r.part === 'ascent-total').known, true);
  assert.equal(sm.eveningStart, true);
  assert.doesNotMatch(JSON.stringify(sm), /\bsafe\b|recommend/i);
});

test('playback places three planned positions and stops where the durations stop', () => {
  const peak = peakOf(everest);
  const result = simulatePlan(L.newPlan(everest, peak), { route: everest, peak });
  const m = L.playbackModel(result, everest, peak);
  assert.equal(m.playable, true);
  assert.equal(m.complete, false);
  assert.equal(m.endMs - m.startMs, 11 * 3600000); // longest durations as far as the South Summit
  assert.match(m.limit, /South Summit to Hillary Step has no sourced duration/);
  const start = L.positionsAt(m, m.startMs);
  assert.deepEqual(start.map((p) => p.state), ['before-start', 'before-start', 'before-start']);
  assert.ok(start.every((p) => p.atWaypointId === 'c4'));
  const mid = L.positionsAt(m, m.startMs + 4.5 * 3600000);
  assert.deepEqual(mid.map((p) => p.run), ['min', 'expected', 'max']);
  assert.equal(mid[1].atWaypointId, null);
  assert.ok(mid[0].altM > mid[1].altM && mid[1].altM > mid[2].altM, 'shorter durations are higher on the ascent');
  assert.ok(Math.abs(mid[1].altM - 8382) < 1, 'the midpoint run reaches the Balcony at 4.5 h');
  assert.match(mid[2].words, /climbing between Camp 4 and Balcony, 75 % of the leg by time/);
  const end = L.positionsAt(m, m.endMs);
  assert.ok(end.every((p) => p.state === 'beyond-sourced'));
  assert.match(end[0].words, /no planned position: beyond South Summit/);
  assert.deepEqual(L.plannedMarkers(end), []);
  const markers = L.plannedMarkers(mid);
  assert.equal(markers.length, 3);
  assert.ok(markers.every((k) => k.kind === 'planned' && /Planned, not tracked$/.test(k.title) && k.estimated === undefined));
  assert.deepEqual(markers.map((k) => k.label), ['min', 'mid', 'max']);
  assert.equal(L.clampPlayback(m, m.startMs - 5e6), m.startMs);
  assert.equal(L.clampPlayback(m, m.endMs + 5e6), m.endMs);
  assert.equal(L.clampPlayback(m, m.startMs + 14 * 60000), m.startMs + 10 * 60000);
});

test('a complete push plays up and back down to the sleeping point', () => {
  const peak = peakOf(everest);
  const plan = L.setOption(L.newPlan(everest, peak), 'assumedVerticalRateMPerHour', { up: { min: 60, max: 120 }, down: { min: 250, max: 500 } });
  const result = simulatePlan(plan, { route: everest, peak });
  const m = L.playbackModel(result, everest, peak);
  assert.equal(m.complete, true);
  assert.equal(m.limit, null);
  const end = L.positionsAt(m, m.endMs);
  assert.equal(end[2].state, 'arrived');
  assert.match(end[2].words, /back at Camp 4/);
  const late = L.positionsAt(m, m.endMs - 20 * 60000);
  assert.equal(late[2].state, 'descending');
  assert.equal(late[0].state, 'arrived');
});

test('a push whose first leg has no duration cannot be played and says why', () => {
  const k2 = routeOf('k2-abruzzi');
  const result = simulatePlan(L.newPlan(k2, peakOf(k2)), { route: k2, peak: peakOf(k2) });
  const m = L.playbackModel(result, k2, peakOf(k2));
  assert.equal(m.playable, false);
  assert.match(m.reason, /has no sourced duration/);
  assert.equal(L.playbackModel(simulatePlan(L.setPush(L.newPlan(k2), k2, null), { route: k2 }), k2, peakOf(k2)), null);
});

test('compareRows shows both ranges and an overlap fact, and names no winner', () => {
  const peak = peakOf(choOyu);
  const route = choOyuSingleFigure; // fixture: one listed figure on the summit leg
  const a = L.setPush(L.newPlan(route, peak), route, { turnaroundTimeLocal: '10:00' });
  const b = L.setPush(L.removeNight(a, route, 3), route, { turnaroundTimeLocal: '05:00' });
  const ra = simulatePlan(a, { route, peak });
  const rb = simulatePlan(b, { route, peak });
  const c = L.compareRows(ra, rb);
  const row = (metric) => c.rows.find((r) => r.metric === metric);
  assert.equal(row('nights').a, '13');
  assert.equal(row('nights').b, '12');
  // A count is not a range, and the fixture's summit leg is one listed figure: neither gets an overlap claim.
  assert.equal(row('nights').overlap, 'not ranges: different counts');
  assert.equal(row('turnaroundMarginMinutes').a, `4 h 00 min before (${L.SINGLE_FIGURE})`);
  assert.equal(row('turnaroundMarginMinutes').b, `1 h 00 min after (${L.SINGLE_FIGURE})`);
  assert.equal(row('turnaroundMarginMinutes').overlap, 'not comparable as ranges: single listed figure, spread not known');
  assert.equal(row('summitAscentHours').a, `6.0 h (${L.SINGLE_FIGURE})`);
  assert.ok(c.rows.every((r) => !/(\d[^|]*) to \1(?! )/.test(`${r.a}|${r.b}`)), 'no "X to X"');
  // The descent has no sourced duration, so hours above 8,000 m hold a placeholder and the row says so.
  assert.match(row('hoursAbove8000M').noteA, /placeholder share of waking hours/);
  assert.equal(row('summitDescentHours').a, L.NO_SOURCED);
  assert.equal(row('summitDescentHours').overlap, 'not comparable: a figure is missing');
  assert.equal(row('hoursAbove5500M').member, 'Member 1 (template)');
  assert.match(c.note, /ranks nothing/);
  assert.doesNotMatch(JSON.stringify(c), /better plan"|winner|\bbest\b|preferred/i);
  assert.ok(c.rows.every((r) => !/undefined|NaN|null/.test(`${r.a}${r.b}`)));
});

test('a single listed figure is shown once and marked, never as "X to X"', () => {
  const peak = peakOf(choOyu);
  const route = choOyuSingleFigure; // fixture: one listed figure on the summit leg
  const plan = L.setPush(L.newPlan(route, peak), route, { turnaroundTimeLocal: '05:00' });
  const result = simulatePlan(plan, { route, peak });
  const sm = L.summitModel(result, route);
  const up = sm.rows.find((r) => r.part === 'ascent');
  assert.equal(up.hours.single, true);
  assert.equal(up.arrival.single, true);
  assert.match(up.source, /one listed figure, spread not known/);
  assert.equal(sm.margin.single, true);
  assert.equal(sm.margin.text, '1 h 00 min after');
  assert.equal(sm.margin.facts.length, 1);
  assert.match(sm.margin.facts[0], /one figure and not a range.*spread is not known/);
  assert.match(sm.daylight.summitArrival, /^\d+ h \d\d min (before|after) sunset \(single listed figure; spread not known\)$/);
  assert.equal(sm.singleFigureLegs.length, 1);
  // Playback: one timeline, not three markers on one spot.
  const pb = L.playbackModel(result, route, peak);
  assert.equal(pb.singleFigure, true);
  assert.equal(pb.runs.length, 1);
  assert.match(pb.runs[0].words, /single listed figures, spread not known/);
  assert.equal(L.plannedMarkers(L.positionsAt(pb, pb.startMs + 3600000)).length, 1);
  // Everest's first legs are listed ranges: three timelines as before.
  const ev = simulatePlan(L.newPlan(everest, peakOf(everest)), { route: everest });
  assert.equal(L.playbackModel(ev, everest, peakOf(everest)).runs.length, 3);
});

test('a route without a stated offset starts on the top-bar convention, said to be one; without any offset daylight is withheld', () => {
  const peak = peakOf(choOyu);
  const route = choOyuNoOffset; // fixture: a real route file with its offset fields removed
  assert.equal('utcOffsetMinutes' in route || 'utcOffsetBasis' in route, false);
  const plan = L.newPlan(route, peak);
  assert.equal(plan.utcOffsetMinutes, 480);
  const info = L.offsetInfo(plan, route, peak);
  assert.equal(info.source, 'plan');
  assert.equal(info.routeStated, null);
  assert.deepEqual(info.convention, { minutes: 480, label: 'CST', name: 'China Standard Time (UTC+8)' });
  assert.match(info.text, /UTC\+08:00, as entered in the plan\. The route data states no offset; UTC\+08:00 is this app\u2019s clock convention.*not a sourced figure/);
  const sm = L.summitModel(simulatePlan({ ...plan, startDate: '2027-05-01' }, { route, peak }), route);
  assert.match(sm.daylight.sunrise, /^0[5-7]:\d\d$/); // 28 N, 86.7 E at UTC+8 in May
  assert.equal(sm.daylight.none, null);
  // The same plan with the offset removed: no sunrise, and the reason in place of a figure.
  const bare = L.setOffset({ ...plan, startDate: '2027-05-01' }, null);
  assert.equal('utcOffsetMinutes' in bare, false);
  assert.equal(L.offsetInfo(bare, route, peak).source, 'none');
  assert.match(L.offsetInfo(bare, route, peak).text, /not local time.*withheld/);
  const sm0 = L.summitModel(simulatePlan(bare, { route, peak }), route);
  assert.equal(sm0.daylight.withheld, true);
  assert.match(sm0.daylight.none, /^withheld: .*UTC offset/);
  assert.match(sm0.daylight.noComparison, /^withheld/);
  assert.equal(sm0.daylight.summitArrival, null);
  // Everest states its own offset: nothing is added to the plan.
  assert.equal('utcOffsetMinutes' in L.newPlan(everest, peakOf(everest)) && L.offsetInfo(L.newPlan(everest, peakOf(everest)), everest).source, 'plan');
  assert.equal(L.offsetInfo(L.setOffset(L.newPlan(everest, peakOf(everest)), null), everest).source, 'route');
  for (const [text, min] of [['+05:45', 345], ['5:45', 345], ['-3', -180], ['\u221203:30', -210], ['UTC+8', 480], ['0', 0]]) assert.equal(L.parseOffset(text), min, text);
  for (const bad of ['', 'abc', '+15:00', '5:75', '-13']) assert.equal(L.parseOffset(bad), null, bad);
});

test('compareRows names why a side has no figure instead of "no sourced value"', () => {
  const peak = peakOf(everest);
  const a = L.setOxygen(L.newPlan(everest, peak), 0, { flowLpmClimb: 2 }, everest);
  let b = L.setPush(L.newPlan(everest, peak), everest, null);
  b = { ...b, team: [{ ...b.team[0], id: 'zz', label: 'Other person' }] };
  const c = L.compareRows(simulatePlan(a, { route: everest, peak }), simulatePlan(b, { route: everest, peak }));
  const row = (metric, member) => c.rows.find((r) => r.metric === metric && (member === undefined || r.member === member));
  assert.equal(row('summitAscentHours').b, 'none: no summit push entered');
  assert.equal(row('summitAscentHours').a, L.NO_SOURCED); // a gap in the route data
  assert.equal(row('hoursAbove8000M', 'Member 1 (template)').b, 'none: this member is not in this variant');
  assert.equal(row('oxygenLitresRemainingAtEnd', 'Other person').b, 'none: no oxygen entered for this member');
  assert.equal(row('oxygenLitresRemainingAtEnd', 'Other person').a, 'none: this member is not in this variant');
  assert.equal(row('windKmhOverPush').a, 'none: no forecast loaded');
});

test('every shipped route states its offset: the Plan view reads it "from the route data" and offers no convention', () => {
  const files = fs.readdirSync(new URL('../data/routes/', import.meta.url)).filter((f) => f.endsWith('.json'));
  assert.equal(files.length, 15);
  for (const file of files) {
    const route = routeOf(file.replace(/\.json$/, ''));
    const peak = peakOf(route);
    assert.ok(Number.isInteger(route.utcOffsetMinutes), route.id);
    // The template starts with the route's own figure in the plan's offset field, and says it is the same.
    const plan = L.newPlan(route, peak);
    assert.equal(plan.utcOffsetMinutes, route.utcOffsetMinutes, route.id);
    const filled = L.offsetInfo(plan, route, peak);
    assert.equal(filled.source, 'plan', route.id);
    assert.match(filled.text, /^Local times are UTC[+\u2212]\d\d:\d\d, as entered in the plan \(the same as the route data\)\.$/, route.id);
    // With the plan's field empty the route's stated offset is used and named as the source.
    const info = L.offsetInfo(L.setOffset(plan, null), route, peak);
    assert.equal(info.source, 'route', route.id);
    assert.equal(info.minutes, route.utcOffsetMinutes, route.id);
    assert.equal(info.routeStated, route.utcOffsetMinutes, route.id);
    assert.equal(info.convention, null, `${route.id}: the convention is only offered when the route states nothing`);
    assert.match(info.text, /^Local times are UTC[+\u2212]\d\d:\d\d, from the route data\.$/, route.id);
    assert.doesNotMatch(`${filled.text} ${info.text}`, /convention|not a sourced figure|states no offset/, route.id);
  }
  // The two routes that had no offset before: Tibet side on China time, Nepal side on Nepal time.
  const fromRoute = (route) => L.offsetInfo(L.setOffset(L.newPlan(route, peakOf(route)), null), route, peakOf(route)).text;
  assert.equal(fromRoute(choOyu), 'Local times are UTC+08:00, from the route data.');
  assert.equal(fromRoute(manaslu), 'Local times are UTC+05:45, from the route data.');
  // On the route's offset alone, daylight is given, not withheld.
  for (const route of [choOyu, manaslu]) {
    const peak = peakOf(route);
    const result = simulatePlan({ ...L.setOffset(L.newPlan(route, peak), null), startDate: '2027-05-01' }, { route, peak });
    assert.equal(result.utcOffsetSource, 'route', route.id);
    const sm = L.summitModel(result, route);
    assert.match(sm.daylight.sunrise, /^0[4-7]:\d\d$/, route.id);
    assert.notEqual(sm.daylight.withheld, true, route.id);
  }
  // A plan that enters a different offset says so and names the route's figure beside it.
  const own = L.setOffset(L.newPlan(choOyu, peakOf(choOyu)), 345);
  assert.equal(L.offsetInfo(own, choOyu, peakOf(choOyu)).text, 'Local times are UTC+05:45, as entered in the plan; the route data states UTC+08:00.');
});

test('the member rows carry the placeholder note beside the hours above 8,000 m', () => {
  const peak = peakOf(choOyu);
  const r = simulatePlan(L.newPlan(choOyu, peak), { route: choOyu, peak });
  assert.match(L.memberRows(r)[0].exposureNote, /placeholder share of waking hours for \d+ legs? with no sourced duration/);
  assert.ok(r.flags.some((f) => f.id === 'SCHEMATIC_MOVE_HOURS'));
});

test('an empty stored itinerary can be given a first night', () => {
  const plan = L.normalisePlan({ route: 'everest-south-col', itinerary: [], team: [] }, everest);
  const next = L.addNight(plan, everest, -1);
  assert.deepEqual(next.itinerary, [{ sleepWaypointId: everest.waypoints[0].id, note: '' }]);
});

test('variants: three at most, copies are independent and get their own name', () => {
  const plan = L.newPlan(everest, peakOf(everest));
  const variants = [{ name: 'Plan A', plan }];
  const copy = L.duplicateVariant(variants, 0);
  assert.equal(copy.name, 'Plan A copy');
  assert.notEqual(copy.plan, plan);
  assert.deepEqual(copy.plan, plan);
  copy.plan.itinerary[0].note = 'changed';
  assert.notEqual(plan.itinerary[0].note, 'changed');
  variants.push(copy);
  assert.equal(L.duplicateVariant(variants, 0).name, 'Plan A copy 2');
  variants.push(L.duplicateVariant(variants, 0));
  assert.equal(L.duplicateVariant(variants, 0), null);
  assert.equal(L.MAX_VARIANTS, 3);
});

test('storage keeps each route apart, never stores the forecast and survives junk', () => {
  const storage = memoryStorage();
  const a = { name: 'Plan A', plan: { ...L.newPlan(everest, peakOf(everest)), weatherSeries: { times: [], models: {} }, thresholdKmh: 40 } };
  assert.equal(L.writeStored(storage, everest, [a, L.duplicateVariant([a], 0)], 1), null);
  assert.equal(L.writeStored(storage, choOyu, [{ name: 'Cho', plan: L.newPlan(choOyu) }], 0), null);
  const raw = storage.map.get(L.STORAGE_KEY);
  assert.doesNotMatch(raw, /weatherSeries|thresholdKmh/);
  const back = L.readStored(storage, everest);
  assert.deepEqual(back.variants.map((v) => v.name), ['Plan A', 'Plan A copy']);
  assert.equal(back.active, 1);
  ok(back.variants[0].plan, everest);
  assert.deepEqual(back.variants[0].plan.itinerary, a.plan.itinerary);
  assert.equal(L.readStored(storage, choOyu).variants[0].name, 'Cho');
  assert.deepEqual(L.readStored(storage, routeOf('k2-abruzzi')).variants, []);

  storage.setItem(L.STORAGE_KEY, '{not json');
  assert.match(L.readStored(storage, everest).error, /could not be read/);
  storage.setItem(L.STORAGE_KEY, JSON.stringify({ routes: { [everest.id]: { active: 9, variants: [{ name: 'x', plan: 5 }, { name: 'ok', plan: a.plan }, null] } } }));
  const partial = L.readStored(storage, everest);
  assert.deepEqual(partial.variants.map((v) => v.name), ['ok']);
  assert.equal(partial.dropped, 2);
  assert.equal(partial.active, 0);
  assert.deepEqual(L.readStored(null, everest).variants, []);
  const failing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  assert.match(L.readStored(failing, everest).error, /denied/);
  assert.match(L.writeStored(failing, everest, [a], 0), /could not be kept in this browser \(full\)/);
  assert.match(L.STORAGE_NOTE, /this device only/);
});

test('a plan file round-trips, and files that are not for this route are refused with a reason', () => {
  let plan = L.setPush(L.newPlan(everest, peakOf(everest)), everest, { eveningStart: true, startTimeLocal: '23:00', turnaroundTimeLocal: '12:30' });
  plan = L.setOxygen(L.setNight(plan, everest, 4, { note: 'carry to Camp 2' }), 0, { flowLpmClimb: 2 }, everest);
  const body = L.exportPlanFile({ name: 'Spring attempt', plan }, { savedAt: '2027-03-01T10:00:00.000Z', thresholdKmh: 45 });
  const file = JSON.parse(body);
  assert.equal(file.kind, 'summit8000-plan');
  assert.equal(file.plan.route, 'everest-south-col');
  assert.doesNotMatch(body, /"result"|weatherSeries/);
  const back = L.parsePlanFile(body, everest);
  assert.equal(back.ok, true);
  assert.equal(back.variant.name, 'Spring attempt');
  assert.equal(back.thresholdKmh, 45);
  assert.deepEqual(back.variant.plan, L.normalisePlan(plan, everest));
  assert.deepEqual(simulatePlan(back.variant.plan, { route: everest }).summary, simulatePlan(plan, { route: everest }).summary);

  const other = L.parsePlanFile(body, choOyu);
  assert.equal(other.ok, false);
  assert.equal(other.routeId, 'everest-south-col');
  assert.match(other.error, /Nothing was loaded/);
  for (const bad of ['', '[]', '{"kind":"other"}', JSON.stringify({ kind: 'summit8000-plan', version: 2, plan: {} }), JSON.stringify({ kind: 'summit8000-plan', version: 1, plan: { route: everest.id } })]) {
    const out = L.parsePlanFile(bad, everest);
    assert.equal(out.ok, false, bad);
    assert.match(out.error, /othing was loaded/);
  }
  assert.equal(L.planFileName(everest, 'Spring attempt / B!'), 'summit8000-plan-everest-south-col-spring-attempt-b.json');
  assert.equal(L.planFileName(everest, ''), 'summit8000-plan-everest-south-col-plan.json');
});

test('normalisePlan makes junk drawable without correcting it', () => {
  const p = L.normalisePlan({ route: 'everest-south-col', itinerary: [null, { sleepWaypointId: 7 }, { sleepWaypointId: 'nowhere', highWaypointId: '' }], team: [null, { id: 'a', oxygen: { bottles: 'x' } }], summitPush: { dayIndex: 'x' } }, everest);
  assert.deepEqual(p.itinerary, [{ sleepWaypointId: '', note: '' }, { sleepWaypointId: '', note: '' }, { sleepWaypointId: 'nowhere', note: '' }]);
  assert.equal(p.team[0].id, 'member-1');
  assert.deepEqual(p.team[1].oxygen, { bottles: [], flowLpmClimb: null, flowLpmSleep: null, startAtWaypointId: '' });
  assert.equal(p.summitPush.dayIndex, 0);
  assert.ok(L.describeProblems(p, everest).length >= 4);
  assert.throws(() => L.normalisePlan({ team: [] }, everest), /no itinerary list/);
  assert.throws(() => L.normalisePlan(null, everest), /not a plan/);
});

test('forecast alignment reports the span and offers a start date that puts the summit day inside it', () => {
  const peak = peakOf(everest);
  const plan = L.newPlan(everest, peak);
  const series = buildSampleScenario(everest, peak).forecast;
  const a = L.forecastAlignment(plan, everest, series);
  assert.equal(a.sample, true);
  assert.equal(a.summitDate, '2027-01-18');
  assert.equal(a.summitDayCovered, false);
  assert.equal(a.firstFullLocalDate, '2027-05-19');
  assert.equal(L.dayDate(a.alignedStartDate, 17), '2027-05-19');
  const moved = { ...plan, startDate: a.alignedStartDate };
  assert.equal(L.forecastAlignment(moved, everest, series).summitDayCovered, true);
  const out = L.runPlan(moved, { route: everest, peak, weatherSeries: series, thresholdKmh: 50 });
  assert.equal(out.ok, true);
  assert.notEqual(out.result.summitDay.weather.coverage, 'none');
  assert.ok(out.result.summitDay.weather.windKmh.min < out.result.summitDay.weather.windKmh.max);
  assert.equal(L.forecastAlignment(plan, everest, null), null);
  assert.equal(L.forecastAlignment(L.setPush(plan, everest, null), everest, series).alignedStartDate, null);
});

test('qualifier lookups resolve against the run and skip what it did not raise', () => {
  const result = simulatePlan(L.newPlan(everest, peakOf(everest)), { route: everest });
  const flags = L.flagTexts(result, ['EXPECTED_MIDPOINT', 'PACE_SCALING', 'EXPECTED_MIDPOINT', 'NO_TIME_AT_SUMMIT']);
  assert.deepEqual(flags.map((f) => f.id), ['EXPECTED_MIDPOINT', 'NO_TIME_AT_SUMMIT']);
  const tiers = L.tierRows(result, ['step', 'paceScaling', 'checkAscentProfile']);
  assert.deepEqual(tiers.map((t) => [t.item, t.tier]), [['step', 3], ['checkAscentProfile', 1]]);
  assert.match(tiers[0].words, /^Tier 3: a design assumption/);
});

test('no text built here for the screen carries a verdict word without its denial', () => {
  const texts = [L.STORAGE_NOTE, L.PLANNED_NOTE, ...Object.values(L.PRIOR_LABELS), ...Object.values(L.TIER_WORDS), ...L.openPlaceholders(L.newPlan(everest))];
  for (const t of texts) assert.doesNotMatch(t, /\bsafe\b|\bunsafe\b|recommend|go\s*\/\s*no[- ]go|good to go/i, t);
});
