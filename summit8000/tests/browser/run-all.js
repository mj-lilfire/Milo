// Runs every browser script in order and exits non-zero if any of them fails.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const scripts = fs.readdirSync(dir).filter((f) => /^\d\d-.*\.js$/.test(f)).sort();
const failed = [];
for (const s of scripts) {
  console.log(`\n=== ${s} ===`);
  const r = spawnSync(process.execPath, [path.join(dir, s)], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) failed.push(s);
}
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : `\nAll ${scripts.length} browser scripts passed`);
process.exit(failed.length ? 1 : 0);
