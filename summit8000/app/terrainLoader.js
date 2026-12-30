// Loads a peak's terrain as terrain/index.json describes it. No DOM: fetch is passed in, so the
// path rule and the fallback can be tested in node.
//
// An index entry names one terrain JSON; its .bin sits beside it. A finer trial file lives one
// folder down (terrain/hma/everest.json) and its entry keeps the 30 m file as "fallback":
//   { "file": "hma/everest.json", "cols": 2305, "rows": 2305, "halfWidthKm": 18,
//     "fallback": { "file": "everest.json", "cols": 1152, "rows": 1152 } }
// If the finer file cannot be loaded the 30 m file is used and the terrain carries a note that
// says so (terrain.loadNote), which the views show. A fallback result is not cached, so the finer
// file is tried again on the next load of that peak.
//
// A finer file may name a per-node fill mask in its JSON ("fillMask": { "file": "k2.fill.bin" }).
// It sits beside the JSON and is asked for once, as soon as the JSON has been read and while
// the grid is still downloading. If it is missing or its size is wrong the finer grid still
// loads, marked by the older block rule (terrain.gapFill.maskNote says so), and that result is
// not cached either. Only the files of the peak asked for are ever requested.

// A file name, optionally inside ONE folder whose name is word characters only. Nothing else
// can be asked for through the index: no "..", no second folder, no scheme, no backslash.
const FILE_RULE = /^(?:[A-Za-z0-9_]+\/)?[A-Za-z0-9_][A-Za-z0-9_.-]*\.json$/;

/** { json, bin } paths under terrain/ for an index file name, or null when the name is not allowed. */
export function terrainFilePaths(file) {
  if (typeof file !== 'string' || file.length > 120 || !FILE_RULE.test(file) || file.includes('..')) return null;
  return { json: file, bin: file.replace(/\.json$/, '.bin') };
}

// A mask is a plain file name ending in .bin, in the same folder as the JSON that names it.
const MASK_RULE = /^[A-Za-z0-9_][A-Za-z0-9_.-]*\.bin$/;

/** Path under terrain/ of the fill mask a terrain JSON names, or null when the name is not allowed. */
export function fillMaskPath(jsonFile, maskFile) {
  if (!terrainFilePaths(jsonFile) || typeof maskFile !== 'string' || maskFile.length > 80 || !MASK_RULE.test(maskFile) || maskFile.includes('..')) return null;
  const path = `${jsonFile.includes('/') ? jsonFile.slice(0, jsonFile.indexOf('/') + 1) : ''}${maskFile}`;
  // Never the grid itself.
  return path === jsonFile.replace(/\.json$/, '.bin') ? null : path;
}

/**
 * createTerrainLoader({ fetch, baseUrl, createTerrain, index, peakById, warn })
 *   index: () => the parsed terrain/index.json, or null
 *   peakById: (id) => the peak from data/peaks.json (its listed height feeds the allowance rule)
 * load(peakId) resolves to a terrain, or null when the peak has none or nothing could be loaded.
 */
