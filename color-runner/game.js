// ============================================================
// COLOR RUNNER - Phase 1: loop, state machine, 3-height movement
// ============================================================

// ---------- CONFIG: every tunable number lives here ----------
const CONFIG = {
  width: 1280,
  height: 720,
  groundY: 600,            // y pixel of the running line
  playerX: 280,            // player stays fixed; the world scrolls past
  laneHeights: [0, 170, 340], // ground, mid, top (px above the running line)
  gravity: 1200,           // px/s^2 (tuned by the player; 3000 and 2000 felt too heavy)
  fastFallMult: 3,         // gravity multiplier while Down is held and falling
  maxDt: 1 / 20,           // clamp: a lag spike never advances more than 50 ms
  // Placeholder speed ramp (replaced by the real motion-value system in Phase 3)
  testScrollMin: 270,      // px/s the world scrolls at during the cutscene
  // Stickman animation
  strideFactor: 0.025,     // radians of run cycle per pixel scrolled
  leanMinDeg: 12,          // forward lean at the start
  // Coins (Phase 3a)
  coinDrawR: 22, coinHitR: 25,   // drawn radius 22 (44 px), hitbox 50 px
  coinGold: '#f2c230',           // normal coins: neutral gold, same round shape as every coin
  streakStart: 2, streakCap: 8,   // correct coins needed to shake the chaser: starting value and cap
  effects: { tint: 1.5 },   // seconds the "+coins" power-up is shown on the HUD
  ultimate: { seconds: 10, window: 30, scoreMult: 2, magnetRadius: 256, magnetPull: 900 },   // magnetRadius = 1/5 of the screen width (horizontal; vertically unlimited). WHITE power: collect R, G and B within `window` s
  power: {                  // indexed by difficulty (Thief, Bandit, Jailbreaker, Havoc Wreaker). Correct coins give these;
                            // the matching WRONG coin gives the opposite (R/M, G/Y, B/C are pairs)
    coins: [12, 9, 6, 3],             // Red: +coins           | Magenta: -coins
    gold: [0.5, 0.3, 0.2, 0.1],       // Green: +% gold coins, -% obstacles | Yellow: -% gold coins, +% obstacles
    score: [2.0, 1.75, 1.5, 1.25],    // Blue: distance score earns x this   | Cyan: divided by this (slower)
    seconds: 12,                      // how long a Green / Blue power-up lasts
  },
  // Chain spawner (Phase 3b). Tier-specific values come later; these are Bandit-like placeholders.
  stagger: 0.40,           // min seconds between consecutive coins on the clean path
  moveMargin: 1.2,         // safety factor on the simulated lane-to-lane move times
  chainGapMin: 4, chainGapMax: 5,   // quiet seconds between chains (random in this range)
  arcChance: 0.3, arcStep: 0.35,    // share of chains that trace a delayed-double-jump arc; seconds between its coins
  chainStart: 4, chainCap: 8, chainGrowSeconds: 40,  // slots per chain: grows over a long run
  coinValue: { normal: 1, correct: 0, wrong: -1 },   // coin counter: normal +1, correct 0, wrong -1
  minCoinMultiplier: 1,    // score = distance score x max(this, coins). Set 0 for the literal product (0 coins = 0 score)
  hueJitter: 8,            // degrees a coin's hue may stray from its exact wheel colour
  // Per-difficulty coin mix (placeholders to tune). Index = tier: Thieves, Bandit, Jailbreaker, Havoc Wreaker.
  //  step/growth/mCap/scrollCap  motion value grows x(1+growth) every `step` s up to mCap; scroll px/s = scrollCap*sqrt(M/mCap)
  //  nEvery/nAdd/editable        streak target grows by nAdd every nEvery steps (0 = fixed); editable = player picks the start
  //  scorePerSec  distance score per second;  obstacleBoost  tuning value, calibrated so obstacles per gap rise ~10% / 20% / 30% / 50% over the base
  //  dry          chance a chain contains NO correct coin
  //  dryAfterTwo  that chance once two chains in a row were dry (small: a correct coin is nearly always "due")
  //  correctShare chance each path coin is correct, in a chain that has correct coins (0 correct coins if dry)
  //  side         chance a slot gets a second coin in another lane
  //  decoyEarly / decoyLate   share of those side coins that are WRONG in the first / second half of a chain
  tiers: [
    { step: 30, growth: 0.18, mCap: 11, scrollCap: 895,  nEvery: 0, nAdd: 0, editable: false, scorePerSec: 5, obstacleBoost: 0.12, dry: 0.25, dryAfterTwo: 0.05, correctShare: 0.25, side: 0.25, decoyEarly: 0.05, decoyLate: 0.50 },
    { step: 25, growth: 0.24, mCap: 15, scrollCap: 1062, nEvery: 2, nAdd: 1, editable: false, scorePerSec: 10, obstacleBoost: 0.25, dry: 0.35, dryAfterTwo: 0.08, correctShare: 0.20, side: 0.35, decoyEarly: 0.10, decoyLate: 0.70 },
    { step: 15, growth: 0.39, mCap: 18, scrollCap: 1173, nEvery: 1, nAdd: 1, editable: true, scorePerSec: 20, obstacleBoost: 0.39, dry: 0.45, dryAfterTwo: 0.10, correctShare: 0.15, side: 0.45, decoyEarly: 0.15, decoyLate: 0.85 },
    { step: 10, growth: 0.60, mCap: 25, scrollCap: 1400, nEvery: 1, nAdd: 2, editable: true, scorePerSec: 25, obstacleBoost: 0.68, dry: 0.55, dryAfterTwo: 0.15, correctShare: 0.12, side: 0.55, decoyEarly: 0.25, decoyLate: 0.95 },
  ],   // points on the permanent coin counter
  dodgeChance: 0.5, dodgeDelay: 0.5,                 // fast-fall dodge: mid decoy this long after a top coin
  jumpOvershoot: 1.25,     // a single jump peaks this much ABOVE the mid lane, so delayed jumps still reach it
  cancelLockSeconds: 0.15, // after a jump, Down can't cancel it for this long (anti-exploit)
  // Obstacles (lethal on touch). They only spawn in the quiet gap between chains.
  obstacleMargin: 1.1,     // seconds kept clear around a chain's first and last coin
  obstacleSpacing: 0.85,    // min seconds between two obstacles
  obstacleChance: 0.8, airShare: 0.3,   // chance a gap gets obstacles; share that are air (top lane) ones
  obsInset: 8,             // hitbox is inset this many px per side from the drawn shape
  obstacleTypes: {         // drawn size; 'air' ones hang in the top lane only
    bird:     { air: true,  w: 60,  h: 34 }, plane:  { air: true,  w: 104, h: 40 },
    dumpster: { air: false, w: 84,  h: 66 }, car:    { air: false, w: 140, h: 62 },
    bike:     { air: false, w: 72,  h: 54 }, rubble: { air: false, w: 96,  h: 38 },
  },
  chaserGap: 130,          // px behind the runner when the chaser is on screen
  chaserSlide: 110,        // px he drops further back as recovery progresses
  caughtSeconds: 1.9,      // length of the catch animation before the game-over screen
  armSwing: 0.7,           // radians: arm swing at start (grows a little with speed)
  armBend: 1.3,            // radians: elbow bend (~75 deg), forearm hinged forward
  spinSeconds: 0.5,        // duration of the double-jump somersault
  landSquashSeconds: 0.18, // how long the landing crouch + lunge lasts
  landSquashPx: 9,         // how far the hips drop at touchdown
  landSquashMinSpeed: 400, // px/s: gentler landings skip the crouch, lunge and dust
  landLungePx: 10,         // hips jolt this far forward at touchdown (feet stay planted)
  landLungeDeg: 16,        // extra forward lean at touchdown
  rollSeconds: 0.3,        // length of the landing roll
  rollMinSpeed: 1100,      // px/s: only heavy landings (fast-fall) trigger the roll
  armBackBend: 0.55,       // elbow bend multiplier at the full back swing (1 = no change)
  leanMaxDeg: 35,          // forward lean at max speed (a hard sprint, not a fall)
  cutsceneSeconds: 2.3,
  player: { w: 48, h: 72, hitW: 40, hitH: 64 },
};
// A single jump must peak at the mid lane height, so jump speed is DERIVED from it:
// peak = v^2 / (2g)  =>  v = sqrt(2 * g * peak)
CONFIG.jumpSpeed = Math.sqrt(2 * CONFIG.gravity * CONFIG.laneHeights[1] * CONFIG.jumpOvershoot);

