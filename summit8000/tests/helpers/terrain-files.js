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

/** One terrain file by its path under terrain/, e.g. "everest.json" or "hma/everest.json". */
export function loadTerrainFile(file, opts = {}) {
  return createTerrain(readJson(`terrain/${file}`), readBin(`terrain/${file.replace(/\.json$/, '.bin')}`), opts);
}

/** The terrain the web tool shows for a peak: the index entry, loaded as the app loads it. */
export function loadIndexedTerrain(peakId) {
  const entry = terrainIndex.peaks[peakId];
  const gapFillMeta = entry.fallback ? readJson(`terrain/${entry.fallback.file}`) : null;
  return loadTerrainFile(entry.file, { trueSummitElevM: peakById(peakId).elevationM, gapFillMeta });
}

/** The 30 m (Copernicus GLO-30) file of a peak: its own file, or the fallback of a finer one. */
export function loadGlo30Terrain(peakId) {
  const entry = terrainIndex.peaks[peakId];
  return loadTerrainFile(entry.fallback ? entry.fallback.file : entry.file, { trueSummitElevM: peakById(peakId).elevationM });
}
