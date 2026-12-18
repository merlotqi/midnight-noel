import test from 'node:test';
import assert from 'node:assert/strict';
import { getChristmasCountdown, padTwo } from './countdown';
import {
  CAMERA_PRESETS,
  computeSnowRepulsion,
  evaluateTreeSpiralPoint,
  generateTreeParticles,
  getOptimalParticleBudget,
  getSnowParameters,
  THEME_PALETTES,
  TREE_BASE_Y,
  TREE_HEIGHT,
  TREE_MAX_RADIUS,
} from './treeMath';
import { createUserWish, MAX_WISH_LENGTH, SEED_WISHES, validateWishText } from './wishes';

test('getChristmasCountdown computes exact days/hours/minutes/seconds before Dec 25', () => {
  const now = new Date(2026, 11, 17, 23, 10, 20);
  const res = getChristmasCountdown(now);
  assert.equal(res.isChristmasDay, false);
  assert.equal(res.targetYear, 2026);
  assert.equal(res.days, 7);
  assert.equal(res.hours, 0);
  assert.equal(res.minutes, 49);
  assert.equal(res.seconds, 40);
  assert.equal(padTwo(res.days), '07');
});

test('getChristmasCountdown detects Christmas Day itself', () => {
  const christmas = new Date(2026, 11, 25, 14, 30, 0);
  const res = getChristmasCountdown(christmas);
  assert.equal(res.isChristmasDay, true);
  assert.equal(res.days, 0);
  assert.equal(res.hours, 0);
});

test('getChristmasCountdown rolls over to next year after Dec 25', () => {
  const dec26 = new Date(2026, 11, 26, 0, 0, 0);
  const res = getChristmasCountdown(dec26);
  assert.equal(res.isChristmasDay, false);
  assert.equal(res.targetYear, 2027);
  assert.equal(res.days, 364);
});

test('evaluateTreeSpiralPoint tapers cleanly from base radius to apex and CAMERA_PRESETS exposes all 4 views', () => {
  const base = evaluateTreeSpiralPoint(0);
  const peak = evaluateTreeSpiralPoint(1);
  assert.ok(base.radius > peak.radius);
  assert.ok(Math.abs(base.y - TREE_BASE_Y) < 1e-6);
  assert.ok(Math.abs(peak.y - (TREE_BASE_Y + TREE_HEIGHT)) < 1e-6);
  assert.deepEqual(Object.keys(CAMERA_PRESETS).sort(), ['cinematic', 'free', 'orbit', 'top-down']);
});

test('generateTreeParticles produces deterministic, bounded spiral tree and galaxy coordinates', () => {
  const a = generateTreeParticles(600, 42);
  const b = generateTreeParticles(600, 42);
  assert.deepEqual(a.treePositions, b.treePositions);
  assert.deepEqual(a.galaxyPositions, b.galaxyPositions);

  let maxTreeY = -Infinity;
  let maxTreeRadius = 0;
  let ribbon = 0;
  let sparkles = 0;
  let trunkOrHalo = 0;

  for (let i = 0; i < 600; i++) {
    const x = a.treePositions[i * 3];
    const y = a.treePositions[i * 3 + 1];
    const z = a.treePositions[i * 3 + 2];
    const r = Math.hypot(x, z);
    if (y > maxTreeY) maxTreeY = y;
    if (r > maxTreeRadius) maxTreeRadius = r;
    assert.ok(y >= 0, 'Tree particles should sit above the frozen lake');
    if (a.roles[i] === 0) ribbon++;
    else if (a.roles[i] === 1) sparkles++;
    else trunkOrHalo++;
  }
  assert.ok(maxTreeY <= TREE_BASE_Y + TREE_HEIGHT + 0.4);
  assert.ok(maxTreeRadius <= TREE_MAX_RADIUS * 1.4);
  assert.ok(ribbon > sparkles && sparkles > 0 && trunkOrHalo > 0);
});

test('getOptimalParticleBudget scales cleanly for mobile vs high-DPI desktop', () => {
  const mobile = getOptimalParticleBudget(390, 2);
  const desktop = getOptimalParticleBudget(1440, 1);
  assert.ok(mobile.treeCount < desktop.treeCount);
  assert.ok(mobile.snowCount < desktop.snowCount);
  assert.ok(mobile.treeCount >= 5000);
});

test('computeSnowRepulsion pushes flakes away inside radius and ignores far flakes', () => {
  const near = computeSnowRepulsion(1, 0, 0, 0, 0, 0, 3, 5);
  assert.equal(near.repelled, true);
  assert.ok(near.vx > 0);
  assert.equal(near.vz, 0);

  const far = computeSnowRepulsion(10, 0, 0, 0, 0, 0, 3, 5);
  assert.equal(far.repelled, false);
  assert.equal(far.vx, 0);
});

test('getSnowParameters scales flake count and independent wind strength', () => {
  const flurryCalm = getSnowParameters(0, 1800, 0);
  const blizzardGusty = getSnowParameters(1, 1800, 1);
  assert.equal(flurryCalm.label, 'Flurry');
  assert.equal(blizzardGusty.label, 'Blizzard');
  assert.ok(flurryCalm.activeCount < blizzardGusty.activeCount);
  assert.ok(flurryCalm.windStrength < blizzardGusty.windStrength);
  assert.equal(blizzardGusty.activeCount, 1800);
  assert.equal(Object.keys(THEME_PALETTES).length, 3);
});

test('validateWishText rejects empty/oversized wishes and sanitizes whitespace', () => {
  assert.equal(validateWishText('   ').valid, false);
  assert.equal(validateWishText('a'.repeat(MAX_WISH_LENGTH + 1)).valid, false);
  const ok = validateWishText('  Peace   and   joy  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.sanitized, 'Peace and joy');

  const created = createUserWish(ok.sanitized, SEED_WISHES.length, 1766001000000);
  assert.equal(created.isFreshLaunch, true);
  assert.ok(created.initialY < 1.5);
});
