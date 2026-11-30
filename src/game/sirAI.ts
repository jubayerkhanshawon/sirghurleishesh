import { ESCAPE_DURATION, INTRO_DURATION } from './introAndEscape';
import { updateHighNoiseDuration } from './sweatEffect';

export type SirPhase =
  | 'WRITING'
  | 'SLEEPING'
  | 'DROWSY_TWITCH'
  | 'WARNING'
  | 'TURNING_TO_CLASS'
  | 'STARING'
  | 'PEEK_RETURN'
  | 'SNAP_BACK'
  | 'FAKEOUT_TURN'
  | 'FAKEOUT_PAUSE'
  | 'RETURNING_TO_BOARD';

export type GameStatus =
  | 'title'
  | 'intro'
  | 'playing'
  | 'paused'
  | 'caught'
  | 'timeout'
  | 'escaping'
  | 'won';

export interface LevelConfig {
  id: number;
  name: string;
  subtitle: string;
  timeLimit: number; // seconds to finish 100%
  writeFillRate: number; // % per second
  normalWarning: number;
  trapThreshold: number; // % where Sir becomes ultra-unpredictable
  baseFakeoutChance: number;
  baseLingeringChance: number;
  minWriteDuration: number;
  maxWriteDuration: number;
  baseTurnSpeed: number;
  trapTurnSpeed: number;
}

export const SUBJECTS = [
  {
    stageIndex: 0,
    subjectNumber: 1,
    name: 'Bangla',
    code: 'BANGLA',
    subtitle: 'Subject 1/6 · Warmup pacing, clear chalk cues.',
  },
  {
    stageIndex: 1,
    subjectNumber: 2,
    name: 'English',
    code: 'ENGLISH',
    subtitle: 'Subject 2/6 · Quicker glances and sneaky pauses.',
  },
  {
    stageIndex: 2,
    subjectNumber: 3,
    name: 'Physics',
    code: 'PHYSICS',
    subtitle: 'Subject 3/6 · Tighter warning fuse and rapid turns.',
  },
  {
    stageIndex: 3,
    subjectNumber: 4,
    name: 'Chemistry',
    code: 'CHEMISTRY',
    subtitle: 'Subject 4/6 · Hard mode: short fuse, volatile patrols & fake-outs.',
  },
  {
    stageIndex: 4,
    subjectNumber: 5,
    name: 'Biology',
    code: 'BIOLOGY',
    subtitle: 'Subject 5/6 · Very Hard: razor-thin timer & relentless stares.',
  },
  {
    stageIndex: 5,
    subjectNumber: 6,
    name: 'Higher Math',
    code: 'HIGHER MATH',
    subtitle:
      'Subject 6/6 Nightmare (~13% clear) · 99%->82% trap, lethal fake-outs & door escape!',
  },
] as const;

export const TOTAL_SUBJECTS = SUBJECTS.length;
export const STAGES = SUBJECTS;

export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    name: 'Bangla',
    subtitle: 'Subject 1/6 · Strict warmup: faster turns & early traps.',
    timeLimit: 26,
    writeFillRate: 19.5,
    normalWarning: 0.8,
    trapThreshold: 76,
    baseFakeoutChance: 0.22,
    baseLingeringChance: 0.18,
    minWriteDuration: 1.05,
    maxWriteDuration: 2.0,
    baseTurnSpeed: 7.8,
    trapTurnSpeed: 15.5,
  },
  {
    id: 2,
    name: 'English',
    subtitle: 'Subject 2/6 · Tight clock, quick glances & sneaky pauses.',
    timeLimit: 24,
    writeFillRate: 18.2,
    normalWarning: 0.5,
    trapThreshold: 72,
    baseFakeoutChance: 0.28,
    baseLingeringChance: 0.24,
    minWriteDuration: 0.85,
    maxWriteDuration: 1.7,
    baseTurnSpeed: 9.8,
    trapTurnSpeed: 17.5,
  },
  {
    id: 3,
    name: 'Physics',
    subtitle: 'Subject 3/6 · Razor warning fuse and rapid snap-turns.',
    timeLimit: 22,
    writeFillRate: 17.2,
    normalWarning: 0.38,
    trapThreshold: 68,
    baseFakeoutChance: 0.36,
    baseLingeringChance: 0.3,
    minWriteDuration: 0.68,
    maxWriteDuration: 1.42,
    baseTurnSpeed: 11.8,
    trapTurnSpeed: 19.5,
  },
  {
    id: 4,
    name: 'Chemistry',
    subtitle: 'Subject 4/6 · Hard mode: short fuse, volatile patrols & fake-outs.',
    timeLimit: 20,
    writeFillRate: 16.4,
    normalWarning: 0.28,
    trapThreshold: 62,
    baseFakeoutChance: 0.44,
    baseLingeringChance: 0.36,
    minWriteDuration: 0.52,
    maxWriteDuration: 1.15,
    baseTurnSpeed: 14.2,
    trapTurnSpeed: 21.5,
  },
  {
    id: 5,
    name: 'Biology',
    subtitle: 'Subject 5/6 · Very Hard: razor-thin timer & relentless stares.',
    timeLimit: 19,
    writeFillRate: 15.6,
    normalWarning: 0.22,
    trapThreshold: 58,
    baseFakeoutChance: 0.5,
    baseLingeringChance: 0.4,
    minWriteDuration: 0.42,
    maxWriteDuration: 0.96,
    baseTurnSpeed: 16.5,
    trapTurnSpeed: 24.0,
  },
  {
    id: 6,
    name: 'Higher Math',
    subtitle:
      'Subject 6/6 Nightmare (~13% clear) · 99%->82% trap, lethal fake-outs & door escape!',
    timeLimit: 18.5,
    writeFillRate: 16.8,
    normalWarning: 0.22,
    trapThreshold: 50,
    baseFakeoutChance: 0.6,
    baseLingeringChance: 0.45,
    minWriteDuration: 0.34,
    maxWriteDuration: 0.82,
    baseTurnSpeed: 18.8,
    trapTurnSpeed: 25.0,
  },
];

