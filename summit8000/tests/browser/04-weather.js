// Weather view: the user's threshold and candidate windows; the live-forecast control with
// its licence notes, a failed request and a successful one. The network is never reached:
// every request to the forecast host is intercepted and answered here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, open, boot, goView, words, settle, shot, run } from './lib.js';

const FIXTURE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'openmeteo-multi-model.json'), 'utf8');
const HOST = '**://api.open-meteo.com/**';

const windows = (page) => page.evaluate(() => ({
  items: [...document.querySelectorAll('#view .wx-windows > li')].map((li) => li.innerText.replace(/\s+/g, ' ')),
  marked: document.querySelectorAll('#view .wx-chart .band-chart__period, #view .wx-chart [class*="window"]').length,
  text: [...document.querySelectorAll('#view .wx-main, #view .wx-windowswell')].map((e) => e.innerText).join('\n'),
}));
const tab = (page, id) => page.click(`#view [data-seg="${id}"]`);
const setThreshold = async (page, v) => {
  const input = page.getByLabel(/^(Your|Sample) wind limit \(km\/h\)$|^Wind limit \(km\/h\)$/);
  await input.fill(String(v));
  await input.press('Tab');
  await settle(page, 300);
};

run('weather view', async (browser) => {
  const { page, errors } = await open(browser, { allow: [/Failed to load resource/, /net::ERR_/] });
  await boot(page, 'weather');
  await settle(page, 500);

  // ---- pressure panel on sample data ----
  await tab(page, 'pressure');
  const stats = await page.locator('#view .wx-stats').innerText();
  const apparent = Number((stats.match(/APPARENT SUMMIT ALTITUDE\s+([\d,]+)/i) ?? [])[1]?.replace(',', ''));
  check('sample pressure gives an apparent summit altitude near the listed height, with its range',
    Math.abs(apparent - 8849) < 150 && /range [\d,]+\D[\d,]+ m/.test(stats), `${apparent} m`);

  await tab(page, 'windows');

  // ---- threshold and candidate windows ----
  const w50 = await windows(page);
  check('sample threshold 50 km/h gives one candidate window', w50.items.length === 1 && /1 candidate window/.test(w50.text), w50.items[0]?.slice(0, 120));
  check('each window states its model agreement and that agreement is not confidence',
    /agreement/i.test(w50.items[0] ?? '') && /not confidence/i.test(w50.text));
  check('the limit is set by the user, and the first one is called a sample value', /Set by you and your forecaster/.test(w50.text) && /No authoritative limit/i.test(w50.text) && /50 km\/h shown is a sample value, not yours/.test(w50.text));
  check('models, issue time and height are always in view, here as synthetic and with no issue time', /Synthetic models: .*no issue time \(sample\).*free-air wind at 8,849/s.test(await page.locator('#view .wx-facts').innerText()));
  check('a candidate window is said in view not to be advice to climb', /It is not advice to climb/.test(w50.text));
  check('the series is labelled Sample data', /sample data/i.test(await page.locator('#view .wx-source').innerText()));

  await setThreshold(page, 20);
  const w20 = await windows(page);
  check('threshold 20 km/h gives no candidate window', w20.items.filter((t) => /candidate window [A-Z]/i.test(t)).length === 0 && /No candidate window|0 candidate windows/i.test(w20.text), w20.text.split('\n').find((l) => /candidate/i.test(l))?.slice(0, 120));
  check('the threshold reaches the shared store', await page.evaluate(() => window.__summit.store.get().thresholdKmh) === 20);

  await setThreshold(page, 90);
  const w90 = await windows(page);
  check('threshold 90 km/h changes the candidate windows', w90.items.length >= 1 && w90.items.join('|') !== w50.items.join('|'), `${w90.items.length} window(s): ${w90.items[0]?.slice(0, 100)}`);
  const strip90 = await page.locator('#view .wx-strip__cells').first().getAttribute('aria-label');
  await setThreshold(page, 50); // the person's own from here on
  const strip50 = await page.locator('#view .wx-strip__cells').first().getAttribute('aria-label');
  check('the model agreement strip follows the threshold and reads in words', strip50 !== strip90 && /at or below/.test(strip50), strip50);
  check('back at 50 km/h the first result returns', (await windows(page)).items.join('|') === w50.items.join('|'));

  // The same threshold shows on the Live view.
  await setThreshold(page, 64);
  await goView(page, 'live');
  check('the threshold set here is the one the Live view uses', await page.locator('#live-threshold').inputValue() === '64');
  await goView(page, 'weather');
  await setThreshold(page, 50);

  // ---- replay control ----
  await tab(page, 'notes');
  const replay = page.getByRole('button', { name: 'Replay a past season' });
  check('Replay is disabled and says why in text', await replay.isDisabled() && /Unavailable/.test(await page.locator('#view .wx-replay').innerText()));

  // ---- live forecast: licence notes first ----
  let requests = 0;
  let mode = 'abort';
  await page.route(HOST, (route) => {
    requests++;
    if (mode === 'abort') return route.abort('internetdisconnected');
    if (mode === '500') return route.fulfill({ status: 500, contentType: 'text/plain', body: 'server error' });
    if (mode === 'junk') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"hourly":{}}' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: FIXTURE });
  });
  const load = page.getByRole('button', { name: 'Load live forecast' });
  await load.click();
  const licence = page.locator('#view .wx-licence');
  check('pressing Load live forecast first shows the licence notes', await licence.isVisible() && requests === 0);
  const lic = await licence.innerText();
  check('licence notes name the data source, its terms and that they are unverified',
    /open-meteo/i.test(lic) && /licen[cs]e/i.test(lic) && /unverified/i.test(lic) && /CC BY|attribution|non-commercial/i.test(lic), lic.replace(/\n/g, ' ').slice(0, 160));
  check('licence notes say what the request sends and where', /coordinates/.test(lic) && /api\.open-meteo\.com/.test(lic));
  await shot(page, '04-weather-licence.png');
  await licence.getByRole('button', { name: 'Cancel' }).click();
  check('Cancel closes the notes without a request', !(await licence.isVisible()) && requests === 0);

  // ---- failed request ----
  const before = await page.evaluate(() => window.__summit.store.get().weatherSeries);
  await load.click();
  await licence.getByRole('button', { name: /Request forecast for Everest/ }).click();
  await page.waitForSelector('#view .wx-error');
  const err = await page.locator('#view .wx-error').innerText();
  check('a failed request shows an alert that the forecast was not loaded', /Live forecast not loaded/.test(err) && requests === 1, err.replace(/\n/g, ' ').slice(0, 160));
  check('the alert says the series on screen is unchanged', /unchanged/.test(err)
    && await page.evaluate((b) => JSON.stringify(window.__summit.store.get().weatherSeries.times) === JSON.stringify(b.times), before));
  check('the view still shows the sample series and the button is usable again',
    /sample data/i.test(await page.locator('#view .wx-source').innerText()) && await load.isEnabled());
  await shot(page, '04-weather-failed.png');

  mode = '500';
  await load.click();
  await page.waitForFunction(() => /500/.test(document.querySelector('#view .wx-error')?.innerText ?? ''));
  check('an HTTP 500 is reported with its status', requests === 2);

  mode = 'junk';
  await load.click();
  await page.waitForFunction(() => !/500/.test(document.querySelector('#view .wx-error')?.innerText ?? '500'));
  check('a response without usable data is refused and the sample series stays',
    /Live forecast not loaded/.test(await page.locator('#view .wx-error').innerText()) && await page.evaluate(() => window.__summit.store.get().weatherSeries.sample === true));

  // ---- successful fake response ----
  mode = 'ok';
  await load.click();
  await page.waitForFunction(() => window.__summit.store.get().weatherSeries?.sample !== true);
  await settle(page, 400);
  const src = await page.locator('#view .wx-source').innerText();
  const msg = await page.locator('#view .wx-loadmsg').innerText();
  check('a live series names its models and says the service gives no issue time', /^Models: .*issue time not given by the service.*free-air wind at 8,849/s.test(await page.locator('#view .wx-facts').innerText()));
  check('a successful response replaces the series and is labelled as an Open-Meteo response', /Open-Meteo response/.test(src) && /loaded/.test(msg), src.replace(/\n/g, ' ').slice(0, 140));
  check('the message says how far the reading of the answers was checked, and what was not yet seen', /checked once against a real answer, 31 Dec 2026; missing hours in a real answer not yet seen/.test(msg) && !/unverified/.test(msg), msg);
  check('the request went to the forecast host with the peak\u2019s coordinates', requests === 4
    && /latitude=27\.98/.test(await page.evaluate(() => window.__summit.store.get().weatherSeries.meta?.url ?? '')));
  check('the top-bar Sample data chip stays: plan, team and clock are still sample', await page.locator('#sample-chip').isVisible() && /still sample/i.test(src));
  check('the chart redraws from the loaded series', await page.locator('#view .wx-chart svg').count() > 0 && await page.locator('.error-panel').count() === 0);
  check('the weather limits list is shown with the loaded data', /Limits of the weather data/.test(await words(page)));
  await shot(page, '04-weather-live-fake.png');

  await page.getByRole('button', { name: 'Return to sample forecast' }).click();
  await tab(page, 'windows');
  await settle(page, 300);
  check('Return to sample forecast restores the sample series', await page.evaluate(() => window.__summit.store.get().weatherSeries.sample === true)
    && (await windows(page)).items.join('|') === w50.items.join('|'));

  check('no unexpected console errors or page errors on the weather view', errors.length === 0, errors.slice(0, 4).join(' | '));
});
