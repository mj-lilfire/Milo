#!/usr/bin/env python3
"""Checks a finer terrain file (terrain/hma/<id>.*) against the 30 m file of the same peak
before terrain/index.json is pointed at it. Reads only; writes nothing but its report.

    python3 tools/verify_hma.py [--json out.json] [id ...]      (default: every id in terrain/hma)

Per peak: byte sizes; cols/rows; extent and origin against terrain/<id>.json; registration
against the 30 m grid (cross-correlation of slope over measured nodes, sub-cell peak); zero or
absurd cells; the highest node and its distance from the listed summit; fill-mask counts against
the JSON. A peak passes only if every check passes. Needs numpy and scipy.
"""
import argparse, json, os, sys
import numpy as np
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
T = os.path.join(ROOT, 'terrain')
# Registration passes when the shift is under one node of the finer grid ("sub-cell"); the limit
# is that file's own spacing. The method (slope correlation against 30 m data resampled to the
# finer grid, parabola through the peak) is good to a few metres, not better.
ABS_LO_M, ABS_HI_M = 300.0, 8900.0


def load(pid):
    meta = json.load(open(os.path.join(T, 'hma', pid + '.json'), encoding='utf-8'))
    g = json.load(open(os.path.join(T, pid + '.json'), encoding='utf-8'))
    return meta, g


def slope_mag(z, cell_m):
    gy, gx = np.gradient(z, cell_m)
    return np.hypot(gx, gy)


def registration(z, mask, glo, meta, g):
    """Shift (east, north, metres) of the finer grid relative to the 30 m grid."""
    n = meta['cols']
    cell = (meta['x1Km'] - meta['x0Km']) / (n - 1) * 1000
    # the 30 m grid sampled at the finer grid's nodes (cubic), same extent
    idx = np.linspace(0, g['cols'] - 1, n)
    rr, cc = np.meshgrid(np.linspace(0, g['rows'] - 1, meta['rows']), idx, indexing='ij')
    gf = ndimage.map_coordinates(glo, [rr, cc], order=3, mode='nearest')
    # compare slope magnitude smoothed to the 30 m model's resolution, measured nodes only
    a = ndimage.gaussian_filter(slope_mag(z, cell), 2.0)
    b = ndimage.gaussian_filter(slope_mag(gf, cell), 2.0)
    ok = ndimage.binary_erosion(mask == 0, iterations=8)
    R = 6
    core = np.zeros_like(ok); core[R + 8:-R - 8, R + 8:-R - 8] = True
    ok &= core
    if ok.sum() < 50000:
        return None
    thin = np.zeros_like(ok); thin[::3, ::3] = True   # every third node each way: enough, and nine times faster
    ok &= thin
    am = a[ok] - a[ok].mean()
    corr = np.zeros((2 * R + 1, 2 * R + 1))
    ys, xs = np.nonzero(ok)
    for dy in range(-R, R + 1):
        for dx in range(-R, R + 1):
            bv = b[ys + dy, xs + dx]
            bm = bv - bv.mean()
            corr[dy + R, dx + R] = (am * bm).sum() / np.sqrt((am * am).sum() * (bm * bm).sum())
    py, px = np.unravel_index(corr.argmax(), corr.shape)
    def sub(m1, c0, p1):
        d = m1 - 2 * c0 + p1
        return 0.0 if d == 0 else 0.5 * (m1 - p1) / d
    sx = px - R + (sub(corr[py, px - 1], corr[py, px], corr[py, px + 1]) if 0 < px < 2 * R else 0)
    sy = py - R + (sub(corr[py - 1, px], corr[py, px], corr[py + 1, px]) if 0 < py < 2 * R else 0)
    # a feature at node (r, c) of the finer grid matches the 30 m grid at (r + sy, c + sx):
    # the finer grid sits sx cells west and sy cells north of the 30 m grid (rows run south).
    return {'eastM': round(-sx * cell, 2), 'northM': round(sy * cell, 2), 'peakCorr': round(float(corr.max()), 4),
            'atEdge': bool(px in (0, 2 * R) or py in (0, 2 * R)), 'nodes': int(ok.sum())}