export interface PaperStageConfig extends LevelConfig {
  stageIndex: number;
  stageName: string;
  paperNumber: number;
  subjectNumber: number;
  subjectName: string;
  subjectCode: string;
  isHigherMath: boolean;
}

export function getPaperStageConfig(paperNumber: number): PaperStageConfig {
  const safePaper = Math.max(1, Math.floor(paperNumber));
  const idx = Math.min(LEVELS.length - 1, safePaper - 1);
  const lvl = LEVELS[idx];
  const subj = SUBJECTS[idx];

  return {
    ...lvl,
    stageIndex: idx,
    stageName: `Subject ${subj.subjectNumber}/${TOTAL_SUBJECTS} · ${subj.name}`,
    paperNumber: safePaper,
    subjectNumber: subj.subjectNumber,
    subjectName: subj.name,
    subjectCode: subj.code,
    isHigherMath: idx === TOTAL_SUBJECTS - 1,
  };
}

export interface SirTelemetryEvent {
  type:
    | 'intro_complete'
    | 'sleep_start'
    | 'drowsy_twitch'
    | 'wake_start'
    | 'warning_start'
    | 'turn_start'
    | 'stare_start'
    | 'fakeout_snap_back'
    | 'lingering_snap_back'
    | 'feint_baited'
    | 'return_to_board'
    | 'close_call'
    | 'higher_math_slip'
    | 'escape_start'
    | 'caught'
    | 'timeout'
    | 'won';
  bonusProgress?: number;
  bonusScore?: number;
}

export interface GameSimState {
  status: GameStatus;
  levelIndex: number;
  highestUnlockedLevel: number;
  paperNumber: number;
  stageIndex: number;
  stageName: string;
  subjectName: string;
  isHigherMath: boolean;
  streak: number;
  runScore: number;
  totalRunTime: number;
  introTimer: number;
  introDuration: number;
  escapeTimer: number;
  escapeDuration: number;
  higherMathTrapTriggered: boolean;
  higherMathSlipBannerTimer: number;
  timeLimit: number;
  timeRemaining: number;
  progress: number; // 0 to 100
  noise: number; // 0 to 100 Noise / Suspicion
  highNoiseDuration: number; // seconds spent >= SWEAT_NOISE_THRESHOLD
  score: number;
  closeCalls: number;
  comboCount: number;
  comboMultiplier: number;
  closeCallPopupTimer: number;
  feintBannerTimer: number;
  lastBonusProgress: number;
  lastBonusScore: number;
  fails: number;
  rageQuits: number;
  bestProgress: number;
  elapsedTime: number;
  isHoldingWrite: boolean;
  microSlipTimer: number; // 0..0.12s pen drop delay after release
  penLift: number; // 0 = resting on desk, 1 = actively writing
  lastWriteActiveElapsed: number;
  lastTurnTriggerElapsed: number;
  closeCallArmed: boolean;
  turnCloseCallChecked: boolean;
  sirPhase: SirPhase;
  sirYaw: number; // 0 = facing board (-Z), Math.PI = facing class (+Z)
  sirZ: number; // -4.35 = at board, walks forward to -2.15 on patrol stages
  sirPhaseTimer: number;
  sirPhaseDuration: number;
  sirTurnSpeed: number;
  sirStartedSleepingWakeup: boolean;
  sleepTime: number;
  silentPenTimer: number;
  distractBannerTimer: number;
  plannedStareType: 'normal' | 'fakeout' | 'lingering' | 'feint_return';
  stareHasPeeked: boolean;
  caughtReason: string;
  caughtMessage: string;
  chalkTime: number;
  writeTime: number;
  screenFlash: number; // 0..1
  cameraTrauma: number; // 0..1
}

export const MICRO_SLIP_DURATION = 0.12;
export const NORMAL_WARNING_DURATION = 0.8;
export const WRITE_FILL_RATE = 15.5;
export const TRAP_MIN_PROGRESS = 85;
export const TRAP_MAX_PROGRESS = 95;
export const NOISE_DANGER_THRESHOLD = 75;
export const NOISE_DECAY_RATE = 13;
export const CLOSE_CALL_WINDOW = 0.26;
export const CLOSE_CALL_PROGRESS_BONUS = 4;
export const CLOSE_CALL_SCORE_BONUS = 250;
export const HIGHER_MATH_SLIP_TRIGGER = 97.5;
export const HIGHER_MATH_SLIP_TARGET = 82;
export const SIR_BASE_Z = -4.35;
export const SIR_PATROL_Z = -2.15;
const SIR_CHEMISTRY_PATROL_Z = -3.1;
export const HIGHER_MATH_SLIP_MESSAGE =
  'Higher Math-er formula bhul! 82% e abar hisab koro!';

export const GENERAL_CAUGHT_MESSAGES = [
  'Jubayer-er khata dekhe copy? Sir sob dekhse!',
  'Jubayer-er khata theke churi? Khata dao!',
  'Chokh ghuriye Jubayer-er pashe takaiso keno?!',
  'Ghum theke uthei dhorlam! Khata dao!',
  'Choshmar power 100x bhai, dhora khaiso!',
  'Abar prothom theke koro!',
];

export const SUBJECT_CAUGHT_MESSAGES: Record<number, string[]> = {
  0: [
    'Bangla rochona copy koreo banan bhul?! Khata dao!',
    'Bangla 1st paper e pasheer khata churi?!',
  ],
  1: [
    'English paragraph churi kore Sir-er samne dhora!',
    'Grammar-eo copy, abar chokh ghurao?!',
  ],
  2: [
    'Physics formula pasheer khata theke churi? F = ma baki ase!',
    'Sir vector dekhse! Physics khata shesh!',
  ],
  3: [
    'Chemistry reaction balance korte giye nijei blast hoila!',
    'Periodic table pasheer khata theke dekhe dhora!',
  ],
  4: [
    'Biology diagram dekhe copy? Sir microscope diye dhorlo!',
    'Frog dissection er khata churi korte giye dhora!',
  ],
  5: [
    'Higher Math calculus churi? Sir integration kore zero dilo!',
    'Higher Math-er khata churi korle direct detention!',
  ],
};

