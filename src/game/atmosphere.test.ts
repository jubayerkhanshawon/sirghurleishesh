import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAtmosphereProgress,
  computeAtmosphereRigParams,
} from './atmosphere';

test('atmosphere starts at cool Day (0) on title and session start', () => {
  assert.equal(computeAtmosphereProgress(50, 20, 'title'), 0);
  assert.equal(computeAtmosphereProgress(0, 0, 'playing'), 0);
});

test('atmosphere shifts smoothly toward Late Afternoon (1) as progress or session time advances', () => {
  const early = computeAtmosphereProgress(10, 2, 'playing');
  const mid = computeAtmosphereProgress(50, 16, 'playing');
  const late = computeAtmosphereProgress(100, 35, 'playing');

  assert.ok(early > 0 && early < mid);
  assert.ok(mid > early && mid < late);
  assert.equal(late, 1);
});

test('atmosphere rig parameters boost warm lamp glow and key warmth at Late Afternoon', () => {
  const day = computeAtmosphereRigParams(0);
  const afternoon = computeAtmosphereRigParams(1);

  assert.ok(afternoon.podiumLampIntensity > day.podiumLampIntensity);
  assert.ok(afternoon.deskAccentIntensity > day.deskAccentIntensity);
  assert.ok(afternoon.windowEmissiveIntensity > day.windowEmissiveIntensity);
  assert.ok(afternoon.keyIntensity > day.keyIntensity);
});
