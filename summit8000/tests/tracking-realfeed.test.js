// Checks the importer against the structure of a real inReach MapShare KML export
// (field names and value formats as Garmin writes them; personal details replaced).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseInReachKml } from '../core/tracking.js';

const kml = readFileSync(new URL('./fixtures/inreach-feed-structure.kml', import.meta.url), 'utf8');

test('real inReach export structure parses to one fix with no warnings', () => {
  const { fixes, warnings } = parseInReachKml(kml);
  assert.equal(fixes.length, 1, 'the track-log LineString placemark is not a fix');
  assert.deepEqual(warnings, []);
  const f = fixes[0];
  assert.equal(f.time, '2018-11-16T10:45:00.000Z');
  assert.equal(f.lat, 27.9735);
  assert.equal(f.lon, 86.93);
  assert.equal(f.elevM, 7906); // "7906.00 m from MSL"
  assert.equal(f.velocityKmh, 0); // "0.0 km/h"
  assert.equal(f.courseDeg, 0); // "0.00 ° True"
  assert.equal(f.validGpsFix, true); // "True"
  assert.equal(f.inEmergency, false); // "False"
  assert.equal(f.event, 'Quick Text to MapShare received');
  assert.equal(f.text, 'Sample check-in message');
});
