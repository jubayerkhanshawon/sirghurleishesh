import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeJubayerNotebookPose,
  JUBAYER_PAGE_FLIP_CYCLE,
  JubayerPageFlipController,
} from './jubayerNotebook';

test('notebook rests completely flat with zero flip when blend is 0', () => {
  const pose = computeJubayerNotebookPose(0, 1.5);
  assert.equal(pose.liftY, 0);
  assert.equal(pose.tiltX, 0);
  assert.equal(pose.tiltY, 0);
  assert.equal(pose.tiltZ, 0);
  assert.equal(pose.flipAngle, 0);
});

test('notebook lifts slightly and flips page smoothly during active writing cycle', () => {
  const startPose = computeJubayerNotebookPose(1, 0.02);
  const midFlipPose = computeJubayerNotebookPose(1, 0.95);
  const settledPose = computeJubayerNotebookPose(1, 2.02);

  assert.ok(startPose.liftY > 0.005, 'notebook lifts slightly when peeking');
  assert.ok(midFlipPose.flipAngle > 2.0, 'page reaches open flip arc mid-cycle');
  assert.ok(
    settledPose.flipAngle < 0.25,
    'page smoothly returns near resting angle at end of cycle'
  );
  assert.ok(midFlipPose.tiltY < 0, 'notebook angles slightly toward player');
});

test('notebook pose scales monotonically with blend between 0 and 1', () => {
  const half = computeJubayerNotebookPose(0.5, 0.95);
  const full = computeJubayerNotebookPose(1, 0.95);
  assert.ok(full.flipAngle > half.flipAngle);
  assert.ok(full.liftY > half.liftY);
});

test('JubayerPageFlipController triggers occasional page flips and resets cleanly', () => {
  const ctrl = new JubayerPageFlipController();
  ctrl.reset(() => 0.1);

  let started = false;
  let peakFlipAngle = 0;
  for (let i = 0; i < 150; i++) {
    const res = ctrl.step(0.05, true, 0, () => 0.1);
    if (res.justStartedFlip) started = true;
    if (res.pose.flipAngle > peakFlipAngle) peakFlipAngle = res.pose.flipAngle;
    if (started && !ctrl.flipping) break;
  }

  assert.equal(started, true);
  assert.ok(peakFlipAngle > 1.8, 'page should arc across the spine during flip');
  assert.equal(ctrl.flipping, false);

  const idle = ctrl.step(0, true, 0, () => 0.1);
  assert.equal(idle.pose.flipAngle, 0);
  assert.ok(JUBAYER_PAGE_FLIP_CYCLE > 2.0);
});
