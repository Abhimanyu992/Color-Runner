// ============================================================
// colors.js - Phase 2: the color-theory engine.
// Pure functions only: no canvas, no game state. That makes every rule
// testable on its own (see colors.test.js) before it touches gameplay.
//
// Convention: a "hue" in this file is an HSL hue in degrees (0-359), the same
// number CSS uses. Color-wheel math (complement = +180, triadic = +120 ...) is
// done in WHEEL space, which depends on the chosen wheel (see below).
// ============================================================
(function (root) {
  'use strict';

  // ---------- Small utilities ----------
  const norm = (deg) => ((deg % 360) + 360) % 360;              // wrap into 0..359.99
  const circDist = (a, b) => { const d = Math.abs(norm(a) - norm(b)); return Math.min(d, 360 - d); };

  // Seeded random generator (mulberry32): same seed -> same sequence.
  // Lets us replay a weird row for debugging; each run just uses a fresh seed.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- RGB <-> HSL ----------
  // h in degrees, s and l in 0..100, r g b in 0..255.
  function hslToRgb(h, s, l) {
    h = norm(h); s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;            // chroma
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const l = (max + min) / 2;
    if (d === 0) return [0, 0, l * 100];
    const s = d / (1 - Math.abs(2 * l - 1));
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [norm(h * 60), s * 100, l * 100];
  }

  // Standard look for a coin: only the HUE varies, so a coin is judged by its hue alone.
  const COIN_S = 85, COIN_L = 55;
  const toCss = (h, s = COIN_S, l = COIN_L) => `hsl(${norm(h).toFixed(1)}, ${s}%, ${l}%)`;

  // ---------- Two color wheels ----------
  // 'rgb': the screen/HSL wheel (additive). Complement of red is cyan.
  // 'ryb': the traditional artist wheel (subtractive-style, red-yellow-blue primaries).
  //        Complement of red is green, of blue is orange, of yellow is violet.
  // The RYB wheel is a convention, not physics, so we define it as a lookup table:
  // [position on the RYB wheel, equivalent HSL hue]. Values between the points are
  // linearly interpolated. These HSL equivalents are my approximation of the
  // classic 12-color wheel and are easy to tune here.
  const RYB_TABLE = [
    [0, 0], [30, 15], [60, 30], [90, 45], [120, 60], [150, 90], [180, 120],
    [210, 165], [240, 240], [270, 262], [300, 285], [330, 322], [360, 360],
  ];

  function mapTable(x, fromCol, toCol) {
    x = norm(x);
    for (let i = 0; i < RYB_TABLE.length - 1; i++) {
      const a = RYB_TABLE[i], b = RYB_TABLE[i + 1];
      if (x >= a[fromCol] && x <= b[fromCol]) {
        const t = (x - a[fromCol]) / (b[fromCol] - a[fromCol]);
        return a[toCol] + t * (b[toCol] - a[toCol]);
      }
    }
    return x;
  }

  let currentWheel = 'ryb';
  const setWheel = (w) => { if (w !== 'rgb' && w !== 'ryb') throw new Error('unknown wheel: ' + w); currentWheel = w; };
  const getWheel = () => currentWheel;

  // HSL hue -> position on the chosen wheel, and back.
  const toWheel = (hue, wheel = currentWheel) => wheel === 'ryb' ? norm(mapTable(hue, 1, 0)) : norm(hue);
  const fromWheel = (pos, wheel = currentWheel) => wheel === 'ryb' ? norm(mapTable(pos, 0, 1)) : norm(pos);

  // Distance between two hues measured ALONG THE CHOSEN WHEEL (0..180 degrees).
  const hueDistance = (a, b, wheel = currentWheel) => circDist(toWheel(a, wheel), toWheel(b, wheel));

  // ---------- Color-theory rules ----------
  // Each rule is a list of offsets (degrees on the wheel) from the base color.
  const RULES = {
    complementary:      { label: 'Complement',       offsets: [180] },
    analogous:          { label: 'Analogous',        offsets: [-30, 30] },
    triadic:            { label: 'Triadic',          offsets: [120, 240] },
    splitComplementary: { label: 'Split-complement', offsets: [150, 210] },
  };

  // The exact hues (HSL) that satisfy a rule for a given base hue.
  function targetHues(rule, baseHue, wheel = currentWheel) {
    const base = toWheel(baseHue, wheel);
    return RULES[rule].offsets.map((o) => fromWheel(base + o, wheel));
  }

  // Rule checker: is `candidate` within `tol` degrees (on the wheel) of any target?
  // tol = 15 is half of a 30-degree step, so every hue belongs to at most one target.
  function satisfiesRule(rule, baseHue, candidate, tol = 15, wheel = currentWheel) {
    return targetHues(rule, baseHue, wheel).some((t) => hueDistance(t, candidate, wheel) <= tol);
  }

  // ---------- Row generation: 1 correct coin + decoys, fair by construction ----------
  // opts: rng (function), tol, margin, gap, decoys, wheel
  //   tol    : degrees a coin may stray from a target and still count as correct
  //   margin : decoys must be at least tol + margin away from EVERY target (no gray zone)
  //   gap    : any two coins in the row, and any decoy vs the base, differ by >= gap degrees
  function generateRow(rule, baseHue, opts = {}) {
    const rng = opts.rng || Math.random;
    const tol = opts.tol ?? 15, margin = opts.margin ?? 15, gap = opts.gap ?? 30;
    const nDecoys = opts.decoys ?? 2;
    const wheel = opts.wheel || currentWheel;
    const targets = targetHues(rule, baseHue, wheel);

    // Correct coin: a random target, nudged by jitter so the exact hue is never memorizable.
    const pick = targets[Math.floor(rng() * targets.length)];
    const correct = fromWheel(toWheel(pick, wheel) + (rng() * 2 - 1) * tol * 0.6, wheel);

    const chosen = [correct], decoys = [];
    const ok = (h) =>
      targets.every((t) => hueDistance(t, h, wheel) >= tol + margin) &&
      hueDistance(baseHue, h, wheel) >= gap &&
      chosen.every((c) => hueDistance(c, h, wheel) >= gap);

    for (let i = 0; i < nDecoys; i++) {
      let found = null;
      for (let tries = 0; tries < 200 && found === null; tries++) {   // random sampling first
        const h = fromWheel(rng() * 360, wheel);
        if (ok(h)) found = h;
      }
      if (found === null) {                                            // fallback: scan the wheel
        const start = rng() * 360;
        for (let d = 0; d < 360 && found === null; d += 2) {
          const h = fromWheel(start + d, wheel);
          if (ok(h)) found = h;
        }
      }
      if (found === null) throw new Error('could not place a decoy (rule too crowded)');
      decoys.push(found); chosen.push(found);
    }
    return { correct, decoys };
  }

  root.Colors = {
    norm, circDist, mulberry32, hslToRgb, rgbToHsl, toCss, COIN_S, COIN_L,
    setWheel, getWheel, toWheel, fromWheel, hueDistance,
    RULES, targetHues, satisfiesRule, generateRow,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Colors;
})(typeof globalThis !== 'undefined' ? globalThis : this);
