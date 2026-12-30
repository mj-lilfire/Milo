// Live view: scenario clock, decision log and export, KML import, wind limit, layers.
import fs from 'node:fs';
import { check, open, boot, memberRow, liveTab, openWind, settle, canvasPixels, gridDiff, shot, run } from './lib.js';

// Three fixes between the Balcony and the South Summit. The import checks set the scenario
// clock to 2027-05-20 01:05 UTC (06:50 NPT), five minutes after the last of them, so they do
// not depend on where the sample scenario's own clock happens to sit.
const fix = (when, lat, lon, ele) => `<Placemark><TimeStamp><when>${when}</when></TimeStamp><ExtendedData>
<Data name="Latitude"><value>${lat}</value></Data><Data name="Longitude"><value>${lon}</value></Data>
<Data name="Elevation"><value>${ele} m from MSL</value></Data><Data name="Valid GPS Fix"><value>True</value></Data>
</ExtendedData><Point><coordinates>${lon},${lat},${ele}</coordinates></Point></Placemark>`;
const KML = `<?xml version="1.0" encoding="utf-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Folder>
${fix('2027-05-20T00:40:00Z', 27.9820, 86.9285, 8430)}
${fix('2027-05-20T00:50:00Z', 27.9830, 86.9279, 8500)}
${fix('2027-05-20T01:00:00Z', 27.9840, 86.9272, 8580)}
</Folder></Document></kml>`;

// Each row is opened in turn: closed, it shows the place and the range; opened, the height and the rest.
const team = async (page) => {
  const before = await page.evaluate(() => window.__summit.store.get().selectedMemberId);
  const out = {};
  for (const id of await page.locator('.live-member__head').evaluateAll((els) => els.map((e) => e.dataset.memberId))) {
    await memberRow(page, id);
    out[id] = await page.evaluate((mid) => { const li = document.querySelector(`.live-member__head[data-member-id="${mid}"]`).closest('li'); return { where: li.querySelector('.live-member__where')?.textContent ?? '', src: li.querySelector('.live-member__src')?.textContent ?? '', text: li.innerText }; }, id);
  }
  await page.evaluate((mid) => window.__summit.store.set({ selectedMemberId: mid }), before);
  return out;
};
const turnaround = (page) => page.evaluate(() => ({
  big: document.querySelector('.live-turn__big')?.textContent ?? '',
  unit: document.querySelector('.live-turn__unit')?.textContent ?? '',
  rows: [...document.querySelectorAll('.live-turn__table tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ')),
}));

