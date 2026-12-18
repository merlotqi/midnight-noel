import test from 'node:test';
import assert from 'node:assert/strict';
import { getChristmasCountdown, padTwo } from './countdown';
import {
  computeSnowRepulsion,
  generateTreeParticles,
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

test('generateTreeParticles produces deterministic, bounded tree and galaxy coordinates', () => {
  const a = generateTreeParticles(400, 42);
  const b = generateTreeParticles(400, 42);
  assert.deepEqual(a.treePositions, b.treePositions);
  assert.deepEqual(a.galaxyPositions, b.galaxyPositions);

  let maxTreeY = -Infinity;
  let maxTreeRadius = 0;
  for (let i = 0; i < 400; i++) {
    const x = a.treePositions[i * 3];
    const y = a.treePositions[i * 3 + 1];
    const z = a.treePositions[i * 3 + 2];
    const r = Math.hypot(x, z);
    if (y > maxTreeY) maxTreeY = y;
    if (r > maxTreeRadius) maxTreeRadius = r;
    assert.ok(y >= 0, 'Tree particles should sit above the frozen lake');
  }
  assert.ok(maxTreeY <= TREE_BASE_Y + TREE_HEIGHT + 0.1);
  assert.ok(maxTreeRadius <= TREE_MAX_RADIUS * 1.25);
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

test('getSnowParameters scales flake count and labels across flurry to blizzard', () => {
  const flurry = getSnowParameters(0, 1800);
  const blizzard = getSnowParameters(1, 1800);
  assert.equal(flurry.label, 'Light Flurry');
  assert.equal(blizzard.label, 'Blizzard');
  assert.ok(flurry.activeCount < blizzard.activeCount);
  assert.equal(blizzard.activeCount, 1800);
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