// ---------- Difficulty themes: scenery gets darker and redder with difficulty ----------
const THEMES = [
  { name: 'THIEF',       skyTop: '#8fd3c4', skyBot: '#dcefc2', hill: '#5f9f63', ground: '#3f7a45', tick: '#6fb273' },
  { name: 'BANDIT',        skyTop: '#8d8a4c', skyBot: '#d7ad5e', hill: '#6b5a36', ground: '#4a3d26', tick: '#6e5d3a' },
  { name: 'JAILBREAKER',   skyTop: '#4a2420', skyBot: '#b8563a', hill: '#33191a', ground: '#261312', tick: '#47231f' },
  { name: 'HAVOC WREAKER', skyTop: '#1f0505', skyBot: '#8f1a10', hill: '#150404', ground: '#0f0303', tick: '#3a0c08' },
];
// The player's wheel: its 3 colours are the CORRECT coins; the 3 opposite (complementary) colours are WRONG.
const WHEELS = { RGB: { wheel: 'rgb', hues: [0, 120, 240] },     // correct R G B, wrong C M Y
                 CMY: { wheel: 'rgb', hues: [180, 300, 60] } };   // correct C M Y, wrong R G B
let wheelName = 'RGB';
let motion = 1, baseStreak = 2, effect = null, tintColor = '#fff', tintT = 0, outlinePass = false, buff = null, tutorial = null, ult = null, picked = { coins: -999, gold: -999, score: -999 };   // buff: active power-up   // effect: {kind, color} until the chaser is shaken off
let chaser = { x: -150, reach: 0, fall: 0 }, cutsceneSeen = false, cutJumped = false;
let caught = { speed: 0, startX: -150 }, shake = 0;   // catch-sequence start values; screen-shake timer   // reach: arms out (0-1), fall: toppled (0-1)
let tier = 0;            // selected difficulty (scenery only for now; tier numbers come in Phase 5)

// ---------- Setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
function fitCanvas() {            // render at the real on-screen pixel size so the picture is never upscaled (blurry)
  if (!canvas.getBoundingClientRect) return;
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.width * dpr * CONFIG.height / CONFIG.width);
}
window.addEventListener('resize', fitCanvas); fitCanvas();

const State = { MENU: 'menu', CUTSCENE: 'cutscene', PLAYING: 'playing', CAUGHT: 'caught', GAMEOVER: 'gameover' };
let state = State.MENU;
let stateTime = 0;       // seconds spent in the current state
let scrollX = 0;         // how far the world has scrolled (for the ground ticks)
let coins = [], clusters = [], spawnQueue = [], spawnClock = 0, nextChainAt = 1, lastLane = 0, dryChains = 0, rng = Math.random;
let distScore = 0, coinCount = 0, recovery = 0, chaserLevel = 0, lockedN = 0, showKinds = false;
let currentSpeed = 0;    // px/s the world is scrolling right now
const particles = [];    // dust puffs (visual only)
let speedRatio = 0;      // 0 = starting speed, 1 = max speed (drives lean and arm pose)
let showDebug = true;    // press H to toggle lane guides and hitbox

const player = { h: 0, vy: 0, jumps: 0, color: '#ffffff', spinT: 1, fall: 0, sinceJump: 99, landT: 0, landPower: 0, rollT: 1 }; // h = height above the running line

function setState(next) { state = next; stateTime = 0; }

function resetRun() {
  player.h = 0; player.vy = 0; player.jumps = 0;
  scrollX = 0; speedRatio = 0; currentSpeed = 0;
  player.spinT = 1; player.sinceJump = 99; player.landT = 0; player.landPower = 0; player.rollT = 1; player.fall = 0; particles.length = 0;
  coins = []; clusters = []; spawnQueue = []; spawnClock = 0; nextChainAt = 1; lastLane = 0; dryChains = 0; obstacles = []; obstacleQueue = []; coinCount = recovery = chaserLevel = lockedN = 0;
  rng = Colors.mulberry32(Date.now()); distScore = 0;
  motion = 1; effect = null; buff = null; tutorial = null; ult = null; picked = { coins: -999, gold: -999, score: -999 }; tintT = 0; player.color = '#ffffff';
  chaser = { x: -150, reach: 0, fall: 0 }; cutJumped = false;
}

// ---------- Input ----------
const keys = { down: false };

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; // holding a key must not re-trigger jumps

  if (e.code === 'Enter') {
    if (state === State.MENU || state === State.GAMEOVER) { resetRun(); setState(State.CUTSCENE); }
    else if (state === State.CUTSCENE && cutsceneSeen) endCutscene();   // skippable after the first time
  }
  if ((state === State.MENU || state === State.GAMEOVER) && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code))
    tier = Math.max(0, Math.min(THEMES.length - 1, tier + (['ArrowLeft', 'KeyA'].includes(e.code) ? -1 : 1)));
  if ((state === State.MENU || state === State.GAMEOVER) && e.code === 'KeyW') {
    const names = Object.keys(WHEELS); wheelName = names[(names.indexOf(wheelName) + 1) % names.length];
  }
  if ((state === State.MENU || state === State.GAMEOVER) && CONFIG.tiers[tier].editable && ['ArrowUp', 'ArrowDown'].includes(e.code))
    baseStreak = Math.max(CONFIG.streakStart, Math.min(CONFIG.streakCap, baseStreak + (e.code === 'ArrowUp' ? 1 : -1)));
  if (e.code === 'KeyT' && state === State.MENU) startTutorial();
  if (tutorial && (e.code === 'Escape' || (e.code === 'Enter' && TUT[tutorial.i].final))) exitTutorial();
  if (e.code === 'KeyH') showDebug = !showDebug;
  if (e.code === 'KeyK') showKinds = !showKinds; // show C / W / N on coins
  if (e.code === 'KeyG' && state === State.PLAYING) setState(State.GAMEOVER); // temporary test key
  if (e.code === 'KeyT' && state === State.PLAYING) { const T = CONFIG.tiers[tier]; stateTime = T.step * Math.ceil(Math.log(T.mCap) / Math.log(1 + T.growth)); } // temporary: jump to max speed

  if (['Space', 'ArrowUp', 'KeyW'].includes(e.code) && state === State.PLAYING) jump();
  if (['ArrowDown', 'KeyS'].includes(e.code)) { keys.down = true; cancelJump(); }
});
window.addEventListener('blur', () => { keys.down = false; });   // never leave Down stuck after alt-tab
window.addEventListener('keyup', (e) => {
  if (['ArrowDown', 'KeyS'].includes(e.code)) keys.down = false;
});

// ---------- Player physics ----------
// Jump cancel: tapping Down while still rising kills the upward speed, so he falls from rest
// (holding Down then speeds the fall). It only works some time after a jump press, so you
// can't jump and instantly cancel to get a free dodge.
function cancelJump() {
  if (state === State.PLAYING && player.h > 0 && player.vy > 0 && player.sinceJump >= CONFIG.cancelLockSeconds) { player.vy = 0; if (tutorial) tutorial.flags.cancel = true; }
}

function jump() {
  if (player.jumps >= 2) return;
  player.sinceJump = 0;         // single + double jump only
  const fromGround = player.h <= 0;
  player.rollT = 1;                      // jumping cancels any roll in progress
  player.vy = CONFIG.jumpSpeed;          // SET (not add) the velocity, so a second jump
  player.jumps++;                        // peaks at (height when pressed) + one jump height
  if (tutorial) { tutorial.flags.jump = true; if (player.jumps === 2) tutorial.flags.double = true; }
  if (fromGround) puff(CONFIG.playerX, CONFIG.groundY, 5, 0.6);                         // takeoff dust
  else player.spinT = 0;                                                                // start the flip (wind trail is drawn with the sprite)
}

function updatePlayer(dt) {
  const wasAirborne = player.h > 0;
  player.spinT = Math.min(1, player.spinT + dt / CONFIG.spinSeconds);
  player.landT = Math.max(0, player.landT - dt);
  player.sinceJump += dt;
  player.rollT = Math.min(1, player.rollT + dt / CONFIG.rollSeconds);

  const falling = player.vy <= 0 && player.h > 0;
  const g = CONFIG.gravity * (keys.down && falling ? CONFIG.fastFallMult : 1);
  player.vy -= g * dt;
  player.h += player.vy * dt;
  if (player.h <= 0) {                   // landed (or still standing)
    const impact = -player.vy;           // how hard we hit, px/s
    player.h = 0; player.vy = 0; player.jumps = 0;
    if (wasAirborne) {
      player.spinT = 1;                  // stop any flip mid-way
      if (impact > CONFIG.landSquashMinSpeed) {
        player.landPower = Math.max(0.5, Math.min(1, impact / 1200)); // harder landing = bigger jolt
        if (impact >= CONFIG.rollMinSpeed) player.rollT = 0;           // heavy landing: roll out of it
        else player.landT = CONFIG.landSquashSeconds;                  // normal landing: crouch + lunge
        puff(CONFIG.playerX, CONFIG.groundY, 4 + Math.round(impact / 400), Math.min(1.2, impact / 900));
      }
    }
  }
}

// ---------- Dust particles (visual only, so plain Math.random is fine) ----------
function puff(x, y, count, power) {
  for (let i = 0; i < count; i++) {
    const vx = (Math.random() - 0.5) * 300 * power;
    const vy = -(40 + Math.random() * 140) * power;
    const life = 0.3 + Math.random() * 0.2;
    particles.push({ x, y, vx, vy, life, max: life });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += (p.vx - currentSpeed) * dt;   // dust stays put in the world, so it slides left with the ground
    p.y += p.vy * dt;
    p.vy += 500 * dt;
  }
}