run('live view', async (browser) => {
  const { page, errors } = await open(browser);
  await boot(page, 'live');
  await settle(page, 1000);
  check('at rest the wind strip is slim: the wind with its range and a sample label, the chart closed', await page.locator('.live__chart').isHidden() && /\d+.\d+ km\/h/.test(await page.locator('.live__band').innerText()) && /sample data/i.test(await page.locator('.live__band').innerText()));
  const closed = await page.locator('.live-member').first().innerText();
  // A figure under another figure's heading is worse than none: with a value missing, each cell keeps its place.
  const columns = () => page.evaluate(() => {
    const right = (e) => e.getBoundingClientRect().right;
    const heads = [...document.querySelector('.live-team__cols').children].slice(1).map(right);
    return [...document.querySelectorAll('.live-member__head')].map((h) => {
      const cells = ['o2', 'alt', 'age'].map((k) => h.querySelector(`.live-member__cell--${k}`));
      return { id: h.dataset.memberId, text: cells.map((c) => c?.textContent ?? 'MISSING'), off: cells.map((c, i) => (c ? Math.round(Math.abs(right(c) - heads[i])) : 999)) };
    });
  });
  await page.evaluate(() => { window.__kept = window.__summit.store.get().scenario; });
  for (const [what, change] of [['all present', null], ['no fix', 'fix'], ['no oxygen', 'oxygen'], ['neither', 'both']]) {
    await page.evaluate((c) => {
      const { store } = window.__summit, sc = structuredClone(window.__kept), id = sc.team[0].id;
      if (c === 'fix' || c === 'both') for (const k of Object.keys(sc)) if (/fix/i.test(k) && sc[k]?.[id]) sc[k][id] = [];
      if (c === 'oxygen' || c === 'both') { sc.team[0].oxygen = null; for (const m of sc.plan?.team ?? []) if (m.id === id) m.oxygen = null; if (sc.oxygenLog?.[id]) sc.oxygenLog[id] = []; }
      store.set({ scenario: sc });
    }, change);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await settle(page, 400);
      if (width === 390) await liveTab(page, 'Team').catch(() => {});
      const rows = await columns();
      check(`team rows, ${what}, ${width} px: oxygen, height and last fix stand under their own headings`, rows.length === 5 && rows.every((r) => r.off.every((d) => d <= 2)), JSON.stringify(rows.filter((r) => r.off.some((d) => d > 2)).concat(rows.slice(0, 1))));
      const [o2, alt, age] = rows[0].text;
      check(`team rows, ${what}, ${width} px: a missing figure is a dash, said in words to a screen reader`,
        (/fix|both/.test(change ?? '') ? /^height \u2013not known$/.test(alt) && /No fix/.test(age) : /\d m$/.test(alt)) && (/oxygen|both/.test(change ?? '') ? /^oxygen left \u2013/.test(o2) : /%$/.test(o2)), JSON.stringify(rows[0].text));
      if (/fix|both/.test(change ?? '')) check(`team rows, ${what}, ${width} px: a member with no position data is not called Imported or Sample`, !/imported|sample/i.test(await page.locator('.live-member__head').first().locator('.live-member__src').textContent()));
      if (width === 1440 && change === 'fix') await shot(page, '03-live-no-fix.png');
    }
  }
  await page.evaluate(() => window.__summit.store.set({ scenario: window.__kept }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, 400);
  check('a closed climber row gives name, oxygen, height and fix age, and the team is marked sample', /Lead guide/.test(closed) && /\d+.\d+%/.test(closed) && /\d,\d{3} m/.test(closed) && /\d+ min/.test(closed) && await page.locator('.live__teamhead .glass-label-safety').isVisible(), closed.replace(/\s+/g, ' '));
  await openWind(page);

  // ---- scenario clock ----
  const t0 = await team(page), ta0 = await turnaround(page);
  const clock0 = await page.locator('#clock').innerText();
  const now0 = await page.evaluate(() => window.__summit.store.get().now);
  check('five members are listed, each labelled Sample', Object.keys(t0).length === 5 && Object.values(t0).every((m) => /sample/i.test(m.src)), Object.keys(t0).join(','));
  check('turnaround shows a countdown and a margin with its range per climber',
    /^\d+:\d\d$/.test(ta0.big) && ta0.rows.length >= 3 && ta0.rows.every((r) => /(before|after)/.test(r) && / to /.test(r)), `${ta0.big} ${ta0.unit} | ${ta0.rows[0]}`);

  await page.getByRole('button', { name: 'Clock back one hour' }).click();
  await settle(page, 300);
  const t1 = await team(page), ta1 = await turnaround(page);
  const now1 = await page.evaluate(() => window.__summit.store.get().now);
  check('clock back one hour moves the store clock by 60 min', Date.parse(now0) - Date.parse(now1) === 3600000, `${now0} -> ${now1}`);
  check('top-bar clock follows the scrubber', await page.locator('#clock').innerText() !== clock0);
  const moved = ['lead', 'climber-a', 'climber-b'].filter((id) => t0[id].where !== t1[id].where);
  check('scrubbing changes the climbing members\u2019 positions', moved.length === 3, `lead: "${t0.lead.where}" -> "${t1.lead.where}"`);
  check('scrubbing changes the turnaround countdown', ta0.big !== ta1.big, `${ta0.big} -> ${ta1.big}`);
  check('scrubbing changes the projected margins', ta0.rows.join('|') !== ta1.rows.join('|'), `${ta0.rows[2]} -> ${ta1.rows[2]}`);
  const mk0 = await page.locator('.tv-mk').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join('|'));

  // The range input itself, by keyboard. The first key press snaps to the slider's
  // ten-minute grid; each press after that is one ten-minute step.
  await page.locator('#live-clock').focus();
  await page.keyboard.press('ArrowRight');
  const snapped = await page.evaluate(() => window.__summit.store.get().now);
  await page.keyboard.press('ArrowRight');
  await settle(page, 300);
  const now2 = await page.evaluate(() => window.__summit.store.get().now);
  check('the clock slider steps ten minutes per arrow key', Date.parse(now2) - Date.parse(snapped) === 600000 && Date.parse(snapped) > Date.parse(now1), `${now1} -> ${snapped} -> ${now2}`);
  const mk1 = await page.locator('.tv-mk').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join('|'));
  check('member markers on the terrain move with the clock', mk0 !== mk1);

  // Far past turnaround the countdown reads "past", in words.
  for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Clock forward one hour' }).click();
  await settle(page, 300);
  const ta2 = await turnaround(page);
  check('after the turnaround time the countdown says "past" in text', /past/.test(ta2.unit), ta2.unit);
  await page.getByRole('button', { name: 'Reset clock' }).click();
  await settle(page, 300);
  check('Reset clock returns to the scenario time', await page.evaluate(() => window.__summit.store.get().now) === now0);
  check('positions return with the clock', (await team(page)).lead.where === t0.lead.where);

  // ---- selecting a member ----
  await page.locator('.live-member__head[data-member-id="climber-b"]').click();
  await settle(page, 300);
  check('selecting a member sets it in the store and on its button',
    await page.evaluate(() => window.__summit.store.get().selectedMemberId) === 'climber-b'
    && await page.locator('.live-member__head[data-member-id="climber-b"]').getAttribute('aria-pressed') === 'true');

  // ---- layers ----
  const before = await canvasPixels(page);
  await page.locator('.live__layers').getByRole('button', { name: 'Route' }).click();
  await settle(page, 500);
  const noRoute = await canvasPixels(page);
  check('Route layer button toggles the route line on the terrain',
    await page.evaluate(() => window.__summit.store.get().layers.route) === false && gridDiff(before, noRoute) > 0.001, `changed cells ${(gridDiff(before, noRoute) * 100).toFixed(2)} %`);
  await page.locator('.live__layers').getByRole('button', { name: 'Route' }).click();
  await page.locator('.live__layers').getByRole('button', { name: 'Wind' }).click();
  await settle(page, 400);
  const wind = await page.locator('.tv__wind').innerText();
  check('Wind layer shows the summit wind with its range and a sample label', /km\/h/.test(wind) && /\d+\D+\d+/.test(wind) && /sample/i.test(wind), wind.replace(/\n/g, ' '));

  // ---- decision log ----
  await liveTab(page, 'log');
  const logCount = await page.locator('.live-log > li').count();
  const entry = 'Fixed ropes checked to the Balcony; holding the turnaround time.';
  await page.fill('#live-log-text', entry);
  await page.fill('#live-log-author', 'Test leader');
  await page.getByRole('button', { name: 'Add log entry' }).click();
  await settle(page, 200);
  const logText = await page.locator('.live-log').innerText();
  check('a new decision-log entry is appended with its author', await page.locator('.live-log > li').count() === logCount + 1 && logText.includes(entry) && logText.includes('Test leader'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export log (JSON)' }).click()]);
  const file = await download.path();
  const body = fs.readFileSync(file, 'utf8');
  let parsed = null;
  try { parsed = JSON.parse(body); } catch { /* reported below */ }
  check('the log exports as a JSON file named for the route', parsed !== null && /^decision-log-everest-south-col\.json$/.test(download.suggestedFilename()), download.suggestedFilename());
  check('the export holds the new entry, its author and a time', body.includes(entry) && body.includes('Test leader') && /2027-05-2\dT/.test(body));
  await page.fill('#live-log-text', '   ');
  await page.getByRole('button', { name: 'Add log entry' }).click();
  check('an empty entry is not added', await page.locator('.live-log > li').count() === logCount + 1);

  // ---- KML import ----
  await page.evaluate(() => window.__summit.store.set({ now: '2027-05-20T01:05:00.000Z' }));
  await settle(page, 300);
  const tBase = await team(page);
  await page.getByRole('button', { name: 'Tracking, import and waypoints' }).click();
  await page.locator('.live-import > summary').click();
  await page.selectOption('#live-imp-member', 'climber-a');
  await page.fill('#live-imp-text', 'this is not a track');
  await page.getByRole('button', { name: 'Import fixes' }).click();
  check('text that is not KML or GeoJSON is refused with a reason', /Not imported/.test(await page.locator('.live-import__status').innerText()));
  check('a refused import changes no label', Object.values(await team(page)).every((m) => /sample/i.test(m.src)));

  await page.fill('#live-imp-text', KML);
  await page.getByRole('button', { name: 'Import fixes' }).click();
  await settle(page, 400);
  const status = await page.locator('.live-import__status').innerText();
  check('three KML fixes are imported for Climber A', /3 fixes imported for Climber A/.test(status), status.replace(/\n/g, ' ').slice(0, 140));
  const t3 = await team(page);
  check('Climber A is now labelled Imported, not Sample', /imported/i.test(t3['climber-a'].src) && !/sample/i.test(t3['climber-a'].src), t3['climber-a'].src);
  const others = ['lead', 'climber-b', 'support', 'base'];
  check('the other four members keep their Sample label', others.every((id) => /sample/i.test(t3[id].src) && !/imported/i.test(t3[id].src)), others.map((id) => t3[id].src).join(','));
  check('Climber A\u2019s position now comes from the imported fixes', t3['climber-a'].where !== tBase['climber-a'].where && /Last fix 06:45/.test(t3['climber-a'].text), t3['climber-a'].where);
  check('the other members\u2019 positions are unchanged', others.every((id) => t3[id].where === tBase[id].where));
  check('the top-bar Sample data chip stays while other parts are sample',
    await page.locator('#sample-chip').isVisible() && /Still sample data/.test(status) && await page.evaluate(() => window.__summit.store.get().sampleData) === true);
  check('Climber A\u2019s oxygen log is still marked as sample', /Oxygen flow log is still sample data/.test(t3['climber-a'].text));
  // A feed with no emergency flag says nothing about an emergency: said at the import and beside the member.
  check('the import status carries the warning that SOS-mode messages may be missing from a feed',
    /Emergency flag: .*SOS mode are left out of these feeds.*must never be read as "no emergency"/.test(status.replace(/\n/g, ' ')) && await page.locator('.live-import__status [data-emergency-note]').isVisible());
  const noFlag = page.locator('[data-no-flag-note]');
  check('the imported member\u2019s card says a missing flag is not "no emergency"; sample members carry no such line',
    await noFlag.count() === 1 && await noFlag.first().isVisible() && /never be read as .no emergency.*SOS-mode messages are left out/.test(await noFlag.first().innerText()));
  await shot(page, '03-live-import.png');

  // ---- wind limit ----
  const note0 = await page.locator('.live__band').innerText();
  const periods0 = await page.locator('.live__chart .band-chart__period').count();
  check('with the sample limit of 50 km/h one candidate window is marked', /1 candidate window/.test(note0) && periods0 === 1, `${periods0} marked`);
  await page.fill('#live-threshold', '20');
  await page.keyboard.press('Tab'); // the limit applies when the field is committed
  await settle(page, 300);
  const note1 = await page.locator('.live__band').innerText();
  check('a 20 km/h limit leaves no candidate window', await page.locator('.live__chart .band-chart__period').count() === 0 && !/1 candidate window/.test(note1), note1.split('\n').pop().slice(0, 140));
  check('the limit is written to the store', await page.evaluate(() => window.__summit.store.get().thresholdKmh) === 20);
  await page.fill('#live-threshold', '90');
  await page.keyboard.press('Tab');
  await settle(page, 300);
  const note2 = await page.locator('.live__band').innerText();
  check('a 90 km/h limit changes the candidate windows again', note2 !== note0 && note2 !== note1 && await page.locator('.live__chart .band-chart__period').count() >= 1, note2.split('\n').pop().slice(0, 140));
  check('windows are called candidate windows and agreement is not presented as confidence', /candidate window/.test(note2) && /not confidence/.test(note2));

  // ---- professional forecast slot ----
  await liveTab(page, 'pro');
  await page.fill('#live-pro', 'Jet moving north Thursday. Summit winds 30-40 km/h easing.');
  check('pasted professional forecast is kept as typed and not interpreted',
    await page.locator('#live-pro').inputValue() === 'Jet moving north Thursday. Summit winds 30-40 km/h easing.'
    && /does not read, check or interpret/.test(await page.locator('.live__side').innerText()));

  check('no console errors or page errors on the live view', errors.length === 0, errors.slice(0, 4).join(' | '));
});