export const HIGH_PROGRESS_CAUGHT_MESSAGES = [
  '95% copy hoye gesilo bhai, afsos!',
  'Ekdom shesh mathay dhora! Pain!',
  'Exam khata submit korar 1 second aage shesh!',
  'Bhai eto kache giye rage quit dio na!',
  '98% e giye dhora?! Jubayer-o hashtease tomar upor!',
  'Ektu jonno miss! Abar 0% theke ghasho khata!',
];

export const FAKEOUT_CAUGHT_MESSAGES = [
  'Fake-out e fashla? Classic Sir trap!',
  'Sir bhabse tumi boka, prove korla!',
  'Half turn dekhei abar pashe takaila?!',
  'LALALALA! Sir-er trap e direct headshot!',
  'Eto greedy hoile dhora khabai re bhai!',
];

export const NOISE_CAUGHT_MESSAGES = [
  'Khos-khos shobdo shune felsi! Khata dao!',
  'Eto jore kolom chalaila, shobai shune felse!',
  'Noise meter red e chhilo bhai, Sir shune felse!',
];

export const TIMEOUT_MESSAGES = [
  'Time shesh! Bell baje gese, khata joma dao!',
  'Deadline par! Next subject e jawa bondho!',
  'Ghonta baje gese bhai, aro fast likho!',
  'Sir khata chhiniye nilo — time over!',
];

export function getLevelConfig(levelIndex: number): LevelConfig {
  const clamped = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
  return LEVELS[clamped];
}

export function pickCaughtMessage(
  progress: number,
  reason:
    | 'normal'
    | 'fakeout'
    | 'lingering'
    | 'feint_return'
    | 'micro_slip'
    | 'noise'
    | 'timeout',
  rng: () => number = Math.random,
  subjectIndex?: number
): string {
  if (reason === 'timeout') {
    const idx = Math.floor(rng() * TIMEOUT_MESSAGES.length);
    return TIMEOUT_MESSAGES[idx];
  }
  if (progress >= 85) {
    const idx = Math.floor(rng() * HIGH_PROGRESS_CAUGHT_MESSAGES.length);
    return HIGH_PROGRESS_CAUGHT_MESSAGES[idx];
  }
  if (reason === 'noise') {
    const idx = Math.floor(rng() * NOISE_CAUGHT_MESSAGES.length);
    return NOISE_CAUGHT_MESSAGES[idx];
  }
  if (
    reason === 'fakeout' ||
    reason === 'lingering' ||
    reason === 'feint_return'
  ) {
    const idx = Math.floor(rng() * FAKEOUT_CAUGHT_MESSAGES.length);
    return FAKEOUT_CAUGHT_MESSAGES[idx];
  }
  if (
    subjectIndex !== undefined &&
    SUBJECT_CAUGHT_MESSAGES[subjectIndex] &&
    rng() < 0.72
  ) {
    const pool = SUBJECT_CAUGHT_MESSAGES[subjectIndex];
    return pool[Math.floor(rng() * pool.length)];
  }
  const idx = Math.floor(rng() * GENERAL_CAUGHT_MESSAGES.length);
  return GENERAL_CAUGHT_MESSAGES[idx];
}

export function createInitialSimState(
  prevFails = 0,
  prevBest = 0,
  status: GameStatus = 'title',
  rng: () => number = Math.random,
  prevRageQuits = 0,
  levelIndex = 0,
  highestUnlockedLevel = 0,
  streak = 0,
  paperNumber?: number,
  runScore = 0,
  totalRunTime = 0
): GameSimState {
  const safeHighest = Math.max(
    0,
    Math.min(LEVELS.length - 1, highestUnlockedLevel)
  );
  const safeLevel = Math.max(0, Math.min(safeHighest, levelIndex));
  const resolvedPaper = paperNumber ?? safeLevel + 1;
  const cfg = getPaperStageConfig(resolvedPaper);

  return {
    status,
    levelIndex: safeLevel,
    highestUnlockedLevel: safeHighest,
    paperNumber: cfg.paperNumber,
    stageIndex: cfg.stageIndex,
    stageName: cfg.stageName,
    subjectName: cfg.subjectName,
    isHigherMath: cfg.isHigherMath,
    streak,
    runScore,
    totalRunTime,
    introTimer: 0,
    introDuration: INTRO_DURATION,
    escapeTimer: 0,
    escapeDuration: ESCAPE_DURATION,
    higherMathTrapTriggered: false,
    higherMathSlipBannerTimer: 0,
    timeLimit: cfg.timeLimit,
    timeRemaining: cfg.timeLimit,
    progress: 0,
    noise: 0,
    highNoiseDuration: 0,
    score: 0,
    closeCalls: 0,
    comboCount: 0,
    comboMultiplier: 1.0,
    closeCallPopupTimer: 0,
    feintBannerTimer: 0,
    lastBonusProgress: 0,
    lastBonusScore: 0,
    fails: prevFails,
    rageQuits: prevRageQuits,
    bestProgress: prevBest,
    elapsedTime: 0,
    isHoldingWrite: false,
    microSlipTimer: 0,
    penLift: 0,
    lastWriteActiveElapsed: -10,
    lastTurnTriggerElapsed: -10,
    closeCallArmed: false,
    turnCloseCallChecked: true,
    sirPhase: status === 'playing' ? 'SLEEPING' : 'WRITING',
    sirYaw: status === 'playing' ? 0.14 : 0,
    sirZ: SIR_BASE_Z,
    sirPhaseTimer: 0,
    sirPhaseDuration:
      status === 'playing'
        ? cfg.isHigherMath
          ? 1.0 + rng() * 0.65
          : 1.75 + rng() * 1.1
        : cfg.minWriteDuration +
          rng() * (cfg.maxWriteDuration - cfg.minWriteDuration),
    sirTurnSpeed: cfg.baseTurnSpeed,
    sirStartedSleepingWakeup: false,
    sleepTime: 0,
    silentPenTimer: 0,
    distractBannerTimer: 0,
    plannedStareType: 'normal',
    stareHasPeeked: false,
    caughtReason: '',
    caughtMessage: '',
    chalkTime: 0,
    writeTime: 0,
    screenFlash: 0,
    cameraTrauma: 0,
  };
}

