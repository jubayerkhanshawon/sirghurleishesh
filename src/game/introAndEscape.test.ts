import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEscapeCameraPose,
  computeIntroCameraPose,
  computeIntroClassmatePose,
  INTRO_CAPTIONS_BN,
  INTRO_CAPTIONS_EN,
} from './introAndEscape';

test('intro camera walks from doorway down aisle and settles cleanly at player desk', () => {
  const start = computeIntroCameraPose(0);
  const mid = computeIntroCameraPose(0.5);
  const end = computeIntroCameraPose(1);

  assert.ok(start.posX > 4.5);
  assert.ok(start.doorAngle < -1.0);
  assert.ok(mid.posX > 2.5 && mid.posX < 4.0);
  assert.ok(Math.abs(end.posX - 0) < 0.001);
  assert.ok(Math.abs(end.posY - 1.44) < 0.001);
  assert.ok(Math.abs(end.posZ - 2.24) < 0.001);
  assert.equal(end.doorAngle, 0);
  assert.ok(start.captionText.length > 5);
  assert.ok(end.captionText.length > 5);
});

test('intro classmates walk from doorway to their desks and sit before intro ends', () => {
  const c0Start = computeIntroClassmatePose(0, 0);
  const c0End = computeIntroClassmatePose(0, 0.95);
  assert.equal(c0Start.isWalking, true);
  assert.ok(c0Start.x > 4.5);
  assert.equal(c0End.isWalking, false);
  assert.equal(c0End.x, 2.1);
});

test('intro captions stay compact and do not spotlight Jubayer or his notebook', () => {
  for (const caption of [...INTRO_CAPTIONS_BN, ...INTRO_CAPTIONS_EN]) {
    assert.ok(caption.text.length <= 60, `caption is too long: ${caption.text}`);
    assert.doesNotMatch(caption.text, /জুবায়ের|জুবায়ের|খাতা|Jubayer|notebook/i);
  }
});

test('escape camera stands up from desk, swings open door, and sprints out through hallway', () => {
  const start = computeEscapeCameraPose(0);
  const sprint = computeEscapeCameraPose(0.6);
  const exit = computeEscapeCameraPose(1);

  assert.equal(start.doorAngle, 0);
  assert.ok(Math.abs(start.posX - 0) < 0.001);
  assert.ok(sprint.doorAngle < -1.4);
  assert.ok(sprint.fov > 64);
  assert.ok(exit.posX > 6.0);
  assert.ok(exit.posZ < -2.8);
});
