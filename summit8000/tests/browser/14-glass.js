// The glass shell on Live and Hazards, desktop and phone: text contrast measured from the drawn
// pixels, how much of the map the panels cover, control size, no sideways scroll, the reader's
// panel setting and its saving, the bottom sheet, and no green for hazards, windows or camps.
//
// Contrast: the page is drawn with its text made transparent, and every pixel behind every text
// box is compared with that text's colour. The worst pixel counts. It is done over the terrain
// as drawn, over a pure white scene and over a near-black one, with the blur on, with the blur
// off, and with the tinted and solid settings. GLASS_JSON=<file> writes the figures.
import fs from 'node:fs';
import { APP, check, open, boot, goView, selectRoute, settle, openWind, shot, run } from './lib.js';
import { textBoxes, SCENES, NO_BLUR, worstContrast, coverage, material, smallControls, sideways } from './glass-measure.js';

const FLOOR = 4.5;
const report = { contrast: {}, coverage: {}, blurred: {} };


/** Text cut off by its own box, or by a panel edge sideways. An ellipsis is a choice and not counted. */
const cutText = (page) => page.evaluate(() => [...document.querySelectorAll('.immersive *, .topbar *')].filter((e) => {
  const cs = getComputedStyle(e), r = e.getBoundingClientRect();
  if (!r.width || cs.textOverflow === 'ellipsis' || cs.clipPath.startsWith('inset(50') || e.closest('svg, .sr, .tv__labels, .strip__panel') || !/hidden|clip/.test(cs.overflowX)) return false;
  return e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('immersive');
}).map((e) => String(e.className).split(' ')[0]));

/** Anything painted green among hazards, windows, camps, people and labels. */
const greens = (page) => page.evaluate(() => {
  const out = new Set();
  const isGreen = (c) => {
    for (const m of String(c).matchAll(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/g)) {
      const [r, g, b, a] = [m[1], m[2], m[3], m[4] ?? 1].map(Number);
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if (a > 0.03 && g === max && max - min > 24 && g - r > 24 && g - b > 12) return true;
    }
    return false;
  };
  for (const e of document.querySelectorAll('#view *, .topbar *')) {
    for (const pseudo of [null, '::before', '::after']) {
      const cs = getComputedStyle(e, pseudo);
      for (const p of ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'fill', 'stroke', 'outlineColor']) if (isGreen(cs[p])) out.add(`${String(e.className?.baseVal ?? e.className).split(' ')[0]} ${p} ${cs[p].slice(0, 60)}`);
    }
  }
  return [...out];
});

/** Waypoint labels: whole inside the window and not under a panel, a note or a button. */
const labelsHidden = (page) => page.evaluate(() => [...document.querySelectorAll('.tv-wp')].flatMap((e) => {
  const name = e.querySelector('.tv-wp__name').textContent, dot = e.querySelector('.tv-wp__dot').getBoundingClientRect();
  if (e.hidden || !dot.width) return [`${name}: not on screen`];
  const x = dot.left + dot.width / 2, y = dot.top + dot.height / 2, top = document.elementFromPoint(x, y);
  if (!top || !top.closest('.tv') || top.closest('.tv__hud, .tv__wind')) return [`${name}: under ${top ? top.className || top.tagName : 'nothing'}`];
  const t = e.querySelector('.tv-wp__text').getBoundingClientRect();
  return t.width && (t.left < -1 || t.right > innerWidth + 1) ? [`${name}: label cut`] : [];
}));

const setReader = (page, value) => page.evaluate((v) => document.querySelector(`[data-reader="${v}"]`).click(), value);

async function contrastSweep(page, name) {
  const boxes = await textBoxes(page);
  const figures = {};
  const runs = [
    ['clear, terrain', 'clear', SCENES.terrain], ['clear without blur, terrain', 'clear', `${SCENES.terrain}${NO_BLUR}`],
    ['clear, white scene', 'clear', SCENES['white scene']], ['clear without blur, white scene', 'clear', `${SCENES['white scene']}${NO_BLUR}`],
    ['clear, black scene', 'clear', SCENES['black scene']],
    ['tinted, white scene', 'tinted', SCENES['white scene']], ['solid, terrain', 'solid', SCENES.terrain],
  ];
  let low = null;
  for (const [label, reader, css] of runs) {
    await setReader(page, reader);
    const r = await worstContrast(page, boxes, css);
    figures[label] = Number(r.min.toFixed(2));
    if (!low || r.min < low.min) low = { ...r, label };
  }
  await setReader(page, 'clear');
  report.contrast[name] = { boxes: low.n, ...figures };
  check(`${name}: every text is at least ${FLOOR}:1 on the pixels behind it, in ${runs.length} scenes and settings`, low.n > 15 && low.min >= FLOOR,
    `worst ${low.min.toFixed(2)} (${low.label}: ${low.low.map((l) => `"${l.text}" ${l.where} ${l.ratio.toFixed(2)}`).join('; ')}); ${low.n} boxes`);
}