export function skipIntroInSim(state: GameSimState): void {
  if (state.status !== 'intro') return;
  const cfg = getPaperStageConfig(state.paperNumber);
  state.introTimer = state.introDuration;
  state.status = 'playing';
  state.isHoldingWrite = false;
  state.sirPhase = 'SLEEPING';
  state.sirYaw = 0.14;
  state.sirPhaseTimer = 0;
  state.sirPhaseDuration = cfg.isHigherMath ? 1.5 : 2.1;
  state.sirStartedSleepingWakeup = false;
}

export function createNextPaperSimState(
  prev: GameSimState,
  rng: () => number = Math.random
): GameSimState {
  const nextPaper = Math.min(TOTAL_SUBJECTS, prev.paperNumber + 1);
  const nextLevelIdx = Math.min(LEVELS.length - 1, nextPaper - 1);
  const nextHighest = Math.max(prev.highestUnlockedLevel, nextLevelIdx);
  return createInitialSimState(
    prev.fails,
    prev.bestProgress,
    'playing',
    rng,
    prev.rageQuits,
    nextLevelIdx,
    nextHighest,
    prev.streak,
    nextPaper,
    prev.runScore,
    prev.totalRunTime
  );
}

export function returnToTitleFromSim(
  state: GameSimState,
  rng: () => number = Math.random
): GameSimState {
  const nextRageQuits =
    state.status === 'playing' ? state.rageQuits + 1 : state.rageQuits;
  return createInitialSimState(
    state.fails,
    state.bestProgress,
    'title',
    rng,
    nextRageQuits,
    Math.min(LEVELS.length - 1, state.levelIndex),
    state.highestUnlockedLevel,
    0,
    Math.min(LEVELS.length - 1, state.levelIndex) + 1,
    0,
    0
  );
}

export function isTrapZone(
  progress: number,
  trapThreshold = TRAP_MIN_PROGRESS
): boolean {
  return progress >= trapThreshold;
}

export function isPlayerActivelySuspicious(state: GameSimState): boolean {
  return state.isHoldingWrite || state.microSlipTimer > 0;
}

export function isNoiseSuspicious(noise: number): boolean {
  return noise >= NOISE_DANGER_THRESHOLD;
}

export function isSirWatching(state: GameSimState): boolean {
  return (
    state.sirYaw >= Math.PI * 0.62 &&
    (state.sirPhase === 'TURNING_TO_CLASS' ||
      state.sirPhase === 'STARING' ||
      state.sirPhase === 'SNAP_BACK')
  );
}

export function isSirSleeping(phase: SirPhase): boolean {
  return phase === 'SLEEPING' || phase === 'DROWSY_TWITCH';
}

export type SirSleepDepth = 'none' | 'drowsy_start' | 'deep_sleep' | 'pre_wake_twitch';

export function getSirSleepDepth(
  phase: SirPhase,
  phaseTimer: number,
  phaseDuration: number
): SirSleepDepth {
  if (phase === 'DROWSY_TWITCH') return 'pre_wake_twitch';
  if (phase !== 'SLEEPING') return 'none';
  const drowsyCutoff = Math.min(0.68, Math.max(0.25, phaseDuration * 0.34));
  return phaseTimer < drowsyCutoff ? 'drowsy_start' : 'deep_sleep';
}

export function getSirAlertLevel(
  phase: SirPhase
): 'writing' | 'warning' | 'danger' {
  if (phase === 'WARNING' || phase === 'FAKEOUT_TURN' || phase === 'DROWSY_TWITCH') {
    return 'warning';
  }
  if (
    phase === 'TURNING_TO_CLASS' ||
    phase === 'STARING' ||
    phase === 'PEEK_RETURN' ||
    phase === 'SNAP_BACK' ||
    phase === 'FAKEOUT_PAUSE'
  ) {
    return 'danger';
  }
  return 'writing';
}

export interface HeartbeatTelemetry {
  visible: boolean;
  bpm: number;
  scale: number;
}

export function computeHeartbeatTelemetry(
  progress: number,
  elapsedSeconds: number,
  status: GameStatus = 'playing'
): HeartbeatTelemetry {
  if (status !== 'playing' || progress <= 80) {
    return { visible: false, bpm: 0, scale: 1 };
  }
  const intensity = Math.min(1, Math.max(0, (progress - 80) / 20));
  const interval = 0.72 - intensity * 0.34;
  const bpm = Math.round(60 / interval);
  const phase = (((elapsedSeconds % interval) + interval) % interval) / interval;
  const lub = phase < 0.16 ? Math.sin((phase / 0.16) * Math.PI) : 0;
  const dub =
    phase >= 0.2 && phase < 0.36
      ? Math.sin(((phase - 0.2) / 0.16) * Math.PI) * 0.72
      : 0;
  const envelope = Math.max(lub, dub);
  const scale = 1 + envelope * (0.14 + intensity * 0.12);
  return { visible: true, bpm, scale };
}

