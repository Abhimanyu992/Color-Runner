// Run with:  node colors.test.js
const assert = require('assert');
const C = require('./colors.js');
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ok  ' + name); };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`);

console.log('\nRGB <-> HSL');
test('pure colors convert correctly', () => {
  assert.deepStrictEqual(C.hslToRgb(0, 100, 50), [255, 0, 0]);
  assert.deepStrictEqual(C.hslToRgb(120, 100, 50), [0, 255, 0]);
  assert.deepStrictEqual(C.hslToRgb(240, 100, 50), [0, 0, 255]);
  assert.deepStrictEqual(C.hslToRgb(60, 100, 50), [255, 255, 0]);
});
test('round trip RGB -> HSL -> RGB for 1000 random colors', () => {
  const rng = C.mulberry32(1);
  for (let i = 0; i < 1000; i++) {
    const rgb = [rng() * 256 | 0, rng() * 256 | 0, rng() * 256 | 0];
    const [h, s, l] = C.rgbToHsl(...rgb);
    const back = C.hslToRgb(h, s, l);
    back.forEach((v, k) => assert.ok(Math.abs(v - rgb[k]) <= 1, `${rgb} -> ${back}`));
  }
});

console.log('\nWheels');
test('RYB mapping is a clean round trip and strictly increasing', () => {
  let prev = -1;
  for (let h = 0; h < 360; h += 0.5) {
    const w = C.toWheel(h, 'ryb');
    near(C.fromWheel(w, 'ryb'), h, 1e-6);
    assert.ok(w > prev); prev = w;
  }
});
test('complements differ between the wheels', () => {
  C.setWheel('rgb');
  near(C.targetHues('complementary', 0)[0], 180);     // red -> cyan
  near(C.targetHues('complementary', 240)[0], 60);    // blue -> yellow
  C.setWheel('ryb');
  near(C.targetHues('complementary', 0)[0], 120);     // red -> green
  near(C.targetHues('complementary', 240)[0], 30);    // blue -> orange
  near(C.targetHues('complementary', 60)[0], 285);    // yellow -> violet
});

console.log('\nRules (RYB wheel)');
test('triadic of red is yellow + blue (the primaries)', () => {
  const t = C.targetHues('triadic', 0, 'ryb');
  near(t[0], 60); near(t[1], 240);
});
test('analogous / split-complement of red', () => {
  const a = C.targetHues('analogous', 0, 'ryb'); near(a[0], 322); near(a[1], 15);
  const s = C.targetHues('splitComplementary', 0, 'ryb'); near(s[0], 90); near(s[1], 165);
});
test('rule checker accepts within tolerance and rejects outside it', () => {
  const t = C.targetHues('complementary', 0, 'ryb')[0];
  assert.ok(C.satisfiesRule('complementary', 0, t, 15, 'ryb'));
  assert.ok(C.satisfiesRule('complementary', 0, C.fromWheel(C.toWheel(t, 'ryb') + 14, 'ryb'), 15, 'ryb'));
  assert.ok(!C.satisfiesRule('complementary', 0, C.fromWheel(C.toWheel(t, 'ryb') + 16, 'ryb'), 15, 'ryb'));
  assert.ok(!C.satisfiesRule('complementary', 0, 0, 15, 'ryb'));   // the base itself is never an answer
});

console.log('\nRow generation (property test, 40,000 rows)');
test('every row has exactly one valid answer and fair decoys, on both wheels', () => {
  const rng = C.mulberry32(2026);
  let rows = 0, minDecoyToTarget = 999, minPair = 999;
  for (const wheel of ['rgb', 'ryb']) {
    for (const rule of Object.keys(C.RULES)) {
      for (let i = 0; i < 5000; i++) {
        const base = rng() * 360;
        const row = C.generateRow(rule, base, { rng, wheel });
        assert.ok(C.satisfiesRule(rule, base, row.correct, 15, wheel), 'correct coin must satisfy the rule');
        const targets = C.targetHues(rule, base, wheel);
        const all = [row.correct, ...row.decoys];
        row.decoys.forEach((d) => {
          assert.ok(!C.satisfiesRule(rule, base, d, 15, wheel), 'decoy must not satisfy the rule');
          targets.forEach((t) => { minDecoyToTarget = Math.min(minDecoyToTarget, C.hueDistance(t, d, wheel)); });
        });
        for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++)
          minPair = Math.min(minPair, C.hueDistance(all[a], all[b], wheel));
        rows++;
      }
    }
  }
  assert.ok(minDecoyToTarget >= 30 - 1e-6 && minPair >= 30 - 1e-6);
  console.log(`      ${rows} rows | closest decoy-to-target: ${minDecoyToTarget.toFixed(1)} deg | closest two coins: ${minPair.toFixed(1)} deg`);
});
test('same seed gives the same row (replayable bugs)', () => {
  const a = C.generateRow('triadic', 100, { rng: C.mulberry32(7) });
  const b = C.generateRow('triadic', 100, { rng: C.mulberry32(7) });
  assert.deepStrictEqual(a, b);
});

console.log(`\n${passed} test groups passed.\n`);
