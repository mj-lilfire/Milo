// How far the hazard check of a route can be trusted, section by section. Pure: it reads
// core/routes.js routePlacement and says it in words. Every output that uses hazard results
// (core/hazard.js) shows these words: ground without a mark must not read as ground without hazard.

import { gapMappedStretches, routeLines, sampledLineText, OFF_LINE_KM } from './routes.js';

export const NOT_NO_HAZARD = 'This does not mean there is no hazard.';
export const SECTION_TEXT_MAX = 120; // what the Unreal viewer reads of one entry (S8KEmbedHazards.h)
// Group, its word in the count line (the Unreal viewer's: S8KEmbedHazards.h UncheckedNote), and in full.
const GROUPS = Object.freeze([
  ['notChecked', 'Not checked', 'Not checked'],
  ['estimated', 'Estimated line', 'Estimated line'],
  ['straight', 'Straight line between camps', 'Straight line between camps, not the climbed route'],
]);

const short = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');
const inText = (name) => short(name).replace(/^The /, 'the ');
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
const noHeight = (w) => w.noHeight === true;
const unsourced = (w) => w.mark === 'unverified';

// Why positions cannot be relied on, true for each waypoint: it has no height to check it by, or it has
// no source, or its source does not fit the ground, or it lies outside the terrain model.
function why(waypoints) {
  const say = (test, of, one, many) => {
    const n = waypoints.filter(test).map((w) => inText(w.name));
    return n.length ? [`the position${n.length > 1 ? 's' : ''} ${of} ${list(n)} ${n.length > 1 ? many : one}`] : [];
  };
  const bare = waypoints.filter(noHeight).map((w) => inText(w.name));
  return [
    ...(bare.length ? [`no height is given for ${list(bare)}`] : []),
    ...say(unsourced, 'of', 'has no source', 'have no source'),
    ...say((w) => !unsourced(w) && !noHeight(w) && !w.placed, 'given for', 'does not match the ground', 'do not match the ground'),
    ...say((w) => !unsourced(w) && w.placed && w.outsideTerrain, 'of', 'is outside the terrain model', 'are outside the terrain model'),
  ];
}

/**
 * The count line, in the Unreal viewer's words: "Not checked: 3 of 6 sections. Estimated line: 2. This does not
 * mean there is no hazard." The total goes with the first count. '' when every count is 0.
 */
export function countLine(counts, total) {
  const out = [];
  for (const [group, word] of GROUPS) if (counts[group]) out.push(`${word}: ${counts[group]}${out.length ? '' : total ? ` of ${total} sections` : counts[group] === 1 ? ' section' : ' sections'}.`);
  return out.length ? [...out, NOT_NO_HAZARD].join(' ') : '';
}

/**
 * Coverage of a route: one entry per section (the legs between neighbouring waypoints, which are the
 * sections of the route file), in one of four groups, worst first:
 *   notChecked  an end is not placed on the terrain
 *   estimated   an end is drawn although its position has no source (a straight leg, or a mapped one)
 *   straight    a straight line between camps whose positions have a source
 *   mapped      along a mapped line: nothing to say
 * Returns { total, sections, counts, count, lines, text, all, reason }. count is the count line; lines holds,
 * worst first, { group, text } with the names and the reasons; text is all of it. all: nothing could be
 * checked; reason then says why, for the "could not be shown" sentence.
 */