function chooseNextTurnBehavior(
  progress: number,
  cfg: PaperStageConfig,
  rng: () => number
): {
  type: 'normal' | 'fakeout' | 'lingering' | 'feint_return';
  turnSpeed: number;
  writeDuration: number;
} {
  const inTrap = isTrapZone(progress, cfg.trapThreshold);
  const roll = rng();

  if (inTrap) {
    const type =
      roll < (cfg.isHigherMath ? 0.44 : 0.36)
        ? 'fakeout'
        : roll < 0.68
        ? 'lingering'
        : roll < 0.86
        ? 'feint_return'
        : 'normal';
    return {
      type,
      turnSpeed: cfg.trapTurnSpeed + rng() * 4.5,
      writeDuration:
        cfg.minWriteDuration * 0.45 + rng() * (cfg.maxWriteDuration * 0.42),
    };
  }

  const midFactor = Math.min(1, progress / cfg.trapThreshold);
  const fakeoutChance = cfg.baseFakeoutChance + midFactor * 0.14;
  const lingeringChance = cfg.baseLingeringChance + midFactor * 0.12;
  const feintChance = (cfg.isHigherMath ? 0.22 : 0.14) + midFactor * 0.08;

  let type: 'normal' | 'fakeout' | 'lingering' | 'feint_return' = 'normal';
  if (roll < fakeoutChance) {
    type = 'fakeout';
  } else if (roll < fakeoutChance + lingeringChance) {
    type = 'lingering';
  } else if (roll < fakeoutChance + lingeringChance + feintChance) {
    type = 'feint_return';
  }

  const span = cfg.maxWriteDuration - cfg.minWriteDuration;
  return {
    type,
    turnSpeed: cfg.baseTurnSpeed + midFactor * 4.2 + rng() * 1.6,
    writeDuration:
      cfg.minWriteDuration * (1 - midFactor * 0.35) +
      rng() * span * (1 - midFactor * 0.35),
  };
}

function moveAngleToward(
  current: number,
  target: number,
  maxStep: number
): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

function finalizeSubjectWin(
  state: GameSimState,
  events: SirTelemetryEvent[]
): void {
  state.progress = 100;
  state.bestProgress = 100;
  state.streak += 1;
  state.score =
    1000 +
    state.closeCalls * CLOSE_CALL_SCORE_BONUS +
    Math.round(state.timeRemaining * 10);
  state.runScore += state.score;
  state.highestUnlockedLevel = Math.max(
    state.highestUnlockedLevel,
    Math.min(LEVELS.length - 1, state.levelIndex + 1)
  );
  state.isHoldingWrite = false;

  if (state.isHigherMath) {
    state.status = 'escaping';
    state.escapeTimer = 0;
    state.sirPhase = 'TURNING_TO_CLASS';
    events.push({ type: 'escape_start' });
  } else {
    state.status = 'won';
    events.push({ type: 'won' });
  }
}

export function activateChalkTossInSim(state: GameSimState): boolean {
  if (state.status !== 'playing') return false;
  state.sirPhase = 'WRITING';
  state.sirYaw = 0;
  state.sirPhaseTimer = 0;
  state.sirPhaseDuration = 2.2;
  state.sirStartedSleepingWakeup = false;
  state.stareHasPeeked = false;
  state.distractBannerTimer = 1.6;
  return true;
}

export function activateSilentGelInSim(state: GameSimState): boolean {
  if (state.status !== 'playing' || state.silentPenTimer > 0) return false;
  state.silentPenTimer = 8.0;
  return true;
}

export interface SubjectMarksheetEntry {
  subjectNumber: number;
  subjectName: string;
  progress: number;
  status: 'passed' | 'caught' | 'timeout';
  closeCalls: number;
}

export function computeSubjectStars(
  timeRemaining: number,
  timeLimit: number,
  closeCalls: number
): 1 | 2 | 3 {
  if (timeRemaining >= timeLimit * 0.3 && closeCalls >= 1) return 3;
  if (timeRemaining >= timeLimit * 0.15 || closeCalls >= 2) return 2;
  return 1;
}

export function formatMarksheetText(
  playerName: string,
  entries: SubjectMarksheetEntry[],
  totalScore: number
): string {
  const cleanName = playerName.trim() || 'STUDENT';
  const lines = entries.map((e) => {
    const grade = e.status === 'passed' ? 'A+' : 'F';
    return `${e.subjectNumber}. ${e.subjectName}: ${grade} (${Math.floor(e.progress)}%)`;
  });
  return [
    `BOARD EXAM MARKSHEET — ${cleanName.toUpperCase()}`,
    ...lines,
    `Total Score: ${totalScore} PTS`,
  ].join('\n');
}

