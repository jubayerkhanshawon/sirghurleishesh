import test from 'node:test';
import assert from 'node:assert/strict';
import { WritingParticleSystem } from './writingParticles';

test('writing particle system emits around pen/khata when writing and fades out on release', () => {
  const sys = new WritingParticleSystem(24);
  assert.equal(sys.getActiveCount(), 0);

  // When not writing, no particles spawn
  const idleCount = sys.step(0.05, false, 0, 0.86, -0.05, () => 0.5);
  assert.equal(idleCount, 0);

  // When writing, particles spawn and stay bounded near the khata
  let active = 0;
  for (let i = 0; i < 6; i++) {
    active = sys.step(0.04, true, 0.02, 0.86, -0.05, () => 0.4);
  }
  assert.ok(active >= 3);

  let foundScaled = false;
  for (let i = 0; i < sys.count; i++) {
    if (sys.life[i] > 0) {
      assert.ok(Math.abs(sys.px[i]) < 0.6);
      assert.ok(sys.py[i] >= 0.85);
      if (sys.getNormalizedScale(i) > 0) foundScaled = true;
    }
  }
  assert.equal(foundScaled, true);

  // After stopping writing and advancing time, particles expire cleanly
  for (let i = 0; i < 20; i++) {
    active = sys.step(0.05, false, 0.02, 0.86, -0.05, () => 0.4);
  }
  assert.equal(active, 0);
  assert.equal(sys.getActiveCount(), 0);
});

test('writing particle system reset clears active particles immediately', () => {
  const sys = new WritingParticleSystem(16);
  sys.step(0.05, true, 0, 0.86, -0.05, () => 0.6);
  assert.ok(sys.getActiveCount() > 0);

  sys.reset();
  assert.equal(sys.getActiveCount(), 0);
});