export function hazardCoverage(placement, { peakName = 'this peak' } = {}) {
  const wps = placement.waypoints, legs = placement.legs;
  const parts = gapMappedStretches(placement);
  const sections = legs.map((leg, index) => {
    const ends = [wps[index], wps[index + 1]];
    const cut = !placement.checked || leg.kind === 'gap' || ends.some((w) => w.outsideTerrain);
    const group = cut ? 'notChecked' : ends.some(unsourced) ? 'estimated' : leg.kind === 'chord' ? 'straight' : 'mapped';
    return {
      index, fromId: leg.fromId, toId: leg.toId, label: `${short(ends[0].name)} to ${short(ends[1].name)}`, group,
      blame: ends.filter((w) => (group === 'notChecked' ? !w.placed || w.outsideTerrain : group === 'estimated' && unsourced(w))),
      mapped: leg.kind === 'mapped', // Only where the stretch is this one section: in a longer one nobody can say where the line passes a camp.
      part: group === 'notChecked' ? parts.find((q) => q.fromIndex === index && q.toIndex === index) ?? null : null,
    };
  });
  const counts = Object.fromEntries(['notChecked', 'estimated', 'straight', 'mapped'].map((g) => [g, sections.filter((q) => q.group === g).length]));
  const total = sections.length, count = countLine(counts, total);
  const all = counts.notChecked === total && !parts.length;
  const noTerrain = `there is no terrain model for ${peakName}`;

  const lines = [];
  for (const [group, , title] of GROUPS) {
    const mine = sections.filter((q) => q.group === group);
    if (!mine.length) continue;
    // Neighbouring sections are named as one stretch; the count line has the number of sections.
    const runs = [];
    for (const q of mine) {
      const last = runs[runs.length - 1];
      if (last && last.to === q.index - 1) last.to = q.index; else runs.push({ from: q.index, to: q.index });
    }
    const names = runs.map((r) => `${short(wps[r.from].name)} to ${short(wps[r.to + 1].name)}`);
    const blame = [...new Set(mine.flatMap((q) => q.blame))];
    const reasons = !placement.checked ? [noTerrain] : why(blame);
    const more = group === 'notChecked' ? parts.map((q) => `Only the mapped line ${q.where} is checked there (${q.lengthKm.toFixed(1)} km).`)
      : group === 'estimated' ? mine.filter((q) => q.mapped).map((q) => {
        // A line that ends well short of that position is followed for part of the way only.
        const km = Math.max(0, ...q.blame.map((w) => (legs[q.index].straightJoins ?? []).find((j) => j.id === w.id)?.km ?? 0));
        return km > OFF_LINE_KM ? `${q.label} follows the mapped line for part of the way, then a straight line of ${km.toFixed(1)} km to a position that has no source.`
          : `${q.label} follows the mapped line up to a position that has no source.`;
      }) : [];
    lines.push({ group, text: [`${title}: ${names.join(', ')}.`, ...reasons.map((t) => `${cap(t)}.`), ...more].join(' ') });
  }
  const reasons = placement.checked ? why([...new Set(sections.flatMap((q) => q.blame))]) : [noTerrain];
  return {
    total, sections, counts, count, lines, text: [count, ...lines.map((l) => l.text)].filter(Boolean).join(' '),
    all, reason: all ? `no section of this route could be checked: ${reasons.join('; ')}` : null,
  };
}

function sectionText(q) {
  const note = q.part ? 'only its mapped line is checked' : why(q.blame).map((t) => t.replace(/^the /, '')).join('; ');
  const tries = note ? [`${q.label} (${note})`, `${q.label} (${q.blame.some(noHeight) ? 'a camp has no height given' : q.blame.some(unsourced) ? 'a position has no source' : 'a position does not match the ground'})`] : [];
  return tries.find((t) => t.length <= SECTION_TEXT_MAX) ?? q.label.slice(0, SECTION_TEXT_MAX);
}

/**
 * The same for the `hazardCells` message: how many sections the route has, and one short text per
 * section in each group. All four fields are always there: a viewer takes a missing list for "not known".
 */
export function coverageFields(coverage) {
  const of = (group) => coverage.sections.filter((q) => q.group === group).map(sectionText);
  return { sections: coverage.total, notChecked: of('notChecked'), estimated: of('estimated'), straight: of('straight') };
}

/** The fields while there is no answer (being computed, failed, layer off): no section has been checked. */
export function nothingCheckedFields(route) {
  const w = route?.waypoints ?? [];
  const names = w.slice(1).map((b, i) => `${short(w[i].name)} to ${short(b.name)}`.slice(0, SECTION_TEXT_MAX));
  return { sections: names.length, notChecked: names, estimated: [], straight: [] };
}

/** Count line and names from the fields of a message, for a page that has no terrain of its own. */
export function coverageTextOfFields(f) {
  if (!Array.isArray(f?.notChecked) || !Array.isArray(f.estimated) || !Array.isArray(f.straight)) return 'Some sections may not have been checked.';
  const counts = Object.fromEntries(GROUPS.map(([g]) => [g, f[g].length]));
  return [countLine(counts, f.sections), ...GROUPS.filter(([g]) => f[g].length).map(([g, , title]) => `${title}: ${f[g].join('; ')}.`)].filter(Boolean).join(' ');
}

/**
 * The lines hazard areas are worked out along: the stretches between placed waypoints, and the mapped
 * line itself where a stretch cannot be measured but part of it is mapped.
 */
export const hazardLines = (placement) => [...routeLines(placement), ...gapMappedStretches(placement).flatMap((q) => q.lines)];

/** core/routes.js sampledLineText for hazardLines; null when there is nothing. */
export function hazardLineText(placement) {
  return [sampledLineText(placement), ...gapMappedStretches(placement).map((q) => `the mapped route line ${q.where}`)].filter(Boolean).join(', and ') || null;
}
