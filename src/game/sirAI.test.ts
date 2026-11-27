import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSimState,
  stepGameSim,
  returnToTitleFromSim,
  MICRO_SLIP_DURATION,
  NORMAL_WARNING_DURATION,
  LEVELS,
  isTrapZone,
  isSirSleeping,
  isSirWatching,
  pickCaughtMessage,
  computeHeartbeatTelemetry,
  NOISE_DANGER_THRESHOLD,
  CLOSE_CALL_SCORE_BONUS,
} from './sirAI';

test('holding write increments progress and wins at 100% when Sir is writing, unlocking next level', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.99, 0, 0, 0);
  state.sirPhase = 'WRITING';
  state.sirPhaseDuration = 20;

  for (let i = 0; i < 150; i++) {
    stepGameSim(state, 0.05, true, () => 0.99);
    if (state.status === 'won') break;
  }

  assert.equal(state.status, 'won');
  assert.equal(state.progress, 100);
  assert.equal(state.bestProgress, 100);
  assert.equal(state.highestUnlockedLevel, 1);
});

test('time limit expiry triggers timeout fail and does not unlock next level', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.99, 0, 0, 0);
  state.sirPhase = 'WRITING';
  state.sirPhaseDuration = 50;
  state.timeRemaining = 0.08;
  state.progress = 42;

  stepGameSim(state, 0.05, false, () => 0.99);
  assert.equal(state.status, 'playing');

  const events = stepGameSim(state, 0.05, false, () => 0.99);
  assert.equal(state.status, 'timeout');
  assert.equal(state.timeRemaining, 0);
  assert.equal(state.fails, 1);
  assert.equal(state.highestUnlockedLevel, 0);
  assert.ok(events.some((e) => e.type === 'timeout'));
});

test('higher levels have shorter time limits and harder Sir parameters', () => {
  assert.ok(LEVELS.length >= 5);
  assert.ok(LEVELS[4].timeLimit < LEVELS[0].timeLimit);
  assert.ok(LEVELS[4].normalWarning < LEVELS[0].normalWarning);
  assert.ok(LEVELS[4].baseTurnSpeed > LEVELS[0].baseTurnSpeed);
  assert.ok(LEVELS[4].baseFakeoutChance > LEVELS[0].baseFakeoutChance);

  // Attempting to select a locked level clamps to highestUnlockedLevel
  const clamped = createInitialSimState(0, 0, 'playing', () => 0.5, 0, 3, 1);
  assert.equal(clamped.levelIndex, 1);
});

test('normal warning pauses 0.8s on Level 1 before turning to stare', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  state.sirPhase = 'WRITING';
  state.sirPhaseDuration = 0.1;

  const events1 = stepGameSim(state, 0.05, false, () => 0.9);
  assert.equal(state.sirPhase, 'WRITING');
  assert.equal(events1.length, 0);

  const events2 = stepGameSim(state, 0.05, false, () => 0.9);
  assert.equal(state.sirPhase, 'WARNING');
  assert.equal(state.sirPhaseDuration, NORMAL_WARNING_DURATION);
  assert.ok(events2.some((e) => e.type === 'warning_start'));

  for (let i = 0; i < 15; i++) {
    stepGameSim(state, 0.05, false, () => 0.9);
  }
  assert.equal(state.sirPhase, 'WARNING');

  const events3 = stepGameSim(state, 0.05, false, () => 0.9);
  assert.equal(state.sirPhase, 'TURNING_TO_CLASS');
  assert.ok(events3.some((e) => e.type === 'turn_start'));
});

test('fake-out turn stops halfway, returns for 0.4s, then snaps around without warning', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.05, 0, 0, 0);
  state.sirPhase = 'WARNING';
  state.plannedStareType = 'fakeout';
  state.sirTurnSpeed = 12;
  state.sirPhaseDuration = 0.1;

  stepGameSim(state, 0.05, false, () => 0.05);
  stepGameSim(state, 0.05, false, () => 0.05);
  assert.equal(state.sirPhase, 'FAKEOUT_TURN');

  for (let i = 0; i < 10; i++) {
    stepGameSim(state, 0.05, false, () => 0.05);
    if (state.sirPhase === 'FAKEOUT_PAUSE') break;
  }
  assert.equal(state.sirPhase, 'FAKEOUT_PAUSE');
  assert.equal(state.sirPhaseDuration, 0.4);

  let snapped = false;
  for (let i = 0; i < 10; i++) {
    const ev = stepGameSim(state, 0.05, false, () => 0.05);
    if (ev.some((e) => e.type === 'fakeout_snap_back')) {
      snapped = true;
      break;
    }
  }
  assert.equal(snapped, true);
  assert.equal(state.sirPhase, 'SNAP_BACK');
});

