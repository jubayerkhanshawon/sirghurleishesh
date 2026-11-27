import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePaperPlanePose,
  DistractionScheduler,
} from './distractions';

test('DistractionScheduler triggers during active mid-run play and completes cleanly', () => {
  const scheduler = new DistractionScheduler();
  scheduler.reset(() => 0.2);

  // Outside active mid-run window (<10%), nothing triggers
  for (let i = 0; i < 120; i++) {
    const res = scheduler.step(0.05, true, 5, () => 0.2);
    assert.equal(res.triggered, null);
  }

  // Inside 10..94%, distraction eventually triggers
  let triggeredType: string | null = null;
  for (let i = 0; i < 200; i++) {
    const res = scheduler.step(0.05, true, 45, () => 0.2);
    if (res.triggered) {
      triggeredType = res.triggered;
      break;
    }
  }
  assert.equal(triggeredType, 'paper_plane');
  assert.equal(scheduler.state.active, true);

  const poseMid = computePaperPlanePose({
    ...scheduler.state,
    progress: 0.5,
  });
  assert.equal(poseMid.visible, true);

  // Steps through duration and deactivates cleanly
  for (let i = 0; i < 80; i++) {
    scheduler.step(0.05, true, 45, () => 0.2);
  }
  assert.equal(scheduler.state.active, false);
});