export function stepGameSim(
  state: GameSimState,
  rawDt: number,
  holdingWrite: boolean,
  rng: () => number = Math.random
): SirTelemetryEvent[] {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: SirTelemetryEvent[] = [];

  state.screenFlash = Math.max(0, state.screenFlash - dt * 2.4);
  state.cameraTrauma = Math.max(0, state.cameraTrauma - dt * 1.8);
  state.closeCallPopupTimer = Math.max(0, state.closeCallPopupTimer - dt);
  state.feintBannerTimer = Math.max(0, state.feintBannerTimer - dt);
  state.silentPenTimer = Math.max(0, state.silentPenTimer - dt);
  state.distractBannerTimer = Math.max(0, state.distractBannerTimer - dt);
  state.higherMathSlipBannerTimer = Math.max(
    0,
    state.higherMathSlipBannerTimer - dt
  );

  // Intro Entry Sequence
  if (state.status === 'intro') {
    state.chalkTime += dt;
    state.introTimer = Math.min(state.introDuration, state.introTimer + dt);
    if (state.introTimer >= state.introDuration) {
      const cfg = getPaperStageConfig(state.paperNumber);
      state.status = 'playing';
      state.isHoldingWrite = false;
      state.sirPhase = 'SLEEPING';
      state.sirYaw = 0.14;
      state.sirPhaseTimer = 0;
      state.sirPhaseDuration = cfg.isHigherMath ? 1.5 : 2.1;
      state.sirStartedSleepingWakeup = false;
      events.push({ type: 'intro_complete' });
    }
    return events;
  }

  // Final Higher Math Door-Escape Cutscene
  if (state.status === 'escaping') {
    state.escapeTimer = Math.min(state.escapeDuration, state.escapeTimer + dt);
    // Sir spins around in disbelief too late!
    state.sirYaw = moveAngleToward(state.sirYaw, Math.PI, dt * 8.5);
    if (state.escapeTimer >= state.escapeDuration) {
      state.status = 'won';
      events.push({ type: 'won' });
    }
    return events;
  }

  if (state.status !== 'playing') {
    return events;
  }

  const cfg = getPaperStageConfig(state.paperNumber);
  state.elapsedTime += dt;
  state.totalRunTime += dt;
  state.timeRemaining = Math.max(0, state.timeRemaining - dt);

  // Handle write hold, 0.12s micro-slip pen drop delay, and Noise / Suspicion accumulation
  const wasHolding = state.isHoldingWrite;
  state.isHoldingWrite = holdingWrite;

  if (holdingWrite) {
    state.microSlipTimer = MICRO_SLIP_DURATION;
    state.penLift = Math.min(1, state.penLift + dt * 14);
    state.writeTime += dt;
    state.lastWriteActiveElapsed = state.elapsedTime;
    state.closeCallArmed = true;
    const sleepBoost = state.sirPhase === 'SLEEPING' ? 1.25 : 1.0;
    const comboSpeedBoost = 1 + Math.min(0.18, state.comboCount * 0.06);
    state.progress = Math.min(
      100,
      state.progress + cfg.writeFillRate * sleepBoost * comboSpeedBoost * dt
    );
    const silentMult = state.silentPenTimer > 0 ? 0.5 : 1.0;
    const noiseGainRate =
      (42 +
        Math.max(0, cfg.writeFillRate - 15) * 0.8 +
        (cfg.stageIndex >= 3 ? (cfg.stageIndex - 2) * 3.8 : 0)) *
      silentMult;
    state.noise = Math.min(100, state.noise + noiseGainRate * dt);
    if (state.progress > state.bestProgress) {
      state.bestProgress = Math.floor(state.progress);
    }
  } else {
    if (wasHolding) {
      state.microSlipTimer = MICRO_SLIP_DURATION;
    } else if (state.microSlipTimer > 0) {
      state.microSlipTimer = Math.max(0, state.microSlipTimer - dt);
    }
    state.penLift = Math.max(0, state.penLift - dt / MICRO_SLIP_DURATION);
    state.noise = Math.max(0, state.noise - NOISE_DECAY_RATE * dt);
  }
  state.highNoiseDuration = updateHighNoiseDuration(
    state.highNoiseDuration,
    state.noise,
    dt,
    true
  );

  // Higher Math (Subject 6/6) special 99% -> 82% calculation trap (fires once per attempt)
  if (
    cfg.isHigherMath &&
    !state.higherMathTrapTriggered &&
    state.progress >= HIGHER_MATH_SLIP_TRIGGER
  ) {
    state.higherMathTrapTriggered = true;
    state.progress = HIGHER_MATH_SLIP_TARGET;
    state.higherMathSlipBannerTimer = 2.8;
    state.cameraTrauma = 1.0;
    state.screenFlash = 0.82;
    events.push({ type: 'higher_math_slip' });
  }

  // Higher Math heavier ambient tension shake (>80% progress or while Sir turns)
  if (cfg.isHigherMath) {
    if (state.progress >= 80) {
      state.cameraTrauma = Math.max(state.cameraTrauma, 0.34);
    }
    if (
      state.sirPhase === 'TURNING_TO_CLASS' ||
      state.sirPhase === 'SNAP_BACK' ||
      state.sirPhase === 'FAKEOUT_TURN'
    ) {
      state.cameraTrauma = Math.max(state.cameraTrauma, 0.42);
    }
  }

  state.score =
    Math.floor(state.progress * 10) + state.closeCalls * CLOSE_CALL_SCORE_BONUS;

  // Check win condition first if Sir isn't staring right at us
  if (state.progress >= 100 && !isSirWatching(state)) {
    finalizeSubjectWin(state, events);
    return events;
  }

  // Check time limit failure if level timer expired before reaching 100%
  if (state.timeRemaining <= 0) {
    state.timeRemaining = 0;
    state.status = 'timeout';
    state.fails += 1;
    state.bestProgress = Math.max(state.bestProgress, Math.floor(state.progress));
    state.caughtReason = 'timeout';
    state.caughtMessage = pickCaughtMessage(
      state.progress,
      'timeout',
      rng,
      cfg.stageIndex
    );
    state.screenFlash = 0.85;
    state.cameraTrauma = 0.75;
    state.isHoldingWrite = false;
    events.push({ type: 'timeout' });
    return events;
  }

  // Chemistry introduces a short aisle fake-out; Biology and Higher Math retain the full patrol.
  if (cfg.stageIndex >= 3) {
    const patrolForward =
      state.sirPhase === 'TURNING_TO_CLASS' ||
      state.sirPhase === 'STARING' ||
      state.sirPhase === 'SNAP_BACK';
    const patrolTarget = cfg.stageIndex === 3 ? SIR_CHEMISTRY_PATROL_Z : SIR_PATROL_Z;
    state.sirZ = moveAngleToward(
      state.sirZ,
      patrolForward ? patrolTarget : SIR_BASE_Z,
      dt * (patrolForward ? 1.55 : 2.1)
    );
  } else {
    state.sirZ = SIR_BASE_Z;
  }

  state.sirPhaseTimer += dt;
  const inTrap = isTrapZone(state.progress, cfg.trapThreshold);

  switch (state.sirPhase) {
    case 'SLEEPING': {
      state.sleepTime += dt;
      state.sirYaw = moveAngleToward(state.sirYaw, 0.16, dt * 4.5);

      if (inTrap && state.sirPhaseDuration - state.sirPhaseTimer > 0.95) {
        state.sirPhaseDuration = state.sirPhaseTimer + 0.45 + rng() * 0.4;
      }

      if (state.sirPhaseTimer >= state.sirPhaseDuration) {
        const twitchChance = cfg.isHigherMath ? 0.5 : 0.36;
        if (rng() < twitchChance) {
          state.sirPhase = 'DROWSY_TWITCH';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = cfg.isHigherMath
            ? 0.22 + rng() * 0.1
            : 0.3 + rng() * 0.14;
          events.push({ type: 'drowsy_twitch' });
        } else {
          const next = chooseNextTurnBehavior(state.progress, cfg, rng);
          state.plannedStareType = next.type;
          state.sirTurnSpeed = next.turnSpeed;
          state.stareHasPeeked = false;
          state.sirStartedSleepingWakeup = true;
          state.sirPhase = 'WARNING';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = inTrap
            ? Math.max(0.16, cfg.normalWarning * 0.42 + rng() * 0.12)
            : Math.max(0.24, cfg.normalWarning * 0.72);
          events.push({ type: 'wake_start' });
        }
      }
      break;
    }

    case 'DROWSY_TWITCH': {
      state.sleepTime += dt;
      state.sirYaw = moveAngleToward(state.sirYaw, Math.PI * 0.22, dt * 5.2);
      if (state.sirPhaseTimer >= state.sirPhaseDuration) {
        const doubleFakeChance = cfg.isHigherMath || inTrap ? 0.54 : 0.35;
        if (rng() < doubleFakeChance) {
          // Sudden wake-up snap straight from drowsy twitch!
          const next = chooseNextTurnBehavior(state.progress, cfg, rng);
          state.plannedStareType = 'normal';
          state.sirTurnSpeed = Math.max(next.turnSpeed, cfg.trapTurnSpeed);
          state.stareHasPeeked = false;
          state.sirStartedSleepingWakeup = true;
          state.sirPhase = 'SNAP_BACK';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = 1.0;
          state.lastTurnTriggerElapsed = state.elapsedTime;
          state.turnCloseCallChecked = false;
          events.push({ type: 'wake_start' });
        } else {
          // Slumps right back down asleep (pure bait!)
          state.sirPhase = 'SLEEPING';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = cfg.isHigherMath
            ? 0.85 + rng() * 0.75
            : 1.15 + rng() * 0.9;
          state.feintBannerTimer = 1.1;
          events.push({ type: 'feint_baited' });
        }
      }
      break;
    }

    case 'WRITING': {
      state.chalkTime += dt;
      state.sirYaw = moveAngleToward(state.sirYaw, 0, dt * 8);

      if (inTrap && state.sirPhaseDuration - state.sirPhaseTimer > 0.95) {
        state.sirPhaseDuration = state.sirPhaseTimer + 0.35 + rng() * 0.45;
      }

      if (state.sirPhaseTimer >= state.sirPhaseDuration) {
        const next = chooseNextTurnBehavior(state.progress, cfg, rng);
        state.plannedStareType = next.type;
        state.sirTurnSpeed = next.turnSpeed;
        state.stareHasPeeked = false;
        state.sirStartedSleepingWakeup = false;
        state.sirPhase = 'WARNING';
        state.sirPhaseTimer = 0;
        state.sirPhaseDuration = inTrap
          ? Math.max(0.18, cfg.normalWarning * 0.45 + rng() * 0.16)
          : cfg.normalWarning;
        events.push({ type: 'warning_start' });
      }
      break;
    }

    case 'WARNING': {
      if (state.sirPhaseTimer >= state.sirPhaseDuration) {
        if (
          state.plannedStareType === 'fakeout' ||
          state.plannedStareType === 'feint_return'
        ) {
          state.sirPhase = 'FAKEOUT_TURN';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = cfg.isHigherMath
            ? 0.17
            : state.plannedStareType === 'feint_return'
            ? 0.28
            : 0.24;
          events.push({ type: 'turn_start' });
        } else {
          state.sirPhase = 'TURNING_TO_CLASS';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = 1.0;
          state.lastTurnTriggerElapsed = state.elapsedTime;
          state.turnCloseCallChecked = false;
          events.push({ type: 'turn_start' });
        }
      }
      break;
    }

    case 'FAKEOUT_TURN': {
      const halfAngle =
        state.plannedStareType === 'feint_return'
          ? Math.PI * 0.37
          : Math.PI * 0.31;
      const turnMult = cfg.isHigherMath ? 1.35 : 0.9;
      state.sirYaw = moveAngleToward(
        state.sirYaw,
        halfAngle,
        dt * state.sirTurnSpeed * turnMult
      );
      if (
        Math.abs(state.sirYaw - halfAngle) < 0.02 ||
        state.sirPhaseTimer >= state.sirPhaseDuration
      ) {
        state.sirPhase = 'FAKEOUT_PAUSE';
        state.sirPhaseTimer = 0;
        state.sirPhaseDuration = cfg.isHigherMath
          ? state.plannedStareType === 'feint_return'
            ? 0.18
            : 0.22
          : state.plannedStareType === 'feint_return'
          ? 0.28
          : state.levelIndex >= 3
          ? 0.3
          : 0.4;
      }
      break;
    }

    case 'FAKEOUT_PAUSE': {
      state.sirYaw = moveAngleToward(state.sirYaw, 0, dt * (cfg.isHigherMath ? 22 : 15));
      state.chalkTime += dt;
      if (state.sirPhaseTimer >= state.sirPhaseDuration) {
        if (state.plannedStareType === 'feint_return') {
          state.sirYaw = 0;
          state.sirPhase = 'WRITING';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = 0.5 + rng() * 0.55;
          state.feintBannerTimer = 1.2;
          events.push({ type: 'feint_baited' });
        } else {
          state.sirPhase = 'SNAP_BACK';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = 1.05;
          state.sirTurnSpeed = inTrap ? cfg.trapTurnSpeed + 3 : cfg.trapTurnSpeed;
          state.lastTurnTriggerElapsed = state.elapsedTime;
          state.turnCloseCallChecked = false;
          events.push({ type: 'fakeout_snap_back' });
        }
      }
      break;
    }

    case 'TURNING_TO_CLASS': {
      state.sirYaw = moveAngleToward(state.sirYaw, Math.PI, dt * state.sirTurnSpeed);
      if (Math.abs(state.sirYaw - Math.PI) < 0.01) {
        state.sirYaw = Math.PI;
        state.sirPhase = 'STARING';
        state.sirPhaseTimer = 0;
        state.sirPhaseDuration =
          state.plannedStareType === 'lingering'
            ? 2.0
            : inTrap
            ? 0.85 + rng() * 0.65
            : 1.05 + rng() * 0.75;
        events.push({ type: 'stare_start' });
      }
      break;
    }

    case 'STARING': {
      state.sirYaw = Math.PI;
      if (state.sirPhaseTimer >= state.sirPhaseDuration) {
        if (state.plannedStareType === 'lingering' && !state.stareHasPeeked) {
          state.stareHasPeeked = true;
          state.sirPhase = 'PEEK_RETURN';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = 0.2;
        } else {
          state.sirPhase = 'RETURNING_TO_BOARD';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = 0.6;
          events.push({ type: 'return_to_board' });
        }
      }
      break;
    }

    case 'PEEK_RETURN': {
      state.sirYaw = moveAngleToward(state.sirYaw, Math.PI * 0.18, dt * 15);
      if (state.sirPhaseTimer >= state.sirPhaseDuration) {
        state.sirPhase = 'SNAP_BACK';
        state.sirPhaseTimer = 0;
        state.sirPhaseDuration = 0.95 + rng() * 0.45;
        state.sirTurnSpeed = Math.max(16.5, cfg.trapTurnSpeed);
        state.lastTurnTriggerElapsed = state.elapsedTime;
        state.turnCloseCallChecked = false;
        events.push({ type: 'lingering_snap_back' });
      }
      break;
    }

    case 'SNAP_BACK': {
      state.sirYaw = moveAngleToward(state.sirYaw, Math.PI, dt * state.sirTurnSpeed);
      if (Math.abs(state.sirYaw - Math.PI) < 0.01) {
        state.sirYaw = Math.PI;
        state.sirPhase = 'STARING';
        state.sirPhaseTimer = 0;
        state.sirPhaseDuration = inTrap ? 0.85 + rng() * 0.5 : 0.95 + rng() * 0.5;
      }
      break;
    }

    case 'RETURNING_TO_BOARD': {
      state.sirYaw = moveAngleToward(state.sirYaw, 0, dt * 7.5);
      if (Math.abs(state.sirYaw) < 0.01) {
        state.sirYaw = 0;
        state.sirStartedSleepingWakeup = false;
        const greedySnapRoll = rng();
        if (
          state.progress >= 40 &&
          !state.stareHasPeeked &&
          greedySnapRoll > (inTrap ? 0.62 : 0.78)
        ) {
          // Rage-bait: Sir pretends to return to board, then instantly snaps back around!
          state.stareHasPeeked = true;
          state.plannedStareType = 'lingering';
          state.sirPhase = 'SNAP_BACK';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = 0.85 + rng() * 0.45;
          state.sirTurnSpeed = Math.max(17.5, cfg.trapTurnSpeed);
          state.lastTurnTriggerElapsed = state.elapsedTime;
          state.turnCloseCallChecked = false;
          events.push({ type: 'lingering_snap_back' });
        } else if (greedySnapRoll < 0.72) {
          state.sirPhase = 'SLEEPING';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = cfg.isHigherMath
            ? 1.0 + rng() * 0.7
            : 1.55 + rng() * 1.25;
          events.push({ type: 'sleep_start' });
        } else {
          const next = chooseNextTurnBehavior(state.progress, cfg, rng);
          state.sirPhase = 'WRITING';
          state.sirPhaseTimer = 0;
          state.sirPhaseDuration = next.writeDuration;
        }
      }
      break;
    }
  }

  // Catch check: active movement OR high residual Noise / Suspicion
  if (
    isSirWatching(state) &&
    (isPlayerActivelySuspicious(state) || isNoiseSuspicious(state.noise))
  ) {
    const reason =
      !state.isHoldingWrite && state.microSlipTimer > 0
        ? 'micro_slip'
        : !isPlayerActivelySuspicious(state) && isNoiseSuspicious(state.noise)
        ? 'noise'
        : state.plannedStareType === 'fakeout' && state.sirPhase === 'SNAP_BACK'
        ? 'fakeout'
        : state.stareHasPeeked
        ? 'lingering'
        : 'normal';

    state.turnCloseCallChecked = true;
    state.closeCallArmed = false;
    state.status = 'caught';
    state.fails += 1;
    state.bestProgress = Math.max(state.bestProgress, Math.floor(state.progress));
    state.caughtReason = reason;
    state.caughtMessage = pickCaughtMessage(
      state.progress,
      reason,
      rng,
      cfg.stageIndex
    );
    state.screenFlash = 1.0;
    state.cameraTrauma = 1.0;
    state.isHoldingWrite = false;
    events.push({ type: 'caught' });
    return events;
  }

  // Close Call / Risk Bonus: survived Sir's stare after releasing within ~0.25s right before the turn
  if (isSirWatching(state) && !state.turnCloseCallChecked) {
    state.turnCloseCallChecked = true;
    if (state.closeCallArmed && state.lastWriteActiveElapsed >= 0) {
      const leadBeforeTurn =
        state.lastTurnTriggerElapsed - state.lastWriteActiveElapsed;
      if (leadBeforeTurn <= CLOSE_CALL_WINDOW) {
        state.closeCallArmed = false;
        const prevProg = state.progress;
        const maxBoost =
          cfg.isHigherMath && !state.higherMathTrapTriggered ? 97 : 99;
        const boosted = Math.min(
          maxBoost,
          state.progress + CLOSE_CALL_PROGRESS_BONUS
        );
        const bonusProgress = Math.max(0, Number((boosted - prevProg).toFixed(1)));
        state.progress = boosted;
        state.bestProgress = Math.max(
          state.bestProgress,
          Math.floor(state.progress)
        );
        state.closeCalls += 1;
        state.comboCount += 1;
        state.comboMultiplier = Math.min(2.5, 1 + state.comboCount * 0.5);
        const comboScoreBonus = Math.round(
          CLOSE_CALL_SCORE_BONUS * state.comboMultiplier
        );
        state.score =
          Math.floor(state.progress * 10) +
          state.closeCalls * CLOSE_CALL_SCORE_BONUS +
          (comboScoreBonus - CLOSE_CALL_SCORE_BONUS);
        state.lastBonusProgress = bonusProgress;
        state.lastBonusScore = comboScoreBonus;
        state.closeCallPopupTimer = 1.65;
        events.push({
          type: 'close_call',
          bonusProgress,
          bonusScore: comboScoreBonus,
        });
      }
    }
  }

  if (state.progress >= 100 && !isSirWatching(state)) {
    finalizeSubjectWin(state, events);
  }

  return events;
}