test('lingering stare waits 2.0s, peeks at board for 0.2s, and snaps back', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.5, 0, 0, 0);
  state.sirPhase = 'STARING';
  state.sirYaw = Math.PI;
  state.plannedStareType = 'lingering';
  state.stareHasPeeked = false;
  state.sirPhaseDuration = 2.0;

  for (let i = 0; i < 40; i++) {
    stepGameSim(state, 0.05, false, () => 0.5);
  }
  assert.equal(state.sirPhase, 'PEEK_RETURN');
  assert.equal(state.sirPhaseDuration, 0.2);

  let lingeredSnap = false;
  for (let i = 0; i < 6; i++) {
    const ev = stepGameSim(state, 0.05, false, () => 0.5);
    if (ev.some((e) => e.type === 'lingering_snap_back')) {
      lingeredSnap = true;
      break;
    }
  }
  assert.equal(lingeredSnap, true);
  assert.equal(state.sirPhase, 'SNAP_BACK');
});

test('micro-slip catches player who releases within 0.12s while Sir is watching', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.5, 0, 0, 0);
  state.sirPhase = 'STARING';
  state.sirYaw = Math.PI;
  state.sirPhaseDuration = 5;
  state.isHoldingWrite = true;
  state.microSlipTimer = MICRO_SLIP_DURATION;

  const events = stepGameSim(state, 0.04, false, () => 0.5);
  assert.equal(isSirWatching(state), true);
  assert.equal(state.status, 'caught');
  assert.equal(state.caughtReason, 'micro_slip');
  assert.equal(state.fails, 1);
  assert.ok(events.some((e) => e.type === 'caught'));
});

test('safe release well before Sir turns avoids getting caught', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  state.sirPhase = 'WRITING';
  state.sirPhaseDuration = 5;

  stepGameSim(state, 0.05, true, () => 0.9);
  for (let i = 0; i < 5; i++) {
    stepGameSim(state, 0.05, false, () => 0.9);
  }
  assert.equal(state.microSlipTimer, 0);

  state.sirPhase = 'STARING';
  state.sirYaw = Math.PI;
  stepGameSim(state, 0.05, false, () => 0.9);
  assert.equal(state.status, 'playing');
  assert.equal(state.fails, 0);
});

test('90% trap triggers faster warnings and high-progress Banglish troll messages', () => {
  assert.equal(isTrapZone(84.9), false);
  assert.equal(isTrapZone(85), true);
  assert.equal(isTrapZone(92), true);

  const msg = pickCaughtMessage(92, 'normal', () => 0);
  assert.equal(msg, '95% copy hoye gesilo bhai, afsos!');

  const state = createInitialSimState(0, 0, 'playing', () => 0.1, 0, 0, 0);
  state.progress = 90;
  state.sirPhase = 'WRITING';
  state.sirPhaseDuration = 0.05;
  stepGameSim(state, 0.05, false, () => 0.1);

  assert.equal(state.sirPhase, 'WARNING');
  assert.ok(state.sirPhaseDuration < NORMAL_WARNING_DURATION);
  assert.ok(state.sirTurnSpeed > 13);
});

test('returning to title during playing increments rageQuits, while caught/won/paused/timeout do not', () => {
  const playing = createInitialSimState(2, 45, 'playing', () => 0.5, 1, 1, 2);
  playing.progress = 30;
  const afterQuit = returnToTitleFromSim(playing, () => 0.5);
  assert.equal(afterQuit.status, 'title');
  assert.equal(afterQuit.progress, 0);
  assert.equal(afterQuit.rageQuits, 2);
  assert.equal(afterQuit.levelIndex, 1);
  assert.equal(afterQuit.highestUnlockedLevel, 2);

  const timeoutState = createInitialSimState(3, 60, 'timeout', () => 0.5, 2, 1, 2);
  assert.equal(returnToTitleFromSim(timeoutState, () => 0.5).rageQuits, 2);
});

