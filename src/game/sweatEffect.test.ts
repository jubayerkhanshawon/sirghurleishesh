import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSweatIntensity,
  MAX_SWEAT_DROPLETS,
  SWEAT_NOISE_THRESHOLD,
  SWEAT_TRIGGER_SECONDS,
  SweatDropletSystem,
  updateHighNoiseDuration,
} from './sweatEffect';

test('sweat intensity stays 0 until high noise is maintained for > 3 seconds', () => {
  let duration = 0;
  for (let i = 0; i < 60; i++) {
    duration = updateHighNoiseDuration(duration, SWEAT_NOISE_THRESHOLD, 0.05, true);
  }
  assert.ok(Math.abs(duration - SWEAT_TRIGGER_SECONDS) < 0.001);
  assert.equal(getSweatIntensity(duration), 0);

  // One more tick pushes past 3.0s -> sweat activates
  duration = updateHighNoiseDuration(duration, SWEAT_NOISE_THRESHOLD + 10, 0.05, true);
  assert.ok(duration > SWEAT_TRIGGER_SECONDS);
  assert.ok(getSweatIntensity(duration) > 0);
});

test('sweat droplet particles accumulate on UI borders after > 3s high noise and fade when noise drops', () => {
  const sys = new SweatDropletSystem();

  // At <= 3s no droplets spawn
  const before = sys.step(0.05, 2.9, true, () => 0.2);
  assert.equal(before, 0);

  // Above 3s droplets accumulate along the outer border strips
  for (let i = 0; i < 40; i++) {
    sys.step(0.05, 4.5, true, () => 0.2);
  }
  const midCount = sys.droplets.length;
  assert.ok(midCount >= 3);
  assert.ok(midCount <= MAX_SWEAT_DROPLETS);

  // Higher duration accumulates more droplets
  for (let i = 0; i < 40; i++) {
    sys.step(0.05, 6.8, true, () => 0.8);
  }
  assert.ok(sys.droplets.length >= midCount);

  // Verify droplets stay strictly on the UI borders
  for (const d of sys.droplets) {
    const onBorder =
      d.nx <= 0.06 || d.nx >= 0.94 || d.ny <= 0.07 || d.ny >= 0.92;
    assert.equal(onBorder, true);
  }

  // When high noise subsides (< 3s), droplets fade away cleanly
  for (let i = 0; i < 40; i++) {
    sys.step(0.05, 0, true, () => 0.5);
  }
  assert.equal(sys.droplets.length, 0);
});
