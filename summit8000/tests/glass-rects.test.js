import test from 'node:test';
import assert from 'node:assert/strict';
import { radiusPx, limitRects, notesCorner, around } from '../app/glassRects.js';

const rect = (x, y, width, height, blur = false) => ({ x, y, width, height, radius: 0, blur });

test('radius: the computed value, held to half the shorter side', () => {
  assert.equal(radiusPx('18px', 300, 200), 18);
  assert.equal(radiusPx('999px', 860, 56), 28);
  assert.equal(radiusPx('50%', 40, 40), 20);
  assert.equal(radiusPx('', 40, 40), 0);
});

test('more than 32 areas: neighbours without blur are joined, shells are kept, nothing is left uncovered', () => {
  const shells = [rect(0, 0, 100, 40, true), rect(900, 0, 100, 40, true)];
  const chips = Array.from({ length: 40 }, (_, i) => rect(i * 50, 500, 44, 44));
  const out = limitRects([...shells, ...chips]);
  assert.equal(out.length, 32);
  assert.deepEqual(out.filter((r) => r.blur), shells);
  for (const c of chips) assert.ok(out.some((r) => r.x <= c.x && r.y <= c.y && r.x + r.width >= c.x + c.width && r.y + r.height >= c.y + c.height));
  assert.equal(limitRects(shells).length, 2);
});

test('notes corner: bottom left when that is clear, above what stands there when it is not', () => {
  const page = { x: 0, y: 0, width: 1920, height: 1080 };
  assert.deepEqual(notesCorner([rect(1400, 100, 500, 900, true)], page), { x: 24, y: 1056 });
  assert.deepEqual(notesCorner([rect(24, 1000, 800, 60)], page), { x: 24, y: 992 });
  // 140 px above the corner stay clear: a panel that ends 164 px from the bottom leaves it, one 10 px lower does not.
  assert.deepEqual(notesCorner([rect(24, 890, 1800, 26)], page), { x: 24, y: 1056 });
  assert.deepEqual(notesCorner([rect(24, 890, 1800, 36)], page), { x: 24, y: 882 });
  // A side panel leaves less than the full width: the corner stays, beside the panel.
  assert.deepEqual(notesCorner([rect(640, 80, 380, 800, true)], { x: 0, y: 0, width: 1024, height: 900 }), { x: 24, y: 876 });
  // Nowhere clear: still an answer.
  assert.deepEqual(notesCorner([rect(0, 0, 1920, 1080)], page), { x: 24, y: 1056 });
});

test('a view that is a page is clickable round its hole and not in it', () => {
  const out = around(rect(0, 80, 1000, 720), rect(200, 100, 400, 300));
  assert.equal(out.reduce((a, r) => a + r.width * r.height, 0), 1000 * 720 - 400 * 300);
  assert.equal(out.some((r) => 300 > r.x && 300 < r.x + r.width && 200 > r.y && 200 < r.y + r.height), false);
  assert.equal(around(rect(0, 80, 1000, 720), null).length, 1);
});
