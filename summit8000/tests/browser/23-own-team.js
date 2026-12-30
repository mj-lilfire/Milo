// Live with the user's own team: entering people, oxygen and a turnaround in place of the sample; what
// is not entered is never filled in; the real clock; the log kept in this browser and cleared only
// after a question; the expedition file; the tracker import button; and the same on a phone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check, open, boot, goView, selectRoute, settle, shot, strayValues, run } from './lib.js';

const panel = (page) => page.locator('#view .live-own');
const press = (page, name) => panel(page).getByRole('button', { name, exact: true }).click();
const field = (page, name) => panel(page).locator(`[name="${name}"]`);
const state = (page) => page.evaluate(() => { const s = window.__summit.store.get(); return { now: s.now, real: s.clockReal === true, sample: s.sampleData, team: s.scenario.team.map((t) => `${t.number} ${t.name}${t.entered ? '*' : ''}`), push: s.scenario.own?.push ?? null, log: s.scenario.log.length }; });
const row = async (page, name) => { await settle(page, 150); return page.locator('.live-member', { hasText: name }).innerText(); };
const side = async (page) => { await settle(page, 150); return (await page.locator('.live__side').innerText()).replace(/\s+/g, ' '); };
const kept = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('summit8000.expedition.v1') ?? 'null'));
const small = (page) => page.evaluate(() => [...document.querySelectorAll('#view .live-own button, #view .live-own input:not([type=file]), #view .live-own select, #view .live-own summary, #view .live__teamacts button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5); }).map((e) => `${e.tagName} ${e.name || e.textContent}`));
const inside = (page) => panel(page).evaluate((n) => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && n.scrollWidth <= n.clientWidth + 1; });

async function addPerson(page, { name, number, role = '', status, at }) {
  await press(page, 'Add a person');
  await field(page, 'name').fill(name);
  if (number) await field(page, 'number').fill(String(number));
  await field(page, 'role').fill(role);
  await field(page, 'status').selectOption(status);
  if (at) await field(page, 'holdingAt').selectOption(at);
}

run('own team', async (browser) => {
  const { page, context, errors } = await open(browser, { width: 1440, height: 900 });
  const sent = [];
  page.on('request', (r) => { if (/Anna|Bela|11%3A30/.test(r.url() + (r.postData() ?? ''))) sent.push(r.url()); });
  await boot(page, 'live');
  await settle(page, 900);
  // The times below are written for 06:37 at Everest, whatever hour the sample opens at.
  await page.evaluate(() => window.__summit.store.set({ now: '2027-05-20T00:52:00.000Z' }));
  await settle(page, 300);

  // ---- the way in ----
  check('Team and turnaround, and Import tracker, are labelled buttons in view', await page.getByRole('button', { name: 'Team and turnaround' }).isVisible() && await page.getByRole('button', { name: 'Import tracker' }).isVisible());
  check('the real clock is not offered over the sample alone', await page.getByRole('button', { name: 'Use the time now' }).count() === 0);
  await page.getByRole('button', { name: 'Set the turnaround' }).click();
  const blank = await panel(page).locator('input, select').evaluateAll((ns) => ns.map((n) => [n.name, n.value, n.placeholder ?? '']));
  check('no field of the turnaround shows a value or a suggestion', blank.length >= 9 && blank.every(([, v, p]) => v === '' && p === ''), JSON.stringify(blank));
  await page.keyboard.press('Escape');
  check('Escape closes the panel and focus goes back', await panel(page).isHidden() && await page.evaluate(() => document.activeElement.textContent) === 'Set the turnaround');

  // ---- one person of the user's own ----
  await page.getByRole('button', { name: 'Team and turnaround' }).click();
  await addPerson(page, { name: 'Anna', role: 'Leader', status: 'climbing' });
  check('the oxygen of a new person is empty', (await panel(page).locator('[name="bottles"], [name="litresEach"], [name="flowLpm"], [name^="startedAt"]').evaluateAll((ns) => ns.every((n) => n.value === '' && !n.placeholder))));
  await field(page, 'number').fill('3');
  await press(page, 'Save this person');
  check('a number already taken is refused, in words, at its field', /Not saved\. Number 3 is taken/.test(await panel(page).innerText()) && await page.evaluate(() => document.activeElement.name) === 'number');
  await field(page, 'number').fill('6');
  await press(page, 'Save this person');
  check('the panel says the team is a mix', /A mix: 1 entered by you, 5 still sample/.test(await panel(page).innerText()));
  await page.keyboard.press('Escape');
  await settle(page, 300);
  const mixText = (await page.locator('.live__rail').innerText()).replace(/\s+/g, ' '), t1 = await side(page);
  check('so does the heading, and each row says which it is', /Mix: 1 yours, 5 sample/.test(mixText) && /Entered by you/.test(await row(page, 'Anna')) && /Sample/i.test(await row(page, 'Lead guide')), mixText.slice(0, 160));
  check('the sample turnaround is gone at once: "No turnaround time entered", no countdown, no margin for anyone', /No turnaround time entered/.test(t1) && !/11:00/.test(t1) && !/before|after|median/.test(t1.replace(/not a guaranteed.*/, '')), t1.slice(0, 260));
  const anna = await page.locator('.live-member', { hasText: 'Anna' }).evaluate((li) => [...li.querySelectorAll('.live-member__cell')].map((c) => [...c.childNodes].filter((n) => !n.classList?.contains('sr')).map((n) => n.textContent).join('')));
  check('with no tracker: a dash for oxygen, a dash for the height, "No fix", each in its own column, and no marker', anna.join('|') === '\u2013|\u2013|No fix' && await page.locator('.tv-mk .tv-mk__dot', { hasText: /^6$/ }).count() === 0, anna.join('|'));

  // ---- the whole team, with oxygen ----
  await page.getByRole('button', { name: 'Team and turnaround' }).click();
  await press(page, 'Take out all sample people');
  check('taking out the sample people can be undone', (await state(page)).team.join() === '6 Anna*');
  await press(page, 'Undo');
  check('and Undo brings them back', (await state(page)).team.length === 6);
  await press(page, 'Take out all sample people');
  await addPerson(page, { name: 'Bela', number: 2, role: 'Climber', status: 'holding', at: 'c4' });
  await field(page, 'bottles').fill('2'); await field(page, 'litresEach').fill('1200'); await field(page, 'flowLpm').fill('2');
  await press(page, 'Add a reading');
  await field(page, 'readings-date').fill('2027-05-20'); await field(page, 'readings-time').fill('06:07'); await field(page, 'readings-litres').fill('9000');
  await press(page, 'Save this person');
  check('a reading above what the bottles hold is refused', /more than the bottles hold/.test(await panel(page).innerText()));
  await field(page, 'readings-litres').fill('1500');
  await press(page, 'Save this person');
  await page.keyboard.press('Escape');
  await page.locator('.live-member__head', { hasText: 'Bela' }).click();
  const bela = (await row(page, 'Bela')).replace(/\s+/g, ' ');
  check('the user\u2019s own oxygen gives a range, from the last reading, said to be entered', /50\u201355%/.test(bela) && /Last oxygen reading: 1,500 L at 06:07, entered by you/.test(bela) && /not a guaranteed floor/.test(bela), bela.slice(0, 320));
  check('the team is all the user\u2019s own, and Sample data stays only for the forecast', (await state(page)).team.join() === '6 Anna*,2 Bela*' && (await state(page)).sample === true && /Entered by you/.test(await page.locator('.live__teamhead').innerText()));

  // ---- turnaround ----
  await page.getByRole('button', { name: 'Set the turnaround' }).click();
  await field(page, 'turnaroundAt-date').fill('2027-05-20');
  await press(page, 'Save');
  check('half a time is refused', /needs both a date and a time/.test(await panel(page).innerText()));
  await field(page, 'turnaroundAt-time').fill('11:30'); await field(page, 'place').selectOption('anywhere'); await field(page, 'setBy').fill('Anna');
  await press(page, 'Save');
  await shot(page, '22-turnaround.png');
  await page.keyboard.press('Escape');
  const t2 = await side(page);
  check('the turnaround is the user\u2019s: time, who set it and when, by which clock, and where it applies', /4:53/.test(t2) && /until 11:30 NPT/.test(t2) && /Entered by you/i.test(t2) && /Set by Anna, 06:37 \(scenario clock\)/.test(t2) && /wherever the team is/.test(t2), t2.slice(0, 300));
  check('without a planned start and hours no arrival is worked out, and it says what is missing', /No arrival times are worked out for your people: no planned start, start place, target or planned hours entered/.test(t2));

  // ---- a tracker, and an arrival only from the user's own plan ----
  await page.getByRole('button', { name: 'Import tracker' }).click();
  check('Import tracker opens the import with focus in it', await page.locator('#live-imp-member').isVisible() && await page.evaluate(() => document.activeElement.id) === 'live-imp-member');
  const now = Date.parse((await state(page)).now);
  const fixes = await page.evaluate((t) => { const r = window.__summit.store.get().route, w = (id) => r.waypoints.find((x) => x.id === id), a = w('c4'), b = w('balcony'); return JSON.stringify({ type: 'FeatureCollection', features: [90, 60, 30, 5].map((m, i) => ({ type: 'Feature', properties: { time: new Date(t - m * 60000).toISOString() }, geometry: { type: 'Point', coordinates: [a.lon + (b.lon - a.lon) * (0.2 + i * 0.2), a.lat + (b.lat - a.lat) * (0.2 + i * 0.2), 8000 + i * 60] } })) }); }, now);
  await page.selectOption('#live-imp-member', { label: 'Anna' });
  await page.fill('#live-imp-text', fixes);
  await page.getByRole('button', { name: 'Import fixes' }).click();
  await settle(page, 400);
  const t2b = await side(page);
  check('an imported track gives the person a marker; still no arrival', await page.locator('.tv-mk .tv-mk__dot', { hasText: /^6$/ }).count() === 1 && /no projection: no planned start/.test(t2b), t2b.slice(0, 300));
  await page.getByRole('button', { name: 'Set the turnaround' }).click();
  await field(page, 'startAt-date').fill('2027-05-20'); await field(page, 'startAt-time').fill('04:00'); await field(page, 'startPlace').selectOption('c4'); await field(page, 'target').selectOption('summit'); await field(page, 'plannedHours').fill('9');
  await press(page, 'Save'); await page.keyboard.press('Escape');
  const t3 = await side(page);
  check('with all of them entered the arrival is a range against the user\u2019s own turnaround', /Anna \d\d:\d\d\u2013\d\d:\d\d median/.test(t3) && /(before|after)/.test(t3) && !/No arrival times are worked out/.test(t3), t3.slice(0, 360));
  await shot(page, '23-own-team.png');
  // A long name, and an arrival on the next day: every figure still whole.
  const cutAt = (pg) => pg.evaluate(() => { const box = document.querySelector('.live-turn__table').closest('.live__well').getBoundingClientRect(); return [...document.querySelectorAll('.live-turn__table th, .live-turn__table td')].filter((c) => c.getBoundingClientRect().right > box.right + 0.5 || c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent); });
  await page.getByRole('button', { name: 'Team and turnaround' }).click();
  await panel(page).getByRole('button', { name: 'Change Anna' }).click(); await field(page, 'name').fill('Annabella Montgomery-Featherstonehaugh'); await press(page, 'Save this person');
  await panel(page).locator('[data-own="turn"]').click(); await field(page, 'plannedHours').fill('30'); await press(page, 'Save'); await page.keyboard.press('Escape');
  const longSide = await side(page);
  check('a long name and an arrival on another day cut nothing', (await cutAt(page)).length === 0 && /FRI 21/i.test(longSide), (await cutAt(page)).join(' | '));
  await page.getByRole('button', { name: 'Team and turnaround' }).click();
  await panel(page).getByRole('button', { name: /^Change Annabella/ }).click(); await field(page, 'name').fill('Anna'); await press(page, 'Save this person');
  await panel(page).locator('[data-own="turn"]').click(); await field(page, 'plannedHours').fill('9'); await press(page, 'Save'); await page.keyboard.press('Escape');
  const stray = await strayValues(page);
  check('no value written out as "null", "undefined" or "NaN"', stray.length === 0, stray.slice(0, 3).join('; '));

  // ---- the log ----
  await page.click('.live__side [data-seg="log"]');
  await page.fill('#live-log-text', 'On the scenario clock'); await page.getByRole('button', { name: 'Add log entry' }).last().click();
  await page.click('.live__side [data-seg="turn"]');

  // ---- the real clock ----
  await page.getByRole('button', { name: 'Use the time now' }).click();
  await settle(page, 300);
  const r1 = await state(page), t4 = await side(page);
  check('the real clock is the time now, and says so in the bar and in the panel', r1.real && Math.abs(Date.parse(r1.now) - Date.now()) < 15000 && /time now/i.test(await page.locator('#clock').innerText()) && /The clock is the real time/.test(t4) && /still the sample, for other dates/.test(t4), JSON.stringify(r1));
  check('the fixes of another date are not taken for the present: no fix, or a stale one, and no arrival', !/median/.test(t4) && /(No fix|Stale)/i.test(await row(page, 'Anna')), (await row(page, 'Anna')).replace(/\s+/g, ' ').slice(0, 200));
  await page.waitForFunction((was) => window.__summit.store.get().now !== was, r1.now, { timeout: 15000 });
  check('it goes on by itself', true);
  await page.click('.live__side [data-seg="log"]');
  await page.fill('#live-log-text', 'On the real clock'); await page.getByRole('button', { name: 'Add log entry' }).last().click();
  await settle(page, 200);
  const logText = (await page.locator('.live-log').innerText()).replace(/\s+/g, ' ');
  check('entries of the two clocks are told apart', /On the scenario clock Expedition leader \u00b7 entered by you \u00b7 scenario clock/.test(logText) && /On the real clock Expedition leader \u00b7 entered by you \u00b7 real time, \w/.test(logText), logText);

  // ---- a reload, another route, and nothing sent ----
  await page.reload(); await page.evaluate(() => window.__summit.ready); await page.waitForSelector('.live-member'); await settle(page, 600);
  const r2 = await state(page);
  check('team, turnaround, log and the choice of clock survive a reload', r2.team.join() === '6 Anna*,2 Bela*' && r2.push.plannedHours === 9 && r2.log === 2 && r2.real && Math.abs(Date.parse(r2.now) - Date.now()) < 20000, JSON.stringify(r2));
  await selectRoute(page, 'k2', 'k2-abruzzi'); await settle(page, 500);
  check('another route has its sample, on the scenario clock', (await state(page)).team.every((t) => !t.includes('*')) && !(await state(page)).real);
  await selectRoute(page, 'everest', 'everest-south-col'); await settle(page, 500);
  check('and coming back finds the team again', (await state(page)).team.join() === '6 Anna*,2 Bela*');
  await goView(page, 'view3d'); await settle(page, 600);
  await page.click('.fly__share'); await page.click('[data-share="link"]');
  check('no name, time or note goes into a link', !/Anna|Bela|11:30/.test(await page.locator('#fly-link').inputValue()));
  await page.keyboard.press('Escape');
  await goView(page, 'live'); await settle(page, 500);
  await page.click('.live__side [data-seg="turn"]');
  await page.getByRole('button', { name: 'Go back to the scenario clock' }).click();
  check('one press goes back to the scenario clock', !(await state(page)).real && (await state(page)).now.startsWith('2027-05-20') && /No turnaround|until 11:30/.test(await side(page)));

  // ---- the file ----
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'summit8000-own-'));
  await page.getByRole('button', { name: 'Team and turnaround' }).click();
  await panel(page).locator('[data-own="file"]').click();
  check('the file part says what names go in', /will hold 2 names of people and 2 log entries/.test(await panel(page).innerText()));
  const [d] = await Promise.all([page.waitForEvent('download'), press(page, 'Save this expedition to a file')]);
  const to = path.join(dir, d.suggestedFilename()); await d.saveAs(to);
  check('the expedition is saved as one file', /^summit8000-expedition-everest-south-col-\d{4}-\d\d-\d\d\.json$/.test(d.suggestedFilename()) && JSON.parse(fs.readFileSync(to, 'utf8')).members.length === 2);

  // ---- clearing ----
  await panel(page).locator('[data-own="team"]').click();
  const before = JSON.stringify((await kept(page)).routes['everest-south-col'].members);
  await press(page, 'Clear and go back to the sample');
  const c1 = await state(page);
  check('one press clears the team and the turnaround and the sample is back; the log stays', c1.team.length === 5 && c1.team.every((t) => !t.includes('*')) && c1.push === null && (await kept(page)).routes['everest-south-col'].log.length === 2);
  await press(page, 'Undo');
  check('and one Undo puts them back', JSON.stringify((await kept(page)).routes['everest-south-col'].members) === before && (await state(page)).push?.plannedHours === 9);
  await press(page, 'Clear and go back to the sample');
  await panel(page).locator('[data-own="file"]').click();
  await panel(page).locator('input[type="file"]').setInputFiles(to); await panel(page).getByRole('heading', { name: 'What is in the file' }).waitFor();
  check('a load shows first what is in the file', /2 people, a turnaround time, 2 log entries, saved/.test(await panel(page).innerText()) && (await state(page)).team.length === 5);
  await press(page, 'Load it');
  check('and then puts it in place, with no log entry twice', (await state(page)).team.join() === '6 Anna*,2 Bela*' && (await state(page)).log === 2);
  check('the panel stands whole on the screen, its controls 44 px', await inside(page) && (await small(page)).length === 0, (await small(page)).join('; '));
  await page.keyboard.press('Escape');
  fs.rmSync(dir, { recursive: true, force: true });
  await page.click('.live__side [data-seg="log"]');
  await page.getByRole('button', { name: 'Clear the log' }).click();
  check('clearing the log asks first and names what goes', /Clear your 2 entries on this route\? This cannot be undone/.test(await page.locator('.live-log__ask').innerText()) && (await state(page)).log === 2);
  await page.getByRole('button', { name: 'Keep the log' }).click();
  check('Keep the log keeps it', (await state(page)).log === 2 && await page.locator('.live-log__ask').isHidden());
  await page.getByRole('button', { name: 'Clear the log' }).click(); await page.click('[data-log-clear]');
  check('and only the answer clears it', (await state(page)).log === 0 && (await kept(page)).routes['everest-south-col'].log.length === 0);
  check('nothing the user entered was sent anywhere', sent.length === 0, sent.join());
  check('no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
  await context.close();

  // ---- phone ----
  for (const [w, h] of [[390, 844], [360, 740]]) {
    const { page: p, errors: e, context: c } = await open(browser, { width: w, height: h });
    await boot(p, 'live'); await settle(p, 800);
    await p.locator('.sheet__grip').focus(); await p.keyboard.press('End');
    await p.getByRole('button', { name: 'Team and turnaround' }).click();
    check(`phone ${w}: the panel stands whole over the page, controls 44 px`, await inside(p) && (await small(p)).length === 0, (await small(p)).join('; '));
    await addPerson(p, { name: 'Anna', number: 9, status: 'climbing' });
    check(`phone ${w}: the form of a person fits`, await inside(p) && (await small(p)).length === 0, (await small(p)).join('; '));
    await press(p, 'Save this person'); await p.keyboard.press('Escape'); await settle(p, 300);
    check(`phone ${w}: nothing stands out at the side, and the turnaround is said to be missing`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.sheet *')].every((n) => n.getBoundingClientRect().right <= innerWidth + 1)) && /No turnaround time entered/.test(await p.locator('.sheet').innerText()));
    if (w === 390) await shot(p, '22-own-phone.png');
    check(`phone ${w}: no errors`, e.length === 0, e.join(' | '));
    await c.close();
  }

  // ---- docked panels show what was entered and offer no entry of their own ----
  {
    const { page: p, errors: e, context: c } = await open(browser, { width: 340, height: 700 });
    await p.addInitScript(() => localStorage.setItem('summit8000.expedition.v1', JSON.stringify({ version: 1, routes: { 'everest-south-col': { members: [{ id: 'own-1', name: 'Anna', role: '', number: 1, replaces: 'lead', status: 'climbing', holdingAt: null, oxygen: null }], removed: [], push: null, clock: 'real', log: [] } } })));
    await p.goto(`${process.env.BASE ?? 'http://127.0.0.1:8747/'}summit8000/?embed=panel&panel=left&bridge=none`); await p.evaluate(() => window.__summit.ready); await p.waitForSelector('.live-member');
    check('a docked panel shows the entered person and no buttons that would not reach its siblings', /Anna/.test(await p.locator('.live__rail').innerText()) && await p.getByRole('button', { name: 'Team and turnaround' }).count() === 0 && !(await state(p)).real);
    check('docked: no errors', e.length === 0, e.join(' | '));
    await c.close();
  }
});
