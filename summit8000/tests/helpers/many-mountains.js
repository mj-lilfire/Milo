// Made-up mountains for the scaling tests. Never shipped: nothing in app/ or data/ uses this.
export function manyMountains(n) {
  let seed = 20261230;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const belts = [[36, 72, 9, 14], [28, 86, 4, 14], [46, 9, 3, 8], [-20, -69, 20, 4], [62, -150, 5, 10], [43, 43, 2, 6], [-43, 170, 4, 3], [0, 37, 6, 4]];
  return Array.from({ length: n }, (_, i) => {
    const b = belts[i % belts.length];
    return { id: `test-peak-${i}`, name: `Test Peak ${i}`, heightM: Math.round(4000 + rnd() * 3900), heightSource: 'made up for a test', lat: b[0] + (rnd() - 0.5) * 2 * b[2], lon: b[1] + (rnd() - 0.5) * 2 * b[3], countries: ['Testland'], range: `Test Range ${i % 12}`, collection: 'test' };
  });
}