test('heartbeat monitor is hidden at <= 80% and pulses with scale > 1 above 80%', () => {
  assert.equal(computeHeartbeatTelemetry(0, 1.0, 'playing').visible, false);
  assert.equal(computeHeartbeatTelemetry(80, 1.0, 'playing').visible, false);
  assert.equal(computeHeartbeatTelemetry(92, 1.0, 'paused').visible, false);

  const active = computeHeartbeatTelemetry(80.5, 0.08, 'playing');
  assert.equal(active.visible, true);
  assert.ok(active.bpm >= 80);
  assert.ok(active.scale > 1.0);

  const peak = computeHeartbeatTelemetry(96, 0.036, 'playing');
  assert.equal(peak.visible, true);
  assert.ok(peak.bpm > active.bpm);
  assert.ok(peak.scale > 1.05);
});

test('noise rises while writing, decays on release, and high noise catches player when Sir looks', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  state.sirPhase = 'WRITING';
  state.sirPhaseDuration = 10;

  // Hold write for 1.5s -> noise increases noticeably
  for (let i = 0; i < 30; i++) {
    stepGameSim(state, 0.05, true, () => 0.9);
  }
  const peakNoise = state.noise;
  assert.ok(peakNoise > 35);

  // Release for 0.5s -> noise decays smoothly
  for (let i = 0; i < 10; i++) {
    stepGameSim(state, 0.05, false, () => 0.9);
  }
  assert.ok(state.noise < peakNoise);

  // High noise >= 75 when Sir watches catches player even after micro-slip ends
  state.noise = NOISE_DANGER_THRESHOLD + 12;
  state.microSlipTimer = 0;
  state.isHoldingWrite = false;
  state.sirPhase = 'STARING';
  state.sirYaw = Math.PI;
  const ev = stepGameSim(state, 0.05, false, () => 0.9);
  assert.equal(state.status, 'caught');
  assert.equal(state.caughtReason, 'noise');
  assert.ok(ev.some((e) => e.type === 'caught'));
});

test('releasing within ~0.25s right before Sir turns triggers Close Call bonus and score boost', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  state.sirPhase = 'WARNING';
  state.sirPhaseDuration = 0.8;
  state.plannedStareType = 'normal';
  state.sirTurnSpeed = 12;

  // Hold write up to 0.65s into warning (0.15s before turn_start)
  for (let i = 0; i < 13; i++) {
    stepGameSim(state, 0.05, true, () => 0.9);
  }
  const progBeforeRelease = state.progress;

  // Release cleanly right before turn_start and keep released while Sir turns to watch
  let gotCloseCall = false;
  for (let i = 0; i < 15; i++) {
    const events = stepGameSim(state, 0.05, false, () => 0.9);
    if (events.some((e) => e.type === 'close_call')) {
      gotCloseCall = true;
      break;
    }
  }

  assert.equal(gotCloseCall, true);
  assert.equal(state.status, 'playing');
  assert.equal(state.closeCalls, 1);
  assert.ok(state.progress > progBeforeRelease);
  assert.ok(state.score >= Math.floor(state.progress * 10) + CLOSE_CALL_SCORE_BONUS);
  assert.ok(state.closeCallPopupTimer > 0);
});

test('highNoiseDuration tracks sustained >= 65% noise for sweat indicator and resets on new sim', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  assert.equal(state.highNoiseDuration, 0);
  state.sirPhase = 'WRITING';
  state.sirPhaseDuration = 20;

  // Ramp noise above 65% and keep it there for > 3 seconds
  state.noise = 70;
  for (let i = 0; i < 65; i++) {
    state.progress = 20; // keep progress from hitting 100%
    state.noise = 70;
    stepGameSim(state, 0.05, false, () => 0.9);
  }
  assert.ok(state.highNoiseDuration > 3.0);

  const resetState = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  assert.equal(resetState.highNoiseDuration, 0);
});

import {
  activateChalkTossInSim,
  activateSilentGelInSim,
  computeSubjectStars,
  formatMarksheetText,
  getPaperStageConfig,
  createNextPaperSimState,
  SIR_BASE_Z,
  skipIntroInSim,
  SUBJECTS,
  HIGHER_MATH_SLIP_TARGET,
} from './sirAI';

