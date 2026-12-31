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
    check(`${at1}: a clean track raises nothing and keeps its arrival`, await s.p.locator('.live-sos__one, .live-fit__go, [data-fit-alert], [data-height-jump], [data-stopped], [data-later], [data-unread], [data-reached], [data-near]').count() === 0 && /Summit arrival, projected/.test(good) && (await s.p.evaluate(() => window.__summit.store.get().scenario.log.length)) === 0, good);
    check(`${at1}: of a file read whole and clear it says that no flag is set, with the warning`, /No emergency flag is set in any entry/.test(clean) && /No emergency flag on these fixes\. That must never be read as/.test(good), clean.slice(0, 200));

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
      check(`${at1}, SOS ${name}: in the line that is always in view`, await onScreen(s.p, '.live-fit__go--sos') && /Anna Emergency flag in the tracker file/.test(await text(s.p, '.live-fit')));
      if (name === 'without a position') await shot(s.p, `26-sos-${w}.png`);
      await lift(s);
      const shut = await closed(s);
      check(`${at1}, SOS ${name}: on the closed row, which does not say there is none`, /The file has an emergency flag/.test(shut) && !/No emergency flag/.test(shut), shut);
      if (name === 'set, then off again') check(`${at1}: "set until" stays on the closed row`, /Tracker emergency flag was set until 09:05\. A later fix says it is off\./.test(shut), shut);
      check(`${at1}, SOS ${name}: in the log, once, by the tool`, await s.p.evaluate(() => { const l = window.__summit.store.get().scenario.log; return l.length === 1 && l[0].enteredBy === 'tool' && /emergency flag/.test(l[0].text); }));
    }
    await load(s, kml(climb())); // a later file that is clear
    check(`${at1}: a later file does not end it`, await s.p.locator('.live-sos__one').count() === 1);
    await s.p.reload(); await s.p.evaluate(() => window.__summit.ready); await settle(s.p, 900); await lift(s);
    check(`${at1}: nor does a reload`, /emergency flag at THU 20 09:05/.test(await text(s.p, '.live-sos')));
    check(`${at1}: Dismiss is 44 px high, and ends it at once`, await s.p.locator('[data-sos-dismiss]').evaluate((n) => n.getBoundingClientRect().height >= 44));
    await s.p.locator('[data-sos-dismiss]').click(); await settle(s.p, 300);
    check(`${at1}: and it is recorded`, await s.p.locator('.live-sos__one').count() === 0 && await s.p.locator('.live-fit').isHidden() && /was dismissed/.test(await s.p.evaluate(() => window.__summit.store.get().scenario.log.at(-1).text)));
    check(`${at1}: no errors with an SOS`, s.errors.length === 0, s.errors.join(' | '));
    await s.close();

    // ---- a file that does not say ----
    s = await live(['Anna'], { w, h });
    const odd = climb(); delete odd[3].d.Latitude;
    const said = await load(s, kml(odd)), oddRow = await closed(s);
    check(`${at1}: a file not read whole "does not say", and how many entries are missing is said`, /This file does not say whether there is an emergency/.test(said) && /This file does not say/.test(oddRow) && /1 of 25 entries of the file could not be read whole/.test(oddRow) && !/No emergency flag/.test(oddRow), oddRow);

    // ---- stopped ----
    await setNow(s.p, now + 110 * M); await load(s, kml(climb(36, (ms) => g(Math.min(ms, now)))));
    const still = await row(s), table = await text(s.p, '.live-turn__table');
    check(`${at1}: somebody who has stopped has no arrival, on the row and in the table`, /Not moving since 09:45 \(1 h 50 min, to the last fix at 11:35\)/.test(still) && !/arrival, projected/.test(still) && /Anna arrival not known: not moving since 09:45/.test(table), `${still} | ${table}`);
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

  // ---- docked panels: an alert kept from before ----
  const alerts = [{ kind: 'sos', member: 'own-1', name: 'Anna', flags: [{ time: iso(now - M), event: 'SOS', text: 'broken leg', placed: false, lat: null, lon: null }], total: 1, unread: 1, entries: 26, newest: { time: iso(now), flag: false }, raisedAt: iso(now), clockKind: 'scenario', dismissed: null, handled: [] }];
  for (const [part, w, h, sel] of [['left', 340, 700, '.live-sos'], ['right', 340, 700, '.live-fit'], ['bottom', 1200, 220, '.live-fit']]) {
    const { page: p, errors, context } = await open(browser, { width: w, height: h });
    await p.addInitScript(([k, o]) => localStorage.setItem(k, JSON.stringify({ version: 1, routes: { 'everest-south-col': o } })), [KEY, { ...ownOf(['Anna']), alerts }]);
    await p.goto(`${BASE}summit8000/?embed=panel&panel=${part}&bridge=none`); await p.evaluate(() => window.__summit.ready); await settle(p, 800);
    check(`docked ${part}: the emergency flag is at the top, in view`, /emergency flag in the tracker file/i.test(await text(p, sel)) && await onScreen(p, part === 'left' ? '.live-sos__h' : '.live-fit__go'), await text(p, sel));
    await shot(p, `26-docked-${part}.png`);
    check(`docked ${part}: no errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  }
});