function drawParticles() {
  for (const p of particles) {
    const a = p.life / p.max;
    ctx.fillStyle = `rgba(255,255,255,${(a * 0.55).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3 + (1 - a) * 5, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- Coins, streak and chaser rules (Phase 3a) ----------
// kind: 'correct' | 'normal' | 'wrong'.  Only hue tells the player which is which.
const coinY = (h) => CONFIG.groundY - h - CONFIG.player.hitH / 2; // coin centre for a coin h px above the line

// ---------- Chain spawner (Phase 3b) ----------
// MOVE[a][b] = minimum seconds to get from a coin in lane a to a coin in lane b, measured by
// stepping the same jump/fall physics the player uses (fast-fall assumed for going down).
const MOVE = (() => {
  const g = CONFIG.gravity, v = CONFIG.jumpSpeed, H = CONFIG.laneHeights, dt = 0.001;
  const band = CONFIG.coinHitR + CONFIG.player.hitH / 2;
  const rise = (h, vy, goal) => { let t = 0; while (h < goal && t < 3) { vy -= g * dt; h += vy * dt; t += dt; } return t; };
  const fall = (h, goal) => { let vy = 0, t = 0; while (h > goal && t < 3) { vy -= g * CONFIG.fastFallMult * dt; h += vy * dt; t += dt; } return t; };
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  m[0][1] = rise(0, v, H[1] - band);
  m[1][2] = rise(H[1], v, H[2] - band);                  // second jump pressed at the mid apex
  let best = 9;                                          // ground -> top: try every second-jump delay
  for (let s2 = 0.02; s2 < 1; s2 += 0.005) {
    let h = 0, vy = v;
    for (let t = 0; t < s2; t += dt) { vy -= g * dt; h += vy * dt; }
    best = Math.min(best, s2 + rise(h, v, H[2] - band));
  }
  m[0][2] = best;
  m[1][0] = fall(H[1], H[0] + band); m[2][1] = fall(H[2], H[1] + band); m[2][0] = fall(H[2], H[0] + band);
  return m;
})();

const pickLane = (from) => {                             // favour staying put or moving one lane
  const w = [0, 1, 2].map((l) => [0.3, 0.5, 0.2][Math.abs(l - from)]);
  let r = rng() * (w[0] + w[1] + w[2]);
  for (let l = 0; l < 3; l++) { r -= w[l]; if (r <= 0) return l; }
  return 1;
};

// Hue for a coin: one of the wheel's 3 colours with equal chance (a third each). A correct coin uses
// the wheel colour itself; a wrong coin uses that colour's complement. A little jitter keeps shades varied.
function coinHue(kind) {
  const W = WHEELS[wheelName];
  const base = W.hues[Math.floor(rng() * 3)];
  const hue = kind === 'correct' ? base : Colors.targetHues('complementary', base, W.wheel)[0];
  return Colors.fromWheel(Colors.toWheel(hue, W.wheel) + (rng() * 2 - 1) * CONFIG.hueJitter, W.wheel);
}

// Decides whether the next chain has NO correct coin. Dry chains are common, but after two in a row
// another one is rare, so a correct coin always turns up eventually.
function rollDry() {
  const T = tierMix();
  const dry = rng() < (dryChains >= 2 ? T.dryAfterTwo : T.dry);
  dryChains = dry ? dryChains + 1 : 0;
  return dry;
}

// Builds one chain and queues its coins with spawn TIMES (not positions), so spacing in
// seconds stays right even while the scroll speed changes. Returns the time of its last coin.
function buildChain(startT) {
  const n0 = spawnQueue.length;
  const n = Math.min(CONFIG.chainCap, CONFIG.chainStart + Math.floor(stateTime / CONFIG.chainGrowSeconds));
  const T = tierMix(), dry = rollDry();
  const cl = { coins: [], total: 0, spawned: 0, touched: false, done: false };
  const make = (kind, lane, t, path) => {
    const h = CONFIG.laneHeights[lane];
    const hue = kind === 'normal' ? null : coinHue(kind);
    spawnQueue.push({ t, kind, hue, lane, h, path, taken: false, cluster: cl }); cl.total++;
  };
  let t = startT, lane = pickLane(lastLane), forced = Math.floor(rng() * n);
  for (let i = 0; i < n; i++) {
    const late = i / Math.max(1, n - 1) >= 0.5;          // second half of the chain
    const kind = (!dry && (i === forced || rng() < T.correctShare)) ? 'correct' : 'normal';   // mostly normals
    make(kind, lane, t, true);                           // the clean path always has a safe coin here
    if (rng() < T.side) {                 // side coin: a decoy (mostly late) or a greedy normal
      const others = [0, 1, 2].filter((l) => l !== lane);
      make(rng() < (late ? T.decoyLate : T.decoyEarly) ? 'wrong' : 'normal', others[Math.floor(rng() * 2)], t, false);
    }
    if (i === n - 1) break;
    const next = pickLane(lane);
    let gap = Math.max(CONFIG.stagger, MOVE[lane][next] * CONFIG.moveMargin);
    if (late && lane === 2 && next === 0 && rng() < CONFIG.dodgeChance) {   // fast-fall dodge pattern
      make('wrong', 1, t + CONFIG.dodgeDelay, false);    // free fall passes through it, fast-fall doesn't
      gap = Math.max(gap, CONFIG.dodgeDelay + 0.25);
    }
    t += gap; lane = next;
  }
  const gp = goldFactor();                                   // Green: ~gp more gold coins, Yellow: ~gp fewer
  if (gp !== 0) {
    const mine = spawnQueue.slice(n0), drop = new Set();
    for (const q of mine.slice()) {
      if (q.kind !== 'normal') continue;
      if (gp > 0 && rng() < gp) {                            // add a gold coin in a free lane at the same moment
        const free = [0, 1, 2].filter((l) => !mine.some((m) => m.t === q.t && m.lane === l));
        if (free.length) {
          const l2 = free[Math.floor(rng() * free.length)];
          const c = { t: q.t, kind: 'normal', hue: null, lane: l2, h: CONFIG.laneHeights[l2], path: false, taken: false, cluster: cl };
          spawnQueue.push(c); mine.push(c); cl.total++;
        }
      } else if (gp < 0 && rng() < -gp) drop.add(q);          // Yellow: some gold coins never appear
    }
    if (drop.size >= mine.length) drop.delete([...drop][0]);       // but a chain always keeps at least one coin
    if (drop.size) { spawnQueue = spawnQueue.filter((q) => !drop.has(q)); cl.total -= drop.size; }
  }
  lastLane = lane;
  spawnQueue.sort((a, b) => a.t - b.t);
  clusters.push(cl);
  return t;
}

// "Distorted" chain: the coins sit on the real path of a jump plus a DELAYED second jump.
// They look scattered, but a player who presses jump when the first coin is about to arrive,
// then presses again after about 0.3-0.55 s, collects every one.
function buildArcChain(startT) {
  const T = tierMix(), dry = rollDry();
  const cl = { coins: [], total: 0, spawned: 0, touched: false, done: false };
  const g = CONFIG.gravity, v = CONFIG.jumpSpeed, dt = 0.002;
  const delay = 0.30 + rng() * 0.25;                       // when the second jump is pressed
  let h = 0, vy = v, next = CONFIG.arcStep * 0.5, last = 0, second = false, hasCorrect = false;
  for (let t = 0; t < 3; t += dt) {
    if (!second && t >= delay) { vy = v; second = true; }
    vy -= g * dt; h += vy * dt;
    if (h <= 0) break;
    if (t >= next) {
      next += CONFIG.arcStep; last = t;
      const kind = (!dry && rng() < T.correctShare) ? 'correct' : 'normal';
      hasCorrect = hasCorrect || kind === 'correct';
      spawnQueue.push({ t: startT + t, kind, hue: kind === 'correct' ? coinHue('correct') : null, lane: 0, h,
                        path: true, arcT: t, arcDelay: delay, taken: false, cluster: cl }); cl.total++;
    }
  }
  if (!hasCorrect && !dry) { const c = spawnQueue.find((q) => q.cluster === cl); if (c) { c.kind = 'correct'; c.hue = coinHue('correct'); } }
  lastLane = 0;
  spawnQueue.sort((a, b) => a.t - b.t);
  clusters.push(cl);
  return startT + last;
}

function updateSpawner(dt) {
  spawnClock += dt;
  if (spawnQueue.length === 0 && spawnClock >= nextChainAt) {
    const end = (rng() < CONFIG.arcChance ? buildArcChain : buildChain)(spawnClock);
    nextChainAt = end + CONFIG.chainGapMin + rng() * (CONFIG.chainGapMax - CONFIG.chainGapMin);
    scheduleObstacles(end, nextChainAt);
  }
  while (obstacleQueue.length && obstacleQueue[0].t <= spawnClock) {
    const o = obstacleQueue.shift(); o.x = CONFIG.width + 80 - (spawnClock - o.t) * currentSpeed; obstacles.push(o);
  }
  while (spawnQueue.length && spawnQueue[0].t <= spawnClock) {
    const c = spawnQueue.shift();
    c.x = CONFIG.width + 60 - (spawnClock - c.t) * currentSpeed;
    coins.push(c); c.cluster.coins.push(c); c.cluster.spawned++;
  }
}

function breakRecovery() { recovery = 0; }   // the coin counter is permanent; only recovery progress resets

function onPickup(c) {
  c.cluster.touched = true;
  coinCount += CONFIG.coinValue[c.kind];                      // permanent counter: normal +2, correct +1, wrong -1
  if (c.kind === 'normal') { /* never helps recovery: pure greed bait */ }
  else if (c.kind === 'correct') {
    recovery++;
    if (c.hue != null) applyPositive(c.hue);                  // power-up from the coin's colour
    if (chaserLevel === 1 && recovery >= lockedN) { chaserLevel = 0; recovery = 0; effect = null; } // shaken off: effects end
  } else {                                                   // wrong
    breakRecovery();
    if (chaserLevel === 0) { lockedN = currentN(); chaserLevel = 1; applyEffect(c.hue); }   // N is locked when he appears
    else { chaserLevel = 2; catchPlayer(); }                                           // wrong coin at level 1: caught
  }
}

function updateCoins(dt) {
  if (!tutorial) updateSpawner(dt);
  const px0 = CONFIG.playerX - CONFIG.player.hitW / 2, px1 = CONFIG.playerX + CONFIG.player.hitW / 2;
  const reach = CONFIG.coinHitR + CONFIG.player.hitH / 2;    // vertical contact band half-height (57)
  for (const c of coins) {
    const oldX = c.x;
    c.x -= currentSpeed * dt;
    if (c.taken) continue;
    if (ult && c.kind !== 'wrong') {                          // magnet: gold and correct coins fly to the runner
      const dx = c.x - CONFIG.playerX;
      if (dx > 0 && dx < CONFIG.ultimate.magnetRadius) { c.x -= CONFIG.ultimate.magnetPull * dt; c.h += (player.h - c.h) * Math.min(1, dt * 12); }
    }
    // Swept test: the coin covered [c.x - r, oldX + r] this frame, so a fast coin can't skip the player.
    const hitX = c.x - CONFIG.coinHitR <= px1 && oldX + CONFIG.coinHitR >= px0;
    const magnet = ult && c.kind !== 'wrong';                 // WHITE power: height doesn't matter, only passing the coin
    if (hitX && (magnet || Math.abs(player.h - c.h) <= reach)) { c.taken = true; onPickup(c); }
    if (state !== State.PLAYING) return;
  }
  for (const cl of clusters) {                                // a cluster nobody touched is a miss
    if (!cl.done && cl.spawned === cl.total && cl.coins.every((c) => c.taken || c.x + CONFIG.coinHitR < px0)) {
      cl.done = true; if (!cl.touched) breakRecovery();
    }
  }
  coins = coins.filter((c) => c.x > -60);
  clusters = clusters.filter((cl) => !cl.done || cl.coins.some((c) => c.x > -60));
}

// Every coin shares one design: a rim, an inner ring and a shine. Only the colours (and the extras) differ.
function drawCoinFace(x, y, fill, rim, ring, glow, glowBlur) {
  const r = CONFIG.coinDrawR;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.shadowColor = glow; ctx.shadowBlur = glowBlur; ctx.fillStyle = fill; ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = 3; ctx.strokeStyle = rim; ctx.stroke();                                              // rim
  ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.lineWidth = 2.5; ctx.strokeStyle = ring; ctx.stroke();   // inner ring
  ctx.beginPath(); ctx.arc(x - 7, y - 7, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#fffdf0'; ctx.fill();  // shine
}

function drawSparkle(x, y, size, alpha) {                    // four-point twinkle
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = alpha; ctx.fillStyle = '#ffffff'; ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rad = k % 2 === 0 ? size : size * 0.25; ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function drawCoins() {
  const tt = performance.now() / 1000;
  for (const c of coins) {
    if (c.taken) continue;
    const y = coinY(c.h), r = CONFIG.coinDrawR;
    if (c.kind === 'normal') {                               // sparkling gold: bright gradient, strong glow, twinkling stars
      const g = ctx.createRadialGradient(c.x - 6, y - 6, 2, c.x, y, r);
      g.addColorStop(0, '#fffbd0'); g.addColorStop(0.45, '#ffe14d'); g.addColorStop(1, '#ffb300');
      drawCoinFace(c.x, y, g, '#fffbe6', '#d49a00', '#ffe14d', 22);
      for (let k = 0; k < 3; k++) {
        const ph = tt * 6 + c.x * 0.05 + k * 2.1, a = 0.5 + 0.5 * Math.sin(ph), ang = k * 2.1 + 0.6;
        drawSparkle(c.x + Math.cos(ang) * (r + 6), y + Math.sin(ang) * (r + 6), 4 + 7 * a, 0.35 + 0.65 * a);
      }
    } else {                                                 // hued coins: flat fill so the hue reads true, same design
      const h = c.hue;
      drawCoinFace(c.x, y, Colors.toCss(h), Colors.toCss(h, 90, 82), Colors.toCss(h, 80, 30), Colors.toCss(h), 8);
    }
    if (showDebug && showKinds) text(c.kind[0].toUpperCase(), c.x, y + 7, 20, 'center', '#000');
  }
}

const finalScore = () => Math.floor(distScore * Math.max(CONFIG.minCoinMultiplier, coinCount));

function drawWheelHud() {                                // shows which colours to collect and which to avoid
  const W = WHEELS[wheelName], right = CONFIG.width - 24;
  [['COLLECT', W.hues], ['AVOID', W.hues.map((h) => Colors.targetHues('complementary', h, W.wheel)[0])]].forEach(([label, hues], row) => {
    const y = 34 + row * 44;
    text(label, right - 130, y + 5, 16, 'right');
    hues.forEach((h, i) => { ctx.beginPath(); ctx.arc(right - 100 + i * 34, y, 13, 0, 7); ctx.fillStyle = Colors.toCss(h); ctx.fill();
                             ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke(); });
  });
}

// Power-up timers (left side): the three colour chips show which of R/G/B count towards the WHITE power
// (each fades as its 30 s window runs out); bars show how long active power-ups have left.
function drawTimers() {
  const W = WHEELS[wheelName], X = 28, win = CONFIG.ultimate.window;
  ['coins', 'gold', 'score'].forEach((f, k) => {
    const hue = W.hues.find((h) => familyOf(h) === f), left = Math.max(0, 1 - (stateTime - picked[f]) / win), on = left > 0;
    ctx.globalAlpha = on ? 1 : 0.3;
    ctx.beginPath(); ctx.arc(X + 12 + k * 40, 118, 13, 0, 7); ctx.fillStyle = Colors.toCss(hue); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
    if (on) { ctx.fillStyle = '#fff'; ctx.fillRect(X + k * 40, 138, 24 * left, 4); }
    ctx.globalAlpha = 1;
  });
  const rows = [];
  if (ult) rows.push(['WHITE POWER', '#ffffff', (ult.until - stateTime) / CONFIG.ultimate.seconds]);
  if (buff && buff.family !== 'coins') rows.push([buff.family === 'gold' ? 'GOLD RUSH' : 'SCORE BOOST', buff.color, (buff.until - stateTime) / CONFIG.power.seconds]);
  rows.forEach(([label, color, frac], k) => {
    const y = 172 + k * 34;
    ctx.beginPath(); ctx.arc(X + 12, y, 11, 0, 7); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
    text(label, X + 32, y + 6, 16, 'left');
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X + 150, y - 6, 90, 12);
    ctx.fillStyle = color; ctx.fillRect(X + 150, y - 6, 90 * Math.max(0, Math.min(1, frac)), 12);
  });
}

function drawHud() {                                          // placeholder HUD: real typography comes in Phase 6
  text(`SCORE ${Math.floor(distScore)}`, 640, 50, 36);                        // distance only; coins multiply it at game over
  text(`COINS ${coinCount}`, 640, 88, 28);
  text(`SPEED ${motion.toFixed(1)}`, 640, 118, 20, 'center', '#ddd');
  const POS = { coins: `BONUS +${pw('coins')}`, gold: 'GOLD RUSH', score: 'SCORE BOOST' };
  const NEG = { coins: `PENALTY -${pw('coins')}`, gold: 'AMBUSH', score: 'SCORE DRAIN' };
  if (buff && buff.family === 'coins') text(POS.coins, 640, 150, 26, 'center', buff.color);   // timed power-ups are in the timer panel
  drawTimers();
  if (effect) text(NEG[effect.family], 640, 178, 26, 'center', effect.color);
  drawWheelHud();
  if (showDebug) text(`CHASER LV ${chaserLevel}`, 20, 40, 24, 'left');
  if (chaserLevel === 1) text(`SHAKE HIM: ${Math.max(0, lockedN - recovery)}`, 20, 72, 24, 'left', '#f2c230');
}

// ---------- Obstacles (lethal) ----------
// Ground obstacles are jumped. Air obstacles hang in the TOP lane only, so the mid lane stays safe.
let obstacles = [], obstacleQueue = [];

function scheduleObstacles(chainEnd, nextStart) {        // only inside the quiet gap, never over a chain's path
  const a = chainEnd + CONFIG.obstacleMargin, b = nextStart - CONFIG.obstacleMargin;
  if (b - a < 0.1) return;
  let count = rng() < CONFIG.obstacleChance ? 1 : 0;
  if (count && rng() < 0.3) count++;                     // baseline: about one obstacle per gap
  for (let i = count; i > 0; i--) if (rng() < CONFIG.tiers[tier].obstacleBoost) count++;   // difficulty bonus
  const gp = goldFactor();                                // Green: fewer obstacles, Yellow: more
  if (gp > 0) { let keep = 0; for (let i = 0; i < count; i++) if (rng() >= gp) keep++; count = keep; }
  else if (gp < 0) for (let i = count; i > 0; i--) if (rng() < -gp) count++;
  const air = Object.keys(CONFIG.obstacleTypes).filter((k) => CONFIG.obstacleTypes[k].air);
  const ground = Object.keys(CONFIG.obstacleTypes).filter((k) => !CONFIG.obstacleTypes[k].air);
  let t = a + rng() * Math.min(0.3, b - a);
  for (let i = 0; i < count && t <= b; i++) {
    const list = rng() < CONFIG.airShare ? air : ground;
    obstacleQueue.push({ t, kind: list[Math.floor(rng() * list.length)] });
    t += CONFIG.obstacleSpacing + rng() * 0.3;
  }
}

function obstacleBox(o) {
  const d = CONFIG.obstacleTypes[o.kind];
  const cy = d.air ? coinY(CONFIG.laneHeights[2]) : CONFIG.groundY - d.h / 2;
  return { w: d.w, h: d.h, cy, hw: d.w / 2 - CONFIG.obsInset, hh: d.h / 2 - CONFIG.obsInset };
}

function updateObstacles(dt) {
  const px0 = CONFIG.playerX - CONFIG.player.hitW / 2, px1 = CONFIG.playerX + CONFIG.player.hitW / 2;
  const py0 = CONFIG.groundY - player.h - CONFIG.player.hitH, py1 = CONFIG.groundY - player.h;
  for (const o of obstacles) {
    const old = o.x; o.x -= currentSpeed * dt;
    const b = obstacleBox(o);                            // swept in x, like coins
    if (o.x - b.hw <= px1 && old + b.hw >= px0 && b.cy + b.hh >= py0 && b.cy - b.hh <= py1 && !ult) { catchPlayer(); return; }   // the WHITE power passes through obstacles
  }
  obstacles = obstacles.filter((o) => o.x > -100);
}

// Simple vector sprites, drawn centred on (0,0). Dark outlines keep them readable on every scenery.
function drawSprite(kind, w, h) {
  ctx.lineWidth = 3; ctx.strokeStyle = '#111'; ctx.lineJoin = 'round';
  const wheel = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#222'; ctx.fill(); ctx.stroke();
                               ctx.beginPath(); ctx.arc(x, y, r * 0.4, 0, 7); ctx.fillStyle = '#aaa'; ctx.fill(); };
  const box = (x, y, bw, bh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, bw, bh); ctx.strokeRect(x, y, bw, bh); };
  const flap = Math.sin(stateTime * 14);
  if (kind === 'dumpster') {
    box(-w / 2, -h / 2 + 10, w, h - 10, '#2f7a4f'); box(-w / 2 - 4, -h / 2, w + 8, 14, '#1d4d33');
    wheel(-w / 2 + 14, h / 2 - 4, 7); wheel(w / 2 - 14, h / 2 - 4, 7);
  } else if (kind === 'car') {
    box(-w / 2, -h / 2 + 22, w, h - 30, '#f4f4f4');
    ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.moveTo(-w * 0.28, -h / 2 + 22); ctx.lineTo(-w * 0.16, -h / 2);
    ctx.lineTo(w * 0.18, -h / 2); ctx.lineTo(w * 0.32, -h / 2 + 22); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a3550'; ctx.fillRect(-w * 0.12, -h / 2 + 5, w * 0.26, 12);   // window
    wheel(-w * 0.3, h / 2 - 10, 12); wheel(w * 0.3, h / 2 - 10, 12);
  } else if (kind === 'bike') {
    wheel(-w / 2 + 16, h / 2 - 16, 16); wheel(w / 2 - 16, h / 2 - 16, 16);
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-w / 2 + 16, h / 2 - 16); ctx.lineTo(-4, -h / 2 + 12); ctx.lineTo(w / 2 - 16, h / 2 - 16);
    ctx.moveTo(-4, -h / 2 + 12); ctx.lineTo(w / 2 - 10, -h / 2 + 6);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 4; ctx.stroke();   // white frame
  } else if (kind === 'rubble') {
    for (const [x, y, a] of [[-26, 8, -0.25], [4, 10, 0.12], [28, 8, -0.4]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); box(-34, -6, 68, 12, '#8b5a2b'); ctx.restore();
    }
  } else if (kind === 'bird') {
    ctx.fillStyle = '#2b2b33'; ctx.beginPath(); ctx.ellipse(0, 2, w * 0.3, h * 0.3, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(8, -16 * flap - 4); ctx.lineTo(16, 2); ctx.closePath(); ctx.fill(); ctx.stroke();   // wing
    ctx.fillStyle = '#f0a020'; ctx.beginPath(); ctx.moveTo(-w * 0.3, 0); ctx.lineTo(-w * 0.5, 4); ctx.lineTo(-w * 0.3, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); // beak
  } else if (kind === 'plane') {
    ctx.fillStyle = '#e6e6ea'; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.45, h * 0.28, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(14, -h * 0.5); ctx.lineTo(22, -h * 0.5); ctx.lineTo(14, 0); ctx.closePath(); ctx.fill(); ctx.stroke();  // wing
    ctx.beginPath(); ctx.moveTo(w * 0.36, -2); ctx.lineTo(w * 0.5, -h * 0.5); ctx.lineTo(w * 0.5 - 8, -2); ctx.closePath(); ctx.fill(); ctx.stroke();      // tail
    ctx.fillStyle = '#6aa7d8'; for (let k = -2; k <= 1; k++) ctx.fillRect(k * 12 - 10, -5, 7, 6);
  }
}

function drawObstacles() {
  for (const o of obstacles) { const b = obstacleBox(o); ctx.save(); ctx.shadowColor = 'rgba(255,255,255,0.85)'; ctx.shadowBlur = 10; ctx.translate(o.x, b.cy); drawSprite(o.kind, b.w, b.h); ctx.restore(); }
}

// ---------- The chaser (a guard), the opening cutscene and the catch ----------
const lerp = (a, b, t) => a + (b - a) * t;

// Guard in a uniform, drawn at feet (x, feetY). o can hold: reach (arms out, 0-1), fall (0 upright -> 1 flat),
// dir (1 faces right, -1 left), tuck (legs pulled up, mid-leap), cuff (crouched over someone, arms down).
function drawGuard(x, feetY, phase, o) {
  const reach = o.reach || 0, fall = o.fall || 0, dir = o.dir || 1, tuck = o.tuck || 0, cuff = o.cuff || 0;
  const lean = lerp(0.5, 0.95, cuff);
  ctx.save(); ctx.translate(x, feetY); ctx.scale(dir, 1); ctx.rotate(fall * Math.PI / 2);   // topples forward around his feet
  ctx.strokeStyle = '#2f5fcf'; ctx.fillStyle = '#2f5fcf'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 6;
  const hipY = -30 + cuff * 8;
  for (const side of [0, Math.PI]) {                                      // legs
    const s = Math.sin(phase + side);
    const fx = lerp(s * 16, 9, tuck), fy = lerp(-Math.max(0, Math.cos(phase + side)) * 9, -16, tuck);
    ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(fx / 2 + 5, (hipY + fy) / 2); ctx.lineTo(fx, fy); ctx.stroke();
  }
  ctx.save(); ctx.translate(0, hipY); ctx.rotate(lean);
  ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -17); ctx.stroke();            // torso
  ctx.lineWidth = 5;
  for (const side of [0, Math.PI]) {                                      // bent arms, swinging opposite to the legs
    let a = -Math.sin(phase + side) * CONFIG.armSwing;
    const back = Math.max(0, Math.min(1, -a / CONFIG.armSwing));         // straighten the elbow on the back swing
    let bend = CONFIG.armBend * (1 - (1 - CONFIG.armBackBend) * back);
    a = lerp(a, Math.PI / 2 - lean, reach); bend = lerp(bend, 0.15, reach);   // reaching: arms straight out, level
    a = lerp(a, 0.2 - lean, cuff); bend = lerp(bend, 0.3, cuff);              // apprehending: arms pointing down
    const ex = 11 * Math.sin(a), ey = -14 + 11 * Math.cos(a);
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(ex, ey);
    ctx.lineTo(ex + 11 * Math.sin(a + bend), ey + 11 * Math.cos(a + bend)); ctx.stroke();
  }
  ctx.fillStyle = '#f1c9a5'; ctx.beginPath(); ctx.arc(3, -31, 9, 0, 7); ctx.fill();                  // head
  ctx.fillStyle = '#101a40'; ctx.fillRect(-5, -44, 18, 7);                                            // cap
  ctx.restore(); ctx.restore();
  ctx.lineCap = 'butt';
}

function drawChaser() {
  if (chaser.x > -100) drawGuard(chaser.x, CONFIG.groundY - (chaser.y || 0), scrollX * CONFIG.strideFactor * 1.15, chaser);
}

// Level 0: off screen. Level 1: on screen behind you, dropping back as recovery progresses.
function updateChaser(dt) {
  if (chaser.crashed) {                                    // flattened by the runner at the start: the world carries him off
    chaser.fall = Math.min(1, chaser.fall + dt / 0.25); chaser.x -= currentSpeed * dt;
    if (chaser.x < -150) chaser = { x: -150, reach: 0, fall: 0 };
    return;
  }
  const target = chaserLevel === 0 ? -150
    : CONFIG.playerX - CONFIG.chaserGap - CONFIG.chaserSlide * Math.min(1, recovery / Math.max(1, lockedN));
  chaser.x += (target - chaser.x) * Math.min(1, dt * 5);
  chaser.reach = chaserLevel === 0 ? 0 : 0.35;
}

// Opening cutscene: the guard chases the runner, who leaps out of frame. The guard stops and looks
// around ("?"). The runner drops onto him, the guard crashes, and the jolt launches the run.
function updateCutscene(dt) {
  const t = stateTime, px = CONFIG.playerX;
  const sp = t < 1.0 ? CONFIG.testScrollMin : t < 1.3 ? CONFIG.testScrollMin * (1 - (t - 1.0) / 0.3) : 0;   // everything slows to a stop
  scrollX += sp * dt; currentSpeed = sp;
  // runner: runs, springs up and off the top of the screen, waits, then plunges onto the guard
  if (t < 0.35) { player.h = 0; player.vy = 0; }
  else if (t < 0.75) { const u = (t - 0.35) / 0.4; player.h = 300 * (1 - (1 - u) * (1 - u)); player.vy = 900; }
  else if (t < 2.0) { player.h = 300; player.vy = 0; }
  else { const u = Math.min(1, (t - 2.0) / 0.3); player.h = lerp(300, 74, u * u); player.vy = -1500; }
  // guard: runs in, skids to a stop under the runner, looks left and right
  const e = Math.min(1, t / 1.0);
  chaser.x = lerp(-120, px, 1 - (1 - e) * (1 - e));
  chaser.reach = t < 1.0 ? 0.35 : 0;
  chaser.dir = (t >= 1.45 && t < 1.75) ? -1 : 1;
  if (t >= CONFIG.cutsceneSeconds) impactRun();
}

function impactRun() {                                      // the landing: guard goes down, runner is jolted forward
  chaserLevel = 0; recovery = 0; lockedN = 0;
  chaser = { x: CONFIG.playerX, y: 0, reach: 0, fall: 0, dir: 1, crashed: true };
  player.h = 74; player.vy = 520; player.jumps = 1; player.sinceJump = 0;
  shake = 0.3; cutsceneSeen = true; setState(State.PLAYING);
}

function endCutscene() {                                    // skip: straight into the run
  chaser = { x: -150, reach: 0, fall: 0 }; chaserLevel = 0;
  player.h = 0; player.vy = 0; player.jumps = 0; cutsceneSeen = true; setState(State.PLAYING);
}

// Caught (level 2 or an obstacle): the world slows, the guard runs in, leaps over the runner and knocks
// him flat, lands, turns around and crouches over him.
function catchPlayer() {
  if (tutorial) {                                          // the tutorial forgives: redo the step
    chaserLevel = Math.min(chaserLevel, 1); obstacles = []; tutorial.spawned = false; tutorial.t = 0;
    tutorial.msg = 'Careful! In a real run that would catch you. Try again.'; return;
  }
  setState(State.CAUGHT); caught = { speed: currentSpeed, startX: chaser.x }; }

function updateCaught(dt) {
  const t = stateTime, px = CONFIG.playerX;
  currentSpeed = caught.speed * Math.max(0, 1 - t / 0.9);
  scrollX += currentSpeed * dt;
  updatePlayer(dt);                                         // an airborne runner still falls
  chaser.crashed = false;
  if (t < 0.45) { const u = t / 0.45; chaser.x = lerp(caught.startX, px - 130, 1 - (1 - u) * (1 - u)); chaser.y = 0; chaser.reach = 0.5; }
  else if (t < 1.0) {                                       // the leap
    const u = (t - 0.45) / 0.55;
    chaser.x = lerp(px - 130, px + 75, u); chaser.y = 4 * 130 * u * (1 - u); chaser.tuck = Math.sin(Math.PI * u); chaser.reach = 1;
  } else {                                                  // landed: turns, crouches over the runner
    const u = Math.min(1, (t - 1.0) / 0.3);
    chaser.x = lerp(px + 75, px + 38, u); chaser.y = 0; chaser.tuck = 0; chaser.dir = -1; chaser.reach = 1 - u; chaser.cuff = u;
  }
  if (t > 0.8) player.fall = Math.min(1, (t - 0.8) / 0.35); // knocked flat as the guard flies over
  if (t >= CONFIG.caughtSeconds) setState(State.GAMEOVER);
}

// ---------- Phase 5: difficulty progression and wrong-coin effects ----------
const stepsDone = () => Math.floor(stateTime / CONFIG.tiers[tier].step);     // growth steps since the run began

function currentN() {                                                          // correct coins needed to shake the chaser
  const T = CONFIG.tiers[tier], base = T.editable ? baseStreak : CONFIG.streakStart;
  const inc = T.nEvery ? Math.floor(stepsDone() / T.nEvery) * T.nAdd : 0;
  return Math.min(CONFIG.streakCap, base + inc);
}

function updateSpeed(dt) {                                                     // motion value M -> scroll speed
  if (tutorial) { speedRatio = 0; return 330; }                                  // tutorial: a gentle fixed pace
  const T = CONFIG.tiers[tier];
  const target = Math.min(T.mCap, Math.pow(1 + T.growth, stepsDone()));
  motion += (target - motion) * Math.min(1, dt * 2);                           // ease into each step
  const speed = T.scrollCap * Math.sqrt(motion / T.mCap), s0 = T.scrollCap * Math.sqrt(1 / T.mCap);
  speedRatio = Math.max(0, Math.min(1, (speed - s0) / (T.scrollCap - s0)));    // drives the runner's lean
  return speed;
}

// Colour families: R/M = coins, G/Y = gold, B/C = score. A CORRECT coin gives the family's power-up; a WRONG coin
// (that takes the chaser from level 0 to 1) gives the opposite, lasting until the chaser is back at level 0.
const familyOf = (hue) => { const k = Math.round(Colors.norm(hue) / 60) % 6; return (k === 0 || k === 5) ? 'coins' : (k === 1 || k === 2) ? 'gold' : 'score'; };
const pw = (k) => CONFIG.power[k][tier];

function applyPositive(hue) {
  const family = familyOf(hue);
  buff = { family, color: Colors.toCss(hue), until: stateTime + (family === 'coins' ? CONFIG.effects.tint : CONFIG.power.seconds) };
  if (family === 'coins') coinCount += pw('coins');                            // Red: instant bonus
  picked[family] = stateTime;                                                  // remember when each colour was last collected
  if (!ult && ['coins', 'gold', 'score'].every((f) => stateTime - picked[f] <= CONFIG.ultimate.window)) triggerUltimate();
}

// WHITE power: red, green AND blue each collected within the last 30 s. Instant shake, magnet, obstacle shield, 2x score.
function triggerUltimate() {
  ult = { until: stateTime + CONFIG.ultimate.seconds };
  chaserLevel = 0; recovery = 0; effect = null;                                // instant shake; any penalty ends too
  picked = { coins: -999, gold: -999, score: -999 };                           // a new combo needs three new coins
}

function applyEffect(hue) {
  const family = familyOf(hue);
  effect = { family, color: Colors.toCss(hue) };
  if (family === 'coins') coinCount -= pw('coins');                            // Magenta: instant penalty
}

function scoreRate() {                                                         // Blue speeds distance score up, Cyan slows it
  let r = 1;
  if (buff && buff.family === 'score') r *= pw('score');
  if (effect && effect.family === 'score') r /= pw('score');
  if (ult) r *= CONFIG.ultimate.scoreMult;
  return r;
}

function goldFactor() {                                                        // > 0: more gold coins, fewer obstacles (Green); < 0: the reverse (Yellow)
  return (buff && buff.family === 'gold' ? pw('gold') : 0) - (effect && effect.family === 'gold' ? pw('gold') : 0);
}

function tierMix() { return CONFIG.tiers[tier]; }

// Runner: translucent neutral white with a dark outline; tinted by coins and effects.
function drawRunner(x, feetY) {
  ctx.save();
  if (player.fall > 0) { ctx.translate(x, feetY); ctx.rotate(player.fall * Math.PI / 2); ctx.translate(-x, -feetY); }
  outlinePass = true; drawStickman(x, feetY);                                  // dark outline first (thicker strokes)
  outlinePass = false; ctx.globalAlpha = ult ? 1 : 0.82;                          // WHITE power: solid and glowing
  if (ult) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 24; }
  drawStickman(x, feetY);         // then the translucent body
  ctx.restore();
}

// ---------- Tutorial: a step-by-step walkthrough for beginners (menu: T) ----------
// Runs the real game at a gentle fixed pace with hand-placed coins and obstacles. Mistakes are forgiven.
const tutCoin = (kind, lane, dx, hue) => {
  const cl = { coins: [], total: 1, spawned: 1, touched: false, done: true };
  coins.push({ kind, hue: kind === 'normal' ? null : (hue ?? coinHue(kind)), lane, h: CONFIG.laneHeights[lane], x: CONFIG.width + 60 + dx, taken: false, cluster: cl });
};
const tutObs = (kind, dx) => obstacles.push({ x: CONFIG.width + 80 + dx, kind });

const TUT = [
  { text: ['Press SPACE or UP to JUMP.'], done: () => tutorial.flags.jump },
  { text: ['Press jump again in mid-air for a DOUBLE JUMP.', 'Press it late and you still reach the high coins.'], done: () => tutorial.flags.double },
  { text: ['Tap DOWN soon after jumping to CANCEL the jump.', 'Hold DOWN while falling to drop faster.'], done: () => tutorial.flags.cancel },
  { text: ['Gold coins add +1 to your COINS. Collect 3.', 'At the end, your coins multiply your distance score.'],
    spawn: () => [0, 1, 0].forEach((l, k) => tutCoin('normal', l, k * 260)), done: () => coinCount >= 3 },
  { text: ['Collect the colours under COLLECT (top-right) for a POWER-UP.', 'Red: coin bonus. Green: more gold, fewer obstacles. Blue: faster score.'],
    spawn: () => tutCoin('correct', 1, 0), done: () => !!buff },
  { text: ['The AVOID colours are WRONG. Touch one and the guard appears,', 'with a penalty: Magenta, Yellow and Cyan are the opposites of the power-ups.'],
    spawn: () => tutCoin('wrong', 0, 0), done: () => chaserLevel === 1 },
  { text: ['Shake him off: collect correct coins. SHAKE HIM counts how many.', 'A second wrong coin would catch you (forgiven here).'],
    spawn: () => { for (let k = 0; k < lockedN + 1; k++) tutCoin('correct', k % 2, k * 300); }, done: () => chaserLevel === 0 },
  { text: ['Collect Red, Green AND Blue within 30 seconds for the WHITE POWER:', 'magnet, obstacle shield, 2x score and an instant shake.'],
    spawn: () => [[0, 0], [1, 120], [0, 240]].forEach(([l, h], k) => tutCoin('correct', l, k * 330, h)), done: () => !!ult },
  { text: ['Jump over ground obstacles. Air obstacles hang in the top lane:', 'stay low or in the middle lane. Obstacles catch you instantly.'],
    spawn: () => { tutObs('car', 0); tutObs('bird', 900); }, clear: true },
  { text: ["You're ready! Press ENTER for the menu."], final: true },
];

function startTutorial() {
  tier = 0; wheelName = 'RGB'; resetRun();
  tutorial = { i: 0, t: 0, flags: {}, spawned: false, complete: false, wait: 0, msg: '' };
  setState(State.PLAYING);
}
function exitTutorial() { tutorial = null; resetRun(); setState(State.MENU); }

function updateTutorial(dt) {
  const T = tutorial, step = TUT[T.i];
  T.t += dt;
  if (step.final) return;
  if (!T.spawned && step.spawn && T.t > 0.5) { step.spawn(); T.spawned = true; }
  if (T.complete) {                                          // short pause on "Nice!", then the next step
    if ((T.wait -= dt) <= 0) { T.i++; T.t = 0; T.spawned = false; T.complete = false; T.msg = ''; T.flags = {}; ult = null; }
    return;
  }
  if (step.spawn && T.spawned && !step.clear && coins.length === 0) { T.spawned = false; T.t = 0; }   // missed them: put them back
  if (step.clear ? (T.spawned && obstacles.length === 0) : step.done()) { T.complete = true; T.wait = 1.2; }
}

function drawTutorial() {
  const T = tutorial, lines = TUT[T.i].text, top = 215;
  ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(170, top, 940, 46 + lines.length * 30 + (T.msg ? 32 : 0));
  text(`TUTORIAL ${T.i + 1} / ${TUT.length}     Esc: exit`, 640, top + 28, 20, 'center', '#ffd23f');
  lines.forEach((l, k) => text(l, 640, top + 64 + k * 30, 24));
  if (T.msg) text(T.msg, 640, top + 64 + lines.length * 30, 22, 'center', '#ff9a8a');
  if (T.complete) text('Nice!', 640, 400, 52, 'center', '#7dff9b');
}

// ---------- Update ----------
function update(dt) {
  stateTime += dt;
  shake = Math.max(0, shake - dt);
  if (state === State.CUTSCENE) updateCutscene(dt);
  if (state === State.CAUGHT) updateCaught(dt);
  if (state === State.PLAYING) {
    const speed = updateSpeed(dt);
    if (buff && stateTime >= buff.until) buff = null;
    if (ult && stateTime >= ult.until) { ult = null; picked = { coins: -999, gold: -999, score: -999 }; }
    player.color = ult ? '#ffffff' : effect ? effect.color : buff ? buff.color : '#ffffff';
    if (tutorial) updateTutorial(dt);
    currentSpeed = speed;
    if (!tutorial) distScore += CONFIG.tiers[tier].scorePerSec * scoreRate() * dt;
    scrollX += speed * dt;
    updatePlayer(dt);
    updateParticles(dt);
    updateCoins(dt);
    if (state === State.PLAYING) updateObstacles(dt);
    if (state === State.PLAYING) updateChaser(dt);
  }
}

// ---------- Draw ----------
function text(str, x, y, size, align = 'center', color = '#eee') {
  ctx.fillStyle = color; ctx.font = `${size}px sans-serif`; ctx.textAlign = align;
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 6;   // keeps text readable on every scenery
  ctx.fillText(str, x, y); ctx.shadowBlur = 0;
}

// Curved wind streaks that trail behind the body while it somersaults.
// `angle` is how far the body has turned; the streaks sit just behind it.
function drawWindTrail(cx, cy, angle, fade) {
  const streaks = [ { rad: 36, len: 1.7, off: 0.25, w: 3 },
                    { rad: 46, len: 1.3, off: -0.3, w: 2.5 },
                    { rad: 56, len: 1.0, off: 0.0, w: 2 } ];
  const STEPS = 8;                                         // each streak fades out along its length
  ctx.lineCap = 'round';
  for (const st of streaks) {
    ctx.lineWidth = st.w;
    for (let i = 0; i < STEPS; i++) {
      const a1 = angle + st.off - st.len * (i / STEPS);
      const a0 = angle + st.off - st.len * ((i + 1) / STEPS);
      ctx.strokeStyle = `rgba(255,255,255,${((1 - i / STEPS) * 0.55 * fade).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(cx, cy, st.rad, a0, a1); ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}

function drawStickman(x, feetY) {
  const airborne = player.h > 0;
  const rolling = !airborne && player.rollT < 1;
  const r = speedRatio;                                   // 0..1
  const phase = scrollX * CONFIG.strideFactor;            // run cycle follows distance scrolled
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // Touchdown: k is 1 at the instant of landing and falls to 0 as he recovers.
  const k = airborne ? 0 : player.landT / CONFIG.landSquashSeconds;
  const power = player.landPower;                         // 0.5..1 depending on impact speed
  const crouch = k * CONFIG.landSquashPx * power;         // hips drop...
  const lunge = k * CONFIG.landLungePx * power;           // ...and jolt forward
  const lean = (CONFIG.leanMinDeg + (CONFIG.leanMaxDeg - CONFIG.leanMinDeg) * r) * Math.PI / 180
             + k * power * CONFIG.landLungeDeg * Math.PI / 180;   // extra pitch forward at touchdown

  const baseHipX = x - 2;
  const hipX = baseHipX + lunge;                          // feet stay planted at baseHipX, so the legs stretch
  const hipY = rolling ? feetY - 20 : feetY - 30 + crouch;

  // Air pose: u blends "rising fast" (0) into "falling fast" (1) using vertical speed;
  // tuck is the 0 -> 1 -> 0 knees-to-chest curl during the flip or the roll.
  const u = airborne ? clamp01(0.5 - player.vy / (2 * CONFIG.jumpSpeed)) : 1;
  const spinning = player.spinT < 1;
  const tuck = spinning ? Math.sin(player.spinT * Math.PI)
             : rolling ? Math.min(1, Math.sin(player.rollT * Math.PI) * 3) : 0;
  const posed = airborne || rolling;                      // use the air poses (rising/falling/tucked)

  // How far the whole body has rotated: the double-jump flip or the landing roll.
  let turn = 0;
  if (spinning) turn = (1 - (1 - player.spinT) * (1 - player.spinT)) * Math.PI * 2; // ease-out
  else if (rolling) turn = player.rollT * Math.PI * 2;
  const cx = hipX, cy = rolling ? hipY - 6 : hipY - 14;   // rotate about the middle of the body

  ctx.save();
  if (turn) { ctx.translate(cx, cy); ctx.rotate(turn); ctx.translate(-cx, -cy); }

  ctx.strokeStyle = ctx.fillStyle = outlinePass ? '#10101c' : player.color;
  ctx.lineWidth = outlinePass ? 10 : 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // Legs stay in world space so the feet keep touching the ground.
  for (const side of [0, Math.PI]) {
    const s = Math.sin(phase + side);
    let fx, fy, knee = 5;                                 // knee = how far the knee pokes forward
    if (posed) {
      const fwd = side === 0;
      const rise = fwd ? [13, 18] : [-12, 24];            // one knee up, one leg trailing
      const fall = fwd ? [8, 30] : [-8, 29];              // legs reaching down for the ground
      const tk   = fwd ? [9, 11] : [3, 13];               // tucked tight
      fx = hipX + lerp(lerp(rise[0], fall[0], u), tk[0], tuck);
      fy = hipY + lerp(lerp(rise[1], fall[1], u), tk[1], tuck);
      knee = 5 + 6 * tuck;
    } else {
      fx = baseHipX + s * (14 + 6 * r); fy = feetY - Math.max(0, Math.cos(phase + side)) * 8;
    }
    ctx.beginPath(); ctx.moveTo(hipX, hipY);
    ctx.lineTo((hipX + fx) / 2 + knee, (hipY + fy) / 2); ctx.lineTo(fx, fy); ctx.stroke();
  }

  // Upper body is drawn in a frame rotated about the hip, so the head, torso
  // and arms all tip forward together. (0,0) is the hip, up is -y.
  ctx.save();
  ctx.translate(hipX, hipY); ctx.rotate(lean);
  ctx.beginPath(); ctx.arc(3, -31, 9 + (outlinePass ? 3 : 0), 0, Math.PI * 2); ctx.fill();                 // head
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 0); ctx.stroke();             // torso

  // Arms: upper arm swings from the shoulder, forearm is hinged forward at the
  // elbow. Angles are measured from "straight down"; positive = toward the front.
  const SH_Y = -14, UPPER = 11, FORE = 11;
  const swing = CONFIG.armSwing + 0.3 * r;
  for (const side of [0, Math.PI]) {
    let a, bend;                                          // upper-arm angle, elbow bend
    if (posed) {
      const fwd = side === 0;
      const rise = fwd ? [2.3, 0.6] : [-0.9, 0.5];        // front arm thrown up, back arm trailing
      const fall = fwd ? [1.4, 0.3] : [-1.3, 0.3];        // arms out for balance
      const tk = [0.7, 1.9];                              // hugging the knees
      a = lerp(lerp(rise[0], fall[0], u), tk[0], tuck);
      bend = lerp(lerp(rise[1], fall[1], u), tk[1], tuck);
    } else {
      a = -Math.sin(phase + side) * swing;                // opposite to the same-side leg
      // Behind the body, a full elbow bend folds the hand into the torso.
      // Straighten the elbow in proportion to how far back the arm has swung.
      const back = clamp01(-a / swing);                   // 0 = at/in front of the body, 1 = fully back
      bend = CONFIG.armBend * (1 - (1 - CONFIG.armBackBend) * back);
    }
    const ex = UPPER * Math.sin(a), ey = SH_Y + UPPER * Math.cos(a);                 // elbow
    const hx = ex + FORE * Math.sin(a + bend), hy = ey + FORE * Math.cos(a + bend);  // hand
    ctx.beginPath(); ctx.moveTo(0, SH_Y + 2); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
  }
  ctx.restore();                                          // end of leaned frame
  ctx.restore();                                          // end of flip/roll frame
  ctx.lineCap = 'butt';

  if (spinning && !outlinePass) drawWindTrail(cx, cy, turn, Math.sin(player.spinT * Math.PI));  // drawn unrotated, around the body
}

function drawWorld() {
  const { groundY, playerX, laneHeights, player: P } = CONFIG;
  // ground line + scrolling ticks so you can feel the motion
  ctx.fillStyle = THEMES[tier].ground; ctx.fillRect(0, groundY, CONFIG.width, CONFIG.height - groundY);
  ctx.fillStyle = THEMES[tier].tick;
  for (let x = -(scrollX % 80); x < CONFIG.width; x += 80) ctx.fillRect(x, groundY, 4, 14);


  drawParticles();
  drawCoins();
  drawObstacles();
  drawChaser();

  // player (feet at groundY - h)
  const feetY = groundY - player.h;
  drawRunner(playerX, feetY);
}

function drawBackground() {
  const T = THEMES[tier], gy = CONFIG.groundY;
  const g = ctx.createLinearGradient(0, 0, 0, gy);
  g.addColorStop(0, T.skyTop); g.addColorStop(1, T.skyBot);
  ctx.fillStyle = g; ctx.fillRect(0, 0, CONFIG.width, gy);
  ctx.fillStyle = T.hill; ctx.beginPath(); ctx.moveTo(0, gy);   // far hills, slow parallax; more jagged at higher tiers
  for (let x = 0; x <= CONFIG.width; x += 16) {
    const wx = x + scrollX * 0.2;
    const y = gy - 120 - 40 * Math.sin(wx * 0.004) - 25 * Math.sin(wx * 0.011 + 1) - tier * 14 * Math.abs(Math.sin(wx * 0.02));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(CONFIG.width, gy); ctx.closePath(); ctx.fill();
}

function draw() {
  const sc = canvas.width / CONFIG.width; ctx.setTransform(sc, 0, 0, sc, 0, 0); // draw in 1280x720 units at any size
  ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);
  if (shake > 0) ctx.translate((Math.random() - 0.5) * 40 * shake, (Math.random() - 0.5) * 40 * shake);   // jolt
  drawBackground();
  drawWorld();
  if (state === State.PLAYING) drawHud();
  if (state === State.PLAYING && tutorial) drawTutorial();

  if (state === State.MENU) {
    text('COLOR RUNNER', 640, 260, 64);
    text('Press Enter to start', 640, 330, 28);
    text('T: tutorial for beginners', 640, 365, 22, 'center', '#ffd23f');
    text(`<  ${THEMES[tier].name}  >`, 640, 440, 40);
    text('Left / Right: choose difficulty', 640, 480, 20, 'center', '#ddd');
    text(`Wheel: ${wheelName}  (W to change)`, 640, 520, 24);
    if (CONFIG.tiers[tier].editable) text(`Starting streak: ${baseStreak}  (Up / Down)`, 640, 560, 24);
    text('Space / Up: jump (press again for double jump)   Down: fast-fall   H: debug', 640, 380, 20, 'center', '#999');
  } else if (state === State.CUTSCENE) {
    if (cutsceneSeen) text('Enter: skip', 640, 60, 20, 'center', '#ddd');
    if (stateTime > 1.3 && stateTime < 2.0) text('?', chaser.x, CONFIG.groundY - 95, 48, 'center', '#ffd23f');   // where did he go?
  } else if (state === State.PLAYING && showDebug) {
    text(`height ${player.h.toFixed(0)}  vy ${player.vy.toFixed(0)}  jumps ${player.jumps}  speed ${(speedRatio * 100).toFixed(0)}%`, 20, 30, 18, 'left', '#999');
  } else if (state === State.GAMEOVER) {
    text('GAME OVER', 640, 280, 64);
    text(`Score: ${finalScore()}`, 640, 330, 36);
    text(`${Math.floor(distScore)} distance  x  ${Math.max(CONFIG.minCoinMultiplier, coinCount)} coins`, 640, 364, 20, 'center', '#ddd');
    text('Press Enter to restart', 640, 410, 28);
    text(`<  ${THEMES[tier].name}  >`, 640, 470, 36);
    text(`Wheel: ${wheelName}  (W to change)`, 640, 510, 24);
    if (CONFIG.tiers[tier].editable) text(`Starting streak: ${baseStreak}  (Up / Down)`, 640, 550, 24);
  }
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, CONFIG.maxDt); // seconds, clamped
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
