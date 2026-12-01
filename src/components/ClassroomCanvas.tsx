import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  applyDeskCosmetics,
  buildClassroomScene,
  drawChalkboardSubject,
  drawNotebookProgress,
} from '../game/sceneBuilder';
import { EquippedCosmetics } from '../game/cosmetics';
import {
  computePaperPlanePose,
  DistractionScheduler,
} from '../game/distractions';
import {
  computeEscapeCameraPose,
  computeIntroCameraPose,
  computeIntroClassmatePose,
} from '../game/introAndEscape';
import {
  computeHeartbeatTelemetry,
  GameSimState,
  GameStatus,
  getPaperStageConfig,
  getSirAlertLevel,
  getSirSleepDepth,
  HIGHER_MATH_SLIP_MESSAGE,
  NOISE_DANGER_THRESHOLD,
  SIR_BASE_Z,
  stepGameSim,
  TOTAL_SUBJECTS,
} from '../game/sirAI';
import {
  computeAtmosphereProgress,
  computeAtmosphereRigParams,
  DAY_COLORS,
  LATE_AFTERNOON_COLORS,
} from '../game/atmosphere';
import { ClassroomAudio } from '../game/audio';
import {
  getSweatIntensity,
  renderSweatOverlay,
  SweatDropletSystem,
} from '../game/sweatEffect';
import { computeJubayerWritingPose } from '../game/jubayerPose';
import { JubayerPageFlipController } from '../game/jubayerNotebook';
import type { IntroLanguage } from '../game/introAndEscape';
import {
  GRAPHICS_QUALITY_PROFILES,
  GraphicsQuality,
} from '../game/graphicsQuality';
import { ClassroomTheme } from '../game/appSettings';

const DISTRACTION_COPY_BN: Record<string, string> = {
  'Paper plane incoming! Keep your eyes on the khata!': 'কাগজের প্লেন আসছে! খাতায় মন দাও!',
  'Backbencher threw a note — ignore it and copy!': 'পেছনের বেঞ্চ থেকে চিরকুট! পাত্তা না দিয়ে লেখো!',
  'Flying cheat sheet! Do not panic!': 'উড়ন্ত চিরকুট! ঘাবড়িও না!',
  'Psst! Neighbor says #4 is C — watch Sir!': 'শোনো! পাশের জন বলছে ৪ নম্বর C — স্যারকে দেখো!',
  'Topper just turned the page! Copy fast!': 'মেধাবী খাতা উল্টেছে! দ্রুত লেখো!',
  'Chalk snapped up front — stay sharp!': 'সামনে চক ভেঙেছে—সাবধান!',
  'Sir-er choshma jhikmik kortese — dhora khaba naki?!': 'স্যারের চশমা চকচক করছে—ধরা খাবে নাকি?!',
  'Bell bajbe ekhoni! Hath kape keno bhai?!': 'এখনই ঘণ্টা বাজবে! হাত কাঁপছে কেন?!',
};

export interface HudLiveRefs {
  progressFill: HTMLDivElement | null;
  progressText: HTMLSpanElement | null;
  noiseFill: HTMLDivElement | null;
  noiseText: HTMLSpanElement | null;
  noiseBadge: HTMLDivElement | null;
  scoreText: HTMLSpanElement | null;
  timerText: HTMLSpanElement | null;
  flashOverlay: HTMLDivElement | null;
  sirStatusBadge: HTMLDivElement | null;
  sirStatusLabel: HTMLSpanElement | null;
  heartbeatWrap: HTMLDivElement | null;
  heartbeatCard: HTMLDivElement | null;
  heartbeatBpm: HTMLSpanElement | null;
  closeCallWrap: HTMLDivElement | null;
  closeCallCard: HTMLDivElement | null;
  closeCallDetail: HTMLSpanElement | null;
  higherMathSlipWrap: HTMLDivElement | null;
  higherMathSlipText: HTMLSpanElement | null;
  introTitle: HTMLSpanElement | null;
  introCaption: HTMLSpanElement | null;
  escapeCaption: HTMLSpanElement | null;
  mobileHoldPad: HTMLButtonElement | null;
  distractionWrap: HTMLDivElement | null;
  distractionText: HTMLSpanElement | null;
  feintWrap: HTMLDivElement | null;
  feintText: HTMLSpanElement | null;
  silentBadge: HTMLSpanElement | null;
  distractBanner: HTMLDivElement | null;
  comboBadge: HTMLSpanElement | null;
  sweatCanvas: HTMLCanvasElement | null;
}

export interface SnapshotStats {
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
  progress: number;
  score: number;
  closeCalls: number;
  fails: number;
  bestProgress: number;
  elapsedTime: number;
  timeRemaining: number;
  caughtMessage: string;
  caughtReason: string;
}

interface ClassroomCanvasProps {
  simRef: React.MutableRefObject<GameSimState>;
  holdingWriteRef: React.MutableRefObject<boolean>;
  hudRefs: React.MutableRefObject<HudLiveRefs>;
  audioRef: React.MutableRefObject<ClassroomAudio>;
  equippedCosmetics: EquippedCosmetics;
  playerName: string;
  introLanguage: IntroLanguage;
  isTutorialOpen: boolean;
  onStatusChange: (snapshot: SnapshotStats) => void;
  onStatsTick: (bestProgress: number, fails: number) => void;
  onFirstFrame: () => void;
  resetSignal: number;
  graphicsQuality: GraphicsQuality;
  onAutoDowngrade: () => void;
  theme: ClassroomTheme;
  onHaptic: (pattern: number | number[]) => void;
  reduceMotion: boolean;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0.15, 1.45, -3.5);

const _dayHemiSky = new THREE.Color(DAY_COLORS.hemiSky);
const _aftHemiSky = new THREE.Color(LATE_AFTERNOON_COLORS.hemiSky);
const _dayHemiGnd = new THREE.Color(DAY_COLORS.hemiGround);
const _aftHemiGnd = new THREE.Color(LATE_AFTERNOON_COLORS.hemiGround);
const _dayKey = new THREE.Color(DAY_COLORS.keyLight);
const _aftKey = new THREE.Color(LATE_AFTERNOON_COLORS.keyLight);
const _dayWinCol = new THREE.Color(DAY_COLORS.windowColor);
const _aftWinCol = new THREE.Color(LATE_AFTERNOON_COLORS.windowColor);
const _dayWinEmi = new THREE.Color(DAY_COLORS.windowEmissive);
const _aftWinEmi = new THREE.Color(LATE_AFTERNOON_COLORS.windowEmissive);
const _dayBg = new THREE.Color(DAY_COLORS.bgFog);
const _aftBg = new THREE.Color(LATE_AFTERNOON_COLORS.bgFog);

