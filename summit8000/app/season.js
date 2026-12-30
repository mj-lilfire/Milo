// The season dates of each route, read out of the words of the route data (season.main,
// season.summitWindow, season.notes in data/routes). The route files give them as sentences, so
// each entry here quotes the words it was read from; where a route file no longer holds those
// words the entry is not used and the route counts as having no season dates.
// Pure: no DOM, no clock. Dates of a season are facts about when people climbed or are said to
// climb. Nothing here says when anyone should.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86400000;
export const PARTS_NOTE = 'Early, mid and late in a month are read as days 1\u201310, 11\u201320 and 21 to the end: a tool convention.';
const HDB = 'Himalayan Database counts given in the route data';
const DATA = 'the route data, whose sources are on the References page';

// windows: the first is the main season. words: the sentence it was read from. parts: "early", "mid"
// or "late" was turned into days. caveat: what the route data says against it.
const LISTED = {
  'annapurna-north-face': { from: 'explorersweb.com, on the start of the 8000 m season', url: 'https://explorersweb.com/the-8000m-season-is-only-10-days-away-first-up-annapurna/', windows: [{ name: 'spring', start: '04-06', end: '04-28', words: 'commercial team summits fell between 6 and 28 April' }] },
  'broad-peak-west-face': { from: DATA, windows: [{ name: 'summer', start: '07-11', end: '08-10', words: 'mid July to early August', parts: true }] },
  'cho-oyu-nw-ridge': { from: HDB, windows: [{ name: 'autumn', start: '09-23', end: '10-14', words: 'dated 23 September to 14 October' }] },
  'dhaulagiri-ne-ridge': { from: HDB, windows: [
    { name: 'spring', start: '04-09', end: '05-29', words: 'between 9 April and 29 May' },
    { name: 'autumn', start: '09-26', end: '10-15', words: '26 September to 15 October' }] },
  'everest-north-col': { from: DATA, caveat: 'The route data has no summit dates of the north side\u2019s own; these are the south side\u2019s, which it quotes.', windows: [{ name: 'spring', start: '05-11', end: '05-31', words: 'the south-side window is mid to late May', parts: true }] },
  'everest-south-col': { from: 'alanarnette.com, Everest 2026 season summary', url: 'https://www.alanarnette.com/2026/06/02/everest-2026-season-summary-records-crowds-trash-winds/', windows: [{ name: 'spring', start: '05-11', end: '05-31', words: 'mid to late May', parts: true }] },
  'gasherbrum-i-japanese-couloir': { from: DATA, windows: [{ name: 'summer', start: '07-01', end: '08-20', words: 'early July to mid August', parts: true }] },
  'gasherbrum-ii-sw-ridge': { from: DATA, windows: [{ name: 'summer', start: '07-21', end: '08-20', words: 'late July to mid August', parts: true }] },
  'k2-abruzzi': { from: DATA, caveat: 'The exact dates come from operator pages and were not checked at source.', windows: [{ name: 'summer', start: '07-20', end: '08-15', words: 'about 20 July to 10-15 August' }] },
  'kangchenjunga-sw-face': { from: HDB, windows: [{ name: 'spring', start: '05-01', end: '05-31', words: 'early to late May', parts: true }] },
  'lhotse-west-face': { from: DATA, windows: [{ name: 'spring', start: '05-11', end: '05-31', words: 'mid to late May', parts: true }] },
  'makalu-nw-ridge': { from: HDB, windows: [{ name: 'spring', start: '05-01', end: '05-31', words: '500 of 550 spring ascents fall in May' }] },
  'manaslu-ne-face': { from: DATA, caveat: 'The route data gives the months of the climbing season and no summit dates.', windows: [{ name: 'autumn', start: '09-01', end: '10-31', words: 'All commercial expeditions climb in September and October' }] },
  'nanga-parbat-kinshofer': { from: DATA, windows: [{ name: 'summer', start: '06-21', end: '07-10', words: 'late June to early July', parts: true }] },
  'shishapangma-north': { from: DATA, caveat: 'The route data gives the months of the season; it found no stated summit dates.', windows: [
    { name: 'spring', start: '04-01', end: '05-31', words: 'spring (April-May)' },
    { name: 'autumn', start: '09-01', end: '10-31', words: 'autumn (September-October)' }] },
};

const dayMonth = (md) => `${Number(md.slice(3))} ${MONTHS[Number(md.slice(0, 2)) - 1]}`;
const spanText = (w) => `${dayMonth(w.start)} to ${dayMonth(w.end)}`;

/** The listed season of a route: { windows, text, from, caveat }, or null where its data gives no dates. */
export function seasonOf(route) {
  const entry = LISTED[route?.id];
  if (!entry) return null;
  const said = [route.season?.main, route.season?.summitWindow, route.season?.notes].filter((t) => typeof t === 'string').join('\n');
  const windows = entry.windows.filter((w) => said.includes(w.words));
  if (windows.length !== entry.windows.length) return null;
  return { windows, from: entry.from, url: entry.url ?? null, caveat: entry.caveat ?? null, text: windows.map(spanText).join(', or ') };
}

/** The middle day of the main season in a year, as YYYY-MM-DD. */
function middleOf(w, year) {
  const a = Date.parse(`${year}-${w.start}T00:00:00Z`), b = Date.parse(`${year}-${w.end}T00:00:00Z`);
  return new Date(a + Math.floor((b - a) / DAY_MS / 2) * DAY_MS).toISOString().slice(0, 10);
}

/** The start date that puts day index summitDay on the middle of the main season of a year; null without a season. */
export function placeholderStart(route, summitDay, year) {
  const s = seasonOf(route);
  if (!s || !Number.isInteger(year) || year < 1990 || year > 2190) return null;
  return new Date(Date.parse(`${middleOf(s.windows[0], year)}T00:00:00Z`) - summitDay * DAY_MS).toISOString().slice(0, 10);
}

/** What the placeholder date was set to and from what, in words. */
export function placeholderText(route) {
  const s = seasonOf(route);
  if (!s) return 'The route data lists no season dates, so the start date is not set to one.';
  const w = s.windows[0];
  return `It was set so that the template\u2019s summit day falls in the middle of the listed ${w.name} season, ${spanText(w)}. Read from \u201c${w.words}\u201d. Source: ${s.from}.${w.parts ? ` ${PARTS_NOTE}` : ''}${s.caveat ? ` ${s.caveat}` : ''}`;
}

/** Whether a date (YYYY-MM-DD) is in a listed season of the route; null where there is none or no date. */
export function inSeason(route, date) {
  const s = seasonOf(route);
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return null;
  const md = date.slice(5);
  return s.windows.some((w) => md >= w.start && md <= w.end);
}

/** "Outside the listed season, 11 May to 31 May": a fact about two dates, or null when it does not apply. */
export function outsideText(route, date) {
  return inSeason(route, date) === false ? `Outside the listed season, ${seasonOf(route).text}` : null;
}