def verify(pid, peaks):
    meta, g = load(pid)
    out = {'id': pid, 'fails': []}
    fail = lambda s: out['fails'].append(s)
    cols, rows = meta['cols'], meta['rows']
    binp, fillp = os.path.join(T, 'hma', pid + '.bin'), os.path.join(T, 'hma', meta.get('fillMask', {}).get('file', pid + '.fill.bin'))
    out['cols'], out['rows'] = cols, rows
    out['binBytes'], out['fillBytes'] = os.path.getsize(binp), os.path.getsize(fillp)
    if out['binBytes'] != cols * rows * 2: fail('bin size')
    if out['fillBytes'] != cols * rows: fail('mask size')
    fm = meta.get('fillMask', {})
    if (fm.get('cols'), fm.get('rows')) != (cols, rows): fail('mask cols/rows in JSON')
    ext = ['x0Km', 'x1Km', 'y0Km', 'y1Km', 'lat0', 'lon0']
    out['extentMatches30m'] = all(meta[k] == g[k] for k in ext)
    if not out['extentMatches30m']: fail('extent or origin differs from the 30 m file')
    pk = peaks[pid]
    if (meta['lat0'], meta['lon0']) != (pk['lat'], pk['lon']): fail('origin differs from data/peaks.json')
    out['spacingM'] = (meta['x1Km'] - meta['x0Km']) / (cols - 1) * 1000
    if out['fails'] and ('bin size' in out['fails'] or 'mask size' in out['fails']):
        return out
    z = np.fromfile(binp, dtype='<u2').reshape(rows, cols).astype(np.float64) / meta.get('elevScale', 4)
    mask = np.fromfile(fillp, dtype=np.uint8).reshape(rows, cols)
    glo = np.fromfile(os.path.join(T, pid + '.bin'), dtype='<u2').reshape(g['rows'], g['cols']).astype(np.float64) / g.get('elevScale', 4)
    out['minM'], out['maxM'] = float(z.min()), float(z.max())
    out['zeroCells'] = int((z == 0).sum())
    out['absurdCells'] = int(((z < ABS_LO_M) | (z > ABS_HI_M)).sum())
    if out['zeroCells'] or out['absurdCells']: fail('zero or absurd cells')
    if abs(out['minM'] - meta['minElevM']) > 0.126 or abs(out['maxM'] - meta['maxElevM']) > 0.126: fail('min/max differ from the JSON')
    # against the 30 m model at the same nodes: the generator's own rejection bounds are -250/+600 m
    rr, cc = np.meshgrid(np.linspace(0, g['rows'] - 1, rows), np.linspace(0, g['cols'] - 1, cols), indexing='ij')
    gf = ndimage.map_coordinates(glo, [rr, cc], order=1, mode='nearest')
    d = z - gf
    m0 = mask == 0
    out['vs30m'] = {'measuredMedianM': round(float(np.median(d[m0])), 2), 'measuredP1M': round(float(np.percentile(d[m0], 1)), 1),
                    'measuredP99M': round(float(np.percentile(d[m0], 99)), 1), 'minM': round(float(d.min()), 1), 'maxM': round(float(d.max()), 1)}
    if d.min() < -700 or d.max() > 700: fail('a cell is over 700 m from the 30 m model')
    # mask counts
    vals, cnts = np.unique(mask, return_counts=True)
    got = {str(int(v)): int(c) for v, c in zip(vals, cnts)}
    want = {k: v for k, v in fm.get('counts', {}).items() if v}
    out['maskCounts'] = got
    out['maskCountsMatch'] = got == want
    if not out['maskCountsMatch']: fail('mask counts differ from the JSON')
    if int((mask != 0).sum()) != meta.get('gapFilledCells'): fail('gapFilledCells differs from the mask')
    out['measuredShare'] = round(float(m0.mean()), 4)
    if abs(out['measuredShare'] - meta.get('hmaCoverageFraction', -1)) > 0.0002: fail('hmaCoverageFraction differs from the mask')
    sg = meta.get('gapFilledShareGrid', {})
    if 'counts' in sg and int(np.sum(sg['counts'])) != int((mask != 0).sum()): fail('share grid counts differ from the mask')
    # seam step, as the JSON defines it: adjacent nodes, one measured and one not
    sx = np.abs(np.diff(z, axis=1))[m0[:, 1:] != m0[:, :-1]]
    sy = np.abs(np.diff(z, axis=0))[m0[1:, :] != m0[:-1, :]]
    s = np.concatenate([sx, sy])
    out['seamStepM'] = {'max': round(float(s.max()), 1), 'p99': round(float(np.percentile(s, 99)), 1), 'median': round(float(np.median(s)), 1)} if s.size else None
    js = meta.get('seamFeather', {}).get('stepAcrossSeamM', {})
    # the JSON's figures were taken before the grid was rounded to quarter metres and are given to one decimal: 0.36 m of slack
    if s.size and any(abs(out['seamStepM'][k] - js.get(k, -9)) > 0.36 for k in ('max', 'p99', 'median')): fail('seam step differs from the JSON')
    # highest node
    r, c = np.unravel_index(z.argmax(), z.shape)
    cell = out['spacingM'] / 1000
    x, y = meta['x0Km'] + c * cell, meta['y1Km'] - r * cell
    out['highest'] = {'elevM': float(z[r, c]), 'xKm': round(x, 4), 'yKm': round(y, 4), 'fromSummitM': round(float(np.hypot(x, y) * 1000)), 'mask': int(mask[r, c])}
    X = meta['x0Km'] + np.arange(cols) * cell; Y = meta['y1Km'] - np.arange(rows) * cell
    D = np.hypot(X[None, :], Y[:, None])
    for name, rad in (('within300M', 0.3), ('within1500M', 1.5)):
        zz = np.where(D <= rad, z, -1)
        r2, c2 = np.unravel_index(zz.argmax(), zz.shape)
        out[name] = {'elevM': float(z[r2, c2]), 'fromSummitM': round(float(D[r2, c2] * 1000)), 'mask': int(mask[r2, c2]), 'minusListedM': round(float(z[r2, c2] - pk['elevationM']), 1)}
    rs, cs = (rows - 1) / 2, (cols - 1) / 2
    r0, c0 = int(rs), int(cs)
    out['summitNodesMask'] = [int(v) for v in mask[r0:r0 + 2 if rs != r0 else r0 + 1, c0:c0 + 2 if cs != c0 else c0 + 1].ravel()]
    out['atSummitM'] = float(ndimage.map_coordinates(z, [[rs], [cs]], order=1)[0])
    out['summitMeasured'] = all(v == 0 for v in out['summitNodesMask'])
    out['spreadM'] = meta.get('verticalOffsetBySquare', {}).get('spreadM')
    out['spreadWarning'] = meta.get('verticalOffsetBySquare', {}).get('warning')
    out['offsetM'] = meta.get('verticalOffsetAppliedM')
    reg = registration(z, mask, glo, meta, g)
    out['registration'] = reg
    if reg is None: fail('too few measured nodes to check registration')
    else:
        reg['shiftM'] = round(float(np.hypot(reg['eastM'], reg['northM'])), 1)
        reg['limitM'] = round(out['spacingM'], 3)
        if reg['atEdge'] or reg['shiftM'] >= out['spacingM']: fail('registration shift of %.1f m is not under one node (%.1f m)' % (reg['shiftM'], out['spacingM']))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--json')
    a = ap.parse_args()
    pj = json.load(open(os.path.join(ROOT, 'data', 'peaks.json'), encoding='utf-8'))
    peaks = {p['id']: p for p in (pj['peaks'] if isinstance(pj, dict) else pj)}
    ids = a.ids or sorted(f[:-5] for f in os.listdir(os.path.join(T, 'hma')) if f.endswith('.json'))
    res = []
    for pid in ids:
        r = verify(pid, peaks)
        res.append(r)
        reg = r.get('registration') or {}
        print('%-14s %s  %dx%d bin %d mask %d  extent %s  shift E %+.1f N %+.1f m (corr %.3f)  min %.1f max %.1f zero %d absurd %d  top %.1f m at %d m (mask %d)  1.5 km top %.1f at %d m  summit %.1f (%s)  measured %.4f counts %s  %s' % (
            pid, 'PASS' if not r['fails'] else 'FAIL', r['cols'], r['rows'], r['binBytes'], r['fillBytes'], 'ok' if r.get('extentMatches30m') else 'DIFFERS',
            reg.get('eastM', float('nan')), reg.get('northM', float('nan')), reg.get('peakCorr', float('nan')), r.get('minM', 0), r.get('maxM', 0), r.get('zeroCells', -1), r.get('absurdCells', -1),
            r['highest']['elevM'], r['highest']['fromSummitM'], r['highest']['mask'], r['within1500M']['elevM'], r['within1500M']['fromSummitM'],
            r['atSummitM'], 'measured' if r['summitMeasured'] else 'FILL', r.get('measuredShare', 0), 'ok' if r.get('maskCountsMatch') else 'DIFFER', '; '.join(r['fails'])))
    if a.json:
        json.dump(res, open(a.json, 'w'), indent=1)
    sys.exit(0)


if __name__ == '__main__':
    main()