export function ClassroomCanvas({
  simRef,
  holdingWriteRef,
  hudRefs,
  audioRef,
  equippedCosmetics,
  playerName,
  introLanguage,
  isTutorialOpen,
  onStatusChange,
  onStatsTick,
  onFirstFrame,
  resetSignal,
  graphicsQuality,
  onAutoDowngrade,
  theme,
  onHaptic,
  reduceMotion,
}: ClassroomCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const isSoftwareGlRef = useRef(false);
  const graphicsQualityRef = useRef(graphicsQuality);
  graphicsQualityRef.current = graphicsQuality;
  const onAutoDowngradeRef = useRef(onAutoDowngrade);
  onAutoDowngradeRef.current = onAutoDowngrade;
  const autoDowngradeRequestedRef = useRef(false);
  const adaptiveLowFpsRef = useRef<30 | 60>(60);
  const adaptiveLowPixelRatioRef = useRef(0.65);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const onHapticRef = useRef(onHaptic);
  onHapticRef.current = onHaptic;
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const environmentTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const sceneRefsRef = useRef<ReturnType<typeof buildClassroomScene> | null>(null);
  const sweatSystemRef = useRef(new SweatDropletSystem());
  const distractionSchedulerRef = useRef(new DistractionScheduler());
  const jubayerFlipRef = useRef(new JubayerPageFlipController());
  const equippedCosmeticsRef = useRef(equippedCosmetics);
  equippedCosmeticsRef.current = equippedCosmetics;
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const introLanguageRef = useRef(introLanguage);
  introLanguageRef.current = introLanguage;
  const isTutorialOpenRef = useRef(isTutorialOpen);
  isTutorialOpenRef.current = isTutorialOpen;

  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  const onFirstFrameRef = useRef(onFirstFrame);
  onFirstFrameRef.current = onFirstFrame;
  const hasReportedFirstFrameRef = useRef(false);
  const onStatsTickRef = useRef(onStatsTick);
  onStatsTickRef.current = onStatsTick;

  // Apply 3D desk cosmetics immediately whenever the player equips a new pen, cover, or desk item
  useEffect(() => {
    const sr = sceneRefsRef.current;
    if (sr) {
      applyDeskCosmetics(sr.playerDesk, equippedCosmetics);
    }
  }, [equippedCosmetics]);

  // Update player's 3D desk nameplate live and avoid colliding classmate names
  useEffect(() => {
    const sr = sceneRefsRef.current;
    if (sr) {
      sr.updateStudentNames(playerName, false);
    }
  }, [playerName]);

  // Reset notebook texture & confetti instantaneously when resetSignal increments
  useEffect(() => {
    const sr = sceneRefsRef.current;
    if (!sr) return;
    if (resetSignal > 0 && simRef.current.streak === 0) {
      sr.updateStudentNames(playerNameRef.current, true);
    }
    sr.confetti.reset();
    sr.writingParticles.reset();
    sr.paperPlane.visible = false;
    distractionSchedulerRef.current.reset();
    jubayerFlipRef.current.reset();
    sr.jubayer.flipPagePivot.rotation.z = 0;
    sr.playerDesk.lastDrawnStep = -1;
    const resetCfg = getPaperStageConfig(simRef.current.paperNumber);
    drawNotebookProgress(
      sr.playerDesk.paperCtx,
      sr.playerDesk.paperTexture,
      0,
      `${resetCfg.subjectCode} · ${resetCfg.subjectNumber}/${TOTAL_SUBJECTS}`
    );
    if (hudRefs.current.distractionWrap) {
      hudRefs.current.distractionWrap.style.display = 'none';
      hudRefs.current.distractionWrap.dataset.visible = 'false';
    }
    if (hudRefs.current.feintWrap) {
      hudRefs.current.feintWrap.style.display = 'none';
      hudRefs.current.feintWrap.dataset.visible = 'false';
    }
    if (hudRefs.current.silentBadge) {
      hudRefs.current.silentBadge.style.display = 'none';
    }
    if (hudRefs.current.distractBanner) {
      hudRefs.current.distractBanner.style.display = 'none';
    }
    if (hudRefs.current.feintText) {
      hudRefs.current.feintText.textContent = introLanguageRef.current === 'bn' ? 'স্যারের ফাঁকি! সাবধান!' : 'Sir Fake-Out! Stay Sharp!';
    }
    if (hudRefs.current.higherMathSlipWrap) {
      hudRefs.current.higherMathSlipWrap.style.display = 'none';
      hudRefs.current.higherMathSlipWrap.dataset.visible = 'false';
    }
    if (hudRefs.current.progressFill) {
      hudRefs.current.progressFill.style.transform = 'scaleX(0)';
    }
    if (hudRefs.current.progressText) {
      hudRefs.current.progressText.textContent = '0%';
    }
    if (hudRefs.current.noiseFill) {
      hudRefs.current.noiseFill.style.transform = 'scaleX(0)';
      hudRefs.current.noiseFill.style.backgroundColor = '#38bdf8';
    }
    if (hudRefs.current.noiseText) {
      hudRefs.current.noiseText.textContent = '0%';
    }
    if (hudRefs.current.noiseBadge) {
      hudRefs.current.noiseBadge.dataset.danger = 'false';
    }
    if (hudRefs.current.scoreText) {
      hudRefs.current.scoreText.textContent = `${simRef.current.runScore}`;
    }
    if (hudRefs.current.timerText) {
      hudRefs.current.timerText.textContent = `${simRef.current.timeRemaining.toFixed(1)}s`;
      hudRefs.current.timerText.dataset.urgent = 'false';
    }
    if (hudRefs.current.flashOverlay) {
      hudRefs.current.flashOverlay.style.opacity = '0';
    }
    if (hudRefs.current.heartbeatWrap) {
      hudRefs.current.heartbeatWrap.style.display = 'none';
      hudRefs.current.heartbeatWrap.dataset.visible = 'false';
    }
    if (hudRefs.current.heartbeatCard) {
      hudRefs.current.heartbeatCard.style.transform = 'scale(1)';
    }
    if (hudRefs.current.heartbeatBpm) {
      hudRefs.current.heartbeatBpm.textContent = '83 BPM';
    }
    if (hudRefs.current.closeCallWrap) {
      hudRefs.current.closeCallWrap.style.display = 'none';
      hudRefs.current.closeCallWrap.dataset.visible = 'false';
    }
    sweatSystemRef.current.reset();
    if (hudRefs.current.sweatCanvas) {
      renderSweatOverlay(
        hudRefs.current.sweatCanvas,
        sweatSystemRef.current,
        0
      );
      hudRefs.current.sweatCanvas.dataset.active = 'false';
      hudRefs.current.sweatCanvas.dataset.droplets = '0';
    }
  }, [resetSignal, hudRefs, simRef]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    isSoftwareGlRef.current = isSoftwareGl;
    const initialQuality = isSoftwareGl ? 'low' : graphicsQualityRef.current;
    if (initialQuality !== graphicsQualityRef.current) {
      onAutoDowngradeRef.current();
    }
    const profile = GRAPHICS_QUALITY_PROFILES[initialQuality];
    const maxPixelRatio = Math.min(
      window.devicePixelRatio || 1,
      isSoftwareGl ? Math.min(profile.pixelRatioCap, 0.75) : profile.pixelRatioCap
    );
    adaptiveLowFpsRef.current = 60;
    adaptiveLowPixelRatioRef.current = maxPixelRatio;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && initialQuality !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = initialQuality === 'low'
      ? THREE.NoToneMapping
      : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(maxPixelRatio);
    renderer.shadowMap.enabled = !isSoftwareGl && profile.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = container.getBoundingClientRect();
    const initW = Math.max(1, rect.width || window.innerWidth);
    const initH = Math.max(1, rect.height || window.innerHeight);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'classroom-canvas');
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const camera = new THREE.PerspectiveCamera(64, initW / initH, 0.08, 45);
    camera.position.set(0, 1.44, 2.26);
    _currentLook.set(0.1, 1.06, -3.2);
    camera.lookAt(_currentLook);

    const sceneRefs = buildClassroomScene(renderer, isSoftwareGl, initialQuality, themeRef.current);
    applyDeskCosmetics(sceneRefs.playerDesk, equippedCosmeticsRef.current);
    sceneRefs.updateStudentNames(playerNameRef.current, false);
    sceneRefsRef.current = sceneRefs;

    // The scene starts with its authored lights immediately. Environment
    // baking and explicit shader compilation are deferred until after paint.

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let nextLowFrameAt = 0;
    let lowSlowFrameCount = 0;
    let lowFastFrameCount = 0;
    let lowLastAdjustmentAt = 0;
    let sustainedSlowFrames = 0;
    let prevStatus: GameStatus = simRef.current.status;
    let lastReportedBest = simRef.current.bestProgress;
    let lastReportedFails = simRef.current.fails;
    let atmosphereT = 0;
    let peekBlend = 0;
    let stepAccum = 0;
    let animTime = 0;
    let wasSweatActive = false;
    let lastIntroCaption = '';
    let introDoorCloseCuePlayed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 50);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 50);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      if (!isSoftwareGl && graphicsQualityRef.current === 'low') {
        const targetFrameMs = 1000 / adaptiveLowFpsRef.current;
        if (nextLowFrameAt === 0) nextLowFrameAt = now;
        if (now + 1 < nextLowFrameAt) {
          frameId = requestAnimationFrame(tick);
          return;
        }
        nextLowFrameAt += targetFrameMs;
        if (nextLowFrameAt < now) nextLowFrameAt = now + targetFrameMs;
      } else {
        nextLowFrameAt = 0;
      }

      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      // Start in balanced MED, then automatically switch to the lightweight
      // tier if a phone/GPU stays below roughly 25 FPS for about 1.2 seconds.
      // Never auto-upgrade again; players can still change GFX manually.
      if (!isSoftwareGl && graphicsQualityRef.current !== 'low' && !autoDowngradeRequestedRef.current) {
        sustainedSlowFrames = rawDt > 0.04 ? sustainedSlowFrames + 1 : 0;
        if (sustainedSlowFrames >= 30) {
          sustainedSlowFrames = 0;
          autoDowngradeRequestedRef.current = true;
          onAutoDowngradeRef.current();
        }
      }

      // LOW mode starts at 60 FPS, capped even on 90/120 Hz phones. If the
      // device repeatedly misses frames, lower resolution in small steps; at
      // the minimum scale, settle on a stable 30 FPS instead of fluctuating.
      if (!isSoftwareGl && graphicsQualityRef.current === 'low') {
        if (rawDt > 0.038) {
          lowSlowFrameCount++;
          lowFastFrameCount = 0;
        } else if (rawDt < 0.024) {
          lowFastFrameCount++;
          lowSlowFrameCount = 0;
        } else {
          lowSlowFrameCount = 0;
          lowFastFrameCount = 0;
        }

        if (lowSlowFrameCount >= 6 && now - lowLastAdjustmentAt >= 1200) {
          const currentRatio = adaptiveLowPixelRatioRef.current;
          const nextRatio = Math.max(0.45, currentRatio - 0.05);
          if (nextRatio < currentRatio - 0.001) {
            adaptiveLowPixelRatioRef.current = nextRatio;
            renderer.setPixelRatio(nextRatio);
            renderer.setSize(
              Math.max(1, container.clientWidth || window.innerWidth),
              Math.max(1, container.clientHeight || window.innerHeight)
            );
          } else {
            adaptiveLowFpsRef.current = 30;
          }
          lowSlowFrameCount = 0;
          lowLastAdjustmentAt = now;
        } else if (
          adaptiveLowFpsRef.current === 60 &&
          lowFastFrameCount >= 240 &&
          now - lowLastAdjustmentAt >= 5000
        ) {
          const preferredRatio = Math.min(
            window.devicePixelRatio || 1,
            GRAPHICS_QUALITY_PROFILES.low.pixelRatioCap
          );
          const currentRatio = adaptiveLowPixelRatioRef.current;
          const nextRatio = Math.min(preferredRatio, currentRatio + 0.05);
          if (nextRatio > currentRatio + 0.001) {
            adaptiveLowPixelRatioRef.current = nextRatio;
            renderer.setPixelRatio(nextRatio);
            renderer.setSize(
              Math.max(1, container.clientWidth || window.innerWidth),
              Math.max(1, container.clientHeight || window.innerHeight)
            );
          }
          lowFastFrameCount = 0;
          lowLastAdjustmentAt = now;
        }
      } else {
        lowSlowFrameCount = 0;
        lowFastFrameCount = 0;
      }

      const sim = simRef.current;
      const introIsFrozen = sim.status === 'intro' && isTutorialOpenRef.current;
      const isPaused = sim.status === 'paused' || introIsFrozen;
      const simDt = isPaused ? 0 : dt;
      if (!isPaused) {
        animTime += dt;
      }
      const events = stepGameSim(
        sim,
        simDt,
        holdingWriteRef.current
      );

      // Process discrete events for audio + confetti + React state transition
      for (const ev of events) {
        if (ev.type === 'warning_start') {
          audioRef.current.playWarningTick();
        } else if (ev.type === 'drowsy_twitch') {
          audioRef.current.playDrowsySnort();
        } else if (ev.type === 'wake_start') {
          audioRef.current.playWakeUp();
          onHapticRef.current(24);
        } else if (ev.type === 'turn_start') {
          audioRef.current.playTurnSting(sim.progress >= 75 || sim.isHigherMath);
        } else if (ev.type === 'fakeout_snap_back' || ev.type === 'lingering_snap_back') {
          audioRef.current.playTurnSting(true);
        } else if (ev.type === 'close_call') {
          audioRef.current.playCloseCallBonus();
          onHapticRef.current([18, 28, 18]);
        } else if (ev.type === 'higher_math_slip') {
          audioRef.current.playCalculationSlip();
        } else if (ev.type === 'timeout') {
          audioRef.current.playTimeoutBell();
        } else if (ev.type === 'escape_start') {
          audioRef.current.playDoorOpen();
          sceneRefs.confetti.burst();
        } else if (ev.type === 'won') {
          sceneRefs.confetti.burst();
        }
      }

      // Continuous procedural audio & cutscene footsteps
      const sleepDepth = getSirSleepDepth(
        sim.sirPhase,
        sim.sirPhaseTimer,
        sim.sirPhaseDuration
      );
      const writeIntensity =
        0.78 +
        (sim.noise / 100) * 0.48 +
        (sim.sirPhase === 'SLEEPING' ? 0.14 : 0);
      audioRef.current.updateContinuous(dt, {
        isPlaying: sim.status === 'playing',
        sirWriting:
          sim.status === 'playing' &&
          (sim.sirPhase === 'WRITING' || sim.sirPhase === 'FAKEOUT_PAUSE'),
        sirSleeping: sim.status === 'playing' && sim.sirPhase === 'SLEEPING',
        sleepDepth: sleepDepth === 'drowsy_start' ? 'drowsy_start' : 'deep_sleep',
        playerWriting: sim.status === 'playing' && sim.isHoldingWrite,
        writeIntensity,
        progress: sim.progress,
        isHigherMath: sim.isHigherMath,
      });

      if (
        sim.status === 'intro' &&
        !introIsFrozen &&
        sim.introTimer < sim.introDuration * 0.85
      ) {
        stepAccum += dt;
        if (stepAccum >= 0.44) {
          stepAccum = 0;
          audioRef.current.playFootstep(false);
        }
      } else if (sim.status === 'escaping' && sim.escapeTimer > sim.escapeDuration * 0.16) {
        stepAccum += dt;
        if (stepAccum >= 0.24) {
          stepAccum = 0;
          audioRef.current.playFootstep(true);
        }
      } else {
        stepAccum = 0.25;
      }

      // Notify React when simulation status transitions (intro -> playing, escaping -> won, caught, etc.)
      const justFinishedIntro = prevStatus === 'intro' && sim.status === 'playing';
      if (sim.status !== prevStatus) {
        if (sim.status === 'intro') {
          lastIntroCaption = '';
          introDoorCloseCuePlayed = false;
          const initPose = computeIntroCameraPose(0);
          camera.position.set(initPose.posX, initPose.posY, initPose.posZ);
          _currentLook.set(initPose.lookX, initPose.lookY, initPose.lookZ);
          audioRef.current.playDoorOpen();
        }
        prevStatus = sim.status;
        if (
          sim.status === 'intro' ||
          sim.status === 'playing' ||
          sim.status === 'escaping' ||
          sim.status === 'caught' ||
          sim.status === 'timeout' ||
          sim.status === 'won'
        ) {
          onStatusChangeRef.current({
            status: sim.status,
            levelIndex: sim.levelIndex,
            highestUnlockedLevel: sim.highestUnlockedLevel,
            paperNumber: sim.paperNumber,
            stageIndex: sim.stageIndex,
            stageName: sim.stageName,
            subjectName: sim.subjectName,
            isHigherMath: sim.isHigherMath,
            streak: sim.streak,
            runScore: sim.runScore,
            totalRunTime: sim.totalRunTime,
            progress: sim.progress,
            score: sim.score,
            closeCalls: sim.closeCalls,
            fails: sim.fails,
            bestProgress: sim.bestProgress,
            elapsedTime: sim.elapsedTime,
            timeRemaining: sim.timeRemaining,
            caughtMessage: sim.caughtMessage,
            caughtReason: sim.caughtReason,
          });
        }
      } else if (
        sim.bestProgress !== lastReportedBest ||
        sim.fails !== lastReportedFails
      ) {
        lastReportedBest = sim.bestProgress;
        lastReportedFails = sim.fails;
        onStatsTickRef.current(sim.bestProgress, sim.fails);
      }

      // Update 60Hz HUD DOM refs directly without React re-renders
      const pct = Math.min(100, Math.max(0, sim.progress));
      if (hudRefs.current.progressFill) {
        hudRefs.current.progressFill.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
        if (pct >= 85) {
          hudRefs.current.progressFill.style.backgroundColor = '#ef4444';
        } else if (sim.isHoldingWrite) {
          hudRefs.current.progressFill.style.backgroundColor = '#fbbf24';
        } else {
          hudRefs.current.progressFill.style.backgroundColor = '#f59e0b';
        }
      }
      if (hudRefs.current.progressText) {
        hudRefs.current.progressText.textContent = `${Math.floor(pct)}%`;
      }

      // Update Noise / Suspicion Meter
      const noisePct = Math.min(100, Math.max(0, sim.noise));
      const noiseDanger = noisePct >= NOISE_DANGER_THRESHOLD;
      if (hudRefs.current.noiseFill) {
        hudRefs.current.noiseFill.style.transform = `scaleX(${(noisePct / 100).toFixed(4)})`;
        if (noiseDanger) {
          hudRefs.current.noiseFill.style.backgroundColor = '#ef4444';
        } else if (noisePct >= 45) {
          hudRefs.current.noiseFill.style.backgroundColor = '#f97316';
        } else {
          hudRefs.current.noiseFill.style.backgroundColor = '#38bdf8';
        }
      }
      if (hudRefs.current.noiseText) {
        hudRefs.current.noiseText.textContent = `${Math.floor(noisePct)}%`;
      }
      if (hudRefs.current.noiseBadge) {
        hudRefs.current.noiseBadge.dataset.danger = noiseDanger ? 'true' : 'false';
      }
      if (hudRefs.current.scoreText) {
        hudRefs.current.scoreText.textContent = `${sim.runScore + sim.score}`;
      }

      if (hudRefs.current.timerText) {
        hudRefs.current.timerText.textContent = `${sim.timeRemaining.toFixed(1)}s`;
        hudRefs.current.timerText.dataset.urgent =
          sim.timeRemaining <= 5.0 ? 'true' : 'false';
      }
      if (hudRefs.current.flashOverlay) {
        hudRefs.current.flashOverlay.style.opacity = `${(sim.screenFlash * 0.72).toFixed(3)}`;
      }
      if (hudRefs.current.mobileHoldPad) {
        const isHeld = sim.status === 'playing' && sim.isHoldingWrite;
        const prevHeld = hudRefs.current.mobileHoldPad.dataset.holding === 'true';
        if (isHeld !== prevHeld) {
          hudRefs.current.mobileHoldPad.dataset.holding = isHeld ? 'true' : 'false';
          hudRefs.current.mobileHoldPad.setAttribute(
            'aria-pressed',
            isHeld ? 'true' : 'false'
          );
          hudRefs.current.mobileHoldPad.textContent = introLanguageRef.current === 'bn'
            ? (isHeld ? 'খাতা দেখছি… থামতে ছেড়ে দাও' : 'চেপে ধরে উঁকি দাও · থামতে ছেড়ে দাও')
            : (isHeld ? 'PEEKING + COPYING… RELEASE TO STOP' : 'PRESS & HOLD TO PEEK + COPY · RELEASE TO STOP');
        }
      }

      // Update Close Call Bonus Popup
      const showCloseCall = sim.status === 'playing' && sim.closeCallPopupTimer > 0;
      if (hudRefs.current.closeCallWrap) {
        hudRefs.current.closeCallWrap.style.display = showCloseCall ? 'flex' : 'none';
        hudRefs.current.closeCallWrap.dataset.visible = showCloseCall ? 'true' : 'false';
      }
      if (showCloseCall) {
        if (hudRefs.current.closeCallDetail) {
          const progPart =
            sim.lastBonusProgress > 0 ? `+${Math.round(sim.lastBonusProgress)}% · ` : '';
          hudRefs.current.closeCallDetail.textContent = introLanguageRef.current === 'bn'
            ? `অল্পের জন্য বাঁচা! (${progPart}+${sim.lastBonusScore} পয়েন্ট)`
            : `CLOSE CALL! +Bonus (${progPart}+${sim.lastBonusScore} PTS)`;
        }
        if (hudRefs.current.closeCallCard) {
          const pop = Math.min(1, sim.closeCallPopupTimer * 4);
          const bounce = 1 + Math.sin(pop * Math.PI) * 0.08;
          hudRefs.current.closeCallCard.style.transform = `scale(${bounce.toFixed(3)})`;
          hudRefs.current.closeCallCard.style.opacity = `${Math.min(1, sim.closeCallPopupTimer * 2.2).toFixed(2)}`;
        }
      }

      // Update Heartbeat Monitor UI (only visible when progress > 80% during gameplay)
      const hb = computeHeartbeatTelemetry(sim.progress, sim.elapsedTime, sim.status);
      if (hudRefs.current.heartbeatWrap) {
        hudRefs.current.heartbeatWrap.style.display = hb.visible ? 'flex' : 'none';
        hudRefs.current.heartbeatWrap.dataset.visible = hb.visible ? 'true' : 'false';
      }
      if (hb.visible) {
        if (hudRefs.current.heartbeatCard) {
          hudRefs.current.heartbeatCard.style.transform = `scale(${hb.scale.toFixed(3)})`;
        }
        if (hudRefs.current.heartbeatBpm) {
          hudRefs.current.heartbeatBpm.textContent = `${hb.bpm} BPM`;
        }
      }

      // Update Sweat Border Droplet Overlay (triggers after >3s of high noise)
      if (sim.status !== 'playing' && sim.status !== 'paused') {
        sweatSystemRef.current.reset();
      }
      const sweatCount = sweatSystemRef.current.step(
        dt,
        sim.highNoiseDuration,
        sim.status === 'playing'
      );
      const sweatIntensity =
        sim.status === 'playing' ? getSweatIntensity(sim.highNoiseDuration) : 0;
      const isSweatActive = sweatCount > 0 || sweatIntensity > 0;
      if (hudRefs.current.sweatCanvas && (isSweatActive || wasSweatActive)) {
        renderSweatOverlay(
          hudRefs.current.sweatCanvas,
          sweatSystemRef.current,
          sweatIntensity
        );
        hudRefs.current.sweatCanvas.dataset.active =
          sweatCount > 0 ? 'true' : 'false';
        hudRefs.current.sweatCanvas.dataset.droplets = String(sweatCount);
      }
      wasSweatActive = isSweatActive;

      // Step Classroom Distractions (3D paper airplane + subtle side prompt)
      if (sim.status !== 'playing' && sim.status !== 'paused') {
        distractionSchedulerRef.current.reset();
      }
      const distRes = distractionSchedulerRef.current.step(
        dt,
        sim.status === 'playing',
        sim.progress
      );
      if (distRes.triggered === 'paper_plane') {
        audioRef.current.playPaperWhoosh();
      }
      const distState = distractionSchedulerRef.current.state;
      const planePose = computePaperPlanePose(distState);
      sceneRefs.paperPlane.visible = planePose.visible;
      if (planePose.visible) {
        sceneRefs.paperPlane.position.set(planePose.x, planePose.y, planePose.z);
        sceneRefs.paperPlane.rotation.set(
          planePose.rotX,
          planePose.rotY,
          planePose.rotZ
        );
      }
      const showDistraction = sim.status === 'playing' && distState.active;
      if (hudRefs.current.distractionWrap) {
        hudRefs.current.distractionWrap.style.display = showDistraction
          ? 'flex'
          : 'none';
        hudRefs.current.distractionWrap.dataset.visible = showDistraction
          ? 'true'
          : 'false';
        if (showDistraction) {
          const fade = Math.min(
            1,
            distState.elapsed * 5,
            (distState.duration - distState.elapsed) * 3
          );
          hudRefs.current.distractionWrap.style.opacity = `${Math.max(0, fade).toFixed(2)}`;
        }
      }
      if (showDistraction && hudRefs.current.distractionText) {
        hudRefs.current.distractionText.textContent = introLanguageRef.current === 'bn'
          ? DISTRACTION_COPY_BN[distState.prompt] ?? distState.prompt
          : distState.prompt;
      }

      // Brief Mind-Game Feint Cue when Sir snaps back to board or snorts in sleep
      const showFeint = sim.status === 'playing' && sim.feintBannerTimer > 0;
      if (hudRefs.current.feintWrap) {
        hudRefs.current.feintWrap.style.display = showFeint ? 'flex' : 'none';
        hudRefs.current.feintWrap.dataset.visible = showFeint ? 'true' : 'false';
      }
      if (showFeint && hudRefs.current.feintText) {
        hudRefs.current.feintText.textContent =
          sim.sirPhase === 'SLEEPING' || sim.sirPhase === 'DROWSY_TWITCH'
          ? (introLanguageRef.current === 'bn' ? 'স্যার নড়ার ভান করছে!' : 'Sir is pretending to wake!')
            : (introLanguageRef.current === 'bn' ? 'স্যারের ফাঁকি—এখন হাত ছাড়ো!' : 'Sir’s fake-out—release now!');
      }

      // Higher Math 99% -> 82% Slip Trap Warning Banner
      const showSlip =
        sim.status === 'playing' && sim.higherMathSlipBannerTimer > 0;
      if (hudRefs.current.higherMathSlipWrap) {
        hudRefs.current.higherMathSlipWrap.style.display = showSlip
          ? 'flex'
          : 'none';
        hudRefs.current.higherMathSlipWrap.dataset.visible = showSlip
          ? 'true'
          : 'false';
      }
      if (showSlip && hudRefs.current.higherMathSlipText) {
        hudRefs.current.higherMathSlipText.textContent = introLanguageRef.current === 'bn'
          ? 'Higher Math-এর হিসাব ভুল! ৮২% থেকে আবার শুরু করো!'
          : 'Higher Math formula slipped! Recalculate from 82%!';
      }

      if (hudRefs.current.silentBadge) {
        const showSilent = sim.status === 'playing' && sim.silentPenTimer > 0;
        hudRefs.current.silentBadge.style.display = showSilent ? 'inline-flex' : 'none';
        if (showSilent) {
          hudRefs.current.silentBadge.textContent = introLanguageRef.current === 'bn'
            ? `নীরব জেল ${sim.silentPenTimer.toFixed(1)}s`
            : `SILENT GEL ${sim.silentPenTimer.toFixed(1)}s`;
        }
      }
      if (hudRefs.current.distractBanner) {
        const showDistract = sim.status === 'playing' && sim.distractBannerTimer > 0;
        hudRefs.current.distractBanner.style.display = showDistract ? 'flex' : 'none';
      }
      if (hudRefs.current.comboBadge) {
        const showCombo = sim.status === 'playing' && sim.comboCount >= 1;
        hudRefs.current.comboBadge.style.display = showCombo ? 'inline-flex' : 'none';
        if (showCombo) {
          hudRefs.current.comboBadge.textContent = introLanguageRef.current === 'bn'
            ? `মনোযোগ কম্বো x${sim.comboMultiplier.toFixed(1)}`
            : `FOCUS COMBO x${sim.comboMultiplier.toFixed(1)}`;
        }
      }

      // Update Teacher 3D Rig (including aisle patrol on Biology & Higher Math)
      const { teacher, playerDesk, confetti } = sceneRefs;
      teacher.bodyGroup.rotation.y = sim.sirYaw;
      teacher.root.position.z = sim.sirZ;
      const isPatrolling =
        sim.status === 'playing' &&
        Math.abs(sim.sirZ - SIR_BASE_Z) > 0.05 &&
        sim.sirZ > -4.32 &&
        sim.sirZ < -2.18;
      teacher.root.position.y = isPatrolling
        ? Math.abs(Math.sin(animTime * 11)) * 0.032
        : 0;
      teacher.faceTargetWorld.set(0.35, 1.81, sim.sirZ);

      const t = animTime;
      if (sim.status === 'title') {
        // Gentle writing idle animation on Title screen
        teacher.bodyGroup.rotation.y = 0;
        teacher.bodyGroup.rotation.x = 0;
        teacher.rightArmPivot.rotation.x = -0.35;
        teacher.rightArmPivot.rotation.z = -0.15;
        teacher.headGroup.rotation.x = 0.05;
        teacher.headGroup.rotation.z = 0;
        teacher.leftLid.scale.y = 0.06;
        teacher.rightLid.scale.y = 0.06;
      } else {
        const isSirWriting =
          sim.sirPhase === 'WRITING' || sim.sirPhase === 'FAKEOUT_PAUSE';
        const isSirAsleep = sim.sirPhase === 'SLEEPING';
        const isSirTwitching = sim.sirPhase === 'DROWSY_TWITCH';

        if (isSirAsleep) {
          const isDrowsyStart = sleepDepth === 'drowsy_start';
          teacher.headGroup.position.y = THREE.MathUtils.damp(
            teacher.headGroup.position.y,
            isDrowsyStart ? 1.74 : 1.71,
            8,
            dt
          );
          teacher.bodyGroup.rotation.x = THREE.MathUtils.damp(
            teacher.bodyGroup.rotation.x,
            isDrowsyStart ? 0.06 : 0.15,
            7,
            dt
          );
          teacher.headGroup.rotation.x = THREE.MathUtils.damp(
            teacher.headGroup.rotation.x,
            isDrowsyStart
              ? 0.28
              : 0.56,
            7,
            dt
          );
          teacher.headGroup.rotation.z = THREE.MathUtils.damp(
            teacher.headGroup.rotation.z,
            isDrowsyStart
              ? 0
              : 0.15,
            7,
            dt
          );
          teacher.headGroup.rotation.y = THREE.MathUtils.damp(
            teacher.headGroup.rotation.y,
            0,
            8,
            dt
          );
          teacher.rightArmPivot.rotation.x = THREE.MathUtils.damp(
            teacher.rightArmPivot.rotation.x,
            0.18,
            8,
            dt
          );
          teacher.rightArmPivot.rotation.z = THREE.MathUtils.damp(
            teacher.rightArmPivot.rotation.z,
            -0.08,
            8,
            dt
          );
          teacher.leftLid.scale.y = THREE.MathUtils.damp(
            teacher.leftLid.scale.y,
            isDrowsyStart ? 0.58 : 1.0,
            14,
            dt
          );
          teacher.rightLid.scale.y = THREE.MathUtils.damp(
            teacher.rightLid.scale.y,
            isDrowsyStart ? 0.58 : 1.0,
            14,
            dt
          );
        } else if (isSirTwitching) {
          teacher.bodyGroup.rotation.x = THREE.MathUtils.damp(
            teacher.bodyGroup.rotation.x,
            0.05,
            14,
            dt
          );
          teacher.headGroup.rotation.x = THREE.MathUtils.damp(
            teacher.headGroup.rotation.x,
            0.22,
            16,
            dt
          );
          teacher.headGroup.rotation.z = THREE.MathUtils.damp(
            teacher.headGroup.rotation.z,
            0.08,
            16,
            dt
          );
          teacher.leftLid.scale.y = THREE.MathUtils.damp(
            teacher.leftLid.scale.y,
            0.48,
            16,
            dt
          );
          teacher.rightLid.scale.y = THREE.MathUtils.damp(
            teacher.rightLid.scale.y,
            0.48,
            16,
            dt
          );
        } else if (isSirWriting) {
          teacher.bodyGroup.rotation.x = THREE.MathUtils.damp(
            teacher.bodyGroup.rotation.x,
            0,
            12,
            dt
          );
          teacher.rightArmPivot.rotation.x =
            -0.38 + Math.sin(sim.chalkTime * 11) * 0.24;
          teacher.rightArmPivot.rotation.z =
            -0.15 + Math.cos(sim.chalkTime * 16) * 0.14;
          teacher.headGroup.rotation.x = 0.06 + Math.sin(sim.chalkTime * 5) * 0.04;
          teacher.headGroup.rotation.y = THREE.MathUtils.damp(
            teacher.headGroup.rotation.y,
            0,
            12,
            dt
          );
          teacher.headGroup.rotation.z = THREE.MathUtils.damp(
            teacher.headGroup.rotation.z,
            0,
            12,
            dt
          );
          teacher.leftLid.scale.y = THREE.MathUtils.damp(
            teacher.leftLid.scale.y,
            0.06,
            20,
            dt
          );
          teacher.rightLid.scale.y = THREE.MathUtils.damp(
            teacher.rightLid.scale.y,
            0.06,
            20,
            dt
          );
        } else {
          // Awake & upright with startled jolt when waking up, turning, or staring!
          const wakeJolt =
            sim.sirStartedSleepingWakeup &&
            (sim.sirPhase === 'WARNING' || sim.sirPhase === 'SNAP_BACK')
              ? 0.045
              : 0;
          teacher.headGroup.position.y = THREE.MathUtils.damp(
            teacher.headGroup.position.y,
            1.76 + wakeJolt,
            20,
            dt
          );
          teacher.bodyGroup.rotation.x = THREE.MathUtils.damp(
            teacher.bodyGroup.rotation.x,
            0,
            18,
            dt
          );
          teacher.headGroup.rotation.x = THREE.MathUtils.damp(
            teacher.headGroup.rotation.x,
            0,
            18,
            dt
          );
          teacher.headGroup.rotation.z = THREE.MathUtils.damp(
            teacher.headGroup.rotation.z,
            0,
            18,
            dt
          );
          teacher.leftLid.scale.y = THREE.MathUtils.damp(
            teacher.leftLid.scale.y,
            0.02,
            26,
            dt
          );
          teacher.rightLid.scale.y = THREE.MathUtils.damp(
            teacher.rightLid.scale.y,
            0.02,
            26,
            dt
          );

          teacher.rightArmPivot.rotation.x = THREE.MathUtils.damp(
            teacher.rightArmPivot.rotation.x,
            0.12,
            10,
            dt
          );
          teacher.rightArmPivot.rotation.z = THREE.MathUtils.damp(
            teacher.rightArmPivot.rotation.z,
            -0.06,
            10,
            dt
          );
          const headPeekTarget =
            sim.sirPhase === 'WARNING' || sim.sirPhase === 'FAKEOUT_TURN'
              ? Math.sin(t * 10) * 0.28
              : 0;
          teacher.headGroup.rotation.y = THREE.MathUtils.damp(
            teacher.headGroup.rotation.y,
            headPeekTarget,
            14,
            dt
          );
        }

        // Expressive angry brows & glinting glasses when watching or caught
        const alert = getSirAlertLevel(sim.sirPhase);
        const isAngry = sim.status === 'caught' || alert === 'danger';
        const rulerTargetX = isAngry ? -0.82 : 0.08;
        teacher.leftArmPivot.rotation.x = THREE.MathUtils.damp(
          teacher.leftArmPivot.rotation.x,
          rulerTargetX,
          12,
          dt
        );
        const browTargetTilt = isAngry ? 0.34 : alert === 'warning' ? 0.12 : 0;
        teacher.leftBrow.rotation.z = THREE.MathUtils.damp(
          teacher.leftBrow.rotation.z,
          -browTargetTilt,
          14,
          dt
        );
        teacher.rightBrow.rotation.z = THREE.MathUtils.damp(
          teacher.rightBrow.rotation.z,
          browTargetTilt,
          14,
          dt
        );
        const isPreWakeGlint =
          sim.sirPhase === 'DROWSY_TWITCH' ||
          (sim.sirPhase === 'WARNING' && sim.sirStartedSleepingWakeup);
        teacher.glassesMat.emissiveIntensity = isAngry
          ? 0.95 + Math.sin(t * 18) * 0.25
          : isPreWakeGlint
          ? 0.72 + Math.sin(t * 26) * 0.26
          : isSirAsleep
          ? 0.15
          : 0.35;

      }

      // Update Chalkboard Subject Text + Graphics on subject change
      const activeCfg = getPaperStageConfig(sim.paperNumber);
      if (sceneRefs.lastBoardSubject !== activeCfg.stageIndex) {
        sceneRefs.lastBoardSubject = activeCfg.stageIndex;
        drawChalkboardSubject(
          sceneRefs.boardCtx,
          sceneRefs.boardTexture,
          activeCfg.stageIndex
        );
        drawNotebookProgress(
          sceneRefs.neighborPaperCtx,
          sceneRefs.neighborPaperTexture,
          100,
          `JUBAYER · ${activeCfg.subjectCode} · ${activeCfg.subjectNumber}/${TOTAL_SUBJECTS}`
        );
        playerDesk.lastDrawnStep = -1;
      }

      // Update Player's Hand / Pen + Notebook Ink Texture (smooth 2% steps + page flip at 50%)
      const stepBucket = Math.floor(sim.progress / 2);
      if (stepBucket !== playerDesk.lastDrawnStep) {
        const prevStep = playerDesk.lastDrawnStep;
        playerDesk.lastDrawnStep = stepBucket;
        if (prevStep >= 0 && prevStep < 25 && stepBucket >= 25 && sim.status === 'playing') {
          audioRef.current.playPageFlip();
        }
        drawNotebookProgress(
          playerDesk.paperCtx,
          playerDesk.paperTexture,
          sim.progress,
          `${activeCfg.subjectCode} · ${activeCfg.subjectNumber}/${TOTAL_SUBJECTS}`
        );
      }

      if (sim.status === 'playing' && sim.isHoldingWrite) {
        // Rapid writing scribble motion scaled to write intensity / noise
        const wt = sim.writeTime * (22 + writeIntensity * 8);
        const amp = 0.08 + writeIntensity * 0.022;
        playerDesk.handPenGroup.position.set(
          0.08 + Math.sin(wt * 0.9) * amp,
          0.895 + Math.abs(Math.cos(wt * 1.4)) * (0.016 + writeIntensity * 0.008),
          0.05 + Math.sin(wt * 0.45) * 0.045
        );
        playerDesk.handPenGroup.rotation.set(
          -0.08 + Math.sin(wt * 1.3) * 0.08,
          0.12 + Math.cos(wt) * 0.07,
          0.06
        );
      } else {
        // Micro-slip drop back onto innocent resting position on the desk
        const slipSpeed = sim.microSlipTimer > 0 ? 18 : 14;
        playerDesk.handPenGroup.position.x = THREE.MathUtils.damp(
          playerDesk.handPenGroup.position.x,
          0.22,
          slipSpeed,
          dt
        );
        playerDesk.handPenGroup.position.y = THREE.MathUtils.damp(
          playerDesk.handPenGroup.position.y,
          0.865,
          slipSpeed,
          dt
        );
        playerDesk.handPenGroup.position.z = THREE.MathUtils.damp(
          playerDesk.handPenGroup.position.z,
          0.16,
          slipSpeed,
          dt
        );
        playerDesk.handPenGroup.rotation.x = THREE.MathUtils.damp(
          playerDesk.handPenGroup.rotation.x,
          0,
          slipSpeed,
          dt
        );
        playerDesk.handPenGroup.rotation.y = THREE.MathUtils.damp(
          playerDesk.handPenGroup.rotation.y,
          0,
          slipSpeed,
          dt
        );
        playerDesk.handPenGroup.rotation.z = THREE.MathUtils.damp(
          playerDesk.handPenGroup.rotation.z,
          0,
          slipSpeed,
          dt
        );
      }

      // Subtle phone cheat glow when writing
      const isActivelyWriting = sim.status === 'playing' && sim.isHoldingWrite;
      playerDesk.phoneScreenMat.emissiveIntensity = isActivelyWriting ? 0.55 : 0.14;

      // Subtle tactile ink/spark particles around player's khata when writing
      sceneRefs.writingParticles.update(
        simDt,
        isActivelyWriting,
        playerDesk.handPenGroup.position.x - 0.095,
        0.858,
        playerDesk.handPenGroup.position.z - 0.125
      );

      // Animate surrounding classmates (walking into seats during intro, scribbling during class)
      const introProgress01 =
        sim.status === 'intro'
          ? Math.min(1, sim.introTimer / Math.max(0.01, sim.introDuration))
          : 1;
      const classmatesWriting =
        sim.status === 'title' ||
        sim.status === 'intro' ||
        getSirAlertLevel(sim.sirPhase) !== 'danger';
      for (let i = 0; i < sceneRefs.classmates.length; i++) {
        const cm = sceneRefs.classmates[i];
        if (sim.status === 'intro' && cm.walkerIndex >= 0) {
          const pose = computeIntroClassmatePose(cm.walkerIndex, introProgress01);
          cm.root.position.set(pose.x, pose.y, pose.z);
          cm.root.rotation.y = pose.rotY;
          sceneRefs.updateClassmateInstances(
            cm.instanceIndex,
            pose.x,
            pose.y,
            pose.z,
            pose.rotY,
            pose.walkPhase,
            pose.isWalking
          );
          if (pose.isWalking) {
            cm.rightArmPivot.rotation.x = Math.sin(pose.walkPhase) * 0.45;
            cm.rightArmPivot.rotation.z = 0;
            cm.headGroup.rotation.x = 0.08;
            continue;
          }
        } else {
          cm.root.position.set(cm.seatX, 0, cm.seatZ);
          cm.root.rotation.y = 0;
        }

        if (graphicsQualityRef.current === 'low' || isSoftwareGl) {
          // Preserve the intro's walking students, but skip idle scribble motion.
          cm.torso.scale.y = 1;
          cm.root.rotation.z = 0;
          continue;
        }

        if (classmatesWriting) {
          cm.rightArmPivot.rotation.x = Math.sin(t * 9.5 + cm.phaseOffset) * 0.14;
          cm.rightArmPivot.rotation.z = Math.cos(t * 7.2 + cm.phaseOffset) * 0.08;
          cm.headGroup.rotation.x = 0.28 + Math.sin(t * 2.4 + cm.phaseOffset) * 0.035;
        } else {
          cm.rightArmPivot.rotation.x = THREE.MathUtils.damp(cm.rightArmPivot.rotation.x, 0.04, 10, dt);
          cm.rightArmPivot.rotation.z = THREE.MathUtils.damp(cm.rightArmPivot.rotation.z, 0, 10, dt);
          cm.headGroup.rotation.x = THREE.MathUtils.damp(cm.headGroup.rotation.x, 0.12, 8, dt);
        }
        cm.torso.scale.y = 1 + Math.sin(t * 2 + cm.phaseOffset) * 0.006;
        cm.root.rotation.z = sim.status === 'intro'
          ? 0
          : Math.sin(t * 1.35 + cm.phaseOffset) * 0.005;
      }

      // Keep Jubayer writing continuously in his notebook across the exam
      const jPose = computeJubayerWritingPose(t);
      sceneRefs.jubayer.rightArmPivot.rotation.set(
        jPose.armRotX,
        jPose.armRotY,
        jPose.armRotZ
      );
      sceneRefs.jubayer.penMesh.rotation.z = jPose.penRoll;
      sceneRefs.jubayer.headGroup.rotation.x = jPose.headRotX;
      sceneRefs.jubayer.headGroup.rotation.y = jPose.headRotY;
      sceneRefs.jubayer.torso.rotation.x = jPose.torsoRotX;

      // Occasional Jubayer notebook page-flip + subtle peek tilt
      const canJubayerFlip = sim.status === 'playing' || sim.status === 'title';
      const jFlipRes = jubayerFlipRef.current.step(simDt, canJubayerFlip, peekBlend);
      if (jFlipRes.justStartedFlip && sim.status === 'playing') {
        audioRef.current.playPageFlip();
      }
      const { notebookGroup, notebookBasePos, notebookBaseRotY, flipPagePivot } =
        sceneRefs.jubayer;
      notebookGroup.position.set(
        notebookBasePos.x,
        notebookBasePos.y + jFlipRes.pose.liftY,
        notebookBasePos.z
      );
      notebookGroup.rotation.set(
        jFlipRes.pose.tiltX,
        notebookBaseRotY + jFlipRes.pose.tiltY,
        jFlipRes.pose.tiltZ
      );
      flipPagePivot.rotation.z = jFlipRes.pose.flipAngle;

      // Slowly spin classroom ceiling fan, tick wall clock & update 3D Confetti
      if (graphicsQualityRef.current !== 'low' && !isSoftwareGl) {
        sceneRefs.ceilingFanPivot.rotation.y += simDt * 1.85;
        sceneRefs.clockSecondHandPivot.rotation.z = -(sim.elapsedTime / 60) * Math.PI * 2;
      }
      confetti.update(simDt);
      sceneRefs.atmosphereDust.update(simDt, graphicsQualityRef.current);

      // Keep Low mode's lighting static to reduce per-frame CPU/GPU work on phones.
      const isEscaping = sim.status === 'escaping';
      if (graphicsQualityRef.current !== 'low') {
        // Update Dynamic Day -> Late Afternoon Color Temperature.
        const scaledElapsed = (sim.elapsedTime / Math.max(1, sim.timeLimit)) * 32;
        const targetAtmoT = computeAtmosphereProgress(sim.progress, scaledElapsed, sim.status);
        atmosphereT = THREE.MathUtils.damp(atmosphereT, targetAtmoT, 3.2, dt);
        const rigParams = computeAtmosphereRigParams(atmosphereT);
        sceneRefs.hemi.color.copy(_dayHemiSky).lerp(_aftHemiSky, atmosphereT);
        sceneRefs.hemi.groundColor.copy(_dayHemiGnd).lerp(_aftHemiGnd, atmosphereT);
        sceneRefs.hemi.intensity = rigParams.hemiIntensity;
        sceneRefs.keyLight.color.copy(_dayKey).lerp(_aftKey, atmosphereT);
        sceneRefs.keyLight.intensity = rigParams.keyIntensity;
        const lightScale = graphicsQualityRef.current === 'high' ? 1 : 0.68;
        sceneRefs.podiumLampLight.intensity = rigParams.podiumLampIntensity * lightScale;
        sceneRefs.deskAccentLight.intensity = rigParams.deskAccentIntensity * lightScale;
        sceneRefs.windowGlowMat.color.copy(_dayWinCol).lerp(_aftWinCol, atmosphereT);
        sceneRefs.windowGlowMat.emissive.copy(_dayWinEmi).lerp(_aftWinEmi, atmosphereT);
        sceneRefs.windowGlowMat.emissiveIntensity = rigParams.windowEmissiveIntensity;
        sceneRefs.windowPoolMat.color.copy(_dayWinCol).lerp(_aftWinCol, atmosphereT);
        sceneRefs.windowPoolMat.opacity = 0.045 + atmosphereT * 0.045;
        const escapeLightScale = graphicsQualityRef.current === 'high' ? 1 : 0.68;
        sceneRefs.doorEscapeLight.intensity = THREE.MathUtils.damp(
          sceneRefs.doorEscapeLight.intensity,
          (isEscaping ? 4.2 : 0.9) * escapeLightScale,
          6,
          dt
        );
        if (sceneRefs.scene.background instanceof THREE.Color) {
          sceneRefs.scene.background.copy(_dayBg).lerp(_aftBg, atmosphereT);
        }
        sceneRefs.fog.color.copy(_dayBg).lerp(_aftBg, atmosphereT);
      }
      sceneRefs.corridorGlowMat.emissiveIntensity = THREE.MathUtils.damp(
        sceneRefs.corridorGlowMat.emissiveIntensity,
        isEscaping ? 3.2 : 1.8,
        6,
        dt
      );

      // Camera Choreography (Intro Walk-In, Title Pan, Escape Sprint, Caught Zoom, Gameplay Desk)
      let extraRoll = 0;
      const isPortraitView = camera.aspect < 0.85;
      const baseFov = isPortraitView ? 78 : 64;
      let targetFov = baseFov;

      if (sim.status === 'intro') {
        const introT01 = sim.introTimer / Math.max(0.01, sim.introDuration);
        const introPose = computeIntroCameraPose(
          introT01,
          introLanguageRef.current
        );
        sceneRefs.doorPivot.rotation.y = introPose.doorAngle;
        _camTargetPos.set(introPose.posX, introPose.posY, introPose.posZ);
        _camTargetLook.set(introPose.lookX, introPose.lookY, introPose.lookZ);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 10, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 10, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 10, dt);
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camTargetLook.x, 10, dt);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camTargetLook.y, 10, dt);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camTargetLook.z, 10, dt);
        extraRoll = introPose.roll;
        if (introT01 >= 0.92 && !introDoorCloseCuePlayed) {
          introDoorCloseCuePlayed = true;
          audioRef.current.playDoorClose();
        }
        if (introPose.captionText !== lastIntroCaption) {
          lastIntroCaption = introPose.captionText;
          audioRef.current.playStoryBeatCue(introT01 >= 0.17 && introT01 <= 0.52);
        }
        if (hudRefs.current.introTitle) {
          hudRefs.current.introTitle.textContent = introPose.captionTitle;
        }
        if (hudRefs.current.introCaption) {
          hudRefs.current.introCaption.textContent = introPose.captionText;
        }
      } else if (sim.status === 'escaping') {
        const escPose = computeEscapeCameraPose(
          sim.escapeTimer / Math.max(0.01, sim.escapeDuration),
          introLanguageRef.current
        );
        sceneRefs.doorPivot.rotation.y = escPose.doorAngle;
        _camTargetPos.set(escPose.posX, escPose.posY, escPose.posZ);
        _camTargetLook.set(escPose.lookX, escPose.lookY, escPose.lookZ);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 12, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 12, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 12, dt);
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camTargetLook.x, 12, dt);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camTargetLook.y, 12, dt);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camTargetLook.z, 12, dt);
        extraRoll = escPose.roll;
        targetFov = escPose.fov;
        if (hudRefs.current.escapeCaption) {
          hudRefs.current.escapeCaption.textContent = escPose.captionText;
        }
      } else if (sim.status === 'title') {
        sceneRefs.doorPivot.rotation.y = THREE.MathUtils.damp(
          sceneRefs.doorPivot.rotation.y,
          0,
          8,
          dt
        );
        _camTargetPos.set(
          Math.sin(t * 0.35) * 0.16,
          1.45 + Math.sin(t * 0.55) * 0.025,
          2.28
        );
        _camTargetLook.set(0.16 + Math.cos(t * 0.3) * 0.08, 1.16, -3.5);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 4, dt);
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camTargetLook.x, 4, dt);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camTargetLook.y, 4, dt);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camTargetLook.z, 4, dt);
      } else if (sim.status === 'caught') {
        sceneRefs.doorPivot.rotation.y = THREE.MathUtils.damp(
          sceneRefs.doorPivot.rotation.y,
          0,
          10,
          dt
        );
        // Rapid zoom straight into Sir's angry glasses/face!
        _camTargetPos.set(0.35, 1.82, sim.sirZ + 0.8);
        _camTargetLook.copy(teacher.faceTargetWorld);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 12, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 12, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 12, dt);
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camTargetLook.x, 16, dt);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camTargetLook.y, 16, dt);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camTargetLook.z, 16, dt);
      } else {
        if (justFinishedIntro) {
          const dx = camera.position.x;
          const dz = camera.position.z - 2.24;
          if (dx * dx + dz * dz > 0.12) {
            camera.position.set(0, 1.44, 2.24);
            _currentLook.set(0.12, 1.05, -3.1);
            sceneRefs.doorPivot.rotation.y = 0;
          }
        }
        sceneRefs.doorPivot.rotation.y = THREE.MathUtils.damp(
          sceneRefs.doorPivot.rotation.y,
          0,
          10,
          dt
        );
        // Seated desk perspective: direct player gaze cleanly toward Jubayer's open notebook while writing is held
        const targetPeek = sim.status === 'playing' && sim.isHoldingWrite ? 1 : 0;
        peekBlend = THREE.MathUtils.damp(peekBlend, targetPeek, 12, dt);
        // On portrait screens, keep the teacher in frame while still bringing the notebook into view.
        const cameraPeekBlend = peekBlend * (isPortraitView ? 0.34 : 1);

        const writeDip = cameraPeekBlend * 0.06;
        const writeShakeX = sim.isHoldingWrite
          ? Math.sin(t * 38) * 0.005
          : Math.sin(t * 1.1) * 0.004;
        const writeShakeY = sim.isHoldingWrite
          ? Math.cos(t * 44) * 0.004
          : Math.cos(t * 0.9) * 0.004;

        _camTargetPos.set(
          -0.24 * cameraPeekBlend + writeShakeX,
          1.44 - writeDip + writeShakeY,
          2.24 - 0.14 * cameraPeekBlend
        );
        _camTargetLook.set(0.12 + writeShakeX * 0.4, 1.05, -3.1);
        _camTargetLook.lerp(sceneRefs.jubayerNotebookTarget, cameraPeekBlend);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 14, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 14, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 14, dt);
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camTargetLook.x, 14, dt);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camTargetLook.y, 14, dt);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camTargetLook.z, 14, dt);
      }

      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 8, dt);
        camera.updateProjectionMatrix();
      }

      camera.lookAt(_currentLook);
      const cameraPeekBlend = peekBlend * (camera.aspect < 0.85 ? 0.34 : 1);
      if (sim.status === 'playing' && cameraPeekBlend > 0.005) {
        camera.rotation.z += cameraPeekBlend * 0.042;
      }
      if (extraRoll !== 0) {
        camera.rotation.z += extraRoll;
      }

      // Apply trauma camera shake (heavier shake amplitude during Higher Math!)
      if (!reduceMotionRef.current && sim.cameraTrauma > 0) {
        const mult = sim.isHigherMath ? 0.085 : 0.06;
        const shake = sim.cameraTrauma * sim.cameraTrauma * mult;
        camera.rotation.z += (Math.random() - 0.5) * shake;
        camera.rotation.x += (Math.random() - 0.5) * shake;
      }

      renderer.render(sceneRefs.scene, camera);
      if (!hasReportedFirstFrameRef.current) {
        hasReportedFirstFrameRef.current = true;
        onFirstFrameRef.current();
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(sceneRefs.scene, camera);
      if (!hasReportedFirstFrameRef.current) {
        hasReportedFirstFrameRef.current = true;
        onFirstFrameRef.current();
      }
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      sceneRefs.dispose();
      environmentTargetRef.current?.dispose();
      environmentTargetRef.current = null;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefsRef.current = null;
      rendererRef.current = null;
      isSoftwareGlRef.current = false;
    };
  }, [simRef, holdingWriteRef, hudRefs, audioRef]);

  useEffect(() => {
    sceneRefsRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (graphicsQuality !== 'low') autoDowngradeRequestedRef.current = false;
    const renderer = rendererRef.current;
    const sceneRefs = sceneRefsRef.current;
    const container = mountRef.current;
    if (!renderer || !sceneRefs || !container) return;

    const profile = GRAPHICS_QUALITY_PROFILES[graphicsQuality];
    const pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      isSoftwareGlRef.current
        ? Math.min(profile.pixelRatioCap, 0.75)
        : profile.pixelRatioCap
    );
    if (graphicsQuality === 'low') {
      adaptiveLowFpsRef.current = 60;
      adaptiveLowPixelRatioRef.current = pixelRatio;
    }
    renderer.setPixelRatio(pixelRatio);
    const rect = container.getBoundingClientRect();
    renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height));
    renderer.shadowMap.enabled = !isSoftwareGlRef.current && profile.shadows;
    renderer.toneMapping = graphicsQuality === 'low'
      ? THREE.NoToneMapping
      : THREE.ACESFilmicToneMapping;
    sceneRefs.setGraphicsQuality(graphicsQuality);

    if (graphicsQuality === 'low' && environmentTargetRef.current) {
      sceneRefs.scene.environment = null;
      environmentTargetRef.current.dispose();
      environmentTargetRef.current = null;
    } else if (graphicsQuality !== 'low' && !environmentTargetRef.current) {
      const warmupTimer = window.setTimeout(() => {
        const currentRenderer = rendererRef.current;
        const currentScene = sceneRefsRef.current;
        if (!currentRenderer || !currentScene || graphicsQualityRef.current === 'low') return;
        const pmremGenerator = new THREE.PMREMGenerator(currentRenderer);
        const roomEnv = new RoomEnvironment();
        environmentTargetRef.current = pmremGenerator.fromScene(roomEnv, 0.04);
        currentScene.scene.environment = environmentTargetRef.current.texture;
        roomEnv.dispose();
        pmremGenerator.dispose();
      }, 900);
      return () => window.clearTimeout(warmupTimer);
    }
  }, [graphicsQuality]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 h-full w-full overflow-hidden bg-[#0b0d12]"
    />
  );
}