async function layoutChecks(page, name, { panels = null } = {}) {
  const cov = await coverage(page);
  report.coverage[name] = { panelsWithoutBars: Number((cov.floating * 100).toFixed(1)), panelsAndBars: Number((cov.panels * 100).toFixed(1)), everything: Number((cov.all * 100).toFixed(1)) };
  if (name.startsWith('Live desktop')) check(`${name}: at least 60 % of the window is clear of everything of ours but the map's own labels`, cov.all <= 0.4, `${(100 - cov.all * 100).toFixed(1)} % clear`);
  if (panels !== null) check(`${name}: the panels leave the map in view (panels at most ${Math.round(panels * 100)} %, with the bars ${Math.round(panels * 100) + 5} %)`, cov.floating <= panels && cov.panels <= panels + 0.05, `panels ${(cov.floating * 100).toFixed(1)} %, with the bars ${(cov.panels * 100).toFixed(1)} %, with buttons, chips and strip ${(cov.all * 100).toFixed(1)} %`);
  const mat = await material(page);
  report.blurred[name] = mat.blurred;
  check(`${name}: at most six blurred surfaces, no glass inside glass, no words on the bare shell`, mat.blurred <= 6 && mat.nested === 0 && mat.bare.length === 0, JSON.stringify(mat));
  const small = await smallControls(page);
  check(`${name}: every control is at least 44 px`, small.length === 0, small.slice(0, 5).join('; '));
  const o = await sideways(page);
  check(`${name}: no sideways scroll`, o.over <= 1 && o.wide.length === 0, JSON.stringify(o));
  const cut = await cutText(page);
  check(`${name}: no text is cut at the side of its box`, cut.length === 0, cut.slice(0, 5).join(', '));
  const green = await greens(page);
  check(`${name}: nothing is green`, green.length === 0, green.slice(0, 4).join(' | '));
}

const hazardsReady = (page) => page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz')?.textContent ?? ''), null, { timeout: 60000 });
const always = (page) => page.evaluate(() => {
  const vis = (s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && Boolean(t && (e.contains(t) || t.contains(e))); };
  return { sample: vis('#sample-chip'), conditions: vis('.hz-conditions__none') && vis('.hz-conditions .ptitle'), none: document.querySelector('.hz-conditions__none')?.textContent };
});