export function createTerrainLoader({ fetch, baseUrl, createTerrain, index, peakById = () => null, warn = () => {} }) {
  const cache = new Map();

  async function fetchJson(path) {
    const res = await fetch(`${baseUrl}${path}`);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
  }

  // The grid's lowest and highest values against what the file's description says they are
  // (minElevM, maxElevM, when it gives them). A .bin of the right size but the wrong content
  // (all zeros, another tile, a stale build) is refused instead of being drawn.
  function checkContent(peakId, paths, meta, buffer) {
    if (!Number.isFinite(meta.minElevM) || !Number.isFinite(meta.maxElevM)) return;
    const scale = meta.elevScale ?? 4;
    const view = new DataView(buffer);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < buffer.byteLength; i += 2) {
      const v = view.getUint16(i, true);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    // Half a stored step of slack: the description may round where the grid does not.
    const tol = 0.5 / scale + 1e-9;
    if (Math.abs(lo / scale - meta.minElevM) > tol || Math.abs(hi / scale - meta.maxElevM) > tol) {
      throw new Error(`terrain for ${peakId}: ${paths.bin} runs from ${lo / scale} m to ${hi / scale} m, ${paths.json} describes ${meta.minElevM} m to ${meta.maxElevM} m`);
    }
  }

  async function loadFile(peakId, file, opts) {
    const paths = terrainFilePaths(file);
    if (!paths) throw new Error(`terrain for ${peakId}: "${String(file).slice(0, 60)}" is not an allowed terrain file name`);
    const binP = fetch(`${baseUrl}${paths.bin}`);
    binP.catch(() => {}); // awaited below; a failure there must not surface as unhandled first
    const metaRes = await fetch(`${baseUrl}${paths.json}`);
    if (!metaRes.ok) { const b = await binP.catch(() => null); throw new Error(`terrain for ${peakId}: HTTP ${metaRes.status}/${b ? b.status : 'no answer'}`); }
    const meta = await metaRes.json();
    // The mask, if the file names one: asked for now, while the grid is still on its way.
    const maskP = meta && meta.fillMask ? loadMask(peakId, file, meta) : Promise.resolve(null);
    const binRes = await binP;
    if (!binRes.ok) throw new Error(`terrain for ${peakId}: HTTP ${metaRes.status}/${binRes.status}`);
    const buffer = await binRes.arrayBuffer();
    // Tiles differ in size: the size is whatever the tile's own JSON says, and the data has to match it.
    if (buffer.byteLength !== meta.cols * meta.rows * 2) {
      throw new Error(`terrain for ${peakId}: ${paths.bin} holds ${buffer.byteLength} bytes, ${paths.json} describes ${meta.cols} x ${meta.rows} samples`);
    }
    checkContent(peakId, paths, meta, buffer);
    const mask = await maskP;
    const t = createTerrain(meta, buffer, {
      ...(typeof opts === 'function' ? await opts() : opts),
      ...(mask ? (mask.buffer ? { fillMask: mask.buffer } : { fillMaskProblem: mask.problem }) : {}),
    });
    t.maskMissing = Boolean(mask && !mask.buffer);
    return t;
  }

  // Resolves to { buffer } or { problem }: a mask that cannot be used never stops the grid loading.
  async function loadMask(peakId, file, meta) {
    const name = meta.fillMask?.file;
    const path = fillMaskPath(file, name);
    let problem;
    if (!path) problem = 'the file name it is given under is not allowed';
    else {
      try {
        const res = await fetch(`${baseUrl}${path}`);
        if (!res.ok) problem = `the request for it failed (HTTP ${res.status})`;
        else {
          const buffer = await res.arrayBuffer();
          if (buffer.byteLength === meta.cols * meta.rows) return { buffer };
          problem = `it holds ${buffer.byteLength.toLocaleString('en-GB')} bytes where the grid has ${(meta.cols * meta.rows).toLocaleString('en-GB')} nodes`;
        }
      } catch (err) {
        problem = 'the request for it failed';
      }
    }
    warn(`Terrain for ${peakId}: the fill mask ${String(name).slice(0, 60)} could not be used (${problem}); filled terrain is marked by the block rule.`);
    return { problem };
  }

  // Resolves to { terrain, fellBack }.
  async function loadEntry(peakId, entry) {
    const trueSummitElevM = peakById(peakId)?.elevationM;
    const terrainCheck = peakById(peakId)?.terrainCheck ?? null; // how far the two models differ on measured ground
    const fb = entry.fallback && typeof entry.fallback === 'object' ? entry.fallback : null;
    const fbPaths = fb ? terrainFilePaths(fb.file) : null;
    try {
      // The fallback's small JSON is asked for at the same time as the finer file, not before
      // it: its summit check gives the allowance used where the finer file's gaps were filled
      // from it. Its .bin is not fetched.
      const gapFillMetaP = fbPaths
        ? fetchJson(fbPaths.json).catch((err) => { warn(`Terrain for ${peakId}: the 30 m file's description could not be read; gap-filled blocks use a default allowance.`, err); return null; })
        : Promise.resolve(null);
      const t = await loadFile(peakId, entry.file, async () => ({ trueSummitElevM, terrainCheck, gapFillMeta: await gapFillMetaP }));
      t.loadNote = null;
      // A finer grid without its mask is shown, but not kept: the mask is asked for again next time.
      return { terrain: t, fellBack: t.maskMissing };
    } catch (err) {
      if (!fbPaths) throw err;
      warn(`Terrain for ${peakId}: ${entry.file} could not be loaded; using ${fb.file} instead.`, err);
      const t = await loadFile(peakId, fb.file, { trueSummitElevM, terrainCheck });
      t.loadNote = `The finer terrain file for this peak could not be loaded, so the ${t.nominalM} m model (${t.sourceLabel}) is shown instead. Heights, slopes and hazard classes on this page come from that model. The finer file is tried again the next time this peak is opened.`;
      return { terrain: t, fellBack: true };
    }
  }

  async function load(peakId) {
    const idx = index();
    const entry = idx && Object.hasOwn(idx.peaks, peakId) ? idx.peaks[peakId] : null;
    if (!entry || !terrainFilePaths(entry.file)) return null;
    if (!cache.has(peakId)) cache.set(peakId, loadEntry(peakId, entry));
    const pending = cache.get(peakId);
    try {
      const { terrain, fellBack } = await pending;
      // A fallback (or a finer grid whose mask did not arrive) is not kept: one dropped connection
      // must not pin the peak to the 30 m model or the block rule for the rest of the session.
      // Callers already waiting on this load share its result.
      if (fellBack && cache.get(peakId) === pending) cache.delete(peakId);
      return terrain;
    } catch (err) {
      // Degrade to the no-terrain state; the views say that terrain is missing.
      warn(`Terrain for ${peakId} could not be loaded; continuing without it.`, err);
      if (cache.get(peakId) === pending) cache.delete(peakId);
      return null;
    }
  }

  return { load };
}
