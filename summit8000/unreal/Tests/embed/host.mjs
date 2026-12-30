// Builds host_main.cpp with the stand-in Unreal types and runs it as a child process.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const embed = join(here, '../../Source/Summit8000/Embed');

export function buildHost() {
  const out = mkdtempSync(join(tmpdir(), 's8k-embed-'));
  for (const name of ['CoreMinimal.h', 'Dom/JsonObject.h', 'Dom/JsonValue.h', 'Serialization/JsonReader.h', 'Serialization/JsonSerializer.h', 'Serialization/JsonWriter.h']) {
    mkdirSync(dirname(join(out, name)), { recursive: true });
    writeFileSync(join(out, name), '#include "ue_shim.h"\n');
  }
  const exe = join(out, 'host');
  execFileSync(process.env.CXX ?? 'g++', ['-std=c++20', '-Wall', '-Wshadow', '-Wno-deprecated-declarations', '-I', here, '-I', out, '-I', embed,
    join(here, 'host_main.cpp'), join(embed, 'S8KEmbedProtocol.cpp'), '-o', exe], { stdio: ['ignore', 'inherit', 'inherit'] });
  return exe;
}

/** widgets: array of { run(script) }. Commands are answered in order. */
export function startHost(exe, widgets) {
  const child = spawn(exe, { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = [];
  const log = { values: {}, scenes: [], connected: 0, notes: [], scripts: [], relays: [] };
  let buffer = '', answer = [];
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    for (let i; (i = buffer.indexOf('\n')) >= 0;) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      const rest = line.slice(2);
      if (line === '.') { waiting.shift()?.(answer); answer = []; continue; }
      answer.push(line);
      if (line[0] === 'S') { log.scripts.push(rest); for (const w of widgets) w.run(rest); }
      else if (line[0] === 'R') { const [, from, script] = /^(-?\d+) (.*)$/s.exec(rest); log.relays.push(script); widgets.forEach((w, n) => { if (n !== Number(from)) w.run(script); }); }
      else if (line[0] === 'E') log.scenes.push(rest);
      else if (line[0] === 'C') log.connected += 1;
      else if (line[0] === 'N') log.notes.push(rest);
      else if (line[0] === 'V') { const k = rest.split(' ', 1)[0]; log.values[k] = rest.slice(k.length + 1); }
    }
  });
  const command = (text) => new Promise((resolve) => { waiting.push(resolve); child.stdin.write(`${text}\n`); });
  return { command, log, idle: async () => { while (waiting.length) await new Promise((r) => setTimeout(r, 2)); }, stop: () => child.kill() };
}
