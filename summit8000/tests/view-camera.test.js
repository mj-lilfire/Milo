// Opening camera (app/camera.js): every route opens with all its waypoints in the picture, on
// the real terrain tiles, whatever the tile size and the shape of the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTerrain } from '../core/terrain.js';
import { routePolylineKm } from '../core/routes.js';
import { openingCamera, standingCamera, routeInView, projectToFrame, unhidden, routePoints, freeFrame, OPENING } from '../app/camera.js';
import { summitHeightNote } from '../app/ui.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const peaks = read('data/peaks.json').peaks ?? read('data/peaks.json');
const index = read('terrain/index.json');
const terrainFor = (id) => {
  const entry = index.peaks[id];
  const meta = read(`terrain/${entry.file}`);
  const buf = fs.readFileSync(new URL(`terrain/${entry.file.replace(/\.json$/, '.bin')}`, root));
  return createTerrain(meta, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const routesOf = (peak) => peak.routes.map((id) => read(`data/routes/${id}.json`));

test('the terrain index lists every peak, and each tile is the size its entry states', () => {
  const sizes = new Set();
  for (const peak of peaks) {
    const entry = index.peaks[peak.id];
    assert.ok(entry, peak.id);
    const t = terrainFor(peak.id);
    assert.equal(t.cols, entry.cols, peak.id);
    assert.equal(t.rows, entry.rows, peak.id);
    assert.ok(Math.abs((t.x1Km - t.x0Km) / 2 - entry.halfWidthKm) < 1e-9, peak.id);
    assert.equal(t.data.length, entry.cols * entry.rows);
    sizes.add(entry.cols);
  }
  assert.ok(sizes.size >= 2, 'tiles of more than one size are in use, so nothing may assume 1024');
});

test('every route opens with all waypoints in frame and most of the line unhidden, wide and tall pictures', () => {
  for (const peak of peaks) {
    const terrain = terrainFor(peak.id);
    for (const route of routesOf(peak)) {
      const poly = routePolylineKm(route, peak);
      for (const aspect of [2.2, 1.5, 0.8]) {
        const pose = openingCamera(poly, terrain, { aspect });
        const seen = routeInView(pose, poly, terrain, { aspect });
        assert.equal(seen.waypointsInFrame, seen.waypoints, `${route.id} aspect ${aspect}`);
        assert.ok(seen.unhiddenShare >= 0.75, `${route.id} aspect ${aspect}: ${seen.unhiddenShare}`);
        assert.ok(Math.abs(pose.unhiddenShare - seen.unhiddenShare) < 1e-9);
        // The camera is in the air, not inside the mountain.
        const g = terrain.elevationAt(pose.position.xKm, pose.position.yKm);
        if (Number.isFinite(g)) assert.ok(pose.position.altM >= g + OPENING.clearanceM, `${route.id}: camera ${pose.position.altM} m over ground ${g} m`);
        // Waypoints stay inside the part of the frame left clear of the panels.
        for (const p of poly) {
          const at = projectToFrame(pose, { xKm: p.x, yKm: p.y, altM: terrain.elevationAt(p.x, p.y) }, { aspect });
          assert.ok(Math.abs(at.h) <= OPENING.fill + 1e-6 && Math.abs(at.v) <= OPENING.fill + 1e-6, `${route.id} ${p.id}: ${at.h}, ${at.v}`);
        }
      }
    }
  }
});

test('freeFrame: a clear part across the middle comes before a somewhat larger one at the side', () => {
  // The Live view at 1440 x 900 with a tall wind panel: the strip under the team is larger than the middle.
  const live = freeFrame({ left: 0, top: 0, right: 1440, bottom: 900 }, [
    { left: 0, top: 0, right: 1440, bottom: 144 }, { left: 24, top: 92, right: 385, bottom: 470 }, { left: 1043, top: 92, right: 1416, bottom: 833 },
    { left: 396, top: 378, right: 1032, bottom: 854 }]);
  assert.ok(live.left < 0.5 && live.right < 0.5 && Math.abs(live.top - 144 / 900) < 1e-9 && Math.abs(1 - live.bottom - 378 / 900) < 1e-9, JSON.stringify(live));
  // Much larger at the side: the side.
  const side = freeFrame({ left: 0, top: 0, right: 1000, bottom: 1000 }, [{ left: 400, top: 150, right: 1000, bottom: 1000 }]);
  assert.ok(Math.abs(side.right - 0.6) < 1e-9 && side.bottom === 0, JSON.stringify(side));
});

test('freeFrame: the largest rectangle nothing lies over, as insets', () => {
  const box = { left: 100, top: 50, right: 1100, bottom: 550 }; // 1000 x 500
  assert.deepEqual(freeFrame(box, []), { left: 0, right: 0, top: 0, bottom: 0, clear: true });
  // A caption strip along the bottom and a button column on the right (the Live map).
  const live = freeFrame(box, [{ left: 120, top: 450, right: 800, bottom: 530 }, { left: 1030, top: 200, right: 1080, bottom: 540 }]);
  const r3 = (f) => ({ ...f, left: +f.left.toFixed(3), right: +f.right.toFixed(3), top: +f.top.toFixed(3), bottom: +f.bottom.toFixed(3) });
  assert.deepEqual(r3(live), { left: 0, right: 0.07, top: 0, bottom: 0.2, clear: true });
  // Panels top and bottom (the 3D view): the band between them.
  const band = freeFrame(box, [{ left: 100, top: 50, right: 1100, bottom: 150 }, { left: 100, top: 300, right: 700, bottom: 550 }, { left: 800, top: 400, right: 1100, bottom: 550 }]);
  assert.deepEqual(r3(band), { left: 0, right: 0, top: 0.2, bottom: 0.5, clear: true });
  // Things outside the picture do not count; a picture that is almost all covered is reported as such.
  assert.deepEqual(freeFrame(box, [{ left: 0, top: 0, right: 90, bottom: 40 }]), { left: 0, right: 0, top: 0, bottom: 0, clear: true });
  assert.equal(freeFrame(box, [{ left: 100, top: 50, right: 1100, bottom: 500 }]).clear, false);
});

test('with page furniture named, every waypoint and its label sit in the clear rectangle', () => {
  // The Live map (caption below, buttons right) and the 3D view (panels above and below).
  const layouts = [
    { aspect: 2, insets: { left: 0, right: 0.1, top: 0, bottom: 0.28 } },
    { aspect: 1.6, insets: { left: 0, right: 0, top: 0.17, bottom: 0.49 } },
  ];
  const waypointPad = { left: 0.07, right: 0.5, up: 0.14, down: 0.14 };
  for (const peak of peaks) {
    const terrain = terrainFor(peak.id);
    for (const route of routesOf(peak)) {
      const poly = routePolylineKm(route, peak);
      for (const { aspect, insets } of layouts) {
        const pose = openingCamera(poly, terrain, { aspect, insets, waypointPad });
        const clear = routeInView(pose, poly, terrain, { aspect, insets, waypointPad });
        assert.equal(clear.waypointsInFrame, clear.waypoints, `${route.id} aspect ${aspect}`);
        assert.ok(clear.unhiddenShare >= 0.75, `${route.id} aspect ${aspect}: ${clear.unhiddenShare}`);
        assert.match(pose.basis, /clear part of the frame/);
        for (const p of poly) {
          const at = projectToFrame(pose, { xKm: p.x, yKm: p.y, altM: terrain.elevationAt(p.x, p.y) }, { aspect });
          assert.ok(at.h >= -1 + 2 * insets.left && at.h <= 1 - 2 * insets.right && at.v >= -1 + 2 * insets.bottom && at.v <= 1 - 2 * insets.top, `${route.id} ${p.id}: ${at.h}, ${at.v}`);
        }
        const g = terrain.elevationAt(pose.position.xKm, pose.position.yKm);
        if (Number.isFinite(g)) assert.ok(pose.position.altM >= g + OPENING.clearanceM, route.id);
      }
    }
  }
});

test('routeInView counts a waypoint under furniture, or with a cut-off label, as not in view', () => {
  const peak = peaks.find((p) => p.id === 'annapurna-i');
  const terrain = terrainFor(peak.id);
  const poly = routePolylineKm(routesOf(peak)[0], peak);
  const aspect = 1.6;
  const centred = openingCamera(poly, terrain, { aspect }); // fitted to the whole picture
  assert.equal(routeInView(centred, poly, terrain, { aspect }).waypointsInFrame, poly.length);
  const underPanels = routeInView(centred, poly, terrain, { aspect, insets: { left: 0, right: 0, top: 0.17, bottom: 0.49 } });
  assert.ok(underPanels.waypointsInFrame < poly.length, 'a pose fitted to the whole picture leaves waypoints under the panels');
  const cutLabels = routeInView(centred, poly, terrain, { aspect, waypointPad: { right: 1.2 } });
  assert.ok(cutLabels.waypointsInFrame < poly.length);
});

test('the pose is deterministic and differs between routes', () => {
  const everest = peaks.find((p) => p.id === 'everest');
  const terrain = terrainFor('everest');
  const [south, north] = routesOf(everest).map((r) => routePolylineKm(r, everest));
  assert.deepEqual(openingCamera(south, terrain), openingCamera(south, terrain));
  assert.notDeepEqual(openingCamera(south, terrain).position, openingCamera(north, terrain).position);
  assert.match(openingCamera(south, terrain).basis, /every waypoint in frame/);
});

test('without terrain the listed altitudes are used and the whole line is still framed', () => {
  for (const peak of peaks) {
    for (const route of routesOf(peak)) {
      const poly = routePolylineKm(route, peak);
      const pose = openingCamera(poly, null, { aspect: 1.6 });
      const seen = routeInView(pose, poly, null, { aspect: 1.6 });
      assert.equal(seen.waypointsInFrame, seen.waypoints, route.id);
      assert.equal(seen.unhiddenShare, 1);
      assert.match(pose.basis, /no terrain model/);
    }
  }
  const none = openingCamera([], null);
  assert.deepEqual(none.target, { xKm: 0, yKm: 0, altM: 0 });
  assert.equal(routePoints(null).length, 0);
});

test('unhidden: a ridge between the camera and a point hides it', () => {
  // A wall 1 km high along x = 0 on otherwise flat ground.
  const wall = { elevationAt: (x) => (Math.abs(x) < 0.2 ? 6000 : 5000) };
  assert.equal(unhidden(wall, { xKm: -5, yKm: 0, altM: 5200 }, { xKm: 5, yKm: 0, altM: 5000 }), false);
  assert.equal(unhidden(wall, { xKm: -5, yKm: 0, altM: 9000 }, { xKm: 5, yKm: 0, altM: 8000 }), true);
  assert.equal(unhidden(null, { xKm: -5, yKm: 0, altM: 5200 }, { xKm: 5, yKm: 0, altM: 5000 }), true);
});

test('projectToFrame: the target is the centre, a point behind the camera is not in frame', () => {
  const pose = { position: { xKm: 0, yKm: -10, altM: 6000 }, target: { xKm: 0, yKm: 0, altM: 6000 } };
  const centre = projectToFrame(pose, pose.target);
  assert.ok(Math.abs(centre.h) < 1e-12 && Math.abs(centre.v) < 1e-12 && centre.inFrame);
  assert.ok(projectToFrame(pose, { xKm: 2, yKm: 0, altM: 6000 }).h > 0, 'east is to the right when looking north');
  assert.ok(projectToFrame(pose, { xKm: 0, yKm: 0, altM: 7000 }).v > 0, 'higher is up');
  assert.equal(projectToFrame(pose, { xKm: 0, yKm: -20, altM: 6000 }).inFrame, false);
});

test('standingCamera stands at the waypoint and looks at the summit, or back down from it', () => {
  const peak = peaks.find((p) => p.id === 'k2');
  const poly = routePolylineKm(routesOf(peak)[0], peak);
  const c1 = poly.find((p) => p.kind === 'camp');
  const pose = standingCamera(poly, c1.id, null);
  assert.equal(pose.position.xKm, c1.x);
  assert.ok(Math.abs(pose.position.altM - (c1.altM + 1.7)) < 1e-9);
  assert.deepEqual([pose.target.xKm, pose.target.yKm], [poly.at(-1).x, poly.at(-1).y]);
  const top = standingCamera(poly, poly.at(-1).id, null);
  assert.deepEqual([top.target.xKm, top.target.yKm], [poly.at(-2).x, poly.at(-2).y]);
  const east = standingCamera(poly, c1.id, null, { bearingDeg: 90 });
  assert.ok(east.target.xKm > east.position.xKm && Math.abs(east.target.yKm - east.position.yKm) < 1e-9);
});

test('summitHeightNote gives listed and terrain-model heights where the peak has demSummit', () => {
  for (const peak of peaks) {
    const note = summitHeightNote(peak);
    if (!peak.demSummit) { assert.equal(note, null); continue; }
    assert.ok(note.includes(`listed ${Math.round(peak.elevationM).toLocaleString('en-GB')} m`), peak.id);
    assert.ok(note.includes(`${Math.round(peak.demSummit.elevM).toLocaleString('en-GB')} m`), peak.id);
    assert.match(note, /lower|higher|the same/);
  }
  assert.equal(summitHeightNote({ elevationM: 8000 }), null);
  assert.equal(summitHeightNote(null), null);
});
