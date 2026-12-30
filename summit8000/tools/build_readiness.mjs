// Writes data/readiness.json: for each peak, its routes and how far each one's mapped line runs.
// The opening globe reads this one small file instead of every route file. Run it after any
// change to data/peaks.json or data/routes/:   node tools/build_readiness.mjs
// tests/peaks.test.js fails when the file is out of date.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRouteLoader, routePlacement } from '../core/routes.js';
import { routeReadiness } from '../app/views/peaks-logic.js';

const data = fileURLToPath(new URL('../data/', import.meta.url));

export async function computeReadiness() {
  const { peaks, routes } = await createRouteLoader({ readFile: (p) => fs.readFile(p, 'utf8'), baseUrl: data }).loadAll();
  return {
    madeBy: 'tools/build_readiness.mjs from data/peaks.json and data/routes/; do not edit',
    peaks: Object.fromEntries(peaks.map((p) => [p.id, p.routes.map((id) => routeReadiness(routes[id], routePlacement(routes[id], p, null)))])),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await fs.writeFile(`${data}readiness.json`, `${JSON.stringify(await computeReadiness(), null, 1)}\n`);
  console.log('data/readiness.json written');
}
