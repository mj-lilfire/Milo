// Terrain files for tests, read the way the web tool reads them (app/terrainLoader.js):
// through terrain/index.json, with the listed summit height and, for a finer file, the 30 m
// file's description for the allowance in gap-filled blocks.
import fs from 'node:fs';
import { createTerrain } from '../../core/terrain.js';

const root = new URL('../../', import.meta.url);
export const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const readBin = (p) => {
  const buf = fs.readFileSync(new URL(p, root));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
};

const peaksFile = readJson('data/peaks.json');
export const peaks = peaksFile.peaks ?? peaksFile;
export const peakById = (id) => peaks.find((p) => p.id === id);
export const terrainIndex = readJson('terrain/index.json');

/**
 * One terrain file by its path under terrain/, e.g. "everest.json" or "hma/everest.json". A
 * file that names a per-node fill mask gets it, as the app's loader does; opts.noMask leaves it
 * out (the block rule), and opts.fillMask supplies another.
 */
export function loadTerrainFile(file, opts = {}) {
  const meta = readJson(`terrain/${file}`);
  const { noMask, ...rest } = opts;
  const extra = {};
  if (meta.fillMask?.file && !noMask && rest.fillMask === undefined) {
    const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : '';
    extra.fillMask = new Uint8Array(readBin(`terrain/${dir}${meta.fillMask.file}`));
  }
  return createTerrain(meta, readBin(`terrain/${file.replace(/\.json$/, '.bin')}`), { ...extra, ...rest });
}

/** The terrain the web tool shows for a peak: the index entry, loaded as the app loads it. */
export function loadIndexedTerrain(peakId, opts = {}) {
  const entry = terrainIndex.peaks[peakId];
  const gapFillMeta = entry.fallback ? readJson(`terrain/${entry.fallback.file}`) : null;
  return loadTerrainFile(entry.file, { trueSummitElevM: peakById(peakId).elevationM, terrainCheck: peakById(peakId).terrainCheck, gapFillMeta, ...opts });
}

/** The finer file of a peak (terrain/hma/<id>.*) whatever the index points at, loaded as the app would. */
export function loadHmaTerrain(peakId, opts = {}) {
  return loadTerrainFile(`hma/${peakId}.json`, { trueSummitElevM: peakById(peakId).elevationM, terrainCheck: peakById(peakId).terrainCheck, gapFillMeta: readJson(`terrain/${peakId}.json`), ...opts });
}

/** The 30 m (Copernicus GLO-30) file of a peak: its own file, or the fallback of a finer one. */
export function loadGlo30Terrain(peakId) {
  const entry = terrainIndex.peaks[peakId];
  return loadTerrainFile(entry.fallback ? entry.fallback.file : entry.file, { trueSummitElevM: peakById(peakId).elevationM, terrainCheck: peakById(peakId).terrainCheck });
}