test('6 subjects progress cleanly from Bangla through Higher Math', () => {
  assert.equal(SUBJECTS.length, 6);
  const s1 = getPaperStageConfig(1);
  const s2 = getPaperStageConfig(2);
  const s6 = getPaperStageConfig(6);

  assert.equal(s1.subjectName, 'Bangla');
  assert.equal(s2.subjectName, 'English');
  assert.equal(s6.subjectName, 'Higher Math');
  assert.equal(s6.isHigherMath, true);
  assert.ok(s6.baseTurnSpeed > s1.baseTurnSpeed);
  assert.ok(s6.baseFakeoutChance > s1.baseFakeoutChance);

  // Completing subject 1 increments streak and advances cleanly to subject 2 (English)
  const run = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  run.sirPhase = 'WRITING';
  run.sirPhaseDuration = 30;
  for (let i = 0; i < 150; i++) {
    stepGameSim(run, 0.05, true, () => 0.9);
    if (run.status === 'won') break;
  }
  assert.equal(run.status, 'won');
  assert.equal(run.streak, 1);
  assert.ok(run.runScore >= 1000);

  const nextPaper = createNextPaperSimState(run, () => 0.5);
  assert.equal(nextPaper.status, 'playing');
  assert.equal(nextPaper.paperNumber, 2);
  assert.equal(nextPaper.subjectName, 'English');
  assert.equal(nextPaper.streak, 1);
  assert.equal(nextPaper.runScore, run.runScore);
  assert.equal(nextPaper.progress, 0);
});

test('intro transitions to playing after duration and skipIntroInSim jumps straight to desk', () => {
  const intro = createInitialSimState(0, 0, 'intro', () => 0.5, 0, 0, 0, 0, 1, 0);
  assert.equal(intro.status, 'intro');
  stepGameSim(intro, 0.05, false, () => 0.5);
  assert.equal(intro.status, 'intro');
  assert.ok(intro.introTimer > 0);

  skipIntroInSim(intro);
  assert.equal(intro.status, 'playing');

  // Also test natural completion
  const autoIntro = createInitialSimState(0, 0, 'intro', () => 0.5, 0, 0, 0, 0, 1, 0);
  let completed = false;
  for (let i = 0; i < 550; i++) {
    const ev = stepGameSim(autoIntro, 0.05, false, () => 0.5);
    if (ev.some((e) => e.type === 'intro_complete')) {
      completed = true;
      break;
    }
  }
  assert.equal(completed, true);
  assert.equal(autoIntro.status, 'playing');
});

test('Higher Math 99%->82% calculation slip fires once, then 100% triggers escaping cutscene to won', () => {
  const math = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 5, 5, 5, 6, 5000);
  math.sirPhase = 'WRITING';
  math.sirPhaseDuration = 30;
  math.progress = 97.2;

  const slipEvents = stepGameSim(math, 0.05, true, () => 0.9);
  assert.ok(slipEvents.some((e) => e.type === 'higher_math_slip'));
  assert.equal(math.higherMathTrapTriggered, true);
  assert.equal(math.progress, HIGHER_MATH_SLIP_TARGET);
  assert.ok(math.higherMathSlipBannerTimer > 0);
  assert.equal(math.cameraTrauma, 1.0);

  // Writing back from 82% to 100% does not re-trigger trap and enters escaping cutscene
  let escapedStart = false;
  for (let i = 0; i < 60; i++) {
    const ev = stepGameSim(math, 0.05, true, () => 0.9);
    if (ev.some((e) => e.type === 'escape_start')) {
      escapedStart = true;
      break;
    }
  }
  assert.equal(escapedStart, true);
  assert.equal(math.status, 'escaping');

  // Stepping through escape duration reaches final 'won' state
  let finalWon = false;
  for (let i = 0; i < 80; i++) {
    const ev = stepGameSim(math, 0.05, false, () => 0.9);
    if (ev.some((e) => e.type === 'won')) {
      finalWon = true;
      break;
    }
  }
  assert.equal(finalWon, true);
  assert.equal(math.status, 'won');
});

test('feint_return mind-game turns partway then snaps back to WRITING without finishing look', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  state.sirPhase = 'WARNING';
  state.plannedStareType = 'feint_return';
  state.sirTurnSpeed = 12;
  state.sirPhaseDuration = 0.05;

  stepGameSim(state, 0.05, false, () => 0.9);
  assert.equal(state.sirPhase, 'FAKEOUT_TURN');

  for (let i = 0; i < 10; i++) {
    stepGameSim(state, 0.05, false, () => 0.9);
    if (state.sirPhase === 'FAKEOUT_PAUSE') break;
  }
  assert.equal(state.sirPhase, 'FAKEOUT_PAUSE');

  let baited = false;
  for (let i = 0; i < 10; i++) {
    const ev = stepGameSim(state, 0.05, false, () => 0.9);
    if (ev.some((e) => e.type === 'feint_baited')) {
      baited = true;
      break;
    }
  }
  assert.equal(baited, true);
  assert.equal(state.sirPhase, 'WRITING');
  assert.ok(state.feintBannerTimer > 0);
});