run('glass shell', async (browser) => {
  // ================= the alert bar, in every panel style =================
  for (const [w, h, name] of [[1440, 900, 'desktop'], [390, 844, 'phone 390x844']]) {
    const { page, context } = await open(browser, { width: w, height: h });
    await page.addInitScript(() => localStorage.setItem('summit8000.expedition.v1', JSON.stringify({ version: 1, routes: { 'everest-south-col': { members: ['Anna', 'Bela'].map((n, i) => ({ id: `own-${i + 1}`, number: i + 1, name: n, role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null })), removed: ['lead', 'climber-a', 'climber-b', 'support', 'base'], push: null, clock: 'scenario', log: [],
      alerts: [{ kind: 'sos', member: 'own-1', name: 'Anna', flags: [{ time: '2027-05-20T00:00:00.000Z', event: 'SOS', text: 'help', placed: false, lat: null, lon: null }], total: 1, unread: 1, entries: 4, newest: null, raisedAt: '2027-05-20T00:00:00.000Z', dismissed: null, handled: [] },
        { member: 'own-2', fixTime: '2027-05-20T00:00:00.000Z', altM: 7300, byM: -1082, by: 'section', section: 'Balcony to South Summit', loM: 8382, hiM: 8750, lastFit: null, raisedAt: '2027-05-20T00:00:00.000Z', dismissed: null, handled: [] }] } } })));
    await boot(page, 'live');
    for (const view of ['live', 'view3d', 'plan']) {
      if (view !== 'live') await goView(page, view);
      await settle(page, 1200);
      await layoutChecks(page, `Alert bar, ${view} ${name}`);
      if (view === 'live') { const hid = await labelsHidden(page); check(`Alert bar, ${name}: no waypoint is under a panel`, hid.length === 0, hid.join('; ')); }
      await contrastSweep(page, `Alert bar, ${view} ${name}`);
    }
    await context.close();
  }

  // ================= desktop =================
  {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'live');
    check('the page starts with clear glass and one source of tokens is loaded', await page.evaluate(() => document.documentElement.dataset.glass === 'full' && getComputedStyle(document.documentElement).getPropertyValue('--shell-a').trim() === '0.28'));
    const tints = async (reader) => { await setReader(page, reader); return page.evaluate(() => ['thin', '', 'thick'].map((k) => Number(getComputedStyle(document.documentElement).getPropertyValue(`--well${k ? `-${k}` : ''}-a`)))); };
    const wells = { solid: await tints('solid'), tinted: await tints('tinted'), clear: await tints('clear') };
    check('Clear has lighter wells than Tinted and Solid, whose tints are as approved, and thick wells stay the darkest', [wells.solid, wells.tinted].every((w) => w.join() === '0.542,0.667,0.806') && wells.clear.every((a, i) => a < wells.tinted[i]) && wells.clear[0] < wells.clear[1] && wells.clear[1] < wells.clear[2], JSON.stringify(wells));
    for (const [peak, route] of [['everest', 'everest-south-col'], ['k2', 'k2-abruzzi']]) {
      await selectRoute(page, peak, route);
      await goView(page, 'live');
      await settle(page, 1500);
      await layoutChecks(page, `Live desktop, ${peak}`, { panels: 1 / 3 });
      const hid = await labelsHidden(page);
      check(`Live desktop, ${peak}: no waypoint is under a panel`, hid.length === 0, hid.join('; '));
      check(`Live desktop, ${peak}: Sample data is in view`, (await always(page)).sample);
      await contrastSweep(page, `Live desktop, ${peak}`);
    }
    await shot(page, '14-live-k2.png');
    // Every tab, and a member opened with how it is worked out.
    await openWind(page);
    await page.click('[data-member-id="climber-b"]');
    await page.click('[data-member-how]');
    for (const seg of ['forecast', 'pro', 'log', 'turn']) {
      await page.click(`[data-seg="${seg}"]`);
      if (seg === 'turn') await page.locator('.live__side').getByRole('button', { name: 'How this is worked out' }).first().click();
      await settle(page, 300);
      await contrastSweep(page, `Live desktop, member open, ${seg} tab`);
    }
    const dup = await page.evaluate(() => document.querySelectorAll('.glass-button-primary:not([hidden])').length && [...document.querySelectorAll('.glass-button-primary')].filter((b) => b.getClientRects().length).length);
    check('Live: one primary button is on screen', dup === 1, String(dup));

    await goView(page, 'hazards');
    await hazardsReady(page);
    await settle(page, 900);
    await layoutChecks(page, 'Hazards desktop, table closed', { panels: 0.355 /* the top bar has the word References in it now */ });
    let a = await always(page);
    check('Hazards desktop: "Conditions" is in view and says plainly that none are loaded', a.conditions && a.none === 'No dated conditions are loaded.' && a.sample, JSON.stringify(a));
    await contrastSweep(page, 'Hazards desktop, table closed');
    await page.click('.hz-open');
    await page.click('.hz-table tr[data-section] >> nth=4');
    await settle(page, 1200);
    await layoutChecks(page, 'Hazards desktop, table open');
    a = await always(page);
    check('Hazards desktop, table open: "Conditions" is still in view', a.conditions, JSON.stringify(a));
    await contrastSweep(page, 'Hazards desktop, table open');
    const words = await page.evaluate(() => document.querySelector('.hz').textContent);
    check('Hazards: what has no terrain figures is hatched and named "no data"', /no data/.test(words) && await page.locator('.hz-table .nodata').count() > 0 && await page.evaluate(() => /repeating-linear-gradient/.test(getComputedStyle(document.querySelector('.hz-table .nodata')).backgroundImage)));
    await page.click('.hz-close');
    check('Hazards: the table closes again and focus returns to its button', await page.locator('.hz-full').isHidden() && await page.evaluate(() => document.activeElement.classList.contains('hz-open')));
    await page.click('.hz-toggle[data-class="fall"]');
    await page.click('.hz-toggle[data-class="lee"]');
    await page.click('.tv-wp[data-wp="c4"]');
    await settle(page, 600);
    await layoutChecks(page, 'Hazards desktop, all classes and a point open');
    await contrastSweep(page, 'Hazards desktop, all classes and a point open');

    // ================= Weather and the 3D view =================
    for (const [view, name, tabs] of [['plan', 'Plan', ['nights', 'push', 'team', 'wind', 'options', 'r-altitude', 'r-nights', 'r-team', 'r-summit', 'r-play', 'r-all']], ['replay', 'Replay', ['entry', 'case']], ['weather', 'Weather', ['windows', 'route', 'pressure', 'notes']], ['view3d', '3D view', ['light', 'weather', 'sight', 'notes']]]) {
      if (view === 'plan') await selectRoute(page, 'everest', 'everest-south-col'); // a push whose first legs have durations, so it can be played
      await goView(page, view);
      await settle(page, 1200);
      if (view === 'plan') {
        await layoutChecks(page, 'Plan desktop, not simulated', { panels: 0.47 });
        await contrastSweep(page, 'Plan desktop, not simulated');
        const hid = await labelsHidden(page);
        check('Plan desktop: no waypoint is under a panel', hid.length === 0, hid.join('; '));
        await page.click('#view .pl-night__line >> nth=1');
        await page.click('#view .pl-simulate');
        await page.fill('#view .pl-playback .range', '30');
      }
      for (const tab of tabs) {
        await page.click(`#view [data-seg="${tab}"]`);
        if (tab === 'notes') await page.evaluate(() => { for (const d of document.querySelectorAll('#view .fl-pane details')) d.open = true; });
        await settle(page, 300);
        // Weather is all charts and stands over a dimmed scene; the 3D view leaves the picture clear.
        await layoutChecks(page, `${name} desktop, ${tab} tab`, { panels: { weather: null, view3d: 0.36, replay: 0.51, plan: 0.64 }[view] });
        await contrastSweep(page, `${name} desktop, ${tab} tab`);
      }
      if (view === 'replay') check('Replay desktop: "Reconstruction" is in view in place of Sample data', await page.locator('.rp-ctl .glass-label-safety').isVisible() && !(await always(page)).sample);
      else if (view === 'plan') {
        check('Plan desktop: Sample data, the statement that no verdict is given and "Planned, not tracked" are in view', (await always(page)).sample && await page.locator('#view .plan__intro').isVisible() && await page.locator('#view .pl-playback .glass-label-safety').isVisible());
        await page.click('#view .pl-variantwell .foldbtn');
        await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
        await page.getByRole('button', { name: 'Compare two variants' }).click();
        await page.getByRole('button', { name: 'Compare side by side' }).click();
        await settle(page, 400);
        await layoutChecks(page, 'Plan desktop, comparison', { panels: null });
        await contrastSweep(page, 'Plan desktop, comparison');
      } else check(`${name} desktop: Sample data is in view`, (await always(page)).sample);
      if (view === 'view3d') { const hid = await labelsHidden(page); check('3D view desktop: no waypoint is under a panel', hid.length === 0, hid.join('; ')); }
      await shot(page, `14-${view}.png`);
    }
    await goView(page, 'hazards');
    await hazardsReady(page);
    await settle(page, 600);

    // ---- the strip ----
    await page.locator('.strip summary').click();
    const strip = await page.locator('.strip__panel').innerText();
    check('the credit strip opens to the caption in full, both credits and the page credits', /True vertical scale/.test(strip) && /Citation: Shean/.test(strip) && /Copernicus/.test(strip) && /Open Database Licence/.test(strip) && /generated from slope/.test(strip));
    await contrastSweep(page, 'Hazards desktop, sources open');
    check('no console errors or page errors (desktop)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= the reader's setting =================
  {
    const { page, context, errors } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'live');
    for (const [name, attr] of [['Solid', 'solid'], ['Tinted', 'lite'], ['Clear', 'full']]) {
      if (await page.locator('#reader-pop').isHidden()) await page.click('#reader-btn');
      await page.locator('#reader-pop').getByRole('button', { name }).click();
      check(`panel style ${name} sets data-glass="${attr}"`, await page.evaluate(() => document.documentElement.dataset.glass) === attr);
    }
    await page.locator('#reader-pop').getByRole('button', { name: 'Solid' }).click();
    await page.keyboard.press('Escape');
    check('Escape closes the panel-style menu and returns focus to its button', await page.locator('#reader-pop').isHidden() && await page.evaluate(() => document.activeElement.id) === 'reader-btn');
    const second = await context.newPage();
    await boot(second, 'hazards');
    check('the choice is kept on this device', await second.evaluate(() => document.documentElement.dataset.glass) === 'solid');
    check('solid means no blur at all', (await material(second)).blurred === 0);
    await page.reload();
    await page.evaluate(() => window.__summit.ready);
    check('and survives a reload', await page.evaluate(() => document.documentElement.dataset.glass) === 'solid');
    for (const [q, want] of [['?embed=panel&panel=left', 'solid'], ['?embed=overlay', 'lite']]) {
      await second.goto(`${APP}${q}#/live`);
      await second.evaluate(() => window.__summit.ready);
      check(`${q} starts ${want}, whatever the browser page was set to`, await second.evaluate(() => document.documentElement.dataset.glass) === want);
    }
    check('no console errors or page errors (setting)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await context.close();
  }
  {
    const { page, errors } = await open(browser, { width: 1440, height: 900, init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); } });
    await boot(page, 'live');
    await page.click('#reader-btn');
    await page.locator('#reader-pop').getByRole('button', { name: 'Tinted' }).click();
    check('with storage blocked the setting still works and says it is not saved', await page.evaluate(() => document.documentElement.dataset.glass) === 'lite' && /does not allow saving/.test(await page.locator('#reader-pop').innerText()));
    check('no console errors or page errors (storage blocked)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }
  // ---- the overlay leaves the host's own notes room ----
  {
    const { page } = await open(browser, { width: 1920, height: 1080 });
    for (const view of ['live', 'hazards', 'weather', 'view3d', 'replay', 'plan']) {
      await page.goto('about:blank');
      await page.goto(`${APP}?embed=overlay#/${view}`);
      await page.evaluate(() => window.__summit.ready);
      await settle(page, 900);
      if (view === 'plan') { await page.click('#view .pl-simulate'); await settle(page, 400); }
      const inWay = await page.evaluate(() => [...document.querySelectorAll('.glass, .glass-chip, .glass-plate')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < 900 && r.bottom > innerHeight - 164 + 0.5; }).map((e) => e.className));
      check(`overlay ${view} at 1920x1080: nothing of ours stands in the bottom-left 900 x 140 px, where the host writes its notes`, inWay.length === 0, inWay.join(' | '));
    }
    await page.context().close();
  }

  // ================= phone =================
  for (const [w, h] of [[390, 844], [375, 667], [360, 740]]) {
    const { page, errors } = await open(browser, { width: w, height: h });
    const at = `${w}x${h}`;
    await boot(page, 'live');
    await settle(page, 1200);
    for (const [peak, route] of w === 390 ? [['everest', 'everest-south-col'], ['k2', 'k2-abruzzi']] : [['everest', 'everest-south-col']]) {
      await selectRoute(page, peak, route);
      for (const view of ['live', 'hazards']) {
        await goView(page, view);
        if (view === 'hazards') await hazardsReady(page);
        await settle(page, 900);
        const name = `${view === 'live' ? 'Live' : 'Hazards'} phone ${at}, ${peak}`;
        for (const height of ['low', 'half', 'full']) {
          if (height !== 'low') { await page.getByRole('button', { name: 'Raise the panel' }).click(); await settle(page, 700); }
          check(`${name}: the sheet is at ${height}`, await page.locator('.sheet').getAttribute('data-height') === height);
          await layoutChecks(page, `${name}, sheet ${height}`, { panels: height === 'low' ? (h < 700 ? 0.37 : 1 / 3) : null /* the bars and the two-line head are the same height on a short phone */ });
          if (height !== 'full') {
            const hid = await labelsHidden(page);
            check(`${name}, sheet ${height}: no waypoint, the base camp included, is under the sheet or a note`, hid.length === 0, hid.join('; '));
          }
          const a = await always(page);
          check(`${name}, sheet ${height}: Sample data${view === 'hazards' ? ' and the Conditions heading are' : ' is'} in view`, a.sample && (view === 'live' || a.conditions), JSON.stringify(a));
          if (w === 390 || height === 'half') await contrastSweep(page, `${name}, sheet ${height}`);
        }
        if (w === 390) await shot(page, `14-${view}-phone-${peak}.png`);
      }
    }
    await selectRoute(page, 'everest', 'everest-south-col');
    for (const [view, name] of [['weather', 'Weather'], ['view3d', '3D view'], ['replay', 'Replay'], ['plan', 'Plan']]) {
      await goView(page, view);
      await settle(page, 1000);
      const opens = { weather: 'full', view3d: 'low', replay: 'half', plan: 'half' }[view];
      check(`${name} phone ${at}: the sheet opens ${{ full: 'whole, because the charts are the view', low: 'low, over the picture', half: 'at half height, the map over it' }[opens]}`, await page.locator('.sheet').getAttribute('data-height') === opens);
      for (const height of ['low', 'half', 'full']) {
        await page.locator('.sheet__grip').focus();
        await page.keyboard.press(height === 'full' ? 'End' : 'Home');
        if (height === 'half') await page.keyboard.press('ArrowUp');
        await settle(page, 500);
        await layoutChecks(page, `${name} phone ${at}, sheet ${height}`, { panels: height === 'low' ? (view === 'replay' || view === 'plan' ? { 844: 0.42, 740: 0.49, 667: 0.56 }[h] : h < 700 ? 0.41 : 0.38) : null }); // Replay's low sheet holds the playback bar; // the bars take the same height on a short phone
        check(`${name} phone ${at}, sheet ${height}: ${view === 'replay' ? 'Reconstruction' : 'Sample data'} is in view`, view === 'replay' ? await page.locator('.rp-ctl .glass-label-safety').isVisible() : (await always(page)).sample);
        if (w === 390) await contrastSweep(page, `${name} phone ${at}, sheet ${height}`);
      }
      if (view === 'plan') { await page.click('#view .pl-night__line'); await page.click('#view .pl-simulate'); }
      // Every tab, scrolled to the end of the sheet.
      const planTabs = ['plan', 'nights', 'push', 'team', 'wind', 'options', 'results', 'r-altitude', 'r-nights', 'r-team', 'r-summit', 'r-all', 'r-play', 'compare'];
      for (const tab of view === 'plan' ? planTabs : await page.evaluate(() => [...document.querySelectorAll('#view [data-seg]')].map((b) => b.dataset.seg))) {
        await page.click(`#view [data-seg="${tab}"]`);
        await page.evaluate(() => { document.querySelector('.sheet__body').scrollTop = 1e6; });
        await settle(page, 900); // the sight-line markers have found their places
        const o = await sideways(page), cut = await cutText(page), small = await smallControls(page);
        if (view === 'plan') check(`${name} phone ${at}, ${tab} tab, scrolled to its end: the open tabs are in view`, await page.evaluate(() => [...document.querySelectorAll('.sheet .seg [data-seg][aria-pressed="true"]')].filter((b) => b.getClientRects().length).every((b) => { const r = b.getBoundingClientRect(), f = b.closest('.sheet__body').getBoundingClientRect(); return r.left >= f.left - 1 && r.right <= f.right + 1 && r.top >= f.top - 1 && b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)); })));
        check(`${name} phone ${at}, ${tab} tab: nothing sideways, cut or under 44 px`, o.over <= 1 && o.wide.length === 0 && cut.length === 0 && small.length === 0, JSON.stringify({ o, cut, small: small.slice(0, 4) }));
        if (w === 390) await contrastSweep(page, `${name} phone ${at}, ${tab} tab`);
      }
      if (view === 'plan') {
        await page.click('#view [data-seg="plan"]');
        await page.click('#view .pl-variantwell .foldbtn');
        await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
        await page.click('#view [data-seg="compare"]');
        await page.getByRole('button', { name: 'Compare side by side' }).click();
        await settle(page, 400);
        const o = await sideways(page), cut = await cutText(page), small = await smallControls(page);
        check(`Plan phone ${at}, two variants compared: nothing sideways, cut or under 44 px`, o.over <= 1 && o.wide.length === 0 && cut.length === 0 && small.length === 0, JSON.stringify({ o, cut, small: small.slice(0, 4) }));
        if (w === 390) await contrastSweep(page, `Plan phone ${at}, two variants compared`);
        await page.click('#view [data-seg="results"]');
        await page.click('#view [data-seg="r-play"]');
        await page.fill('#view .pl-playback .range', '30');
        await page.locator('.sheet__grip').focus(); await page.keyboard.press('Home');
        await settle(page, 500);
        await layoutChecks(page, `Plan phone ${at}, playing, sheet low`, { panels: { 844: 0.5, 740: 0.57, 667: 0.67 }[h] /* and 5 % with the bars: the no-verdict statement and three positions stay in view */ });
        check(`Plan phone ${at}, playing: "Planned, not tracked", the statement that no verdict is given and the straight-link label are in view`, await page.locator('#view .pl-linknote:visible, #view .tv-link:visible').count() > 0 && await page.locator('#view .pl-playback .glass-label-safety').isVisible() && await page.locator('#view .plan__intro').isVisible());
        if (w === 390) await contrastSweep(page, `Plan phone ${at}, playing, sheet low`);
      }
      if (w === 390) await shot(page, `14-${view}-phone.png`);
    }
    // The sheet by keyboard and by drag.
    await goView(page, 'live');
    await settle(page, 500);
    const height = () => page.locator('.sheet').getAttribute('data-height');
    await page.locator('.sheet__grip').focus();
    const seq = [];
    for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'Home', 'End']) { await page.keyboard.press(k); seq.push(await height()); }
    check(`phone ${at}: the grip works from the keyboard`, seq.join() === 'half,full,half,low,full', seq.join());
    await page.keyboard.press('Home');
    await settle(page, 300);
    const box = await page.locator('.sheet__grip').boundingBox();
    const gx = box.x + box.width / 2, gy = box.y + box.height / 2;
    await page.mouse.move(gx, gy); await page.mouse.down(); await page.mouse.move(gx, gy - 100, { steps: 4 }); await page.mouse.move(gx, h * 0.55, { steps: 6 }); await page.mouse.up();
    await settle(page, 300);
    check(`phone ${at}: dragging the bar up raises the sheet`, await height() !== 'low', await height());
    const names = await page.evaluate(() => [...document.querySelectorAll('#tabs a, #more-btn')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), ok: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; }));
    check(`phone ${at}: the tab bar holds Live, Hazards, Weather, Replay and More, whole`, names.map((n) => n.t).join() === 'Live,Hazards,Weather,Replay,More' && names.every((n) => n.ok), JSON.stringify(names));
    await page.click('#more-btn');
    check(`phone ${at}: More opens the 3D view, Plan and the panel style`, await page.locator('#tabs a[data-view="view3d"]').isVisible() && await page.locator('#tabs a[data-view="plan"]').isVisible() && await page.locator('#reader-btn-phone').isVisible());
    await page.click('#tabs a[data-view="plan"]');
    await page.waitForSelector('#view .plan');
    check(`phone ${at}: a view chosen there opens and the menu closes`, await page.locator('#reader-btn-phone').isHidden());
    check(`no console errors or page errors (phone ${at})`, errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= system settings =================
  {
    const { page, context } = await open(browser, { width: 390, height: 844, reducedMotion: 'reduce' });
    await boot(page, 'live');
    await page.getByRole('button', { name: 'Raise the panel' }).click();
    check('with reduced motion the sheet does not slide', await page.evaluate(() => document.querySelector('.sheet').getAnimations().length) === 0);
    await page.emulateMedia({ forcedColors: 'active' });
    await settle(page, 300);
    check('in forced colours the shells and wells keep an edge', await page.evaluate(() => [...document.querySelectorAll('.glass, .glass-well-thick')].filter((e) => e.getClientRects().length).every((e) => getComputedStyle(e).borderTopStyle === 'solid')));
    await context.close();
  }

  console.log(`GLASS ${JSON.stringify(report)}`);
  if (process.env.GLASS_JSON) fs.writeFileSync(process.env.GLASS_JSON, JSON.stringify(report, null, 1));
});
