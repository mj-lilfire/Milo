// Live, after an independent review: an emergency flag anywhere in a tracker file stays at the top until it
// is dismissed; "reached", a stop, a missing height, feet, the turnaround's day, two people of one name and
// fixes later than the clock are said as they are; a clean track raises nothing. Desk, phone, docked panels.
import { readFileSync } from 'node:fs';
import { check, open, boot, settle, shot, run } from './lib.js';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8747/';
const r = JSON.parse(readFileSync(new URL('../../data/routes/everest-south-col.json', import.meta.url), 'utf8'));
const M = 60000, H = 60 * M, start = Date.parse('2027-05-20T00:00:00Z'), now = start + 4 * H, iso = (ms) => new Date(ms).toISOString();
const c4 = r.waypoints.findIndex((w) => w.id === 'c4'), top = r.waypoints.length - 1, KEY = 'summit8000.expedition.v1';
const at = (pos) => { const i = Math.min(Math.floor(pos), top - 1), f = pos - i, a = r.waypoints[i], b = r.waypoints[i + 1]; return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, elevM: a.altM.typical + (b.altM.typical - a.altM.typical) * f }; };
const kml = (list) => `<kml><Document>${list.map((q) => `<Placemark>${q.t ? `<TimeStamp><when>${q.t}</when></TimeStamp>` : ''}<ExtendedData>${Object.entries(q.d).map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`).join('')}</ExtendedData></Placemark>`).join('')}</Document></kml>`;
const pt = (ms, pos, d = {}) => { const a = at(pos); return { t: iso(ms), d: { Latitude: a.lat, Longitude: a.lon, Elevation: `${a.elevM.toFixed(2)} m from MSL`, 'Valid GPS Fix': 'True', 'In Emergency': 'False', ...d } }; };
const g = (ms) => c4 + ((ms - start) / (10 * H)) * (top - c4);
const climb = (n = 25, f = g) => Array.from({ length: n }, (_, i) => pt(start + i * 10 * M, f(start + i * 10 * M)));
const SOS = { 'In Emergency': 'True', Event: 'SOS', Text: 'broken leg' };
const geo = (elev) => JSON.stringify({ type: 'FeatureCollection', features: climb().map((q, i) => { const a = at(g(start + i * 10 * M)), h = elev(a.elevM); return { type: 'Feature', geometry: { type: 'Point', coordinates: h === null ? [a.lon, a.lat] : [a.lon, a.lat, h] }, properties: { time: q.t } }; }) });
const ownOf = (names, push = {}) => ({ removed: ['lead', 'climber-a', 'climber-b', 'support', 'base'], clock: 'scenario', log: [], push: { turnaroundAt: iso(start + 9 * H), startAt: iso(start), startPlace: 'c4', target: 'summit', plannedHours: 10, place: 'anywhere', setBy: '', setAt: null, ...push },
  members: names.map((name, i) => ({ id: `own-${i + 1}`, number: i + 1, name, role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null })) });
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const text = async (p, sel) => { await settle(p, 200); return flat(await p.locator(sel).first().innerText()); };
const setNow = (p, ms) => p.evaluate((t) => window.__summit.store.set({ now: t }), iso(ms));

/** Ends the first alert of a kind: the button, the question that names the person, yes; each a second after the last change. */
const endFirst = async (p, kind = 'sos') => { await p.waitForTimeout(1100); await p.locator(`[data-${kind}-dismiss]`).first().click(); await p.waitForTimeout(1100); await p.locator(`[data-${kind}-yes]`).first().click(); await settle(p, 300); };

run('live alerts', async (browser) => {
  const live = async (names, { push = {}, w = 1440, h = 900 } = {}) => {
    const { page: p, errors, context } = await open(browser, { width: w, height: h });
    await p.addInitScript(([k, o]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ version: 1, routes: { 'everest-south-col': o } })); }, [KEY, ownOf(names, push)]);
    await boot(p, 'live'); await settle(p, 700); await setNow(p, now); await settle(p, 200);
    return { p, errors, close: () => context.close(), phone: w < 700 };
  };
  const lift = async (s, key = 'End') => { if (s.phone) { await s.p.locator('.sheet__grip').focus(); await s.p.keyboard.press(key); await settle(s.p, 300); } };
  const load = async (s, body, who = null) => {
    await lift(s);
    if (!await s.p.locator('#live-imp-text').isVisible()) await s.p.getByRole('button', { name: 'Import tracker' }).click();
    if (who) await s.p.selectOption('#live-imp-member', { label: who });
    await s.p.fill('#live-imp-text', body); await s.p.getByRole('button', { name: 'Import fixes' }).click(); await settle(s.p, 500);
    return text(s.p, '.live-import__status');
  };
  const row = async (s, n = 'Anna') => { const h = s.p.locator('.live-member__head', { hasText: n }).first(); if (await h.getAttribute('aria-expanded') !== 'true') await h.click(); await settle(s.p, 200); return flat(await s.p.locator('.live-member', { hasText: n }).first().innerText()); };
  const closed = async (s, n = 'Anna') => { const h = s.p.locator('.live-member__head', { hasText: n }).first(); if (await h.getAttribute('aria-expanded') === 'true') await h.click(); await settle(s.p, 200); return flat(await s.p.locator('.live-member', { hasText: n }).first().innerText()); };
  const onScreen = (p, sel) => p.locator(sel).first().evaluate((n) => { const b = n.getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + Math.min(b.height / 2, 14)); return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight + 1 && n.contains(e); });

  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const at1 = `${w} px`;
    // ---- a clean track ----
    let s = await live(['Anna'], { w, h });
    const clean = await load(s, kml(climb())), good = await row(s);
    check(`${at1}: a clean track raises nothing and keeps its arrival`, await s.p.locator('.live-sos__one, .alertbar__go, [data-fit-alert], [data-height-off], [data-still], [data-height-jump], [data-stopped], [data-later], [data-unread], [data-reached], [data-near]').count() === 0 && /Summit arrival, projected/.test(good) && (await s.p.evaluate(() => window.__summit.store.get().scenario.log.length)) === 0, good);
    check(`${at1}: of a file read whole and clear it says that no flag is set, with the warning`, /No SOS flag in this file\. That does not mean no emergency\./.test(clean) && /No SOS flag in this file\. That does not mean no emergency\./.test(good) && !/published source/.test(good), clean.slice(0, 200));

    // ---- the emergency flag ----
    for (const [name, body, words] of [
      ['without a position', kml([...climb(), { t: iso(now - M), d: SOS }]), /This file has an emergency flag at THU 20 09:44 NPT \(without a position\)\..*Event: SOS\. Message: .broken leg/],
      ['without a time', kml([...climb(), (() => { const q = pt(now, 5, SOS); delete q.t; return q; })()]), /This file has an emergency flag \(without a readable time\)\./],
      ['later than the clock', kml([...climb(), pt(now + 3 * M, 5, SOS)]), /This file has an emergency flag at THU 20 09:48 NPT \(later than the clock\)\./],
      ['set, then off again', kml(climb().map((q, i) => (i === 20 ? { ...q, d: { ...q.d, ...SOS } } : q))), /emergency flag at THU 20 09:05 NPT\..*The newest fix, THU 20 09:45 NPT, says the flag is off\./],
    ]) {
      await s.close(); s = await live(['Anna'], { w, h });
      const status = await load(s, body);
      check(`${at1}, SOS ${name}: said in the import result`, words.test(status), status.slice(0, 300));
      const box = await text(s.p, '.live-sos');
      check(`${at1}, SOS ${name}: whole, over the team`, words.test(box) && /^Anna: emergency flag in the tracker file/.test(box) && await s.p.evaluate(() => { const b = document.querySelector('.live-sos'); return b.parentElement.firstElementChild === b; }), box.slice(0, 300));
      if (w > 700) check(`${at1}, SOS ${name}: its Dismiss button is in view without scrolling, and the marker is in the alert colour`, await onScreen(s.p, '[data-sos-dismiss]') && await s.p.locator('.tv-mk--alert').count() === 1);
      await lift(s, 'Home');
      check(`${at1}, SOS ${name}: in the line that is always in view`, await onScreen(s.p, '.alertbar__go--sos') && (s.phone ? /^Anna SOS flag/ : /^Anna Emergency flag/).test(await text(s.p, '#alertbar')) && await s.p.locator('#alertbar').getByRole('button', { name: /dismiss/i }).count() === 0);
      if (name === 'without a position') await shot(s.p, `26-sos-${w}.png`);
      await lift(s);
      const shut = await closed(s);
      check(`${at1}, SOS ${name}: on the closed row, which does not say there is none`, /This file has an emergency flag/.test(shut) && !/No SOS flag/.test(shut), shut);
      if (name === 'set, then off again') check(`${at1}: "set until" stays on the closed row`, /Tracker emergency flag was set until 09:05\. A later fix says it is off\./.test(shut), shut);
      check(`${at1}, SOS ${name}: in the log, once, by the tool`, await s.p.evaluate(() => { const l = window.__summit.store.get().scenario.log; return l.length === 1 && l[0].enteredBy === 'tool' && /emergency flag/.test(l[0].text); }));
    }
    await load(s, kml(climb())); // a later file that is clear
    check(`${at1}: a later file does not end it`, await s.p.locator('.live-sos__one').count() === 1);
    await s.p.reload(); await s.p.evaluate(() => window.__summit.ready); await settle(s.p, 900); await lift(s);
    check(`${at1}: nor does a reload`, /emergency flag at THU 20 09:05/.test(await text(s.p, '.live-sos')));
    check(`${at1}: Dismiss is 44 px high`, await s.p.locator('[data-sos-dismiss]').evaluate((n) => n.getBoundingClientRect().height >= 44));
    await endFirst(s.p);
    check(`${at1}: and it is recorded`, await s.p.locator('.live-sos__one').count() === 0 && await s.p.locator('.alertbar__go--sos').count() === 0 && /^Dismissed at .* the emergency flag of Anna/.test(await s.p.evaluate(() => window.__summit.store.get().scenario.log.at(-1).text)));
    check(`${at1}: the focus is on the words that say so, beside the way back`, await s.p.evaluate(() => document.activeElement.hasAttribute('data-undo-words')) && /^Dismissed: the emergency flag of Anna, THU 20 09:05 NPT\. Bring it back$/.test(await text(s.p, '.live-sos')), await text(s.p, '.live-sos'));
    await s.p.waitForTimeout(1100); await s.p.locator('[data-undo]').click(); await settle(s.p, 300);
    check(`${at1}: brought back, it is as it was, in the bar too`, await s.p.locator('.live-sos__one').count() === 1 && await s.p.locator('.alertbar__go--sos').count() === 1 && /^Brought back/.test(await s.p.evaluate(() => window.__summit.store.get().scenario.log.at(-1).text)));
    check(`${at1}: no errors with an SOS`, s.errors.length === 0, s.errors.join(' | '));
    await s.close();

    // ---- a file that does not say ----
    s = await live(['Anna'], { w, h });
    const odd = climb(); delete odd[3].d.Latitude;
    const said = await load(s, kml(odd)), oddRow = await closed(s);
    check(`${at1}: a file not read whole "does not say", and how many entries are missing is said`, /This file does not say whether there is an emergency/.test(said) && /This file does not say/.test(oddRow) && /1 of 25 entries of the file could not be read whole/.test(oddRow) && !/No SOS flag/.test(oddRow), oddRow);

    // ---- stopped ----
    await setNow(s.p, now + 110 * M); await load(s, kml(climb(36, (ms) => g(Math.min(ms, now)))));
    const still = await row(s), table = await text(s.p, '.live-turn__table');
    check(`${at1}: somebody who has stopped has no arrival, on the row and in the table`, /(Not moving|Little or no movement) since 09:[34]5 \(\d h( \d+ min)?, to the last fix at 11:35\)/.test(still) && !/arrival, projected/.test(still) && /Anna arrival not known: (not moving|little or no movement) since 09:[34]5/.test(table), `${still} | ${table}`);
    await shot(s.p, `26-stopped-${w}.png`);

    // ---- heights ----
    await setNow(s.p, now); await load(s, geo(() => null));
    const bare = await row(s);
    check(`${at1}: no height is a dash and "no height from tracker", nobody\u2019s figure`, /No height from tracker\./.test(bare) && /by map position only, no height from tracker/.test(bare) && !/8,\d\d\d m/.test(bare), bare);
    const feet = await load(s, geo((m) => m / 0.3048));
    check(`${at1}: heights that look like feet are asked about and not used`, /The heights look like feet\./.test(feet) && /No height from tracker/.test(await row(s)), feet);
    await s.p.locator('[data-feet="feet"]').click(); await settle(s.p, 300);
    check(`${at1}: and are read as feet once the user has said so`, /8,\d\d\d m/.test(await row(s)) && await s.p.locator('[data-fit-alert]').count() === 0, await row(s));
    await s.close();

    // ---- near the summit, and there ----
    s = await live(['Anna'], { w, h });
    const near = pt(now, top); near.d.Latitude += 0.0009;
    await load(s, kml([...climb(4), pt(start + 3 * H, 7), near]));
    const nearly = await row(s);
    check(`${at1}: 100 m from the summit is "last fix near", with its distance and age`, /Last fix near Summit, (9\d|10\d) m from it on the map.*, at THU 20 09:45 NPT, 0 min ago/.test(nearly) && !/[Rr]eached Summit/.test(nearly), nearly);
    await load(s, kml([...climb(4), pt(start + 3 * H, 7), pt(now, top)]));
    check(`${at1}: there, in distance and height, is "reached", with the time and the age of the fix`, /Reached Summit at 09:45\. Last fix there 09:45, 0 min ago, 0 m from it on the map/.test(await row(s)), await row(s));
    await setNow(s.p, now + 2 * H);
    check(`${at1}: two hours later it is the last fix near the summit`, /Last fix near Summit: 09:45, 2\.0 h ago/.test(await row(s)) && !/Reached Summit/.test(await row(s)), await row(s));

    // ---- later than the clock ----
    await setNow(s.p, start - H); const ahead = await row(s);
    check(`${at1}: fixes later than the clock are counted, and no import is asked for`, /6 fixes are later than the clock and not used/.test(ahead) && /No fix at or before the clock/.test(ahead) && !/Import a tracker file/.test(ahead), ahead);
    await s.close();

    // ---- the day of the turnaround, and two of one name ----
    s = await live(['Pemba Sherpa', 'Pemba Sherpa'], { w, h, push: { turnaroundAt: iso(start + 33 * H) } });
    check(`${at1}: the day of the turnaround is there when it is not the clock\u2019s`, /until 14:45 NPT FRI 21 MAY 09:00 UTC/.test(await text(s.p, '.live-turn__count')), await text(s.p, '.live-turn__count'));
    const two = await load(s, kml(climb()), 'Pemba Sherpa (2)');
    await lift(s);
    check(`${at1}: two people of one name have their number in the list, the result and the table`, /imported for Pemba Sherpa \(2\)/.test(two) && /Pemba Sherpa \(1\).*Pemba Sherpa \(2\)/.test(await text(s.p, '.live-turn__table')), two.slice(0, 200));
    const cut = await s.p.evaluate(() => [...(document.documentElement.scrollWidth > innerWidth ? ['the page'] : []), ...[...document.querySelectorAll('.live-turn__table th, .live-turn__table td, .live-turn__count')].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => `${n.textContent} ${n.scrollWidth}/${n.clientWidth}`)]);
    await shot(s.p, `26-day-${w}.png`);
    check(`${at1}: nothing is cut or too wide`, cut.length === 0, cut.join(' | '));
    check(`${at1}: no errors`, s.errors.length === 0, s.errors.join(' | '));
    await s.close();
  }

  // ---- the bar, in every view ----
  const kept = { kind: 'sos', member: 'own-1', name: 'Anna', flags: [{ time: iso(now - M), event: 'SOS', text: 'broken leg', placed: false, lat: null, lon: null }], total: 1, unread: 1, entries: 26, newest: { time: iso(now), flag: false }, raisedAt: iso(now), clockKind: 'scenario', dismissed: null, handled: [] };
  const misfit = { member: 'own-2', fixTime: iso(now - 2 * M), altM: 7300, byM: -1082, by: 'section', section: 'Balcony to South Summit', loM: 8382, hiM: 8750, lastFit: null, raisedAt: iso(now), clockKind: 'scenario', dismissed: null, handled: [] };
  for (const [w, h] of [[1440, 900], [1000, 700], [390, 844]]) {
    const { page: p, errors, context } = await open(browser, { width: w, height: h });
    await p.addInitScript(([k, o]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ version: 1, routes: { 'everest-south-col': o } })); }, [KEY, { ...ownOf(['Anna', 'Bela', 'Cira']), alerts: [kept, misfit] }]);
    await boot(p, 'live'); await settle(p, 700); await setNow(p, now);
    // Of Cira a tracker file is loaded, with a fix later than the clock; of the others none, and nobody misses them.
    await p.evaluate(async (time) => { const L = await import('/summit8000/app/views/live-logic.js'), st = window.__summit.store.get(); window.__summit.store.set({ scenario: L.withImportedFixes(st.scenario, 'own-3', [{ time, lat: 27.97, lon: 86.93, elevM: 7900, userSupplied: true }]) }); }, iso(now + 2 * H));
    const small = w < 700;
    for (const view of ['live', 'view3d', 'hazards', 'weather', 'plan', 'history', 'replay', 'references', 'peaks']) {
      await p.evaluate((v) => { location.hash = `#/${v}`; }, view);
      await p.waitForFunction((v) => document.getElementById('view').dataset.view === v && document.getElementById('view').children.length > 0 && !document.querySelector('.view__loading'), view); await settle(p, 900);
      const picture = ['live', 'view3d', 'hazards', 'weather', 'plan'].includes(view), t = await text(p, '#alertbar');
      const kinds = await p.locator('.alertbar__go').evaluateAll((ns) => ns.map((n) => n.dataset.notice).join());
      check(`${w} px, ${view}: the SOS is in the bar, in view, first${picture ? ', then the height alert and who is not drawn' : ', alone'}`, await onScreen(p, '.alertbar__go--sos') && (small ? /^Anna SOS flag 09:44: \u201cbroken leg\u201d/ : /^Anna Emergency flag at THU 20 09:44 NPT \(without a position\): \u201cbroken leg\u201d\./).test(t) && kinds === (picture ? 'sos,fit,missing' : 'sos') && (!picture || /Bela Does not fit the route[:,] 1,082 m below this section\.? 1 person not drawn: no fix at or before the clock\. Cira/.test(t)), `${kinds} | ${t}`);
      const over = await p.evaluate(() => { const b = document.getElementById('alertbar').getBoundingClientRect(); return [...document.querySelectorAll('#view .glass, #view .sheet, #view .glass-plate, .topbar > .glass:not(.alertbar)')].filter((n) => { if (n.closest('details:not([open])') && !n.closest('summary')) return false; const r = n.getBoundingClientRect(), s = getComputedStyle(n); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && r.top < b.bottom - 1 && r.bottom > b.top + 1 && r.left < b.right && r.right > b.left; }).map((n) => n.className); });
      check(`${w} px, ${view}: it lies over no panel and is no wider than the page`, over.length === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.alertbar__go')].every((n) => n.getBoundingClientRect().height >= 44)), over.join(' | '));
      if (view === 'view3d' || view === 'plan') await shot(p, `26-bar-${view}-${w}.png`);
    }
    // One press leads to the person, from a view and from the globe.
    await p.locator('.alertbar__go--sos').click();
    await p.waitForFunction(() => document.activeElement?.dataset.alertH?.startsWith('sos own-1'), null, { timeout: 40000 }).catch(() => {});
    check(`${w} px: one press on the globe leads to the alert in Live, with the focus on it`, await p.evaluate(() => location.hash === '#/live' && document.activeElement.dataset.alertH?.startsWith('sos own-1')));
    await p.evaluate(() => { location.hash = '#/plan'; }); await p.waitForSelector('#view .plan'); await settle(p, 900);
    await p.locator('.alertbar__go--missing').click(); await p.waitForFunction(() => document.activeElement?.dataset.memberId, null, { timeout: 20000 }).catch(() => {});
    check(`${w} px: and from Plan to the row of somebody who is not drawn`, await p.evaluate(() => location.hash === '#/live' && document.activeElement.dataset.memberId === 'own-3' && document.activeElement.getAttribute('aria-expanded') === 'true'));
    // Another mountain: the SOS goes with the page.
    await p.evaluate(() => { const s = document.getElementById('peak-select'); s.value = 'k2'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForFunction(() => window.__summit.store.get().peak.id === 'k2'); await settle(p, 1200);
    check(`${w} px: on another mountain it is still there, with its route`, /^Anna, South Col (Emergency|SOS) flag/.test(await text(p, '#alertbar')), await text(p, '#alertbar'));
    await p.locator('.alertbar__go--sos').click(); await p.waitForFunction(() => document.activeElement?.dataset.alertH?.startsWith('sos own-1'), null, { timeout: 40000 }).catch(() => {});
    check(`${w} px: and leads back to it`, await p.evaluate(() => window.__summit.store.get().route.id === 'everest-south-col' && document.activeElement.dataset.alertH?.startsWith('sos own-1')));
    await p.keyboard.down('Enter'); for (let i = 0; i < 4; i++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); await settle(p, 300);
    check(`${w} px: a held Enter ends nothing`, await p.locator('.alertbar__go--sos').count() === 1 && await p.locator('[data-end-question]').count() === 0);
    await endFirst(p);
    check(`${w} px: dismissed in Live, it is gone from the bar`, await p.locator('.alertbar__go--sos').count() === 0 && await p.locator('.alertbar__go--fit').count() === 1);
    check(`${w} px: no errors with the bar`, errors.length === 0, errors.join(' | '));
    await context.close();
  }

  // ---- two signals, a double click, a small window, a second tab ----
  for (const [w, h] of [[1440, 900], [1280, 720], [390, 844]]) {
    const s = await live(['Anna', 'Bela'], { w, h }), sos = (t) => kml([...climb(24), pt(now, g(now), { ...SOS, Text: t })]);
    await load(s, sos('leg'), 'Anna'); await load(s, sos('lost'), 'Bela');
    const count = () => s.p.locator('.live-sos__one').count();
    await s.p.evaluate(() => { document.querySelector('.live__rail').scrollTop = 0; document.querySelector('.sheet__body')?.scrollTo(0, 0); });
    check(`${w}x${h}: two people, two alerts; the first is whole, with its Dismiss in view`, await count() === 2 && await onScreen(s.p, '[data-sos-dismiss]'));
    const spill = await s.p.evaluate(() => { const r = document.querySelector('.live__rail').getBoundingClientRect(); return layoutSpill(); function layoutSpill() { return document.documentElement.dataset.layout === 'desk' && [...document.querySelectorAll('.live__rail > *')].some((n) => { const b = n.getBoundingClientRect(); return b.right > r.right + 1; }) || r.bottom > innerHeight; } });
    check(`${w}x${h}: nothing hangs out of the column`, !spill || w < 700);
    if (w === 1280) await shot(s.p, '26-two-sos-1280.png');
    await s.p.waitForTimeout(1100);
    const b = await s.p.locator('[data-sos-dismiss]').first().boundingBox();
    await s.p.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2); await settle(s.p, 300);
    const q = await text(s.p, '[data-end-question]');
    check(`${w}x${h}: a double click ends nothing: it asks, by name`, await count() === 2 && /^Dismiss the emergency flag of (Anna|Bela), THU 20 09:45 NPT\?$/.test(q), q);
    await s.p.waitForTimeout(1100); await s.p.locator('[data-sos-yes]').dblclick(); await settle(s.p, 300);
    check(`${w}x${h}: yes ends that one and not the next, though pressed twice`, await count() === 1);
    const t = await text(s.p, '.live-turn__table'), left = await s.p.evaluate(() => document.querySelector('.live-sos__one').dataset.sosAlert === 'own-1' ? 'Anna' : 'Bela');
    check(`${w}x${h}: beside an open emergency there is no arrival; the other person has one`, new RegExp(`${left} Emergency flag at 09:45: .(leg|lost).\\. Arrival not given\\.`).test(t) && /\d\d:\d\d\u2013\d\d:\d\d/.test(t) && /Arrival not given: emergency flag/.test(await row(s, left)), t);
    // A new file does not inherit the dismissal; a second page has the same alerts.
    await load(s, sos('leg'), left === 'Anna' ? 'Bela' : 'Anna');
    check(`${w}x${h}: a new file raises it again, and says that it was dismissed before`, await count() === 2 && await s.p.locator('[data-sos-before]').count() === 1 && /^Dismissed before, at THU 20 09:45 NPT, for an earlier import\.$/.test(await text(s.p, '[data-sos-before]')));
    const two = await s.p.context().newPage(); await boot(two, 'weather'); await settle(two, 900);
    check(`${w}x${h}: a second page shows both, on Weather`, /Anna/.test(await text(two, '#alertbar')) && /Bela/.test(await text(two, '#alertbar')));
    await two.close(); await s.close();
  }

  // ---- a quiet line, and no movement ----
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const s = await live(['Anna'], { w, h });
    await load(s, kml(climb().map((q) => ({ ...q, d: { ...q.d } }))));
    await s.p.evaluate(async () => { // the same track 250 m too low, measured from the ground of the line
      const C = await import('/summit8000/core/routes.js'), L = await import('/summit8000/app/views/live-logic.js'), st = window.__summit.store.get(), pl = C.routePlacement(st.route, st.peak, st.terrain), now = Date.parse(st.now);
      const on = (share, min) => { const pts = pl.legs[4].path, q = pts[Math.floor(share * (pts.length - 1))]; return { time: new Date(now + min * 60000).toISOString(), lat: st.peak.lat + q.y / 110.95, lon: st.peak.lon + q.x / (111.32 * Math.cos(st.peak.lat * Math.PI / 180)), elevM: Math.round(st.terrain.elevationAt(q.x, q.y) - 250) }; };
      window.__summit.store.set({ scenario: L.withImportedFixes(st.scenario, 'own-1', [on(0.2, -60), on(0.4, -30), on(0.6, 0)]) });
    });
    const off = await row(s), t = await text(s.p, '.live-turn__table');
    check(`${w} px: from 150 m a plain line, no alert, and the arrival only "if on the route"`, /Tracker height \d{3} m below the drawn route here\./.test(off) && /latest .*, if on the route/.test(off) && /if on the route/.test(t) && await s.p.locator('[data-fit-alert], .alertbar__go--fit').count() === 0, `${off} | ${t}`);
    await setNow(s.p, now + 20 * M); await load(s, kml(climb(27, (ms) => g(Math.min(ms, now)))));
    const still = await row(s);
    check(`${w} px: 20 minutes with little or no movement are stated, and the arrival stays`, /(No movement measured|Little or no movement) since 09:[34]5 \([23]0 min\)\./.test(still) && /arrival, projected/.test(still), still);
    await s.close();
  }

  // ---- drops ----
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const s = await live(['Anna', 'Bela'], { w, h }), down = c4 + (at(g(now)).elevM - 412 - at(c4).elevM) / (at(c4 + 1).elevM - at(c4).elevM), fall = (n) => kml([...climb(), ...Array.from({ length: n }, (_, i) => pt(now + (i + 1) * 10 * M, down))]); // lower on the same line: it fits the route
    await load(s, kml(climb()), 'Bela'); await setNow(s.p, now + 10 * M); await load(s, fall(8), 'Anna');
    const one = await row(s), t1 = await text(s.p, '.live-turn__table');
    check(`${w} px, one low reading: stated at once in the row and the bar, with no arrival and no alarm`, /Newest height 41\d m lower than 10 min before: one reading so far\./.test(one) && await onScreen(s.p, '.alertbar__go--watch') && /Anna arrival not given: newest height 41\d m lower/.test(t1) && !/arrival, projected/.test(one) && await s.p.locator('[data-drop-alert]').count() === 0, `${one} | ${t1}`);
    await setNow(s.p, now + 20 * M);
    const two = await row(s), bar = await text(s.p, '#alertbar');
    check(`${w} px, the next one: an alert with heights and times, no cause named, and still no arrival`, /Dropped 41\d m in 10 minutes\. From [\d,]+ m to [\d,]+ m, 09:45 to 09:55 NPT, THU 20\./.test(two) && (s.phone ? /^Anna Dropped 41\d m, 09:55/ : /^Anna Dropped 41\d m in 10 minutes, 09:45 to 09:55 NPT, THU 20\./).test(bar) && /Anna Dropped 41\d m in 10 minutes, 09:45 to 09:55\. .*Arrival not given\./.test(await text(s.p, '.live-turn__table')) && !/a fall|ski|rope/i.test(two), `${two} | ${bar}`);
    await setNow(s.p, now + 80 * M);
    const top = await text(s.p, '.live-sos');
    check(`${w} px, with no movement after it: at the top, whole`, /^Anna: Dropped 41\d m in 10 minutes/.test(top) && /Little or no movement since\./.test(top) && await s.p.locator('.live-sos [data-drop-alert]').count() === 1, top);
    await shot(s.p, `26-drop-${w}.png`);
    for (const v of ['hazards', 'replay', 'peaks']) { await s.p.evaluate((x) => { location.hash = `#/${x}`; }, v); await s.p.waitForFunction((x) => document.getElementById('view').dataset.view === x, v); await settle(s.p, 1200); check(`${w} px, ${v}: the drop is in the bar`, await onScreen(s.p, '.alertbar__go--drop')); }
    await s.p.locator('.alertbar__go--drop').click(); await s.p.waitForFunction(() => document.activeElement?.dataset.alertH?.startsWith('drop own-1'), null, { timeout: 40000 }).catch(() => {});
    check(`${w} px: one press leads to its words`, await s.p.evaluate(() => document.activeElement?.dataset.alertH?.startsWith('drop own-1') === true));
    check(`${w} px: logged once, by the tool`, await s.p.evaluate(() => window.__summit.store.get().scenario.log.filter((e) => /Dropped/.test(e.text)).length) === 1);
    await endFirst(s.p, 'drop');
    check(`${w} px: dismissed by its own question, with the way back`, await s.p.locator('[data-drop-alert]').count() === 0 && /^Dismissed: the drop of 41\d m of Anna/.test(await text(s.p, '.live-sos')));
    await lift(s);
    check(`${w} px: what is not caught is said under the team`, /No alert does not mean that nobody has fallen\. Not a safety device\. Emergency words are looked for in English only\./.test(await text(s.p, '.live__nobody')) && !/safety device/.test(await text(s.p, '#alertbar').catch(() => '')));
    await s.p.locator('.live__nobody button').click(); await settle(s.p, 200);
    check(`${w} px: and in full behind the button`, /falls under about 300 m may be missed.*The more often the tracker reports/.test(await text(s.p, '.live__nobody + .fold')));
    check(`${w} px: no errors with a drop`, s.errors.length === 0, s.errors.join(' | '));
    await s.close();
  }

  // ---- a drop whose readings come back, and drops of days before ----
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const s = await live(['Anna'], { w, h }), H0 = at(g(now)).elevM, high = (i, d) => { const q = pt(now + i * 10 * M, g(now)); q.d.Elevation = `${(H0 - d).toFixed(1)} m from MSL`; return q; };
    await setNow(s.p, now + 20 * M); await load(s, kml([...climb(), high(1, 700), high(2, 700), high(3, 0), high(4, 0)]));
    const box = () => text(s.p, '[data-drop-alert]');
    check(`${w} px: a drop confirmed by a second reading is an alert, with no word of odd readings`, /Dropped 700 m/.test(await text(s.p, '#alertbar')) && !/came back up/.test(await box()), await box());
    await setNow(s.p, now + 40 * M);
    check(`${w} px: when the readings come back it stays, and says so`, /Later readings came back up: with them it counts as an odd height reading\./.test(await box()) && await s.p.locator('.alertbar__go--drop').count() === 1, await box());
    await s.close();
    const t = await live(['Anna'], { w, h }); // two days before, down 500 m at once, and up again on foot
    const old = Array.from({ length: 40 }, (_, i) => { const q = pt(start - (60 * 60 - i * 10) * M, 1 + (i < 12 ? i / 12 : i < 14 ? 0 : (i - 13) / 26) * 1); return q; });
    await load(t, kml([...old, ...climb()]));
    const line = t.p.locator('[data-earlier]'), n = await line.count();
    check(`${w} px: a drop of days before is one low box and one line, and keeps no arrival back`, n === 1 && /^1 earlier drop, MON 17 \d+ m in \d+ min\. They moved within 2 hours after\./.test(await text(t.p, '[data-earlier]')) && /^Anna 1 earlier drop, the latest|^Anna 1 earlier drop, MON 17 \d+ m in \d+ min/.test(await text(t.p, '#alertbar')) && /arrival, projected/.test(await row(t)), n ? await text(t.p, '[data-earlier]') : await row(t));
    if (n) { await t.p.locator('[data-earlier-list]').click(); await settle(t.p, 200); check(`${w} px: it opens the list, and keeps the focus`, /Dropped \d+ m in/.test(await text(t.p, '.live-member__earlier')) && await t.p.evaluate(() => document.activeElement.hasAttribute('data-earlier-list')));
      await t.p.locator('.alertbar__go--earlier').click(); await settle(t.p, 300); check(`${w} px: the bar leads to it`, await t.p.evaluate(() => document.activeElement.dataset.alertH === 'earlier own-1 drops'));
      await endFirst(t.p, 'earlier'); check(`${w} px: two presses end all of them, with the way back`, await t.p.locator('[data-earlier]').count() === 0 && await t.p.locator('#alertbar').isHidden() && /^Dismissed: the earlier drop of Anna/.test(await text(t.p, '.live-sos')));
      await load(t, kml([...old, ...climb()])); check(`${w} px: and a later file does not bring them back`, await t.p.locator('[data-earlier]').count() === 0); }
    await t.close();
  }

  // ---- a small phone with one to six alerts, the warning over the panels included ----
  const kinds6 = (i) => ({ // SOS, drop and still, height, SOS, words alone, SOS
    sos: kml([...climb(24), pt(now, g(now), { ...SOS, Text: 'avalanche, two buried' })]), words: kml([...climb(24), pt(now, g(now), { Text: 'emergency tent is dry' })]),
    drop: kml([...climb(16), ...Array.from({ length: 9 }, (_, k) => { const q = pt(start + (16 + k) * 10 * M, g(start + 150 * M)); q.d.Elevation = `${(at(g(start + 150 * M)).elevM - 420).toFixed(1)} m from MSL`; return q; })]),
    fit: kml([...climb(24), (() => { const q = pt(now, g(now)); q.d.Elevation = '6900.0 m from MSL'; return q; })()]) })[['sos', 'drop', 'fit', 'sos', 'words', 'sos'][i]];
  for (const [w, h] of [[375, 667], [390, 844]]) for (const n of [1, 2, 3, 4, 5, 6]) {
    const s = await live(['Anna', 'Bela', 'Cira', 'Dora', 'Emil', 'Fay'], { w, h }), at2 = `${w}x${h}, ${n} alert${n > 1 ? 's' : ''}`;
    for (let i = 0; i < n; i++) await load(s, kinds6(i), ['Anna', 'Bela', 'Cira', 'Dora', 'Emil', 'Fay'][i]);
    const box = await s.p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), bar = r('#alertbar'), sheet = r('.sheet'), more = document.querySelector('.alertbar__more'); return { bar: bar.height, sheet: sheet.height, over: sheet.top >= bar.bottom, more: more.hidden ? null : more.innerText.replace(/\s+/g, ' '), warn: !document.querySelector('.known-faults').hidden, cut: [...document.querySelectorAll('.alertbar__go')].some((b) => b.getBoundingClientRect().height < 44) }; });
    check(`${at2}: the bar is two lines at most, and the sheet has half the screen or more under it`, box.bar <= 104 && box.sheet >= h / 2 && box.over && !box.cut, JSON.stringify(box));
    check(`${at2}: what does not fit is said, and never as "more"`, (n < 3) === (box.more === null) && (n < 3 || new RegExp(`^${n} people: scroll$`).test(box.more)), String(box.more));
    if (n === 6) {
      const lines = await s.p.locator('.alertbar__go').evaluateAll((ns) => ns.map((b) => b.dataset.notice).join());
      check(`${at2}: flags first, then the drop, then the words and the height`, lines === 'sos,sos,sos,drop,mention,fit', lines);
      const seen = new Set(); for (let i = 0; i < 4; i++) { for (const t of await s.p.locator('.alertbar__go').evaluateAll((ns) => { const r = document.querySelector('.alertbar__well').getBoundingClientRect(); return ns.filter((b) => { const q = b.getBoundingClientRect(); return q.top >= r.top - 2 && q.bottom <= r.bottom + 2; }).map((b) => b.innerText); })) seen.add(t); await s.p.locator('.alertbar__more').click(); await settle(s.p, 200); }
      check(`${at2}: pressing the sign shows every line`, seen.size === 6, String(seen.size));
      await shot(s.p, `26-six-${w}.png`);
    }
    // Every one is reached from the bar and ended in its place.
    let ended = 0, seen = true;
    while (ended < 12 && await s.p.evaluate(() => window.__summit.store.get().scenario.own.alerts.some((a) => !a.dismissed))) {
      await s.p.locator('.alertbar__go').first().click(); await settle(s.p, 300); await s.p.waitForTimeout(1100);
      const b = s.p.locator('[data-sos-dismiss], [data-drop-dismiss], [data-fit-dismiss]').first(); await b.scrollIntoViewIfNeeded(); seen &&= await b.evaluate((q) => { const r = q.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return q === e && r.height >= 44; });
      await b.click(); await s.p.waitForTimeout(1100); await s.p.locator('[data-sos-yes], [data-drop-yes], [data-fit-yes]').first().click(); await settle(s.p, 300); ended++;
    }
    check(`${at2}: every Dismiss can be reached and pressed`, seen && ended >= n && ended < 12, `${ended} ended`);
    check(`${at2}: no errors`, s.errors.length === 0, s.errors.join(' | '));
    await s.close();
  }

  // ---- an SOS in the event field while the emergency field says False, and "SOS cancelled" after it ----
  for (const [w, h] of [[1440, 900], [375, 667]]) {
    let s = await live(['Anna', 'Bela'], { w, h }); const n = `${w} px`, said = (more) => kml([...climb(22), pt(now - 20 * M, g(now - 20 * M), { Event: 'SOS', Text: 'broken leg' }), pt(now - 10 * M, g(now - 10 * M), more), pt(now, g(now))]);
    await load(s, kml([...climb(24), pt(now, g(now), { Text: 'emergency tent is dry' })]), 'Bela'); const status = await load(s, said({}), 'Anna');
    const box = await text(s.p, '.live-sos'), bar = await text(s.p, '#alertbar'), both = /This file says SOS at THU 20 09:25 NPT\. Event: SOS\. The emergency field says False\./;
    check(`${n}: "Event: SOS" with the field off stands as a flag, and both are said`, both.test(status) && /^Anna: SOS in the tracker file/.test(box) && both.test(box) && !/flag is off/.test(box), box);
    check(`${n}: and is first in the bar, over the words of the other`, (w > 700 ? /^Anna SOS in the file at THU 20 09:25 NPT: .broken leg.\. Event: SOS\. The emergency field says False\./ : /^Anna SOS 09:25 .broken leg./).test(bar) && /Message that mentions an emergency: Bela/.test(bar), bar);
    check(`${n}: with no arrival`, /Anna SOS in the file at 09:25.*?Arrival not given\./.test(await text(s.p, '.live-turn__table')), await text(s.p, '.live-turn__table'));
    await load(s, said({ Event: 'SOS cancelled', Text: 'all fine, sorry' }), 'Anna');
    if (w < 700) { const cut = await s.p.locator('.alertbar__go--sos .alertbar__line').evaluate((q) => q.scrollHeight > q.clientHeight + 1); check(`${n}: nothing of it is cut`, !cut); await shot(s.p, '26-cancelled-375.png'); }
    check(`${n}: the table quotes it too`, /Anna SOS sent 09:25 .broken leg.; at 09:35 the file says .SOS cancelled., .all fine, sorry./.test(await text(s.p, '.live-turn__table')), await text(s.p, '.live-turn__table'));
    check(`${n}: "SOS cancelled" is said word for word and ends nothing`, (w > 700 ? /^Anna SOS sent THU 20 09:25 NPT .broken leg.; at 09:35 the file says .SOS cancelled., .all fine, sorry.\./ : /^Anna SOS sent 09:25 .broken leg.; at 09:35 the file says .SOS cancelled., .all fine, sorry./).test(await text(s.p, '#alertbar')) && /At THU 20 09:35 NPT the file says .SOS cancelled., .all fine, sorry.\. That does not end this alert\./.test(await text(s.p, '.live-sos')) && await s.p.locator('.alertbar__go--sos').count() === 1);
    await s.p.reload(); await s.p.evaluate(() => window.__summit.ready); await settle(s.p, 900); await lift(s);
    check(`${n}: all of it after a reload too`, /This file says SOS at THU 20 09:25 NPT \(later than the clock\)\. Event: SOS\. The emergency field says False\./.test(await text(s.p, '.live-sos')) && /SOS cancelled/.test(await text(s.p, '.live-sos')), await text(s.p, '.live-sos'));
    await s.close(); s = await live(['Anna'], { w, h }); await load(s, kml([...climb(24), pt(now, g(now), { Event: 'SOS test' })]), 'Anna');
    check(`${n}: an SOS that arrives as a test has its own line and box`, (w > 700 ? /^Anna At THU 20 09:45 NPT the file says .SOS test.\./ : /^Anna At 09:45 the file says .SOS test.$/).test(await text(s.p, '#alertbar')) && await s.p.locator('.alertbar__go--over').count() === 1 && /^Anna: .SOS test. in the tracker file/.test(await text(s.p, '.live-sos')), await text(s.p, '#alertbar'));
    await s.p.locator('.alertbar__go--over').click(); await settle(s.p, 400);
    check(`${n}: and one press leads to it`, await s.p.evaluate(() => document.activeElement.dataset.alertH?.startsWith('sos own-1') === true));
    check(`${n}: no errors with it`, s.errors.length === 0, s.errors.join(' | '));
    await s.close();
  }

  // ---- words alone, lying still, another mountain, and what is said after the summit ----
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const s = await live(['Anna', 'Bela', 'Cira'], { w, h }), n = `${w} px`, say = (x) => kml([...climb(24), pt(now, g(now), { Text: x })]);
    await load(s, say('All OK, no emergency'), 'Anna');
    check(`${n}: "no emergency" is no alert`, await s.p.locator('#alertbar').isHidden() && await s.p.locator('.live-sos__one').count() === 0);
    check(`${n}: beside Import: small falls, English only, and no real tracker file yet`, /With a fix every 10 minutes, falls under about 300 m may be missed\..*English only\..*has not yet read a file from a real current tracker\./.test(await text(s.p, '[data-import-limits]')));
    await row(s); await s.p.locator('[data-member-how="own-1"]').click(); await settle(s.p, 200);
    check(`${n}: why no flag says nothing is behind the button of the row`, /published source says that SOS-mode messages are left out/.test(await text(s.p, '.live-member.is-selected')));
    await load(s, say('emergency tent is dry'), 'Anna'); await load(s, say('Rescue helicopter flew over'), 'Bela'); await load(s, kml([...climb(24), pt(now, g(now), { ...SOS })]), 'Cira');
    const order = await s.p.locator('.alertbar__go').evaluateAll((ns) => ns.map((b) => `${b.dataset.notice}: ${b.innerText.replace(/\s+/g, ' ')}`));
    check(`${n}: the flag first, all words in one line below it`, order.length === 2 && /^sos: Cira/.test(order[0]) && order[1] === 'mention: Messages that mention an emergency (2): Anna, Bela', order.join(' | '));
    check(`${n}: over the team the words are behind one button`, await s.p.locator('.live-sos__one:visible').count() === 1 && /^Messages that mention an emergency \(2\)$/.test(await text(s.p, '[data-words]')));
    await s.p.locator('.alertbar__go--mention').click(); await settle(s.p, 400);
    check(`${n}: which the bar opens, with the focus on the first`, await s.p.locator('.live-sos__one:visible').count() === 3 && await s.p.evaluate(() => /possible emergency/.test(document.activeElement.innerText)));
    await shot(s.p, `26-words-${w}.png`);
    await s.close();

    const t = await live(['Anna', 'Bela', 'Cira'], { w, h, push: { turnaroundAt: iso(start + 9 * H) } }), late = now + 180 * M; await setNow(t.p, late);
    const upTo = (k) => climb(k, (ms) => c4 + Math.min(1, (ms - start) / (150 * M)) * (top - c4)); // on the summit after 2.5 hours
    const down = upTo(43); for (let i = 20; i < 43; i++) { down[i] = pt(start + i * 10 * M, top - 0.4); down[i].d.Elevation = `${(at(top - 0.4).elevM - 380).toFixed(1)} m from MSL`; }
    await load(t, kml(upTo(43)), 'Anna'); await load(t, kml(down), 'Bela'); await load(t, kml([{ t: iso(late), d: { Latitude: 35.89, Longitude: 76.51, Elevation: '7000.0 m from MSL', 'Valid GPS Fix': 'True', 'In Emergency': 'False' } }]), 'Cira');
    const table = await text(t.p, '.live-turn__table'), bar = await text(t.p, '#alertbar');
    check(`${n}: hours without movement at the summit come before "reached"`, /Anna (Not moving|Little or no movement) since 08:\d\d \(4 h.*?\)\. (Reached|Last fix near) Summit/i.test(table), table);
    check(`${n}: after a drop the summit is not spoken of`, /Bela Dropped \d+ m in 10 minutes.*?Arrival not given\. Cira/.test(table) && !/Bela [^C]*Summit/.test(table), table);
    const bela = await row(t, 'Bela');
    check(`${n}: nor is anything that comforts, in the row`, !/Reached|Last fix near|No SOS flag|fits the route again/.test(bela), bela);
    check(`${n}: another mountain is asked about in the table and the bar, with its name`, /Cira 1,\d{3} km off the route line: is this the right mountain\? Nearer to K2 \([\d.]+ km\) than to Everest \(1,\d{3} km\)\. Arrival not known/.test(table) && /Cira 1,\d{3} km off the route line: is this the right mountain\?/.test(bar), `${table} | ${bar}`);
    check(`${n}: the bar has the drop, then who lies still, then the other mountain`, (await t.p.locator('.alertbar__go').evaluateAll((ns) => ns.map((b) => `${b.dataset.notice} ${b.dataset.member}`).filter((x) => !/^fit/.test(x)).join())).startsWith('drop own-2,still own-1'), bar);
    await shot(t.p, `26-still-${w}.png`);
    // The same drop in a new file stays dismissed.
    await endFirst(t.p, 'drop'); await load(t, kml([...down, pt(late + 5 * M, top - 0.4)]), 'Bela');
    check(`${n}: a dismissed drop is not raised by a later file`, await t.p.locator('[data-drop-alert]').count() === 0);
    check(`${n}: no errors here`, t.errors.length === 0, t.errors.join(' | '));
    await t.close();
  }

  // ---- docked panels: an alert kept from before ----
  const alerts = [{ kind: 'sos', member: 'own-1', name: 'Anna', flags: [{ time: iso(now - M), event: 'SOS', text: 'broken leg', placed: false, lat: null, lon: null }], total: 1, unread: 1, entries: 26, newest: { time: iso(now), flag: false }, raisedAt: iso(now), clockKind: 'scenario', dismissed: null, handled: [] }];
  for (const [part, w, h, sel] of [['left', 340, 700, '.live-sos'], ['right', 420, 836, '.live-sos'], ['bottom', 1200, 220, '.live-sos'], ['top', 1440, 64, '#alertbar']]) {
    const { page: p, errors, context } = await open(browser, { width: w, height: h });
    await p.addInitScript(([k, o]) => localStorage.setItem(k, JSON.stringify({ version: 1, routes: { 'everest-south-col': o } })), [KEY, { ...ownOf(['Anna']), alerts }]);
    await p.goto(`${BASE}summit8000/?embed=panel&panel=${part}&bridge=none`); await p.evaluate(() => window.__summit.ready); await settle(p, 800);
    check(`docked ${part}: the emergency flag is at the top, in view`, /emergency flag/i.test(await text(p, sel)) && await onScreen(p, part === 'top' ? '.alertbar__go--sos' : '.live-sos__h'), await text(p, sel));
    if (part !== 'top') {
      check(`docked ${part}: with its message, and Dismiss`, /Message: .broken leg/.test(await text(p, sel)));
      if (part === 'right') { await endFirst(p); check('docked right: it can be dismissed there', await p.locator('.live-sos__one').count() === 0); }
    }
    await shot(p, `26-docked-${part}.png`);
    check(`docked ${part}: no errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  }
});
