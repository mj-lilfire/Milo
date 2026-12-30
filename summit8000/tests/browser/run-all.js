// Runs every browser script and exits non-zero if any of them fails. JOBS=<n> runs n at a time
// (default 3, or fewer on a small machine): each script opens its own browser, so they do not
// depend on each other. JOBS=1 runs them in order. Each script's output is printed whole when it ends.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const only = process.argv.slice(2);
const scripts = fs.readdirSync(dir).filter((f) => /^\d\d-.*\.js$/.test(f)).sort()
  .filter((f) => !only.length || only.some((o) => f.startsWith(o)));
const jobs = Math.max(1, Number(process.env.JOBS) || Math.min(3, os.cpus().length - 1));
const failed = [];
// Largest first, so a long script is not left running alone at the end.
const queue = scripts.map((f) => [f, fs.statSync(path.join(dir, f)).size]).sort((a, b) => b[1] - a[1]).map(([f]) => f);

const runOne = (s) => new Promise((resolve) => {
  const started = Date.now();
  let out = '';
  const child = spawn(process.execPath, [path.join(dir, s)], { env: process.env });
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => {
    console.log(`\n=== ${s} (${Math.round((Date.now() - started) / 1000)} s) ===\n${out.trimEnd()}`);
    if (code !== 0) failed.push(s);
    resolve();
  });
});
await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await runOne(queue.shift()); }));
console.log(failed.length ? `\nFAILED: ${failed.sort().join(', ')}` : `\nAll ${scripts.length} browser scripts passed`);
process.exit(failed.length ? 1 : 0);
