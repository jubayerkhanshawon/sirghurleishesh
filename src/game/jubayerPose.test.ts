import test from 'node:test';
import assert from 'node:assert/strict';
import { computeJubayerWritingPose } from './jubayerPose';

test('computeJubayerWritingPose keeps Jubayer arm, pen, and head continuously writing over time', () => {
  const samples = [0, 0.15, 0.35, 0.65, 1.05, 1.65].map((t) =>
    computeJubayerWritingPose(t)
  );

  const armXValues = samples.map((s) => Number(s.armRotX.toFixed(4)));
  const armYValues = samples.map((s) => Number(s.armRotY.toFixed(4)));
  const headXValues = samples.map((s) => Number(s.headRotX.toFixed(4)));

  assert.ok(new Set(armXValues).size >= 4, 'armRotX should animate continuously');
  assert.ok(new Set(armYValues).size >= 4, 'armRotY should sweep horizontally while writing');
  assert.ok(new Set(headXValues).size >= 4, 'headRotX should gently nod while reading/writing');

  for (const s of samples) {
    assert.ok(s.armRotX > -0.4 && s.armRotX < 0.35);
    assert.ok(s.armRotY > -0.25 && s.armRotY < 0.25);
    assert.ok(s.headRotX > 0.2 && s.headRotX < 0.45);
    assert.ok(s.headRotY > -0.38 && s.headRotY < -0.14);
  }
});

test('computeJubayerWritingPose handles negative or non-finite time safely', () => {
  const neg = computeJubayerWritingPose(-5);
  const nan = computeJubayerWritingPose(Number.NaN);

  assert.equal(neg.armRotX, nan.armRotX);
  assert.equal(neg.headRotY, nan.headRotY);
});