test('Sleeping Sir grants 1.25x copy boost and transitions to DROWSY_TWITCH bait or sudden wake_start', () => {
  const sleepState = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  assert.equal(sleepState.sirPhase, 'SLEEPING');
  assert.equal(isSirSleeping(sleepState.sirPhase), true);
  sleepState.sirPhaseDuration = 5;

  const awakeState = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 0, 0);
  awakeState.sirPhase = 'WRITING';
  awakeState.sirPhaseDuration = 5;

  stepGameSim(sleepState, 0.05, true, () => 0.9);
  stepGameSim(awakeState, 0.05, true, () => 0.9);
  assert.ok(sleepState.progress > awakeState.progress * 1.2);

  // Trigger drowsy_twitch (rng < 0.36) -> bait back to SLEEPING (rng >= 0.35)
  sleepState.sirPhaseTimer = sleepState.sirPhaseDuration - 0.02;
  const twitchEvents = stepGameSim(sleepState, 0.05, false, () => 0.1);
  assert.equal(sleepState.sirPhase, 'DROWSY_TWITCH');
  assert.ok(twitchEvents.some((e) => e.type === 'drowsy_twitch'));

  sleepState.sirPhaseTimer = sleepState.sirPhaseDuration - 0.02;
  const baitEvents = stepGameSim(sleepState, 0.05, false, () => 0.8);
  assert.equal(sleepState.sirPhase, 'SLEEPING');
  assert.ok(baitEvents.some((e) => e.type === 'feint_baited'));

  // Trigger double-fake sudden snap awake from DROWSY_TWITCH (rng < 0.35)
  sleepState.sirPhase = 'DROWSY_TWITCH';
  sleepState.sirPhaseTimer = 0.28;
  sleepState.sirPhaseDuration = 0.3;
  const wakeEvents = stepGameSim(sleepState, 0.05, false, () => 0.1);
  assert.equal(sleepState.sirPhase, 'SNAP_BACK');
  assert.equal(sleepState.sirStartedSleepingWakeup, true);
  assert.ok(wakeEvents.some((e) => e.type === 'wake_start'));
});

test('RETURNING_TO_BOARD nods back off into SLEEPING when rng < 0.72', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.5, 0, 0, 0);
  state.sirPhase = 'RETURNING_TO_BOARD';
  state.sirYaw = 0.05;
  const ev = stepGameSim(state, 0.05, false, () => 0.2);
  assert.equal(state.sirPhase, 'SLEEPING');
  assert.ok(ev.some((e) => e.type === 'sleep_start'));
});

test('power-ups distract Sir or halve noise, Sir patrols on Level 5-6, and marksheet formats cleanly', () => {
  const state = createInitialSimState(0, 0, 'playing', () => 0.9, 0, 4, 5, 4, 5, 4000);
  state.sirPhase = 'STARING';
  state.sirYaw = Math.PI;
  stepGameSim(state, 0.05, false, () => 0.9);
  assert.ok(state.sirZ > SIR_BASE_Z, 'Sir patrols forward on Biology/Higher Math');

  assert.equal(activateChalkTossInSim(state), true);
  assert.equal(state.sirPhase, 'WRITING');
  assert.equal(state.sirYaw, 0);

  assert.equal(activateSilentGelInSim(state), true);
  assert.equal(state.silentPenTimer, 8.0);

  const sheet = formatMarksheetText(
    'Saad',
    [
      { subjectNumber: 1, subjectName: 'Bangla', progress: 100, status: 'passed', closeCalls: 1 },
      { subjectNumber: 2, subjectName: 'English', progress: 84, status: 'caught', closeCalls: 0 },
    ],
    1400
  );
  assert.ok(sheet.includes('SAAD'));
  assert.ok(sheet.includes('1. Bangla: A+'));
  assert.ok(sheet.includes('2. English: F (84%)'));
  assert.equal(computeSubjectStars(12, 30, 1), 3);
  assert.equal(computeSubjectStars(6, 30, 0), 2);
  assert.equal(computeSubjectStars(1, 30, 0), 1);
});
