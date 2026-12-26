import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Play,
  RotateCcw,
  LogOut,
  Lock,
  Clock,
  SlidersHorizontal,
  X,
  Check,
  HelpCircle,
  Copy,
  Sparkles,
  VolumeOff,
  Trophy,
  Award,
  Settings2,
  MessageSquareText,
  Share2,
  MoreHorizontal,
  Bell,
} from 'lucide-react';
import {
  ClassroomCanvas,
  HudLiveRefs,
  SnapshotStats,
} from './components/ClassroomCanvas';
import {
  ClassroomAudio,
  getSoundEffectForStatusTransition,
} from './game/audio';
import {
  canAffordCosmetic,
  CosmeticItem,
  COVER_STYLES,
  DESK_ITEMS,
  EquippedCosmetics,
  isCosmeticOwned,
  PEN_STYLES,
  POWER_UP_ITEMS,
  PowerUpId,
} from './game/cosmetics';
import {
  applyCompletedPaperStats,
  applyFailedRunStats,
  consumePowerUpInStats,
  getAvailablePoints,
  loadPersistentStats,
  PersistentStats,
  purchaseCosmeticInStats,
  purchasePowerUpInStats,
  resetPersistentStats,
  savePersistentStats,
} from './game/persistence';
import {
  activateChalkTossInSim,
  activateSilentGelInSim,
  computeSubjectStars,
  createInitialSimState,
  createNextPaperSimState,
  formatMarksheetText,
  GameSimState,
  GameStatus,
  getPaperStageConfig,
  NOISE_DANGER_THRESHOLD,
  returnToTitleFromSim,
  skipIntroInSim,
  SubjectMarksheetEntry,
  TOTAL_SUBJECTS,
} from './game/sirAI';
import {
  isValidPlayerName,
  MAX_STUDENT_NAME_LENGTH,
  sanitizeStudentName,
} from './game/studentNames';
import type { IntroLanguage } from './game/introAndEscape';
import { NewYearBanner, NewYearVictory, NewYearWelcome } from './components/NewYearEvent';
import { UpdateGameButton } from './components/UpdateGameButton';
import { fetchGameApi, readGameApiJson } from './game/apiRequest';
import {
  GRAPHICS_QUALITY_STORAGE_KEY,
  GraphicsQuality,
  isGraphicsQuality,
  nextGraphicsQuality,
} from './game/graphicsQuality';
import { AppSettings, ClassroomTheme, loadAppSettings, saveAppSettings } from './game/appSettings';
import {
  ACHIEVEMENTS,
  AchievementId,
  AchievementProgress,
  loadAchievementProgress,
  unlockAchievements,
} from './game/achievements';
import { uiText, UiTextKey } from './game/uiTranslations';
import { loadLocalCareerStats, LocalCareerStats, recordLocalEscape, recordLocalRun, resetLocalCareerStats, saveLocalCareerStats } from './game/localCareerStats';
import {
  getStoreMissionProgress,
  loadStoreMissionClaims,
  resetStoreMissionClaims,
  saveStoreMissionClaims,
  STORE_MISSIONS,
  StoreMission,
  StoreMissionId,
} from './game/storeMissions';

const FIRST_RUN_TUTORIAL_KEY = 'sirghurleishesh.first-run-tutorial.v1';
const AUTO_LEADERBOARD_QUEUE_KEY = 'sirghurleishesh.auto-leaderboard-queue.v2';

interface PendingLeaderboardRun {
  key: string;
  displayName: string;
  score: number;
  subjects: number;
}

function readPendingLeaderboardRuns(): PendingLeaderboardRun[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(AUTO_LEADERBOARD_QUEUE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is PendingLeaderboardRun =>
      !!entry && typeof entry === 'object' &&
      typeof entry.key === 'string' &&
      typeof entry.displayName === 'string' && isValidPlayerName(entry.displayName) &&
      Number.isInteger(entry.score) && entry.score >= 0 && entry.score <= 200_000 &&
      Number.isInteger(entry.subjects) && entry.subjects >= 1 && entry.subjects <= TOTAL_SUBJECTS
    );
  } catch {
    return [];
  }
}

function writePendingLeaderboardRuns(entries: PendingLeaderboardRun[]): void {
  try {
    localStorage.setItem(AUTO_LEADERBOARD_QUEUE_KEY, JSON.stringify(entries));
  } catch {
    // A run can still be played if browser storage is full or unavailable.
  }
}

function hasSeenFirstRunTutorial(): boolean {
  try {
    return localStorage.getItem(FIRST_RUN_TUTORIAL_KEY) === 'done';
  } catch {
    return false;
  }
}

interface LeaderboardEntry {
  id: string;
  display_name: string;
  score: number;
  subjects: number;
  created_at: string;
}

interface LeaderboardResponse {
  entries?: LeaderboardEntry[];
  entry?: LeaderboardEntry;
  error?: string;
}

interface PublicGameNotice {
  title: string;
  message: string;
  active: boolean;
  updated_at?: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const hasAutostartParam = () => {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
};

const getAutostartNameParam = () => {
  if (typeof window === 'undefined') return '';
  return sanitizeStudentName(
    new URLSearchParams(window.location.search).get('name') ?? ''
  );
};

const getInitialGraphicsQuality = (): GraphicsQuality => {
  try {
    const savedQuality = localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
    if (isGraphicsQuality(savedQuality)) return savedQuality;
    // Start everyone in balanced MED. Slow devices are monitored at runtime
    // and can be moved to LOW automatically if frame rate remains poor.
    return 'medium';
  } catch {
    return 'medium';
  }
};

export default function App() {
  const initialStatus: GameStatus = hasAutostartParam() ? 'playing' : 'title';
  const [loadingVisible, setLoadingVisible] = useState(true);
  const [loadingExiting, setLoadingExiting] = useState(false);
  const loadingStartedAtRef = useRef(Date.now());
  const loadingDismissedRef = useRef(false);
  const [savedStats, setSavedStats] = useState<PersistentStats>(() =>
    loadPersistentStats()
  );
  const [localCareerStats, setLocalCareerStats] = useState<LocalCareerStats>(loadLocalCareerStats);
  const [storeMissionClaims, setStoreMissionClaims] = useState<StoreMissionId[]>(loadStoreMissionClaims);
  const storeMissionClaimsRef = useRef(storeMissionClaims);
  storeMissionClaimsRef.current = storeMissionClaims;
  const [appSettings, setAppSettings] = useState<AppSettings>(loadAppSettings);
  const isMuted = appSettings.muted;
  const introLanguage = appSettings.language;

  const simRef = useRef<GameSimState>(
    createInitialSimState(
      savedStats.totalCaught,
      savedStats.highestFailedProgress,
      initialStatus,
      Math.random,
      savedStats.rageQuits,
      0,
      savedStats.highestStageUnlocked,
      0,
      1,
      0
    )
  );
  const holdingWriteRef = useRef(false);
  const pendingStartStageRef = useRef(0);
  const pendingStartNewRunRef = useRef(true);
  const audioRef = useRef(new ClassroomAudio());
  const hudRefs = useRef<HudLiveRefs>({
    progressFill: null,
    progressText: null,
    noiseFill: null,
    noiseText: null,
    noiseBadge: null,
    scoreText: null,
    timerText: null,
    flashOverlay: null,
    sirStatusBadge: null,
    sirStatusLabel: null,
    heartbeatWrap: null,
    heartbeatCard: null,
    heartbeatBpm: null,
    closeCallWrap: null,
    closeCallCard: null,
    closeCallDetail: null,
    higherMathSlipWrap: null,
    higherMathSlipText: null,
    introTitle: null,
    introCaption: null,
    escapeCaption: null,
    mobileHoldPad: null,
    distractionWrap: null,
    distractionText: null,
    feintWrap: null,
    feintText: null,
    silentBadge: null,
    distractBanner: null,
    comboBadge: null,
    sweatCanvas: null,
  });

  const [uiStatus, setUiStatus] = useState<GameStatus>(initialStatus);
  const [playerName, setPlayerName] = useState<string>(() => {
    const autostartName = getAutostartNameParam();
    if (autostartName) return autostartName;
    const savedName = sanitizeStudentName(savedStats.playerName ?? '');
    return isValidPlayerName(savedName) ? savedName : '';
  });
  const [nameError, setNameError] = useState<string | null>(null);
  const playerNameInputRef = useRef<HTMLInputElement | null>(null);
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;

  const [selectedStageIndex, setSelectedStageIndex] = useState(0);
  const [activePaperNumber, setActivePaperNumber] = useState(1);
  const [activeStreak, setActiveStreak] = useState(0);
  const [fails, setFails] = useState(savedStats.totalCaught);
  const [bestProgress, setBestProgress] = useState(
    savedStats.highestFailedProgress
  );
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(
    getInitialGraphicsQuality
  );
  const [installPromptOpen, setInstallPromptOpen] = useState(false);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [showLoadout, setShowLoadout] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [isFirstRunTutorial, setIsFirstRunTutorial] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [titleMoreOpen, setTitleMoreOpen] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [achievementProgress, setAchievementProgress] = useState<AchievementProgress>(loadAchievementProgress);
  const [newlyUnlockedAchievements, setNewlyUnlockedAchievements] = useState<AchievementId[]>([]);
  const [achievementToast, setAchievementToast] = useState<AchievementId[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'bug' | 'idea' | 'other'>('idea');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [gameNotice, setGameNotice] = useState<PublicGameNotice | null>(null);
  const [showBrainWarning, setShowBrainWarning] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderboardError, setLeaderboardError] = useState('');
  const [leaderboardMessage, setLeaderboardMessage] = useState('');
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' || navigator.onLine
  );
  const [offlineReady, setOfflineReady] = useState(false);
  const hasSeenBrainWarningRef = useRef(false);
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [newlyUnlocked, setNewlyUnlocked] = useState<CosmeticItem[]>([]);
  const [runHistory, setRunHistory] = useState<SubjectMarksheetEntry[]>([]);
  const [marksheetCopied, setMarksheetCopied] = useState(false);

  const initialPaperCfg = getPaperStageConfig(1);
  const [snapshot, setSnapshot] = useState<SnapshotStats>({
    status: initialStatus,
    levelIndex: 0,
    highestUnlockedLevel: savedStats.highestStageUnlocked,
    paperNumber: 1,
    stageIndex: 0,
    stageName: initialPaperCfg.stageName,
    subjectName: initialPaperCfg.subjectName,
    isHigherMath: initialPaperCfg.isHigherMath,
    streak: 0,
    runScore: 0,
    totalRunTime: 0,
    progress: 0,
    score: 0,
    closeCalls: 0,
    fails: savedStats.totalCaught,
    bestProgress: savedStats.highestFailedProgress,
    elapsedTime: 0,
    timeRemaining: initialPaperCfg.timeLimit,
    caughtMessage: '',
    caughtReason: '',
  });

  const prevUiStatusRef = useRef<GameStatus>(initialStatus);
  const savedStatsRef = useRef<PersistentStats>(savedStats);
  savedStatsRef.current = savedStats;
  const localCareerStatsRef = useRef<LocalCareerStats>(localCareerStats);
  localCareerStatsRef.current = localCareerStats;
  const appSettingsRef = useRef(appSettings);
  appSettingsRef.current = appSettings;
  const runFailedRef = useRef(false);
  const runStarsRef = useRef(0);
  const runCloseCallsRef = useRef(0);
  const fullRunEligibleRef = useRef(false);
  const runPassedPapersRef = useRef(new Set<number>());
  const runPaperStarsRef = useRef(new Map<number, number>());
  const runPaperCloseCallsRef = useRef(new Map<number, number>());
  const hasSeenTutorialRef = useRef(hasSeenFirstRunTutorial());
  const achievementProgressRef = useRef(achievementProgress);
  achievementProgressRef.current = achievementProgress;

  const t = (key: UiTextKey) => uiText(appSettings.language, key);
  const localizeSubjectName = (name: string) => {
    if (appSettings.language !== 'bn') return name;
    const names: Record<string, string> = {
      Bangla: 'বাংলা', English: 'ইংরেজি', Physics: 'পদার্থবিজ্ঞান',
      Chemistry: 'রসায়ন', Biology: 'জীববিজ্ঞান', 'Higher Math': 'উচ্চতর গণিত',
    };
    return names[name] ?? name;
  };
  const localizeStageName = (paperNumber: number, subjectName: string) =>
    appSettings.language === 'bn'
      ? `বিষয় ${paperNumber}/${TOTAL_SUBJECTS} · ${localizeSubjectName(subjectName)}`
      : `Subject ${paperNumber}/${TOTAL_SUBJECTS} · ${subjectName}`;

  const updateAppSettings = useCallback((patch: Partial<AppSettings>) => {
    setAppSettings((previous) => {
      const next = { ...previous, ...patch };
      saveAppSettings(next);
      return next;
    });
  }, []);

  const updateLocalCareerStats = useCallback((update: (current: LocalCareerStats) => LocalCareerStats) => {
    const next = update(localCareerStatsRef.current);
    localCareerStatsRef.current = next;
    setLocalCareerStats(next);
    saveLocalCareerStats(next);
  }, []);

  const handleHaptic = useCallback((pattern: number | number[]) => {
    if (!appSettingsRef.current.haptics || typeof navigator.vibrate !== 'function') return;
    navigator.vibrate(pattern);
  }, []);

  useEffect(() => {
    const isPhone = window.matchMedia('(pointer: coarse) and (max-width: 767px)').matches ||
      /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
    const isInstalled = window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!isPhone || isInstalled) return;

    setInstallPromptOpen(true);
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredInstallPrompt(null);
      setInstallPromptOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallGame = useCallback(async () => {
    if (!deferredInstallPrompt) {
      setInstallHelpOpen(true);
      return;
    }
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
    if (choice.outcome === 'accepted') setInstallPromptOpen(false);
  }, [deferredInstallPrompt]);

  const handleFirstSceneFrame = useCallback(() => {
    if (loadingDismissedRef.current) return;
    loadingDismissedRef.current = true;
    const minimumSplashTime = 5_000;
    const remaining = Math.max(0, minimumSplashTime - (Date.now() - loadingStartedAtRef.current));
    window.setTimeout(() => {
      setLoadingExiting(true);
      window.setTimeout(() => setLoadingVisible(false), 380);
    }, remaining);
  }, []);

  useEffect(() => {
    audioRef.current.setVolume(appSettings.volume);
    audioRef.current.setMuted(appSettings.muted);
  }, [appSettings.volume, appSettings.muted]);

  useEffect(() => {
    if (newlyUnlockedAchievements.length === 0) return;
    setAchievementToast(newlyUnlockedAchievements);
    const timer = window.setTimeout(() => setAchievementToast([]), 4500);
    return () => window.clearTimeout(timer);
  }, [newlyUnlockedAchievements]);

  useEffect(() => {
    if (hasAutostartParam()) updateLocalCareerStats(recordLocalRun);
  }, [updateLocalCareerStats]);

  useEffect(() => {
    const syncConnection = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', syncConnection);
    window.addEventListener('offline', syncConnection);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(() => setOfflineReady(true))
        .catch(() => setOfflineReady(false));
    }

    return () => {
      window.removeEventListener('online', syncConnection);
      window.removeEventListener('offline', syncConnection);
    };
  }, []);

  useEffect(() => {
    try {
      let visitorId = localStorage.getItem('sirghurleishesh.daily-player-id.v1');
      if (!visitorId || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
        visitorId = crypto.randomUUID();
        localStorage.setItem('sirghurleishesh.daily-player-id.v1', visitorId);
      }
      void fetch('/api/analytics', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({visitorId}),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // Metrics are optional; the game remains playable if storage is blocked.
    }
  }, []);

  useEffect(() => {
    if (uiStatus !== 'title') return;
    let active = true;
    let latestRequest = 0;
    let lastRequestAt = 0;
    const loadNotice = () => {
      if (!active || document.visibilityState === 'hidden' || Date.now() - lastRequestAt < 1_000) return;
      lastRequestAt = Date.now();
      const requestId = ++latestRequest;
      void fetchGameApi('/api/notice')
        .then((response) => response.ok ? readGameApiJson<{notice?: PublicGameNotice | null}>(response) : null)
        .then((result) => {
          if (active && requestId === latestRequest) setGameNotice(result?.notice?.active ? result.notice : null);
        })
        .catch(() => undefined);
    };
    const onVisible = () => loadNotice();
    loadNotice();
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [uiStatus]);

  useEffect(() => {
    if (!leaderboardOpen) return;
    let isCurrent = true;
    setLeaderboardLoading(true);
    setLeaderboardError('');
    fetchGameApi('/api/leaderboard')
      .then(async (response) => {
        const data = await readGameApiJson<LeaderboardResponse>(response);
        if (!response.ok) throw new Error(data.error || 'Leaderboard is unavailable right now.');
        if (isCurrent) setLeaderboardEntries(Array.isArray(data.entries) ? data.entries : []);
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setLeaderboardError(
            error instanceof Error ? error.message : 'Leaderboard is unavailable right now.'
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLeaderboardLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [leaderboardOpen, leaderboardRefresh]);

  // Sync body dataset state and trigger ClassroomAudio sound effects on status transitions
  useEffect(() => {
    if (uiStatus === 'caught' || uiStatus === 'timeout' || uiStatus === 'won') {
      document.body.dataset.state = 'gameover';
    } else if (uiStatus === 'intro' || uiStatus === 'escaping') {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = uiStatus;
    }

    const prevStatus = prevUiStatusRef.current;
    prevUiStatusRef.current = uiStatus;
    const effect = getSoundEffectForStatusTransition(prevStatus, uiStatus);
    if (effect && uiStatus !== 'timeout') {
      audioRef.current.playEffect(effect);
    }
  }, [uiStatus]);

  const handlePlayerNameChange = useCallback((rawValue: string) => {
    const nextVal = rawValue.slice(0, MAX_STUDENT_NAME_LENGTH);
    setPlayerName(nextVal);
    const clean = sanitizeStudentName(nextVal);
    if (isValidPlayerName(clean)) {
      setNameError(null);
    }
    const updated: PersistentStats = {
      ...savedStatsRef.current,
      playerName: clean,
    };
    setSavedStats(updated);
    savePersistentStats(updated);
  }, []);

  const startStageRun = useCallback((stageIdx: number, skipIntro = false, newRun = false) => {
    const cleanName = sanitizeStudentName(playerNameRef.current);
    if (!isValidPlayerName(cleanName)) {
      setNameError(appSettingsRef.current.language === 'bn' ? 'লিডারবোর্ডে দেখানোর জন্য আগে একটি ডাকনাম দাও।' : 'Choose a game nickname before entering the hall.');
      playerNameInputRef.current?.focus();
      return;
    }

    audioRef.current.unlock();
    holdingWriteRef.current = false;
    setNameError(null);
    setShowLoadout(false);
    setShowTutorial(false);
    setShowBrainWarning(false);
    setConfirmResetStats(false);
    setNewlyUnlocked([]);
    setNewlyUnlockedAchievements([]);
    setRunHistory([]);
    setMarksheetCopied(false);
    if (newRun) {
      runFailedRef.current = false;
      runStarsRef.current = 0;
      runCloseCallsRef.current = 0;
      fullRunEligibleRef.current = stageIdx === 0;
      runPassedPapersRef.current.clear();
      runPaperStarsRef.current.clear();
      runPaperCloseCallsRef.current.clear();
      updateLocalCareerStats(recordLocalRun);
    }

    const stats = savedStatsRef.current;
    const safeStage = Math.max(0, Math.min(stats.highestStageUnlocked, stageIdx));
    const startPaper = safeStage + 1;
    const startStatus: GameStatus = !skipIntro && safeStage === 0 ? 'intro' : 'playing';

    simRef.current = createInitialSimState(
      simRef.current.fails,
      simRef.current.bestProgress,
      startStatus,
      Math.random,
      stats.rageQuits,
      safeStage,
      stats.highestStageUnlocked,
      0,
      startPaper,
      0,
      0
    );
    setSelectedStageIndex(safeStage);
    setActivePaperNumber(startPaper);
    setActiveStreak(0);
    setUiStatus(startStatus);
    setResetSignal((s) => s + 1);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [updateLocalCareerStats]);

  const requestStartStageRun = useCallback((stageIdx: number) => {
    const cleanName = sanitizeStudentName(playerNameRef.current);
    if (!isValidPlayerName(cleanName)) {
      setNameError(appSettingsRef.current.language === 'bn' ? 'লিডারবোর্ডে দেখানোর জন্য আগে একটি ডাকনাম দাও।' : 'Choose a game nickname before entering the hall.');
      playerNameInputRef.current?.focus();
      return;
    }
    pendingStartStageRef.current = stageIdx;
    pendingStartNewRunRef.current = true;
    if (hasSeenBrainWarningRef.current) {
      startStageRun(stageIdx, true, true);
      return;
    }
    setShowBrainWarning(true);
  }, [startStageRun]);

  const confirmBrainWarning = useCallback(() => {
    setShowBrainWarning(false);
    hasSeenBrainWarningRef.current = true;
    startStageRun(pendingStartStageRef.current, false, pendingStartNewRunRef.current);
    if (!hasSeenTutorialRef.current) {
      setIsFirstRunTutorial(true);
      setTutorialStep(0);
      setShowTutorial(true);
    }
  }, [startStageRun]);

  const cancelBrainWarning = useCallback(() => {
    setShowBrainWarning(false);
  }, []);

  const startFromTitle = useCallback(() => {
    requestStartStageRun(0);
  }, [requestStartStageRun]);

  const startOrRestartGame = useCallback(() => {
    startStageRun(selectedStageIndex, true, false);
  }, [selectedStageIndex, startStageRun]);

  const retryCurrentSubject = useCallback(() => {
    const currentStage = Math.max(0, Math.min(TOTAL_SUBJECTS - 1, simRef.current.paperNumber - 1));
    startStageRun(currentStage, true, false);
  }, [startStageRun]);

  const skipIntro = useCallback(() => {
    if (simRef.current.status !== 'intro') return;
    audioRef.current.unlock();
    holdingWriteRef.current = false;
    skipIntroInSim(simRef.current);
    setUiStatus('playing');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const advanceToNextPaper = useCallback(() => {
    audioRef.current.unlock();
    holdingWriteRef.current = false;
    setNewlyUnlocked([]);
    const nextSim = createNextPaperSimState(simRef.current);
    simRef.current = nextSim;
    setSelectedStageIndex(nextSim.stageIndex);
    setActivePaperNumber(nextSim.paperNumber);
    setActiveStreak(nextSim.streak);
    setUiStatus('playing');
    setResetSignal((s) => s + 1);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const togglePause = useCallback(() => {
    const cur = simRef.current.status;
    if (cur === 'playing') {
      holdingWriteRef.current = false;
      simRef.current.isHoldingWrite = false;
      simRef.current.status = 'paused';
      setUiStatus('paused');
    } else if (cur === 'paused') {
      audioRef.current.unlock();
      simRef.current.status = 'playing';
      setUiStatus('playing');
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
  }, []);

  const returnToTitle = useCallback(() => {
    holdingWriteRef.current = false;
    setNewlyUnlocked([]);
    const nextSim = returnToTitleFromSim(simRef.current);
    simRef.current = nextSim;

    const updatedStats: PersistentStats = {
      ...savedStatsRef.current,
      rageQuits: nextSim.rageQuits,
    };
    setSavedStats(updatedStats);
    savePersistentStats(updatedStats);

    setFails(nextSim.fails);
    setBestProgress(nextSim.bestProgress);
    setActiveStreak(0);
    setSelectedStageIndex(nextSim.levelIndex);
    setActivePaperNumber(nextSim.paperNumber);
    setUiStatus('title');
    setResetSignal((s) => s + 1);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !appSettingsRef.current.muted;
    audioRef.current.setMuted(nextMuted);
    updateAppSettings({ muted: nextMuted });
    if (!nextMuted) {
      audioRef.current.unlock();
    }
  }, [updateAppSettings]);

  const cycleGraphicsMode = useCallback(() => {
    const nextQuality = nextGraphicsQuality(graphicsQuality);
    setGraphicsQuality(nextQuality);
    try {
      localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, nextQuality);
    } catch {
      // The current session can still use the selected mode if storage is unavailable.
    }
  }, [graphicsQuality]);

  const autoDowngradeGraphics = useCallback(() => {
    setGraphicsQuality('low');
  }, []);

  const leaderboardFlushInFlightRef = useRef(false);
  const queueRunScoreForLeaderboard = useCallback((displayName: string, score: number, subjects: number, key: string) => {
    const cleanName = sanitizeStudentName(displayName);
    if (!isValidPlayerName(cleanName) || score <= 0 || subjects < 1 || subjects > TOTAL_SUBJECTS) return;
    const queued = readPendingLeaderboardRuns();
    if (queued.some((entry) => entry.key === key)) return;
    const candidate = {key, displayName: cleanName, score, subjects};
    const byPlayer = new Map<string, PendingLeaderboardRun>();
    [...queued, candidate].forEach((entry) => {
      const playerKey = sanitizeStudentName(entry.displayName).toLocaleLowerCase();
      const current = byPlayer.get(playerKey);
      if (!current || entry.score > current.score || (entry.score === current.score && entry.subjects > current.subjects)) {
        byPlayer.set(playerKey, entry);
      }
    });
    writePendingLeaderboardRuns(Array.from(byPlayer.values()));
    setLeaderboardMessage('');
    setLeaderboardError('');
  }, []);

  const flushLeaderboardQueue = useCallback(async () => {
    if (!navigator.onLine || leaderboardFlushInFlightRef.current) return;
    leaderboardFlushInFlightRef.current = true;
    try {
      while (navigator.onLine) {
        const next = readPendingLeaderboardRuns()[0];
        if (!next) break;
        const response = await fetchGameApi('/api/leaderboard', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({displayName: next.displayName, score: next.score, subjects: next.subjects}),
        }, {retryIdempotentWrite: true});
        const data = await readGameApiJson<LeaderboardResponse>(response);
        if (!response.ok) throw new Error(data.error || 'Automatic score save failed.');
        writePendingLeaderboardRuns(readPendingLeaderboardRuns().filter((entry) => entry.key !== next.key));
        setLeaderboardError('');
        setLeaderboardMessage(appSettingsRef.current.language === 'bn'
          ? `স্কোর অটো-সেভ হয়েছে · ${next.displayName}`
          : `Score auto-saved · ${next.displayName}`);
        setLeaderboardRefresh((value) => value + 1);
      }
    } catch (error) {
      setLeaderboardError(error instanceof Error ? error.message : 'Score could not be auto-saved yet.');
    } finally {
      leaderboardFlushInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const flushWhenOnline = () => { void flushLeaderboardQueue(); };
    flushWhenOnline();
    window.addEventListener('online', flushWhenOnline);
    return () => window.removeEventListener('online', flushWhenOnline);
  }, [flushLeaderboardQueue]);

  const autoSubmitRunScore = useCallback((result: SnapshotStats) => {
    const displayName = sanitizeStudentName(playerNameRef.current);
    if (!isValidPlayerName(displayName)) return;
    const score = result.runScore + (result.status === 'won' ? 0 : result.score);
    if (score <= 0) return;
    const key = `${displayName.toLocaleLowerCase()}:${result.paperNumber}:${result.status}:${score}:${result.totalRunTime.toFixed(2)}`;
    queueRunScoreForLeaderboard(displayName, score, result.paperNumber, key);
    void flushLeaderboardQueue();
  }, [flushLeaderboardQueue, queueRunScoreForLeaderboard]);

  const handleStatusChange = useCallback((nextSnap: SnapshotStats) => {
    holdingWriteRef.current = false;
    setSnapshot(nextSnap);
    setFails(nextSnap.fails);
    setBestProgress(nextSnap.bestProgress);
    setActiveStreak(nextSnap.streak);
    setSelectedStageIndex(nextSnap.stageIndex);
    setActivePaperNumber(nextSnap.paperNumber);

    setUiStatus(nextSnap.status);
    if (nextSnap.status === 'caught' || nextSnap.status === 'timeout') {
      runFailedRef.current = true;
      handleHaptic(90);
    } else if (nextSnap.status === 'won') {
      const stars = computeSubjectStars(
        nextSnap.timeRemaining,
        getPaperStageConfig(nextSnap.paperNumber).timeLimit,
        nextSnap.closeCalls
      );
      runPassedPapersRef.current.add(nextSnap.paperNumber);
      runPaperStarsRef.current.set(nextSnap.paperNumber, stars);
      runPaperCloseCallsRef.current.set(nextSnap.paperNumber, nextSnap.closeCalls);
      runStarsRef.current = [...runPaperStarsRef.current.values()].reduce((sum, value) => sum + value, 0);
      runCloseCallsRef.current = [...runPaperCloseCallsRef.current.values()].reduce((sum, value) => sum + value, 0);
      handleHaptic(24);
      if (nextSnap.isHigherMath && fullRunEligibleRef.current && runPassedPapersRef.current.size === TOTAL_SUBJECTS) {
        const unlocked = unlockAchievements(
          achievementProgressRef.current,
          {
            noFails: !runFailedRef.current,
            totalStars: runStarsRef.current,
            closeCalls: runCloseCallsRef.current,
          }
        );
        achievementProgressRef.current = unlocked.progress;
        setAchievementProgress(unlocked.progress);
        setNewlyUnlockedAchievements(unlocked.newlyUnlocked);
        setAchievementToast(unlocked.newlyUnlocked);
      }
      if (nextSnap.isHigherMath && fullRunEligibleRef.current && runPassedPapersRef.current.size === TOTAL_SUBJECTS) {
        updateLocalCareerStats((current) => recordLocalEscape(current, nextSnap.runScore, nextSnap.totalRunTime));
      }
    }

    if (
      nextSnap.status !== 'won' &&
      nextSnap.status !== 'caught' &&
      nextSnap.status !== 'timeout'
    ) {
      return;
    }

    autoSubmitRunScore(nextSnap);

    const prevStats = savedStatsRef.current;
    let nextStats = prevStats;
    setMarksheetCopied(false);
    const entryStatus: SubjectMarksheetEntry['status'] =
      nextSnap.status === 'won'
        ? 'passed'
        : nextSnap.status === 'timeout'
        ? 'timeout'
        : 'caught';
    setRunHistory((prev) => [
      ...prev,
      {
        subjectNumber: nextSnap.paperNumber,
        subjectName: nextSnap.subjectName,
        progress: nextSnap.progress,
        status: entryStatus,
        closeCalls: nextSnap.closeCalls,
      },
    ]);
    if (nextSnap.status === 'won') {
      nextStats = applyCompletedPaperStats(prevStats, {
        newStreak: nextSnap.streak,
        paperScore: nextSnap.score,
        stageUnlocked: Math.min(TOTAL_SUBJECTS - 1, nextSnap.paperNumber),
        closeCalls: nextSnap.closeCalls,
      });
    } else if (nextSnap.status === 'caught' || nextSnap.status === 'timeout') {
      nextStats = applyFailedRunStats(prevStats, {
        progress: nextSnap.progress,
        wasCaught: nextSnap.status === 'caught',
        earnedScore:
          nextSnap.progress >= 25 ? Math.floor(nextSnap.progress * 1.2) : 0,
      });
    }

    setSavedStats(nextStats);
    savePersistentStats(nextStats);
    simRef.current.highestUnlockedLevel = nextStats.highestStageUnlocked;
  }, [autoSubmitRunScore, handleHaptic, updateLocalCareerStats]);

  const closeTutorialAndPlay = useCallback(() => {
    setShowTutorial(false);
    if (isFirstRunTutorial) {
      hasSeenTutorialRef.current = true;
      try { localStorage.setItem(FIRST_RUN_TUTORIAL_KEY, 'done'); } catch { /* Continue even when storage is blocked. */ }
      setIsFirstRunTutorial(false);
    }
    if (simRef.current.status === 'paused') {
      audioRef.current.unlock();
      simRef.current.status = 'playing';
      setUiStatus('playing');
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [isFirstRunTutorial]);

  const advanceFirstRunTutorial = () => {
    if (tutorialStep < 2) setTutorialStep((step) => step + 1);
    else closeTutorialAndPlay();
  };

  const openTutorialFromHud = useCallback(() => {
    if (simRef.current.status === 'playing') {
      holdingWriteRef.current = false;
      simRef.current.isHoldingWrite = false;
      simRef.current.status = 'paused';
      setUiStatus('paused');
    }
    setShowTutorial(true);
  }, []);

  const handleStatsTick = useCallback((nextBest: number, nextFails: number) => {
    setBestProgress(nextBest);
    setFails(nextFails);
  }, []);

  const handleEquipCosmetic = useCallback(
    (category: 'pen' | 'cover' | 'deskItem', id: string) => {
      const prev = savedStatsRef.current;
      const nextEquipped: EquippedCosmetics = { ...prev.equipped };
      if (category === 'pen') nextEquipped.penId = id;
      if (category === 'cover') nextEquipped.coverId = id;
      if (category === 'deskItem') nextEquipped.deskItemId = id;

      const updated: PersistentStats = {
        ...prev,
        equipped: nextEquipped,
      };
      setSavedStats(updated);
      savePersistentStats(updated);
    },
    []
  );

  const handleBuyCosmetic = useCallback((item: CosmeticItem) => {
    const prev = savedStatsRef.current;
    const { purchased, nextStats } = purchaseCosmeticInStats(prev, item);
    if (!purchased) return;
    audioRef.current.unlock();
    audioRef.current.playUnlockChime();
    setSavedStats(nextStats);
    savePersistentStats(nextStats);
  }, []);

  const handleBuyPowerUp = useCallback((id: PowerUpId) => {
    const prev = savedStatsRef.current;
    const { purchased, nextStats } = purchasePowerUpInStats(prev, id);
    if (!purchased) return;
    audioRef.current.unlock();
    audioRef.current.playUnlockChime();
    setSavedStats(nextStats);
    savePersistentStats(nextStats);
  }, []);

  const handleClaimStoreMission = useCallback((mission: StoreMission) => {
    const currentClaims = storeMissionClaimsRef.current;
    if (currentClaims.includes(mission.id)) return;
    const progress = getStoreMissionProgress(
      mission,
      savedStatsRef.current,
      localCareerStatsRef.current
    );
    if (progress < mission.target) return;

    const nextClaims = [...currentClaims, mission.id];
    storeMissionClaimsRef.current = nextClaims;
    setStoreMissionClaims(nextClaims);
    saveStoreMissionClaims(nextClaims);

    const prev = savedStatsRef.current;
    const nextStats = { ...prev, totalPoints: prev.totalPoints + mission.reward };
    savedStatsRef.current = nextStats;
    setSavedStats(nextStats);
    savePersistentStats(nextStats);
    audioRef.current.unlock();
    audioRef.current.playUnlockChime();
  }, []);

  const handleUsePowerUp = useCallback((id: PowerUpId) => {
    if (simRef.current.status !== 'playing') return;
    const prev = savedStatsRef.current;
    if ((prev.inventory[id] ?? 0) <= 0) return;

    const activated =
      id === 'chalkToss'
        ? activateChalkTossInSim(simRef.current)
        : activateSilentGelInSim(simRef.current);
    if (!activated) return;

    const { consumed, nextStats } = consumePowerUpInStats(prev, id);
    if (!consumed) return;

    audioRef.current.unlock();
    if (id === 'chalkToss') {
      audioRef.current.playPaperWhoosh();
    } else {
      audioRef.current.playUnlockChime();
    }
    setSavedStats(nextStats);
    savePersistentStats(nextStats);
  }, []);

  const handleResetSavedStats = useCallback(() => {
    const fresh = resetPersistentStats();
    const freshLocalStats = resetLocalCareerStats();
    const freshMissionClaims: StoreMissionId[] = [];
    resetStoreMissionClaims();
    storeMissionClaimsRef.current = freshMissionClaims;
    setStoreMissionClaims(freshMissionClaims);
    localCareerStatsRef.current = freshLocalStats;
    setLocalCareerStats(freshLocalStats);
    setSavedStats(fresh);
    setPlayerName('');
    setNameError(null);
    setSelectedStageIndex(0);
    setFails(0);
    setBestProgress(0);
    setActiveStreak(0);
    setConfirmResetStats(false);
    simRef.current = createInitialSimState(
      0,
      0,
      'title',
      Math.random,
      0,
      0,
      0,
      0,
      1,
      0
    );
  }, []);

  const openLeaderboard = () => {
    setLeaderboardOpen(true);
    void flushLeaderboardQueue();
  };

  const handleSendFeedback = async () => {
    const message = feedbackText.trim();
    if (message.length < 5 || message.length > 500) return;
    setFeedbackSending(true);
    setFeedbackMessage('');
    setFeedbackError('');
    try {
      const response = await fetchGameApi('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: feedbackType, message }),
      });
      const data = await readGameApiJson<{ error?: string }>(response);
      if (!response.ok) throw new Error(data.error || 'Feedback could not be sent.');
      setFeedbackMessage(t('feedbackThanks'));
      setFeedbackText('');
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : t('feedbackError'));
    } finally {
      setFeedbackSending(false);
    }
  };

  const handleShareResult = async () => {
    const score = snapshot.runScore;
    const clearTime = `${snapshot.totalRunTime.toFixed(1)}s`;
    const resultText = appSettings.language === 'bn'
      ? `স্যার ঘুরলেই শেষ! — ৬/৬ বিষয় শেষ\nস্কোর: ${score} · সময়: ${clearTime}\nতুমিও কি পালাতে পারবে?`
      : `Sir Ghurlei Shesh! — 6/6 subjects cleared\nScore: ${score} · Clear time: ${clearTime}\nCan you escape the exam hall too?`;
    setShareMessage('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is unavailable');

      const gradient = ctx.createLinearGradient(0, 0, 1080, 1350);
      gradient.addColorStop(0, '#101a20');
      gradient.addColorStop(1, '#15110d');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#fbbf2466';
      ctx.lineWidth = 8;
      ctx.strokeRect(34, 34, 1012, 1282);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 34px system-ui, sans-serif';
      ctx.fillText(appSettings.language === 'bn' ? 'স্যার ঘুরলেই শেষ!' : 'SIR GHURLEI SHESH!', 540, 210);
      ctx.fillStyle = '#fff7ed';
      ctx.font = '900 68px system-ui, sans-serif';
      ctx.fillText(appSettings.language === 'bn' ? 'পরীক্ষার হল থেকে পালালে' : 'EXAM HALL ESCAPED', 540, 355);
      ctx.fillStyle = '#34d399';
      ctx.font = '800 48px system-ui, sans-serif';
      ctx.fillText(appSettings.language === 'bn' ? '৬ / ৬ বিষয় শেষ' : '6 / 6 SUBJECTS CLEARED', 540, 455);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.fillText(`★ ${runStarsRef.current} / 18`, 540, 535);
      ctx.font = '700 28px system-ui, sans-serif';
      ctx.fillText(appSettings.language === 'bn' ? `${runCloseCallsRef.current} বার অল্পের জন্য বাঁচা` : `${runCloseCallsRef.current} CLOSE CALLS`, 540, 590);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 42px system-ui, sans-serif';
      ctx.fillText(`${appSettings.language === 'bn' ? 'স্কোর' : 'SCORE'}  ${score.toLocaleString()}`, 540, 690);
      ctx.fillText(`${appSettings.language === 'bn' ? 'সময়' : 'CLEAR TIME'}  ${clearTime}`, 540, 770);
      ctx.fillStyle = '#fde68a';
      ctx.font = '600 30px system-ui, sans-serif';
      ctx.fillText('Bangla  ·  English  ·  Physics', 540, 900);
      ctx.fillText('Chemistry  ·  Biology  ·  Higher Math', 540, 955);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 28px system-ui, sans-serif';
      ctx.fillText(appSettings.language === 'bn' ? 'তুমিও কি পরীক্ষার হল থেকে পালাতে পারবে?' : 'Can you escape the exam hall too?', 540, 1135);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 22px system-ui, sans-serif';
      ctx.fillText('sirghurleishesh.vercel.app', 540, 1210);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Could not create result card');
      const cardFile = new File([blob], 'sir-ghurlei-result.png', { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [cardFile] })) {
        await navigator.share({ title: 'Sir Ghurlei Shesh! Result', text: resultText, files: [cardFile] });
        return;
      }

      const imageUrl = URL.createObjectURL(blob);
      const download = document.createElement('a');
      download.href = imageUrl;
      download.download = 'sir-ghurlei-result.png';
      download.click();
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000);
      try {
        if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(resultText);
        else {
          const field = document.createElement('textarea');
          field.value = resultText;
          field.style.position = 'fixed';
          field.style.opacity = '0';
          document.body.appendChild(field);
          field.select();
          document.execCommand('copy');
          field.remove();
        }
      } catch { /* The result image is still downloaded if clipboard access is blocked. */ }
      setShareMessage(t('cardDownloaded'));
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setShareMessage(t('shareError'));
    }
  };

  // Global Keyboard & Pointer Hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showBrainWarning) {
        if (e.code === 'Escape') {
          e.preventDefault();
          cancelBrainWarning();
        } else if (e.code === 'Enter' && !e.repeat) {
          e.preventDefault();
          confirmBrainWarning();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTypingInInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement;

      if (isTypingInInput) {
        if (
          e.code === 'Enter' &&
          simRef.current.status === 'title' &&
          !showLoadout
        ) {
          e.preventDefault();
          startFromTitle();
        }
        return;
      }

      if (e.repeat) return;

      const status = simRef.current.status;

      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.code === 'KeyR') {
        if (
          status === 'intro' ||
          status === 'playing' ||
          status === 'paused' ||
          status === 'caught' ||
          status === 'timeout' ||
          status === 'won'
        ) {
          e.preventDefault();
          if (status === 'caught' || status === 'timeout') {
            retryCurrentSubject();
          } else {
            startOrRestartGame();
          }
          return;
        }
      }

      if (showTutorial) {
        if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          closeTutorialAndPlay();
        }
        return;
      }

      if (e.code === 'Escape' && showLoadout) {
        e.preventDefault();
        setShowLoadout(false);
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (status === 'playing' || status === 'paused') {
          e.preventDefault();
          togglePause();
          return;
        }
      }

      if (status === 'intro' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        skipIntro();
        return;
      }

      if (
        status === 'title' &&
        !showLoadout &&
        (e.code === 'Space' || e.code === 'Enter')
      ) {
        e.preventDefault();
        startFromTitle();
        return;
      }

      if (
        (status === 'caught' || status === 'timeout') &&
        e.code === 'Enter'
      ) {
        e.preventDefault();
        retryCurrentSubject();
        return;
      }

      if (status === 'won' && e.code === 'Enter') {
        e.preventDefault();
        if (simRef.current.isHigherMath) {
          requestStartStageRun(0);
        } else {
          advanceToNextPaper();
        }
        return;
      }

      if (status === 'playing' && e.code === 'KeyQ') {
        e.preventDefault();
        handleUsePowerUp('chalkToss');
        return;
      }

      if (status === 'playing' && e.code === 'KeyE') {
        e.preventDefault();
        handleUsePowerUp('silentGel');
        return;
      }

      if (status === 'playing' && e.code === 'Space') {
        e.preventDefault();
        audioRef.current.unlock();
        holdingWriteRef.current = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        holdingWriteRef.current = false;
      }
    };

    const onBlurOrHide = () => {
      holdingWriteRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onBlurOrHide);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
    };
  }, [
    advanceToNextPaper,
    closeTutorialAndPlay,
    cancelBrainWarning,
    confirmBrainWarning,
    handleToggleMute,
    handleUsePowerUp,
    requestStartStageRun,
    showLoadout,
    showBrainWarning,
    showTutorial,
    skipIntro,
    startFromTitle,
    startOrRestartGame,
    retryCurrentSubject,
    startStageRun,
    togglePause,
  ]);

  // Left-mouse / touch hold anywhere on the gameplay viewport (outside utility buttons)
  const activePointerIdRef = useRef<number | null>(null);

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (simRef.current.status !== 'playing') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-utility-btn="true"]') || target.closest('input')) {
      return;
    }
    activePointerIdRef.current = e.pointerId;
    audioRef.current.unlock();
    holdingWriteRef.current = true;
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      activePointerIdRef.current === null ||
      activePointerIdRef.current === e.pointerId
    ) {
      activePointerIdRef.current = null;
      holdingWriteRef.current = false;
    }
  };

  const isGameOver =
    uiStatus === 'caught' || uiStatus === 'timeout' || uiStatus === 'won';
  const currentPaperCfg = getPaperStageConfig(activePaperNumber);
  const trapWidthPct = Math.max(5, 100 - currentPaperCfg.trapThreshold);
  const availablePoints = getAvailablePoints(savedStats);

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none bg-[#0b0d12] text-[#f5efe6]"
      data-large-text={appSettings.largeText}
      data-reduce-motion={appSettings.reduceMotion}
      data-high-contrast={appSettings.highContrast}
      onPointerDown={handleViewportPointerDown}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
      onPointerLeave={handleViewportPointerUp}
      onContextMenu={(e) => {
        if (uiStatus === 'playing' || uiStatus === 'intro') {
          e.preventDefault();
        }
      }}
    >
      {/* Isolated 3D WebGL Canvas */}
      <ClassroomCanvas
        simRef={simRef}
        holdingWriteRef={holdingWriteRef}
        hudRefs={hudRefs}
        audioRef={audioRef}
        equippedCosmetics={savedStats.equipped}
        playerName={playerName}
        introLanguage={introLanguage}
        isTutorialOpen={showTutorial}
        onStatusChange={handleStatusChange}
        onStatsTick={handleStatsTick}
        onFirstFrame={handleFirstSceneFrame}
        resetSignal={resetSignal}
        graphicsQuality={graphicsQuality}
        onAutoDowngrade={autoDowngradeGraphics}
        theme={appSettings.theme}
        onHaptic={handleHaptic}
        reduceMotion={appSettings.reduceMotion}
      />
      {uiStatus === 'title' && <NewYearWelcome bengali={appSettings.language === 'bn'} />}

      {uiStatus !== 'playing' && uiStatus !== 'intro' && achievementToast.length > 0 && (
        <div role="status" aria-live="polite" data-testid="achievement-toast" className="pointer-events-auto fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[100] w-[min(22rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-xl border border-amber-300/50 bg-[#11151d]/95 px-3 py-2.5 text-center shadow-xl backdrop-blur sm:left-auto sm:right-4 sm:top-4 sm:translate-x-0">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">{appSettings.language === 'bn' ? 'নতুন অর্জন!' : 'Achievement unlocked!'}</p>
          {achievementToast.map((id) => {
            const item = ACHIEVEMENTS.find((achievement) => achievement.id === id);
            return item ? <p key={id} className="mt-1 text-sm font-black text-amber-50">{item.icon} {appSettings.language === 'bn' ? item.titleBn : item.title}</p> : null;
          })}
        </div>
      )}

      {uiStatus === 'title' && (
        <a
          href="https://supportkori.com/jubayerkhan"
          target="_blank"
          rel="noopener noreferrer"
          data-utility-btn="true"
          aria-label="Open SupportKori page for jubayerkhan in a new tab"
          className="pointer-events-auto fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-[calc(env(safe-area-inset-right)+1rem)] z-[999998] flex items-center gap-2 rounded-full bg-[#FFDD00] px-4 py-2.5 font-sans text-sm font-bold text-black shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-transform duration-200 hover:scale-105"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
            <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
            <path d="M6 1v3M10 1v3M14 1v3" />
          </svg>
          <span>Support jubayerkhan</span>
        </a>
      )}

      {uiStatus === 'title' && installPromptOpen && (
        <section
          role="dialog"
          aria-label={appSettings.language === 'bn' ? 'গেম অ্যাপ হিসেবে ইনস্টল' : 'Install game as an app'}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] left-3 right-3 z-[999997] mx-auto w-[min(24rem,calc(100vw-1.5rem))] rounded-2xl border border-emerald-300/30 bg-[#101820]/95 p-4 text-[#f5efe6] shadow-2xl shadow-black/50 backdrop-blur-md md:hidden"
        >
          <button
            type="button"
            data-utility-btn="true"
            aria-label={appSettings.language === 'bn' ? 'বন্ধ করো' : 'Dismiss install prompt'}
            onClick={() => setInstallPromptOpen(false)}
            className="absolute right-2 top-2 rounded-lg p-2 text-white/55 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="pr-7">
            <p className="text-sm font-black text-emerald-200">
              {appSettings.language === 'bn' ? '📲 গেমটা অ্যাপ হিসেবে রাখো!' : '📲 Install the game as an app'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-white/70">
              {appSettings.language === 'bn'
                ? 'হোম স্ক্রিন থেকে এক ট্যাপেই খেলা শুরু করো।'
                : 'Add it to your home screen for quick, app-like play.'}
            </p>
          </div>
          {installHelpOpen && (
            <p className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs leading-relaxed text-amber-100/85">
              {(/iPhone|iPad|iPod/i.test(navigator.userAgent))
                ? (appSettings.language === 'bn'
                  ? 'Safari-তে Share বোতাম চাপো, তারপর “Add to Home Screen” বেছে নাও।'
                  : 'In Safari, tap Share, then choose “Add to Home Screen”.')
                : (appSettings.language === 'bn'
                  ? 'ব্রাউজারের ⋮ মেনু খুলে “Install app” বা “Add to Home screen” চাপো।'
                  : 'Open your browser’s ⋮ menu and choose “Install app” or “Add to Home screen”.')}
            </p>
          )}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              data-utility-btn="true"
              onClick={() => { void handleInstallGame(); }}
              className="min-h-10 flex-1 rounded-xl bg-emerald-300 px-3 py-2 text-xs font-black text-[#07130e] active:scale-[0.98]"
            >
              {appSettings.language === 'bn' ? 'Install করো' : 'Install app'}
            </button>
            <button
              type="button"
              data-utility-btn="true"
              onClick={() => setInstallPromptOpen(false)}
              className="min-h-10 rounded-xl border border-white/15 px-3 py-2 text-xs font-bold text-white/70"
            >
              {appSettings.language === 'bn' ? 'পরে' : 'Later'}
            </button>
          </div>
        </section>
      )}

      {loadingVisible && (
        <div
          role="status"
          aria-live="polite"
          aria-label={appSettings.language === 'bn' ? 'গেম লোড হচ্ছে' : 'Loading game'}
          className={`fixed inset-0 z-[1000000] flex items-center justify-center bg-[#090b10] px-5 transition-opacity duration-[380ms] ${loadingExiting ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(13,105,73,0.24),transparent_58%)]" />
          <div className="relative w-full max-w-sm text-center">
            <div className="relative mx-auto mb-7 flex h-24 w-36 items-center justify-center rounded-lg border-[5px] border-[#79583b] bg-[#123b31] shadow-[0_14px_38px_rgba(0,0,0,0.48),0_0_36px_rgba(16,185,129,0.12)]">
              <div className="absolute inset-2 rounded border border-emerald-100/20" />
              <div className="relative flex flex-col items-center gap-2 text-emerald-100/90">
                <span className="font-serif text-lg font-black tracking-[0.12em]">SIR?</span>
                <span className="h-px w-16 -rotate-2 bg-amber-200/70" />
              </div>
              <div className="absolute -bottom-3 h-3 w-16 rounded-b bg-[#79583b]" />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.32em] text-emerald-300/80">
              {appSettings.language === 'bn' ? 'পরীক্ষার হল তৈরি হচ্ছে' : 'Exam Hall · Preparing'}
            </p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-amber-50 sm:text-4xl">
              Sir Ghurlei Shesh!
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-amber-100/55">
              {appSettings.language === 'bn' ? 'খাতা খোলো… স্যার এখনো ঘুমাচ্ছেন।' : 'Open your notebook… Sir is still asleep.'}
            </p>
            <div className="mx-auto mt-7 h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-2/5 animate-[loading-sweep_1.25s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-emerald-400 via-emerald-200 to-amber-300" />
            </div>
            <p className="mt-3 text-[9px] font-bold uppercase tracking-[0.24em] text-white/30">
              {appSettings.language === 'bn' ? 'ডেস্ক গুছানো হচ্ছে…' : 'Setting up the desks…'}
            </p>
          </div>
        </div>
      )}

      {/* Crimson Screen Flash Overlay (mutated directly by 60fps loop) */}
      <div
        ref={(el) => {
          hudRefs.current.flashOverlay = el;
        }}
        className="pointer-events-none fixed inset-0 bg-red-600 opacity-0 transition-none"
      />

      {/* INTRO: EXAM HALL ENTRY & SIT-DOWN OVERLAY */}
      {uiStatus === 'intro' && (
        <div className="pointer-events-none fixed inset-0 flex flex-col justify-between gap-2 p-3 sm:p-8">
          <div className="flex items-start justify-between gap-2 sm:gap-4">
            <div className="min-w-0 rounded-lg border border-amber-500/35 bg-[#12151d]/90 px-3 py-2 shadow-lg sm:px-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400/80">
                {introLanguage === 'bn' ? 'পরীক্ষার হলে প্রবেশ' : 'Exam Hall Entry'}
              </div>
              <div className="text-sm font-extrabold text-amber-100">
                {introLanguage === 'bn'
                  ? `বিষয় ১/${TOTAL_SUBJECTS} · বাংলা`
                  : `Subject 1/${TOTAL_SUBJECTS} · Bangla`}
              </div>
            </div>

            <button
              type="button"
              data-utility-btn="true"
              data-testid="skip-intro-btn"
              onClick={skipIntro}
              className="pointer-events-auto max-w-[45%] px-2.5 py-2.5 text-center sm:max-w-none sm:px-4 sm:py-2 rounded-lg border border-amber-400/55 bg-[#12151d]/92 hover:bg-amber-500 hover:text-[#0b0d12] text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-200 shadow-lg transition-colors whitespace-normal cursor-pointer"
            >
              {introLanguage === 'bn' ? 'ইন্ট্রো এড়িয়ে যান' : 'Skip Intro'}
              <span className="hidden sm:inline"> (Space)</span>
            </button>
          </div>

          <div className="flex justify-center pb-4">
            <div
              data-testid="intro-caption-box"
              className="w-full max-w-xl rounded-xl border border-amber-500/45 bg-[#0d1017]/92 px-3 py-3 sm:px-5 sm:py-3.5 text-center shadow-2xl"
            >
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-400 mb-1">
                <span
                  ref={(el) => {
                    hudRefs.current.introTitle = el;
                  }}
                >
                  Exam Hall · 1/6
                </span>
              </div>
              <span
                ref={(el) => {
                  hudRefs.current.introCaption = el;
                }}
                className="text-sm sm:text-base font-bold italic text-amber-100"
              >
                প্রথম পত্র বাংলা—সিটে যাও!
              </span>
              <p className="mt-2 text-[11px] font-semibold text-sky-200/90">
                {introLanguage === 'bn'
                  ? 'চেপে ধরো: লেখো · ছেড়ে দাও: থামো'
                  : 'Hold to write · Release to stop'}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <div
                  role="group"
                  aria-label="Intro caption language"
                  className="inline-flex rounded-lg border border-white/10 bg-black/25 p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={introLanguage === 'bn'}
                    onClick={() => updateAppSettings({ language: 'bn' })}
                    className={`pointer-events-auto rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      introLanguage === 'bn'
                        ? 'bg-amber-400 text-[#0b0d12]'
                        : 'text-amber-100/75 hover:text-amber-100'
                    }`}
                  >
                    বাংলা
                  </button>
                  <button
                    type="button"
                    aria-pressed={introLanguage === 'en'}
                    onClick={() => updateAppSettings({ language: 'en' })}
                    className={`pointer-events-auto rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      introLanguage === 'en'
                        ? 'bg-amber-400 text-[#0b0d12]'
                        : 'text-amber-100/75 hover:text-amber-100'
                    }`}
                  >
                    English
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTutorial(true)}
                  className="pointer-events-auto rounded-lg border border-sky-400/35 bg-sky-950/70 px-3 py-1.5 text-xs font-bold text-sky-100 hover:border-sky-300 hover:bg-sky-900/80 transition-colors cursor-pointer"
                >
                  {introLanguage === 'bn' ? 'সব নিয়ম' : 'Full Guide'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ESCAPING CUTSCENE OVERLAY */}
      {uiStatus === 'escaping' && (
        <div className="pointer-events-none fixed inset-0 flex flex-col justify-end items-center p-6 sm:p-10">
          <div
            data-testid="escape-caption-box"
            className="max-w-xl rounded-xl border border-emerald-400/60 bg-[#0c1613]/92 px-6 py-3.5 text-center shadow-[0_0_32px_rgba(16,185,129,0.3)]"
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400 mb-1">
              {appSettings.language === 'bn' ? 'Higher Math ১০০% · দরজা খোলা!' : 'Higher Math 100% · Door Open!'}
            </div>
            <span
              ref={(el) => {
                hudRefs.current.escapeCaption = el;
              }}
              className="text-base sm:text-lg font-extrabold text-emerald-100"
            >
              {appSettings.language === 'bn' ? 'Higher Math ১০০%! উঠে দরজার দিকে দৌড়াও!' : 'Higher Math 100%! Stand up & sprint for the door!'}
            </span>
          </div>
        </div>
      )}

      {/* PLAYING / PAUSED HUD OVERLAY */}
      {(uiStatus === 'playing' || uiStatus === 'paused') && (
        <div className="game-hud pointer-events-none fixed inset-0 flex flex-col justify-between">
          {/* Dynamic Sweat Border Droplet Overlay */}
          <canvas
            ref={(el) => {
              hudRefs.current.sweatCanvas = el;
            }}
            data-testid="hud-sweat-overlay"
            data-active="false"
            data-droplets="0"
            className="pointer-events-none fixed inset-0 h-full w-full"
          />

          {/* Top Bar (responsive: compact 2-row on phones, 3-col on desktop) */}
          <div className="game-topbar flex flex-col sm:flex-row items-stretch sm:items-start justify-between gap-2 sm:gap-4">
            {/* Mobile Row 1: Stats + Utility Buttons side-by-side */}
            <div className="game-toprow flex items-center justify-between gap-2 sm:contents">
              {/* Keep only the current paper and score on phones. */}
              <div className="game-stats flex items-center gap-2 sm:gap-3 rounded-lg border border-amber-500/25 bg-[#12151d]/90 px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-lg">
                <div>
                  <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-amber-400/75">
                    {t('subject')}
                  </div>
                  <div
                    className="text-sm sm:text-xl font-bold leading-none text-amber-300 tabular-nums"
                    data-testid="hud-level"
                  >
                    {activePaperNumber}/{TOTAL_SUBJECTS}
                  </div>
                </div>
                <div className="h-5 sm:h-7 w-px bg-amber-500/20" />
                <div className="hidden sm:block">
                  <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-amber-400/75">
                    {t('streak')}
                  </div>
                  <div
                    className="text-sm sm:text-xl font-bold leading-none text-amber-100 tabular-nums"
                    data-testid="hud-streak"
                  >
                    {activeStreak}
                  </div>
                </div>
                <div className="hidden sm:block h-5 sm:h-7 w-px bg-amber-500/20" />
                <div>
                  <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-amber-400/75">
                    Score
                  </div>
                  <div className="text-sm sm:text-xl font-bold leading-none text-emerald-300 tabular-nums">
                    <span
                      ref={(el) => {
                        hudRefs.current.scoreText = el;
                      }}
                      data-testid="hud-score"
                    >
                      0
                    </span>
                  </div>
                </div>
                <div className="hidden sm:block h-5 sm:h-7 w-px bg-amber-500/20" />
                <div className="hidden sm:block">
                  <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-amber-400/75">
                    Fails
                  </div>
                  <div
                    className="text-sm sm:text-xl font-bold leading-none text-amber-100 tabular-nums"
                    data-testid="hud-fails"
                  >
                    {fails}
                  </div>
                </div>
              </div>

              {/* Top-Right: Utility Icon Controls */}
              <div className="game-utility pointer-events-auto flex max-w-[132px] flex-nowrap items-center justify-end gap-1 sm:order-3 sm:max-w-none sm:gap-2">
                <button
                  type="button"
                  data-utility-btn="true"
                  tabIndex={-1}
                  aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                  title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleMute();
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/25 bg-[#12151d]/90 text-amber-200 hover:border-amber-400/60 hover:text-amber-400 transition-colors cursor-pointer"
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  data-utility-btn="true"
                  aria-label={appSettings.language === 'bn' ? `গ্রাফিক্সের মান: ${graphicsQuality}. বদলাতে চাপ দাও` : `Graphics quality: ${graphicsQuality}. Change quality`}
                  title={appSettings.language === 'bn' ? 'গ্রাফিক্সের মান বদলাও' : 'Change Graphics Quality'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    cycleGraphicsMode();
                  }}
                  className="gfx-quality-button hidden h-10 min-w-10 items-center justify-center rounded-lg border border-sky-400/30 bg-[#12151d]/90 px-1.5 text-[9px] font-black tracking-wide text-sky-200 hover:border-sky-300 hover:text-sky-100 transition-colors cursor-pointer sm:flex"
                >
                  GFX {graphicsQuality === 'medium' ? 'MED' : graphicsQuality.toUpperCase()}
                </button>
                <button
                  type="button"
                  data-utility-btn="true"
                  tabIndex={-1}
                  aria-label={appSettings.language === 'bn'
                    ? (uiStatus === 'paused' ? 'গেম চালু করো (P)' : 'বিরতি দাও (P)')
                    : (uiStatus === 'paused' ? 'Resume game (P)' : 'Pause game (P)')}
                  title={appSettings.language === 'bn' ? (uiStatus === 'paused' ? 'আবার শুরু (P)' : 'বিরতি (P)') : (uiStatus === 'paused' ? 'Resume (P)' : 'Pause (P)')}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    togglePause();
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/25 bg-[#12151d]/90 text-amber-200 hover:border-amber-400/60 hover:text-amber-400 transition-colors cursor-pointer"
                >
                  {uiStatus === 'paused' ? (
                    <Play className="w-4 h-4" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  data-utility-btn="true"
                  tabIndex={-1}
                  aria-label={appSettings.language === 'bn' ? 'এই বিষয় আবার শুরু (R)' : 'Restart current subject (R)'}
                  title={appSettings.language === 'bn' ? 'বিষয় আবার শুরু (R)' : 'Restart Current Subject (R)'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    startOrRestartGame();
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/25 bg-[#12151d]/90 text-amber-200 hover:border-amber-400/60 hover:text-amber-400 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-utility-btn="true"
                  tabIndex={-1}
                  aria-label={t('howToPlay')}
                  title={t('howToPlay')}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    openTutorialFromHud();
                  }}
                  className="hidden h-10 w-10 items-center justify-center rounded-lg border border-amber-500/25 bg-[#12151d]/90 text-amber-200 hover:border-amber-400/60 hover:text-amber-400 transition-colors cursor-pointer sm:flex"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-utility-btn="true"
                  tabIndex={-1}
                  aria-label={appSettings.language === 'bn' ? 'শিরোনামে ফিরে যাও' : 'Quit to title'}
                  title={t('backTitle')}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    returnToTitle();
                  }}
                  className="hidden h-10 w-10 items-center justify-center rounded-lg border border-orange-500/30 bg-[#12151d]/90 text-orange-300 hover:border-orange-400 hover:text-orange-200 transition-colors cursor-pointer sm:flex"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Top-Center: Assignment Progress + Noise/Suspicion Meters */}
            <div className="w-full sm:flex-1 sm:max-w-2xl sm:mx-auto sm:order-2">
              <div className="game-progress rounded-lg border border-amber-500/30 bg-[#12151d]/92 px-3 py-2 sm:px-4 sm:py-2.5 shadow-xl">
                <div className="flex items-center justify-between gap-2 sm:gap-4 mb-1.5 sm:mb-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className="text-[11px] sm:text-xs font-semibold tracking-wide text-amber-200/90 truncate">
                      {localizeStageName(activePaperNumber, currentPaperCfg.subjectName)}
                    </span>
                    {currentPaperCfg.isHigherMath && (
                      <span className="rounded border border-red-500/55 bg-red-500/15 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-red-300 shrink-0">
                        Finale
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold tabular-nums shrink-0">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span
                      ref={(el) => {
                        hudRefs.current.timerText = el;
                      }}
                      data-testid="hud-timer"
                      data-urgent="false"
                      className="text-amber-100 data-[urgent=true]:text-red-400"
                    >
                      {currentPaperCfg.timeLimit.toFixed(1)}s
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 items-end">
                  {/* Assignment Progress Bar */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-bold tracking-wider text-amber-300/85">
                        {appSettings.language === 'bn' ? 'লেখার অগ্রগতি' : 'Assignment'}
                      </span>
                      <span
                        ref={(el) => {
                          hudRefs.current.progressText = el;
                        }}
                        className="text-sm font-extrabold leading-none text-amber-400 tabular-nums"
                        data-testid="hud-progress"
                      >
                        0%
                      </span>
                    </div>
                    <div className="relative h-2.5 w-full overflow-hidden rounded-sm bg-[#090b10] border border-white/10">
                      <div
                        className="absolute top-0 bottom-0 right-0 bg-red-500/15 border-l border-red-500/50"
                        style={{ width: `${trapWidthPct}%` }}
                        title={appSettings.language === 'bn' ? 'বিপদের অঞ্চল' : 'Danger Trap Zone'}
                      />
                      <div
                        ref={(el) => {
                          hudRefs.current.progressFill = el;
                        }}
                        className="h-full w-full origin-left bg-amber-500"
                        style={{ transform: 'scaleX(0)' }}
                      />
                    </div>
                  </div>

                  {/* Noise / Suspicion Meter */}
                  <div
                    ref={(el) => {
                      hudRefs.current.noiseBadge = el;
                    }}
                    data-danger="false"
                    data-testid="hud-noise-meter"
                    className="group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-bold tracking-wider text-sky-300/85 group-data-[danger=true]:text-red-400">
                        <span className="sm:hidden">{appSettings.language === 'bn' ? 'শব্দ' : 'Noise'}</span><span className="hidden sm:inline">{appSettings.language === 'bn' ? 'শব্দ / সন্দেহ' : 'Noise / Suspicion'}</span>
                      </span>
                      <span
                        ref={(el) => {
                          hudRefs.current.noiseText = el;
                        }}
                        data-testid="hud-noise"
                        className="text-sm font-extrabold leading-none text-sky-300 group-data-[danger=true]:text-red-400 tabular-nums"
                      >
                        0%
                      </span>
                    </div>
                    <div className="relative h-2.5 w-full overflow-hidden rounded-sm bg-[#090b10] border border-white/10 group-data-[danger=true]:border-red-500/60">
                      {/* High-Suspicion Danger Threshold Line */}
                      <div
                        className="absolute top-0 bottom-0 right-0 bg-red-500/15 border-l border-red-500/65"
                        style={{ width: `${100 - NOISE_DANGER_THRESHOLD}%` }}
                        title={appSettings.language === 'bn' ? '৭৫% এর বেশি হলে স্যার শুনতে পায়' : 'Sir Hears Above 75%'}
                      />
                      <div
                        ref={(el) => {
                          hudRefs.current.noiseFill = el;
                        }}
                        className="h-full w-full origin-left bg-sky-400"
                        style={{ transform: 'scaleX(0)' }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Compact Sir Cue + Feint Bait + Close Call + Heartbeat */}
              <div className="mt-2 flex flex-col items-center gap-1 sm:gap-2">
                {/* Sir Mind-Game Feint / Drowsy Snort Cue */}
                <div
                  data-testid="hud-feint-cue"
                  data-visible="false"
                  style={{ display: 'none' }}
                  className="items-center justify-center"
                >
                  <div className="rounded-md border border-amber-400/50 bg-[#1b160c]/95 px-3 py-1 text-xs font-bold tracking-wider uppercase text-amber-300 shadow">
                    <span
                    >
                      Sir Fake-Out! Stay Sharp!
                    </span>
                  </div>
                </div>

                {/* Higher Math 99% -> 82% Slip Trap Banner */}
                <div
                  data-testid="hud-higher-math-slip"
                  data-visible="false"
                  style={{ display: 'none' }}
                  className="items-center justify-center"
                >
                  <div className="rounded-lg border-2 border-red-500/85 bg-[#240b10]/95 px-4 py-1.5 shadow-[0_0_28px_rgba(239,68,68,0.45)]">
                    <span
                      className="text-xs font-black tracking-wide text-red-200"
                    >
                      Higher Math-er formula bhul! 82% e abar hisab koro!
                    </span>
                  </div>
                </div>

                {/* Close Call Risk Bonus Popup */}
                <div
                  data-testid="hud-close-call"
                  data-visible="false"
                  style={{ display: 'none' }}
                  className="items-center justify-center"
                >
                  <div
                    className="inline-flex items-center gap-2 rounded-lg border border-amber-400/80 bg-[#1e170a]/95 px-3.5 py-1.5 shadow-[0_0_24px_rgba(245,158,11,0.35)] will-change-transform"
                  >
                    <span
                      className="text-xs font-black tracking-[0.14em] uppercase text-amber-300 tabular-nums"
                    >
                      CLOSE CALL! +Bonus (+4% · +250 PTS)
                    </span>
                  </div>
                </div>

                {/* Visual Heartbeat Monitor HUD (only visible > 80% progress) */}
                <div
                  ref={(el) => {
                    hudRefs.current.heartbeatWrap = el;
                  }}
                  data-testid="hud-heartbeat"
                  data-visible="false"
                  style={{ display: 'none' }}
                  className="items-center justify-center"
                >
                  <div
                    ref={(el) => {
                      hudRefs.current.heartbeatCard = el;
                    }}
                    data-testid="hud-heartbeat-card"
                    style={{ transform: 'scale(1)' }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/75 bg-[#1c0d12]/95 px-2 py-1 shadow-[0_0_16px_rgba(239,68,68,0.28)] will-change-transform sm:gap-2.5 sm:px-3.5 sm:py-1.5 sm:shadow-[0_0_24px_rgba(239,68,68,0.35)]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4 shrink-0 text-red-500 sm:h-5 sm:w-5"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                    </svg>
                    <svg
                      viewBox="0 0 64 20"
                      className="h-3 w-10 shrink-0 text-red-400 sm:h-4 sm:w-14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="0,11 14,11 19,4 24,17 29,2 34,15 39,11 64,11" />
                    </svg>
                    <span
                      ref={(el) => {
                        hudRefs.current.heartbeatBpm = el;
                      }}
                      data-testid="hud-heartbeat-bpm"
                      className="text-[10px] font-black uppercase tracking-[0.08em] text-red-300 tabular-nums sm:text-xs sm:tracking-[0.12em]"
                    >
                      83 BPM
                    </span>
                  </div>
                </div>

                {/* Active Silent Gel, Focus Combo & Chalk Toss Indicators */}
                <div className="flex flex-wrap items-center justify-center gap-1">
                  <span
                    ref={(el) => {
                      hudRefs.current.comboBadge = el;
                    }}
                    style={{ display: 'none' }}
                    className="items-center rounded-md border border-amber-400/75 bg-[#201608]/95 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300 shadow sm:px-2.5 sm:py-1 sm:text-[11px]"
                  >
                    FOCUS COMBO x1.5
                  </span>
                  <span
                    style={{ display: 'none' }}
                    className="items-center gap-1.5 rounded-md border border-cyan-400/70 bg-[#0b1b24]/95 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-cyan-300 shadow"
                  >
                    SILENT GEL 8.0s
                  </span>
                </div>

                <div
                  style={{ display: 'none' }}
                  className="items-center justify-center rounded-md border border-emerald-400/75 bg-[#0b1f17]/95 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-emerald-300 shadow"
                >
                  Chalk Toss! Sir Distracted!
                </div>
              </div>
            </div>

            {/* Top-Right utility controls moved into mobile Row 1 above */}
          </div>

          {/* Subtle Left-Edge Classroom Distraction Prompt */}
          <div
            data-testid="hud-distraction"
            data-visible="false"
            style={{ display: 'none' }}
            className="pointer-events-none fixed left-2 bottom-24 max-w-[145px] sm:bottom-auto sm:left-5 sm:top-1/2 sm:-translate-y-1/2 sm:max-w-[230px]"
          >
            <div className="rounded-lg border border-sky-400/30 bg-[#0f1623]/85 px-2 py-1.5 sm:px-3.5 sm:py-2.5 shadow-lg">
              <div className="hidden text-[9px] sm:block sm:text-[10px] font-bold tracking-wider uppercase text-sky-300/80 mb-0.5">
                Classroom Distraction
              </div>
              <span
                className="text-[10px] sm:text-xs font-medium text-sky-100 leading-snug block"
              />
            </div>
          </div>

          {/* Bottom Power-Ups + Mobile Touch Hold Pad + Desktop Hint */}
          <div className="flex flex-col items-center gap-2 pb-1">
            {(savedStats.inventory.chalkToss > 0 ||
              savedStats.inventory.silentGel > 0) && (
              <div className="pointer-events-auto flex items-center justify-center gap-2">
                {savedStats.inventory.chalkToss > 0 && (
                  <button
                    type="button"
                    data-utility-btn="true"
                    data-testid="use-chalk-toss-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleUsePowerUp('chalkToss');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-[#0d1f17]/92 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/20 shadow-lg cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    Chalk Toss ({savedStats.inventory.chalkToss})
                    <span className="hidden sm:inline text-[10px] opacity-75">
                      [Q]
                    </span>
                  </button>
                )}
                {savedStats.inventory.silentGel > 0 && (
                  <button
                    type="button"
                    data-utility-btn="true"
                    data-testid="use-silent-gel-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleUsePowerUp('silentGel');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/60 bg-[#0b1b24]/92 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/20 shadow-lg cursor-pointer"
                  >
                    <VolumeOff className="w-3.5 h-3.5 text-cyan-400" />
                    Silent Gel ({savedStats.inventory.silentGel})
                    <span className="hidden sm:inline text-[10px] opacity-75">
                      [E]
                    </span>
                  </button>
                )}
              </div>
            )}
            <div className="touch-hold-control w-full max-w-xs px-2">
              <button
                type="button"
                ref={(el) => {
                  hudRefs.current.mobileHoldPad = el;
                }}
                aria-label="Press and hold to peek at the notebook and copy"
                aria-pressed="false"
                data-holding="false"
                data-testid="mobile-hold-pad"
                className="pointer-events-auto min-h-14 w-full touch-none select-none rounded-xl border-2 border-amber-400/60 bg-[#12151d]/90 px-3 py-3 text-center text-xs font-black uppercase tracking-[0.1em] text-amber-100 shadow-[0_0_24px_rgba(245,158,11,0.25)] transition-colors active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 data-[holding=true]:border-emerald-400 data-[holding=true]:bg-emerald-500/25 data-[holding=true]:text-emerald-200 data-[holding=true]:shadow-[0_0_28px_rgba(16,185,129,0.4)] cursor-pointer"
              >
                {appSettings.language === 'bn' ? 'চেপে ধরে উঁকি দাও · থামতে ছেড়ে দাও' : 'PRESS & HOLD TO PEEK + COPY · RELEASE TO STOP'}
              </button>
            </div>
            <p className="desktop-control-hint hidden sm:block rounded px-3 py-0.5 bg-[#0b0d12]/70 text-xs font-medium tracking-[0.12em] uppercase text-amber-100/80">
              {appSettings.language === 'bn' ? 'Space বা মাউস চেপে খাতা দেখো · থামতে ছেড়ে দাও · R আবার শুরু' : 'Hold Space or Left-Click to Peek & Copy · Release to Freeze · R Instant Restart'}
            </p>
          </div>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {uiStatus === 'title' && (
        <div className="fixed inset-0 overflow-y-auto overscroll-contain flex flex-col justify-between gap-4 p-4 sm:p-8 bg-gradient-to-b from-[#0b0d12]/80 via-transparent to-[#0b0d12]/85">
          <div className="flex items-center justify-between gap-4">
            {/* Persistent Career Summary (clean unboxed typographic row) */}
            <div
              className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-xs text-amber-100/80 tabular-nums sm:flex"
              data-testid="title-career-stats"
            >
              <span>
                {appSettings.language === 'bn' ? 'সেরা টানা জয়:' : 'Best Streak:'}{' '}
                <strong className="text-amber-300 font-bold" data-testid="stat-best-streak">
                  {savedStats.bestStreak}
                </strong>
              </span>
              <span aria-hidden="true" className="text-amber-500/40">
                ·
              </span>
              <span>
                {appSettings.language === 'bn' ? 'সেরা ব্যর্থতার অগ্রগতি:' : 'Best Fail %:'}{' '}
                <strong className="text-amber-200 font-bold" data-testid="stat-best-fail">
                  {savedStats.highestFailedProgress}%
                </strong>
              </span>
              <span aria-hidden="true" className="text-amber-500/40">
                ·
              </span>
              <span>
                {appSettings.language === 'bn' ? 'শেষ করা খাতা:' : 'Papers Done:'}{' '}
                <strong className="text-emerald-300 font-bold" data-testid="stat-papers-done">
                  {savedStats.totalPapersCompleted}
                </strong>
              </span>
              <span aria-hidden="true" className="text-amber-500/40">
                ·
              </span>
              <span>
                {appSettings.language === 'bn' ? 'ধরা পড়া:' : 'Total Caught:'}{' '}
                <strong className="text-red-300 font-bold" data-testid="stat-total-caught">
                  {savedStats.totalCaught}
                </strong>
              </span>
              <span aria-hidden="true" className="text-amber-500/40">
                ·
              </span>
              <span>
                {appSettings.language === 'bn' ? 'পয়েন্ট:' : 'Points:'}{' '}
                <strong className="text-amber-400 font-bold" data-testid="stat-total-points">
                  {savedStats.totalPoints}
                </strong>
              </span>
            </div>

            <div className="min-w-0 text-[11px] font-semibold tabular-nums text-amber-100/75 sm:hidden">
              {appSettings.language === 'bn' ? 'সেরা জয়' : 'Best streak'} <strong className="text-amber-300">{savedStats.bestStreak}</strong>
              <span className="mx-1.5 text-amber-500/40">·</span>
              <strong className="text-amber-300">{savedStats.totalPoints.toLocaleString()} pts</strong>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!confirmResetStats ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetStats(true)}
                  className="px-3 py-2 rounded-lg border border-white/10 bg-[#12151d]/85 text-xs font-medium text-amber-100/65 hover:text-amber-200 hover:border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {appSettings.language === 'bn' ? 'সব হিসাব মুছো' : 'Reset Stats'}
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="confirm-reset-stats"
                    onClick={handleResetSavedStats}
                    className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {appSettings.language === 'bn' ? 'নিশ্চিত করো' : 'Confirm Reset'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetStats(false)}
                    className="px-2.5 py-2 rounded-lg border border-white/15 bg-[#12151d]/90 text-xs text-amber-100/80 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {appSettings.language === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                </div>
              )}

              <button
                type="button"
                tabIndex={-1}
                aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/30 bg-[#12151d]/90 text-amber-200 hover:border-amber-400 hover:text-amber-400 transition-colors cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Title Lockup + 6-Subject Selector */}
          <div className="max-w-3xl my-auto">
            <h1 className="sr-only">
              Sir Ghurlei Shesh! — 3D Classroom Stealth Game
            </h1>
            <svg
              viewBox="0 0 640 160"
              className="w-full max-w-[530px] mb-3 drop-shadow-[0_6px_18px_rgba(0,0,0,0.9)]"
              role="img"
              aria-label="6-Subject Exam Escape: Higher Math Finale"
            >
              <path
                d="M10 14 L628 14 L620 144 L16 148 Z"
                fill="rgba(16, 22, 28, 0.9)"
                stroke="#d97706"
                strokeWidth="3"
              />
              <path
                d="M20 24 L616 24 L610 134 L24 137 Z"
                fill="none"
                stroke="rgba(251, 191, 36, 0.35)"
                strokeWidth="1.5"
                strokeDasharray="6 5"
              />
              <g transform="translate(34, 34)">
                <rect
                  x="0"
                  y="6"
                  width="24"
                  height="15"
                  rx="3"
                  fill="#0f172a"
                  stroke="#fbbf24"
                  strokeWidth="2.5"
                />
                <rect
                  x="30"
                  y="6"
                  width="24"
                  height="15"
                  rx="3"
                  fill="#0f172a"
                  stroke="#fbbf24"
                  strokeWidth="2.5"
                />
                <line
                  x1="24"
                  y1="12"
                  x2="30"
                  y2="12"
                  stroke="#fbbf24"
                  strokeWidth="2.5"
                />
                <line
                  x1="4"
                  y1="11"
                  x2="12"
                  y2="11"
                  stroke="#38bdf8"
                  strokeWidth="2"
                />
                <line
                  x1="34"
                  y1="11"
                  x2="42"
                  y2="11"
                  stroke="#38bdf8"
                  strokeWidth="2"
                />
              </g>
              <text
                x="104"
                y="55"
                fill="#fbbf24"
                fontSize="13.5"
                fontWeight="700"
                letterSpacing="3"
                fontFamily="system-ui, sans-serif"
              >
                SIR GHURLEI SHESH · HIGHER MATH FINALE
              </text>
              <text
                x="34"
                y="112"
                fill="#fef3c7"
                fontSize="39"
                fontWeight="900"
                letterSpacing="0.5"
                fontFamily="Georgia, serif"
              >
                6-SUBJECT EXAM ESCAPE
              </text>
            </svg>

            <p className="text-sm sm:text-base text-amber-100/85 max-w-xl mb-4 leading-relaxed drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              {t('introDescription')}
            </p>

            <NewYearBanner bengali={appSettings.language === 'bn'} />
            <a
              href="https://bengallaunch.com/p/sirghurleishesh"
              target="_blank"
              rel="noopener noreferrer"
              className="mb-4 inline-block rounded focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <img
                src="/bengallaunch-badge.svg"
                alt="Featured on BengalLaunch"
                width={260}
                height={56}
                className="h-[56px] w-[260px] max-w-full object-contain"
              />
            </a>

            <UpdateGameButton bengali={appSettings.language === 'bn'} />

            {gameNotice && (
              <aside role="status" className="mb-4 max-w-xl rounded-xl border border-sky-300/25 bg-[#101a24]/90 px-3.5 py-3 shadow-lg shadow-black/20">
                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em] text-sky-200/85"><Bell className="h-3.5 w-3.5" /> {appSettings.language === 'bn' ? 'নোটিশ বোর্ড' : 'Notice Board'}</div>
                <h2 className="mt-1 text-sm font-black text-amber-100">{gameNotice.title}</h2>
                <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/75">{gameNotice.message}</p>
              </aside>
            )}

            {/* Required Player Nameplate Input */}
            <div className="mb-4 max-w-md">
              <label
                htmlFor="player-name-input"
                className="block text-xs font-bold uppercase tracking-wider text-amber-300/90 mb-1.5"
              >
                {t('nameplate')}
              </label>
              <input
                ref={playerNameInputRef}
                id="player-name-input"
                data-testid="player-name-input"
                type="text"
                maxLength={MAX_STUDENT_NAME_LENGTH}
                value={playerName}
                onChange={(e) => handlePlayerNameChange(e.target.value)}
                placeholder={appSettings.language === 'bn' ? 'শিক্ষার্থী' : 'STUDENT'}
                aria-invalid={nameError ? 'true' : 'false'}
                className={`w-full rounded-lg border px-3.5 py-2.5 text-sm font-bold tracking-wide bg-[#10131c]/95 text-amber-50 placeholder:text-amber-200/35 placeholder:font-normal focus:outline-none transition-colors ${
                  nameError
                    ? 'border-red-500 focus:border-red-400'
                    : isValidPlayerName(playerName)
                    ? 'border-emerald-400/60 focus:border-emerald-300'
                    : 'border-amber-500/40 focus:border-amber-400'
                }`}
              />
              <p className="mt-1.5 text-[10px] leading-relaxed text-amber-100/50">
                {appSettings.language === 'bn'
                  ? 'এই নাম, স্কোর ও পৌঁছানো বিষয় লিডারবোর্ডে সবার জন্য দেখা যাবে।'
                  : 'This name, your score, and stage reached will be public on the leaderboard.'}
              </p>
              {nameError && (
                <p
                  data-testid="player-name-error"
                  role="alert"
                  className="mt-1.5 inline-block rounded border border-red-500/45 bg-[#1b0b0f]/95 px-2.5 py-1 text-xs font-bold text-red-300 shadow"
                >
                  {nameError}
                </p>
              )}
            </div>

            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-stretch sm:gap-3">
              <button
                type="button"
                data-start="true"
                aria-disabled="false"
                onClick={startFromTitle}
                className="col-span-2 w-full min-w-0 justify-center rounded-lg bg-amber-500 px-4 py-3.5 text-center text-base font-extrabold uppercase tracking-wide text-[#0b0d12] shadow-[0_6px_24px_rgba(245,158,11,0.35)] transition-colors hover:bg-amber-400 active:translate-y-px cursor-pointer sm:col-span-1 sm:w-auto sm:shrink-0 sm:px-7"
              >
                {t('enterHall')}
              </button>

              <button
                type="button"
                data-testid="open-cosmetics-btn"
                onClick={() => setShowLoadout(true)}
                className="inline-flex w-full min-w-0 items-center justify-center gap-2 px-4 py-3.5 rounded-lg border border-amber-500/35 bg-[#12151d]/92 hover:border-amber-400 text-amber-100 font-bold text-sm text-center whitespace-normal transition-colors cursor-pointer sm:w-auto sm:shrink-0 sm:px-5"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-400" />
                {appSettings.language === 'bn' ? `ডেস্ক স্টোর (${availablePoints.toLocaleString()} পয়েন্ট)` : `Desk Store (${availablePoints.toLocaleString()} PTS)`}
              </button>

              <button
                type="button"
                data-testid="open-leaderboard-btn"
                onClick={() => openLeaderboard()}
                className="inline-flex w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-sky-400/35 bg-[#101a24]/95 px-4 py-3.5 text-center text-sm font-extrabold text-sky-100 transition-colors hover:border-sky-300 hover:bg-sky-900/45 cursor-pointer sm:w-auto sm:shrink-0"
              >
                <Trophy className="h-4 w-4 text-amber-300" /> {t('leaderboard')}
              </button>

              <button
                type="button"
                aria-expanded={titleMoreOpen}
                onClick={() => setTitleMoreOpen((open) => !open)}
                className="col-span-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#12151d]/80 px-4 py-2 text-center text-xs font-bold text-amber-100/80 transition-colors hover:border-amber-400/50 sm:hidden"
              >
                <MoreHorizontal className="h-4 w-4" /> {titleMoreOpen ? (appSettings.language === 'bn' ? 'কম দেখাও' : 'Less') : t('more')}
              </button>

              <div className={`${titleMoreOpen ? 'grid' : 'hidden'} col-span-2 grid-cols-2 gap-2 sm:contents`}>
              <button
                type="button"
                data-testid="open-tutorial-btn"
                onClick={() => setShowTutorial(true)}
                className="inline-flex w-full min-w-0 items-center justify-center gap-2 px-4 py-3.5 rounded-lg border border-white/15 bg-[#12151d]/85 hover:border-amber-400/60 text-amber-100/90 font-bold text-sm text-center whitespace-normal transition-colors cursor-pointer sm:w-auto sm:shrink-0"
              >
                <HelpCircle className="w-4 h-4 text-sky-400" />
                {t('howToPlay')}
              </button>

              <button
                type="button"
                data-testid="open-settings-btn"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#12151d]/85 px-4 py-3.5 text-center text-sm font-bold text-amber-100/90 transition-colors hover:border-amber-400/60 cursor-pointer sm:w-auto sm:shrink-0"
              >
                <Settings2 className="h-4 w-4 text-sky-300" /> {t('settings')}
              </button>
              <button
                type="button"
                data-testid="open-achievements-btn"
                onClick={() => setAchievementsOpen(true)}
                className="inline-flex w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-amber-400/25 bg-[#17150f]/90 px-4 py-3.5 text-center text-sm font-bold text-amber-100 transition-colors hover:border-amber-300 cursor-pointer sm:w-auto sm:shrink-0"
              >
                <Award className="h-4 w-4 text-amber-300" /> {t('achievements')} ({Object.keys(achievementProgress.unlockedAt).length}/{ACHIEVEMENTS.length})
              </button>
              <button
                type="button"
                data-testid="open-feedback-btn"
                onClick={() => { setFeedbackError(''); setFeedbackMessage(''); setFeedbackOpen(true); }}
                className="inline-flex w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-emerald-400/25 bg-[#101a16]/90 px-4 py-3.5 text-center text-sm font-bold text-emerald-100 transition-colors hover:border-emerald-300 cursor-pointer sm:w-auto sm:shrink-0"
              >
                <MessageSquareText className="h-4 w-4" /> {t('feedback')}
              </button>
              </div>
            </div>
            <p className="mt-3 max-w-xl text-center text-[11px] leading-relaxed text-amber-100/65 sm:text-left">
              {appSettings.language === 'bn'
                ? 'দ্রুত নিয়ম: বড় বোতাম বা Space চেপে লিখো; স্যার ঘুরলে ছেড়ে দাও। অ্যাকাউন্ট লাগবে না।'
                : 'Quick controls: hold the on-screen button or Space to copy; release when Sir turns. No account needed.'}
            </p>
            <p data-testid="local-career-stats" className="mt-2 text-center text-[11px] font-semibold tabular-nums text-emerald-100/75 sm:text-left">
              {appSettings.language === 'bn'
                ? `তোমার রান ${localCareerStats.runsStarted} · সেরা ৬/৬ স্কোর ${localCareerStats.bestEscapeScore.toLocaleString()}${localCareerStats.bestClearTime ? ` · দ্রুততম ${localCareerStats.bestClearTime.toFixed(1)}s` : ''} · শুধু এই ডিভাইসে সেভ`
                : `Your runs ${localCareerStats.runsStarted} · Best 6/6 score ${localCareerStats.bestEscapeScore.toLocaleString()}${localCareerStats.bestClearTime ? ` · Fastest ${localCareerStats.bestClearTime.toFixed(1)}s` : ''} · Saved only on this device`}
            </p>
            <p
              role="status"
              data-testid="offline-status"
              className={`mt-1 text-center text-[10px] font-semibold sm:text-left ${offlineReady ? 'text-emerald-300/80' : 'text-amber-100/55'}`}
            >
              {offlineReady
                ? isOnline
                  ? (appSettings.language === 'bn' ? '✓ অফলাইন খেলা প্রস্তুত' : '✓ Offline play is ready on this device')
                  : (appSettings.language === 'bn' ? 'অফলাইন মোড · এই ডিভাইসে সেভ' : 'Offline mode · saved on this device')
                : isOnline
                  ? (appSettings.language === 'bn' ? 'অফলাইন খেলা তৈরি হচ্ছে… একটু অপেক্ষা করো' : 'Preparing offline play… keep this page open briefly')
                  : (appSettings.language === 'bn' ? 'অফলাইন খেলার জন্য একবার ইন্টারনেটে যুক্ত হও' : 'Connect once to prepare offline play')}
            </p>
          </div>

          {/* Flat bottom control hint */}
          <div className="text-center">
            <p className="mx-auto max-w-3xl text-[10px] leading-relaxed font-medium tracking-[0.08em] sm:text-xs sm:tracking-[0.14em] uppercase text-amber-100/65">
              {appSettings.language === 'bn' ? 'Space বা মাউস চেপে খাতা দেখো · থামতে ছেড়ে দাও · R আবার শুরু · M সাউন্ড' : 'Hold Space or Left-Click to Peek & Copy · Release to Freeze · R Instant Restart · M Mute'}
            </p>
          </div>
        </div>
      )}

      {/* DESK STORE & UNLOCKABLE 3D COSMETICS MODAL */}
      {uiStatus === 'title' && showLoadout && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#090b10]/80 p-4 z-20">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={appSettings.language === 'bn' ? 'ডেস্ক স্টোর ও সাজসজ্জা' : 'Desk Store & Loadout'}
            data-testid="cosmetics-modal"
            className="w-full max-w-2xl rounded-xl border border-amber-500/35 bg-[#12151d] p-6 shadow-2xl max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <h2 className="text-xl font-extrabold text-amber-100">
                  {appSettings.language === 'bn' ? 'ডেস্ক স্টোর ও সাজসজ্জা' : 'Desk Store & Loadout'}
                </h2>
                <p className="text-xs text-amber-200/70 tabular-nums mt-0.5">
                  {appSettings.language === 'bn' ? 'খরচযোগ্য পয়েন্ট:' : 'Spendable Balance:'}{' '}
                  <strong className="text-emerald-300">
                    {availablePoints.toLocaleString()} PTS
                  </strong>{' '}
                  · {appSettings.language === 'bn' ? `মোট অর্জিত: ${savedStats.totalPoints.toLocaleString()} পয়েন্ট — বিষয় শেষ ও bonus থেকে পয়েন্ট পাও!` : `Career: ${savedStats.totalPoints.toLocaleString()} PTS — clears & close calls pay real points!`}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setShowLoadout(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-amber-100/80 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5 mt-5">
              <section className="rounded-xl border border-sky-400/25 bg-gradient-to-br from-sky-950/35 to-[#0d1016] p-3 sm:p-4" aria-labelledby="store-mission-title">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-sky-300/80">{appSettings.language === 'bn' ? 'ক্যারিয়ার কন্ট্রাক্ট' : 'CAREER CONTRACTS'}</p>
                    <h3 id="store-mission-title" className="mt-0.5 text-sm font-black text-sky-100">{appSettings.language === 'bn' ? 'মিশন বোর্ড' : 'Mission Board'}</h3>
                    <p className="mt-1 text-[10px] leading-relaxed text-sky-100/55">{appSettings.language === 'bn' ? 'মিশন একবারই claim করা যাবে · কোনো daily reset নেই' : 'One-time career missions · no daily reset'}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-sky-300/20 bg-sky-300/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-sky-100/70">
                    {storeMissionClaims.length}/{STORE_MISSIONS.length} {appSettings.language === 'bn' ? 'সম্পন্ন' : 'CLAIMED'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {STORE_MISSIONS.map((mission, index) => {
                    const progress = getStoreMissionProgress(mission, savedStats, localCareerStats);
                    const claimed = storeMissionClaims.includes(mission.id);
                    const complete = progress >= mission.target;
                    const progressPercent = Math.min(100, (progress / mission.target) * 100);
                    return (
                      <article key={mission.id} className={`rounded-lg border p-3 ${claimed ? 'border-emerald-500/20 bg-emerald-950/15' : complete ? 'border-amber-300/35 bg-amber-400/5' : 'border-white/8 bg-black/15'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-sky-300/60">{appSettings.language === 'bn' ? `মিশন ${index + 1}` : `MISSION ${String(index + 1).padStart(2, '0')}`}</p>
                            <h4 className="truncate text-xs font-extrabold text-amber-50">{appSettings.language === 'bn' ? mission.titleBn : mission.title}</h4>
                          </div>
                          <span className="shrink-0 text-[10px] font-black tabular-nums text-amber-300">+{mission.reward.toLocaleString()} PTS</span>
                        </div>
                        <p className="mt-1 min-h-7 text-[10px] leading-snug text-white/55">{appSettings.language === 'bn' ? mission.descriptionBn : mission.description}</p>
                        <div className="mt-2 flex items-center justify-between gap-2 text-[9px] font-bold tabular-nums">
                          <span className="text-white/55">{appSettings.language === 'bn' ? 'অগ্রগতি' : 'PROGRESS'} · {progress}/{mission.target}</span>
                          <button
                            type="button"
                            disabled={!complete || claimed}
                            onClick={() => handleClaimStoreMission(mission)}
                            className={`rounded-md px-2 py-1 text-[9px] font-black uppercase tracking-wider transition-colors ${claimed ? 'cursor-default bg-emerald-500/10 text-emerald-300/60' : complete ? 'bg-amber-400 text-[#17130a] hover:bg-amber-300' : 'cursor-not-allowed bg-white/5 text-white/30'}`}
                          >
                            {claimed ? (appSettings.language === 'bn' ? 'পাওয়া হয়েছে' : 'CLAIMED') : complete ? (appSettings.language === 'bn' ? 'পুরস্কার নাও' : 'CLAIM') : (appSettings.language === 'bn' ? 'চলছে' : 'IN PROGRESS')}
                          </button>
                        </div>
                        <div
                          className="mt-1.5 h-1 overflow-hidden rounded-full bg-black/45"
                          role="progressbar"
                          aria-label={`${mission.title} progress`}
                          aria-valuemin={0}
                          aria-valuemax={mission.target}
                          aria-valuenow={progress}
                        >
                          <div className={`h-full rounded-full transition-[width] duration-300 ${claimed ? 'bg-emerald-400/60' : complete ? 'bg-amber-300' : 'bg-sky-400/70'}`} style={{ width: `${progressPercent}%` }} />
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300/90 mb-2.5">
                  {appSettings.language === 'bn' ? 'পরীক্ষার সরঞ্জাম' : 'Active Exam Tools (Consumables)'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {POWER_UP_ITEMS.map((pu) => {
                    const qty = savedStats.inventory[pu.id] ?? 0;
                    const maxed = qty >= pu.maxStack;
                    const canBuy = !maxed && availablePoints >= pu.price;
                    return (
                      <button
                        key={pu.id}
                        type="button"
                        disabled={!canBuy}
                        data-testid={`buy-powerup-${pu.id}`}
                        onClick={() => handleBuyPowerUp(pu.id)}
                        className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                          maxed
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100 cursor-default'
                            : canBuy
                            ? 'border-emerald-400/55 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20 cursor-pointer'
                            : 'border-white/10 bg-[#0d1016] text-white/40 cursor-not-allowed'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            {pu.name}{' '}
                            <span className="text-[10px] font-semibold text-amber-300">
                              ({qty}/{pu.maxStack})
                            </span>
                          </div>
                          <div className="text-[11px] opacity-75 truncate">
                            {pu.description}
                          </div>
                        </div>
                        {maxed ? (
                          <span className="text-[10px] font-extrabold uppercase text-emerald-300 shrink-0">
                            {appSettings.language === 'bn' ? 'সর্বোচ্চ' : 'Max'}
                          </span>
                        ) : canBuy ? (
                          <span className="rounded bg-emerald-500 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#07150f] shrink-0">
                            {pu.price} PTS
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-white/40 shrink-0">
                            {pu.price} PTS
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {[
                {
                  title: appSettings.language === 'bn' ? 'কলমের ধরন' : 'Pen Style',
                  category: 'pen' as const,
                  items: PEN_STYLES,
                  equippedId: savedStats.equipped.penId,
                },
                {
                  title: appSettings.language === 'bn' ? 'খাতার মলাট' : 'Notebook Cover',
                  category: 'cover' as const,
                  items: COVER_STYLES,
                  equippedId: savedStats.equipped.coverId,
                },
                {
                  title: appSettings.language === 'bn' ? 'ডেস্ক সঙ্গী' : 'Desk Companion',
                  category: 'deskItem' as const,
                  items: DESK_ITEMS,
                  equippedId: savedStats.equipped.deskItemId,
                },
              ].map((group) => (
                <div key={group.category}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300/85 mb-2.5">
                    {group.title}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {group.items.map((item) => {
                      const owned = isCosmeticOwned(
                        item,
                        savedStats.purchasedCosmeticIds
                      );
                      const affordable = canAffordCosmetic(
                        item,
                        availablePoints,
                        savedStats.purchasedCosmeticIds
                      );
                      const equipped = owned && group.equippedId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!owned && !affordable}
                          data-testid={`cosmetic-${item.id}`}
                          onClick={() => {
                            if (owned) {
                              handleEquipCosmetic(group.category, item.id);
                            } else if (affordable) {
                              handleBuyCosmetic(item);
                            }
                          }}
                          className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                            equipped
                              ? 'border-amber-400 bg-amber-500/15 text-amber-100 cursor-pointer'
                              : owned
                              ? 'border-white/15 bg-[#171b26] text-amber-100/90 hover:border-amber-400/50 cursor-pointer'
                              : affordable
                              ? 'border-emerald-400/55 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20 cursor-pointer'
                              : 'border-white/10 bg-[#0d1016] text-white/40 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="h-5 w-5 rounded shrink-0 border border-white/20"
                              style={{ backgroundColor: item.swatchCss }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">
                                {item.name}
                              </div>
                              <div className="text-[11px] opacity-75 truncate">
                                {owned
                                  ? item.description
                                  : appSettings.language === 'bn' ? `দাম: ${item.unlockPoints.toLocaleString()} পয়েন্ট` : `Price: ${item.unlockPoints.toLocaleString()} PTS`}
                              </div>
                            </div>
                          </div>
                          {equipped ? (
                            <Check className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : owned ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80 shrink-0">
                              {appSettings.language === 'bn' ? 'লাগাও' : 'Equip'}
                            </span>
                          ) : affordable ? (
                            <span className="rounded bg-emerald-500 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#07150f] shrink-0">
                              {appSettings.language === 'bn' ? 'কিনো' : 'Buy'}
                            </span>
                          ) : (
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* QUICK TUTORIAL & CONTROLS GUIDE MODAL */}
      {showTutorial && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#090b10]/85 p-4 z-30">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="How to Play"
            data-testid="tutorial-modal"
            className="w-full max-w-xl rounded-xl border border-amber-500/45 bg-[#12151d] p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            {isFirstRunTutorial ? (
              <div className="mx-auto max-w-md text-center">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">{t('step')} {tutorialStep + 1}/3</span>
                  <button type="button" onClick={closeTutorialAndPlay} className="text-xs font-bold text-amber-100/60 underline underline-offset-4">{t('skip')}</button>
                </div>
                <div className="mb-3 flex justify-center gap-1.5" aria-hidden="true">
                  {[0, 1, 2].map((step) => <span key={step} className={`h-1.5 w-8 rounded-full ${tutorialStep >= step ? 'bg-amber-400' : 'bg-white/15'}`} />)}
                </div>
                <div className="mb-3 text-4xl" aria-hidden="true">{tutorialStep === 0 ? '✍️' : tutorialStep === 1 ? '📊' : '👀'}</div>
                <h2 className="text-xl font-black text-amber-50">
                  {t(tutorialStep === 0 ? 'tutorialHoldTitle' : tutorialStep === 1 ? 'tutorialMeterTitle' : 'tutorialSirTitle')}
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-amber-100/75">
                  {t(tutorialStep === 0 ? 'tutorialHoldBody' : tutorialStep === 1 ? 'tutorialMeterBody' : 'tutorialSirBody')}
                </p>
                {tutorialStep === 0 && (
                  <div className="mt-5 rounded-xl border border-emerald-400/25 bg-emerald-400/5 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/80">{appSettings.language === 'bn' ? 'অনুশীলন বোতাম' : 'Practice button'}</p>
                    <button type="button" onPointerDown={(event) => { event.currentTarget.dataset.pressed = 'true'; }} onPointerUp={(event) => { event.currentTarget.dataset.pressed = 'false'; }} onPointerLeave={(event) => { event.currentTarget.dataset.pressed = 'false'; }} className="mt-2 min-h-12 w-full rounded-lg border border-emerald-300/45 bg-emerald-400/15 px-3 text-xs font-black text-emerald-100 active:bg-emerald-300/30">{appSettings.language === 'bn' ? 'চেপে ধরো, তারপর ছেড়ে দাও' : 'Hold, then release'}</button>
                  </div>
                )}
                <button type="button" data-testid="tutorial-start-btn" onClick={advanceFirstRunTutorial} className="mt-5 min-h-12 w-full rounded-lg bg-amber-400 px-4 py-3 text-sm font-extrabold text-[#11151d]">
                  {tutorialStep < 2 ? t('next') : t('begin')}
                </button>
              </div>
            ) : (
            <>
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">
                  {appSettings.language === 'bn' ? 'পরীক্ষার দ্রুত গাইড' : 'Quick Exam Guide'}
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-amber-100">
                  {appSettings.language === 'bn' ? 'কীভাবে খেলবে — নিয়ম ও কন্ট্রোল' : 'How to Play — Rules & Controls'}
                </h2>
              </div>
              <button
                type="button"
                data-utility-btn="true"
                aria-label="Close Tutorial"
                onClick={closeTutorialAndPlay}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-amber-100/80 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 text-left">
              <div className="rounded-lg border border-emerald-500/30 bg-[#0d1613] p-3.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 mb-1">
                  {appSettings.language === 'bn' ? '১. চেপে ধরে লেখো · স্যার ঘুরলে ছেড়ে দাও' : '1. Hold to Copy · Release to Freeze'}
                </div>
                <p className="text-xs text-amber-100/80 leading-relaxed">
                  {appSettings.language === 'bn' ? <><strong>Space / মাউস / টাচ</strong> চেপে ধরে Jubayer-এর খাতা দেখে লেখো। ছাড়লেই থামবে।</> : <>Hold <strong>Space / Left-Click / Touch</strong> to peek and copy from the notebook. Release to stop.</>}
                </p>
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-[#18140c] p-3.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-1">
                  {appSettings.language === 'bn' ? '২. স্যারের ইশারা ও ফাঁকি' : '2. Sir’s Signals & Fake-Outs'}
                </div>
                <p className="text-xs text-amber-100/80 leading-relaxed">
                  {appSettings.language === 'bn' ? 'স্যার ঘুমালে লেখো। তিনি চোখ খুলে তাকালে বা ফাঁকি দিলে সঙ্গে সঙ্গে হাত ছেড়ে দাও!' : 'Write while Sir sleeps. Release right away when he looks back or makes a fake-out.'}
                </p>
              </div>

              <div className="rounded-lg border border-sky-500/30 bg-[#0d141d] p-3.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300 mb-1">
                  {appSettings.language === 'bn' ? '৩. শব্দের মিটার ও কলমের ঝুঁকি' : '3. Noise Meter & Micro-Slip'}
                </div>
                <p className="text-xs text-amber-100/80 leading-relaxed">
                  {appSettings.language === 'bn' ? <>টানা লিখে <strong>শব্দ ৭৫%+ (লাল)</strong> হলে স্যার ধরে ফেলতে পারে। কলম নামাতেও সময় লাগে—একটু আগেই ছেড়ে দাও!</> : <>Noise at <strong>75%+ (red)</strong> can get you caught. The pen also takes <strong>0.12s</strong> to stop, so release early.</>}
                </p>
              </div>

              <div className="rounded-lg border border-red-500/30 bg-[#1a0d11] p-3.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-red-300 mb-1">
                  {appSettings.language === 'bn' ? '৪. অল্পের জন্য বাঁচা ও ৬ বিষয়ের পালানো' : '4. Close Calls & 6-Subject Escape'}
                </div>
                <p className="text-xs text-amber-100/80 leading-relaxed">
                  {appSettings.language === 'bn' ? <>স্যার ঘোরার ঠিক আগে ছাড়লে <strong>+৪% ও +২৫০ পয়েন্ট</strong> বোনাস। শেষ বিষয় <strong>Higher Math</strong>-এর ফাঁদ পেরিয়ে দরজা দিয়ে পালাও!</> : <>Release just before Sir turns for a <strong>+4% and +250 PTS</strong> bonus. Beat the <strong>Higher Math</strong> trap and escape through the door!</>}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="hidden sm:inline text-[11px] text-amber-200/60">
                {appSettings.language === 'bn' ? 'শর্টকাট: Space (লেখা) · P (বিরতি) · R (আবার শুরু) · M (সাউন্ড)' : 'Shortcuts: Space (Write) · P (Pause) · R (Restart) · M (Mute)'}
              </span>
              <button
                type="button"
                data-utility-btn="true"
                data-testid="tutorial-start-btn"
                onClick={closeTutorialAndPlay}
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d12] font-extrabold text-sm uppercase tracking-wider cursor-pointer transition-colors"
              >
                {appSettings.language === 'bn' ? (uiStatus === 'paused' ? 'বুঝেছি — পরীক্ষা শুরু! (Space)' : 'বুঝেছি!') : (uiStatus === 'paused' ? 'Got It — Start Exam! (Space)' : 'Got It!')}
              </button>
            </div>
            </>
            )}
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {uiStatus === 'paused' && !showTutorial && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#090b10]/75 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={appSettings.language === 'bn' ? 'গেমে বিরতি' : 'Game Paused'}
            className="w-full max-w-sm rounded-xl border border-amber-500/35 bg-[#12151d] p-6 shadow-2xl text-center"
          >
            <h2 className="text-2xl font-extrabold tracking-tight text-amber-100 mb-1">
              {appSettings.language === 'bn' ? 'ক্লাসে বিরতি' : 'Class Paused'}
            </h2>
            <p className="text-xs tracking-wider text-amber-400/80 mb-6">
              {appSettings.language === 'bn' ? `পত্র ${activePaperNumber} · ${localizeSubjectName(currentPaperCfg.subjectName)}` : `Paper #${activePaperNumber} · ${currentPaperCfg.stageName}`}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-utility-btn="true"
                aria-label={`Graphics quality: ${graphicsQuality}. Change quality`}
                onClick={cycleGraphicsMode}
                className="w-full rounded-lg border border-sky-400/30 bg-sky-950/30 py-2.5 text-sky-200 font-bold uppercase tracking-wider text-xs cursor-pointer hover:border-sky-300"
              >
                {t('graphics')}: {graphicsQuality === 'medium' ? 'MED' : graphicsQuality.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="w-full rounded-lg border border-white/10 bg-black/20 py-2 text-amber-100/80 text-xs font-bold"
              >
                <Settings2 className="mr-2 inline h-4 w-4" /> {t('settings')}
              </button>
              <button
                type="button"
                onClick={togglePause}
                className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d12] font-bold uppercase tracking-wider text-sm cursor-pointer"
              >
                {t('resume')} (P)
              </button>
              <button
                type="button"
                onClick={startOrRestartGame}
                className="w-full py-2.5 rounded-lg border border-amber-500/30 bg-[#1a1e29] hover:border-amber-400 text-amber-100 font-semibold uppercase tracking-wider text-xs cursor-pointer"
              >
                {t('restartSubject')} (R)
              </button>
              <button
                type="button"
                onClick={returnToTitle}
                className="w-full py-2.5 rounded-lg border border-white/10 bg-transparent hover:bg-white/5 text-amber-100/75 font-semibold uppercase tracking-wider text-xs cursor-pointer"
              >
                {t('backTitle')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER / TIMEOUT / VICTORY MODAL */}
      {isGameOver && (
        <div className="fixed inset-0 flex items-center justify-center overflow-x-hidden overflow-y-auto bg-[#090b10]/70 p-3 sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
              aria-label={
              uiStatus === 'won' && snapshot.isHigherMath
                ? (appSettings.language === 'bn' ? 'পরীক্ষার হল থেকে পালিয়েছে' : 'Exam Hall Escaped')
                : uiStatus === 'won'
                ? (appSettings.language === 'bn' ? 'বিষয় শেষ' : 'Subject Cleared')
                : uiStatus === 'timeout'
                ? (appSettings.language === 'bn' ? 'সময় শেষ' : 'Time Up')
                : (appSettings.language === 'bn' ? 'স্যারের হাতে ধরা' : 'Caught by Sir')
            }
            data-testid="gameover-modal"
            className={`portrait-result my-auto min-w-0 max-h-[90dvh] w-full max-w-md overflow-x-hidden overflow-y-auto rounded-xl border p-4 sm:p-6 shadow-2xl text-center ${
              uiStatus === 'won'
                ? 'border-emerald-400/50 bg-[#111917]'
                : uiStatus === 'timeout'
                ? 'border-orange-500/55 bg-[#1a1410]'
                : 'border-red-500/55 bg-[#191114]'
            }`}
          >
            {uiStatus === 'won' && snapshot.isHigherMath && <NewYearVictory />}
            <div
              className={`result-status text-xs font-bold uppercase tracking-[0.2em] mb-2 ${
                uiStatus === 'won'
                  ? 'text-emerald-400'
                  : uiStatus === 'timeout'
                  ? 'text-orange-400'
                  : 'text-red-400'
              }`}
            >
              {uiStatus === 'won' && snapshot.isHigherMath
                ? (appSettings.language === 'bn' ? `৬/${TOTAL_SUBJECTS} Higher Math শেষ · পালিয়ে গেছ!` : `6/${TOTAL_SUBJECTS} Higher Math Conquered · Escaped!`)
                : uiStatus === 'won'
                ? (appSettings.language === 'bn' ? `${localizeStageName(snapshot.paperNumber, snapshot.subjectName)} শেষ · টানা জয় ${snapshot.streak}` : `${snapshot.stageName} Complete · Streak ${snapshot.streak}`)
                : uiStatus === 'timeout'
                ? (appSettings.language === 'bn' ? `${localizeStageName(snapshot.paperNumber, snapshot.subjectName)} · সময় শেষ!` : `${snapshot.stageName} · Time Up!`)
                : (appSettings.language === 'bn' ? `${localizeStageName(snapshot.paperNumber, snapshot.subjectName)} · ধরা খেয়েছ!` : `${snapshot.stageName} · Caught!`)}
            </div>

            <h2 className="result-title break-words text-2xl sm:text-3xl font-black tracking-tight text-amber-50 mb-2">
              {uiStatus === 'won' && snapshot.isHigherMath
                ? (appSettings.language === 'bn' ? 'পরীক্ষার হল থেকে পালালে!' : 'Escaped the Exam Hall!')
                : uiStatus === 'won'
                ? (appSettings.language === 'bn' ? `${localizeSubjectName(snapshot.subjectName)} জমা হয়েছে!` : `${snapshot.subjectName} Submitted!`)
                : appSettings.language === 'bn'
                  ? snapshot.caughtMessage || 'কী লিখছ? খাতা দাও!'
                  : snapshot.caughtReason === 'timeout'
                    ? 'Time is up! Hand in your paper!'
                    : snapshot.caughtReason === 'noise'
                      ? 'The noise meter gave you away!'
                      : snapshot.caughtReason === 'micro_slip'
                        ? 'The dropped pen gave you away!'
                        : 'Sir caught you copying!'}
            </h2>

            {uiStatus === 'won' && (
              <div className="mb-3 text-lg tracking-widest text-amber-400" aria-label={appSettings.language === 'bn' ? 'বিষয়ের স্টার' : 'Subject Star Rating'}>
                {'★'.repeat(
                  computeSubjectStars(
                    snapshot.timeRemaining,
                    getPaperStageConfig(snapshot.paperNumber).timeLimit,
                    snapshot.closeCalls
                  )
                )}
                <span className="text-white/20">
                  {'★'.repeat(
                    3 -
                      computeSubjectStars(
                        snapshot.timeRemaining,
                        getPaperStageConfig(snapshot.paperNumber).timeLimit,
                        snapshot.closeCalls
                      )
                  )}
                </span>
              </div>
            )}

              {uiStatus === 'won' && snapshot.isHigherMath && (
              <p className="result-description text-xs text-emerald-200/85 mb-4">
                {appSettings.language === 'bn' ? 'Higher Math-এর ৯৯% ফাঁদ সামলে স্যারের চোখের সামনেই হল থেকে পালিয়ে গেছ!' : 'You survived the 99% Higher Math trap and escaped while Sir watched in shock!'}
              </p>
            )}

            {uiStatus === 'caught' && snapshot.caughtReason === 'micro_slip' && (
              <p className="result-description text-xs text-red-300/85 mb-4">
                {appSettings.language === 'bn' ? 'শেষ মুহূর্তে কলমের শব্দে স্যার ধরে ফেলেছে!' : 'The pen-drop micro-slip gave you away at the last second!'}
              </p>
            )}

            {uiStatus === 'caught' && snapshot.caughtReason === 'noise' && (
              <p className="result-description text-xs text-red-300/85 mb-4">
                {appSettings.language === 'bn' ? 'স্যার খোঁজ নেওয়ার সময় শব্দ / সন্দেহের মিটার খুব বেশি ছিল!' : 'Your Noise / Suspicion meter was too high when Sir checked the class!'}
              </p>
            )}

            {uiStatus === 'timeout' && (
              <p className="result-description text-xs text-orange-300/85 mb-4">
                {appSettings.language === 'bn' ? 'ঘণ্টা বাজার আগে সময়ের সঙ্গে পাল্লা দিয়ে পরের বিষয়ে পৌঁছাও!' : 'Beat the clock before the bell rings to reach the next subject!'}
              </p>
            )}

            {newlyUnlocked.length > 0 && (
              <div className="mb-4 rounded-lg border border-amber-400/45 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Unlocked in Desk Loadout:{' '}
                <strong>{newlyUnlocked.map((i) => i.name).join(', ')}</strong>
              </div>
            )}

            {newlyUnlockedAchievements.length > 0 && (
              <div className="mb-4 rounded-lg border border-amber-300/45 bg-amber-400/10 px-3 py-2 text-left">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200/75">{appSettings.language === 'bn' ? 'নতুন অর্জন!' : 'Achievement unlocked!'}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {newlyUnlockedAchievements.map((id) => {
                    const achievement = ACHIEVEMENTS.find((item) => item.id === id);
                    return achievement ? <span key={id} className="text-xs font-bold text-amber-100">{achievement.icon} {appSettings.language === 'bn' ? achievement.titleBn : achievement.title}</span> : null;
                  })}
                </div>
              </div>
            )}

            <div className="result-stats grid grid-cols-2 sm:grid-cols-4 gap-2 my-4 sm:my-5">
              <div className="result-stat-card rounded-lg border border-white/10 bg-[#0c0e13] py-3 px-1.5">
                <div className="result-stat-label text-[10px] uppercase tracking-[0.13em] text-amber-200/60">
                  {uiStatus === 'won' && snapshot.isHigherMath
                    ? t('subjects')
                    : uiStatus === 'won'
                    ? t('streak')
                    : t('progress')}
                </div>
                <div className="result-stat-value text-lg font-extrabold text-amber-300 tabular-nums mt-0.5">
                  {uiStatus === 'won' && snapshot.isHigherMath
                    ? `${TOTAL_SUBJECTS}/${TOTAL_SUBJECTS}`
                    : uiStatus === 'won'
                    ? snapshot.streak
                    : `${Math.floor(snapshot.progress)}%`}
                </div>
              </div>
              <div className="result-stat-card rounded-lg border border-white/10 bg-[#0c0e13] py-3 px-1.5">
                <div className="result-stat-label text-[10px] uppercase tracking-[0.13em] text-amber-200/60">
                  {t('score')}
                </div>
                <div className="result-stat-value text-lg font-extrabold text-emerald-300 tabular-nums mt-0.5">
                  {uiStatus === 'won' ? snapshot.runScore : snapshot.score}
                </div>
              </div>
              <div className="result-stat-card rounded-lg border border-white/10 bg-[#0c0e13] py-3 px-1.5">
                <div className="result-stat-label text-[10px] uppercase tracking-[0.13em] text-amber-200/60">
                  {t('closeCalls')}
                </div>
                <div className="result-stat-value text-lg font-extrabold text-amber-400 tabular-nums mt-0.5">
                  {snapshot.closeCalls}
                </div>
              </div>
              <div className="result-stat-card rounded-lg border border-white/10 bg-[#0c0e13] py-3 px-1.5">
                <div className="result-stat-label text-[10px] uppercase tracking-[0.13em] text-amber-200/60">
                  {uiStatus === 'won' && snapshot.isHigherMath
                    ? t('clearTime')
                    : uiStatus === 'won'
                    ? t('timeLeft')
                    : t('bestFail')}
                </div>
                <div className="result-stat-value text-lg font-extrabold text-amber-100 tabular-nums mt-0.5">
                  {uiStatus === 'won' && snapshot.isHigherMath
                    ? `${snapshot.totalRunTime.toFixed(1)}s`
                    : uiStatus === 'won'
                    ? `${snapshot.timeRemaining.toFixed(1)}s`
                    : `${savedStats.highestFailedProgress}%`}
                </div>
              </div>
            </div>

            {runHistory.length > 0 &&
              (uiStatus === 'caught' ||
                uiStatus === 'timeout' ||
                (uiStatus === 'won' && snapshot.isHigherMath)) && (
                <div
                  data-testid="exam-marksheet"
                  className="exam-marksheet mb-3 sm:mb-4 max-h-24 overflow-y-auto rounded-lg border border-amber-500/30 bg-[#0c0e13] p-2.5 sm:p-3 text-left sm:max-h-none sm:overflow-visible"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-400">
                      Board Exam Marksheet · {sanitizeStudentName(playerName) || 'STUDENT'}
                    </span>
                    <button
                      type="button"
                      data-testid="copy-marksheet-btn"
                      onClick={() => {
                        const text = formatMarksheetText(
                          playerName,
                          runHistory,
                          uiStatus === 'won' ? snapshot.runScore : snapshot.score
                        );
                        navigator.clipboard?.writeText(text).catch(() => {});
                        setMarksheetCopied(true);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      {marksheetCopied ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                    {runHistory.map((entry, idx) => (
                      <div
                        key={`${entry.subjectNumber}-${idx}`}
                        className="flex items-center justify-between rounded bg-[#141822] px-2 py-1"
                      >
                        <span className="truncate text-amber-100/85">
                          {entry.subjectNumber}. {localizeSubjectName(entry.subjectName)}
                        </span>
                        <span
                          className={`font-extrabold shrink-0 ml-1.5 ${
                            entry.status === 'passed'
                              ? 'text-emerald-400'
                              : 'text-red-400'
                          }`}
                        >
                          {entry.status === 'passed'
                            ? 'A+'
                            : `F (${Math.floor(entry.progress)}%)`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            <div className="result-actions grid min-w-0 grid-cols-2 items-stretch gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
              {uiStatus === 'won' && snapshot.isHigherMath && (
                <div className="col-span-2 flex flex-col gap-1 sm:basis-full">
                  <button
                    type="button"
                    data-testid="share-result-card-btn"
                    onClick={handleShareResult}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-emerald-300/35 bg-emerald-400/10 px-3 py-2 text-sm font-bold text-emerald-100 transition-colors hover:bg-emerald-400/20"
                  >
                    <Share2 className="h-4 w-4" /> {t('shareResult')}
                  </button>
                  {shareMessage && <p role="status" className="text-center text-[11px] text-emerald-200/80">{shareMessage}</p>}
                </div>
              )}
              {uiStatus === 'won' && snapshot.isHigherMath ? (
                <button
                  type="button"
                  data-start="true"
                  data-testid="play-again-btn"
                  onClick={() => requestStartStageRun(0)}
                  className="col-span-2 min-h-12 min-w-0 py-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#09120e] font-extrabold text-sm uppercase tracking-wider whitespace-normal break-words cursor-pointer transition-colors sm:basis-full"
                >
                  {t('playAgain')}
                </button>
              ) : uiStatus === 'won' ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={advanceToNextPaper}
                  className="col-span-2 min-h-12 min-w-0 py-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#09120e] font-extrabold text-sm uppercase tracking-wider whitespace-normal break-words cursor-pointer transition-colors sm:basis-full"
                >
                  {appSettings.language === 'bn' ? `পরের বিষয়: ${localizeSubjectName(getPaperStageConfig(snapshot.paperNumber + 1).subjectName)} (${snapshot.paperNumber + 1}/${TOTAL_SUBJECTS}) →` : `Next: ${getPaperStageConfig(snapshot.paperNumber + 1).subjectName} (${snapshot.paperNumber + 1}/${TOTAL_SUBJECTS}) →`}
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  data-testid="retry-failed-subject-btn"
                  onClick={retryCurrentSubject}
                  className="col-span-2 min-h-12 min-w-0 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d12] font-extrabold text-sm uppercase tracking-wider whitespace-normal break-words cursor-pointer transition-colors sm:basis-full"
                >
                  {appSettings.language === 'bn'
                    ? `${localizeSubjectName(snapshot.subjectName)} আবার শুরু (${snapshot.paperNumber}/${TOTAL_SUBJECTS}) · R`
                    : `Retry ${snapshot.subjectName} (${snapshot.paperNumber}/${TOTAL_SUBJECTS}) · R`}
                </button>
              )}
              {uiStatus === 'won' && !snapshot.isHigherMath && (
                <button
                  type="button"
                  onClick={startOrRestartGame}
                  className="min-w-0 flex-1 px-3 py-3.5 rounded-lg border border-white/15 bg-transparent hover:bg-white/5 text-amber-100/80 font-semibold text-xs uppercase tracking-wider whitespace-normal break-words cursor-pointer"
                >
                  {t('restartSubject')} (R)
                </button>
              )}
              <button
                type="button"
                onClick={returnToTitle}
                className="min-h-12 min-w-0 flex-1 rounded-lg border border-white/15 bg-transparent px-3 py-3.5 hover:bg-white/5 text-amber-100/80 font-semibold text-xs uppercase tracking-wider whitespace-normal break-words cursor-pointer"
              >
                  {t('backTitle')}
              </button>
            </div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-[#07090e]/85 p-3 sm:p-5">
          <section role="dialog" aria-modal="true" aria-labelledby="settings-title" className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-amber-400/25 bg-[#10151d] p-4 shadow-2xl sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300/70">{t('settingsSaved')}</p>
                <h2 id="settings-title" className="mt-1 text-xl font-black text-amber-50">{t('settingsTitle')}</h2>
              </div>
              <button type="button" aria-label={t('close')} onClick={() => setSettingsOpen(false)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-amber-100/70 hover:bg-white/5"><X className="h-4 w-4" /></button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-xs font-bold text-amber-100/80">{t('language')}</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['bn', 'en'] as const).map((language) => (
                    <button key={language} type="button" aria-pressed={appSettings.language === language} onClick={() => updateAppSettings({ language })} className={`min-h-11 rounded-lg border px-3 text-sm font-bold ${appSettings.language === language ? 'border-amber-300 bg-amber-400 text-[#10151d]' : 'border-white/10 bg-black/20 text-amber-100/75'}`}>
                      {language === 'bn' ? 'বাংলা' : 'English'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-amber-100/80">{t('theme')}</p>
                  <span className="text-[10px] text-amber-100/45">{t('themeDescription')}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ['classic', 'classic'], ['night', 'night'], ['mint', 'mint'],
                  ] as const).map(([theme, key]) => (
                    <button key={theme} type="button" aria-pressed={appSettings.theme === theme} onClick={() => updateAppSettings({ theme: theme as ClassroomTheme })} className={`min-h-11 rounded-lg border px-2 text-xs font-bold ${appSettings.theme === theme ? 'border-emerald-300 bg-emerald-400/20 text-emerald-100' : 'border-white/10 bg-black/20 text-amber-100/70'}`}>
                      {t(key)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-bold text-amber-100/80">
                  <label htmlFor="sound-volume">{t('volume')}</label><span>{Math.round(appSettings.volume * 100)}%</span>
                </div>
                <input id="sound-volume" data-testid="sound-volume-slider" type="range" min="0" max="1" step="0.05" value={appSettings.volume} onChange={(event) => updateAppSettings({ volume: Number(event.target.value) })} className="w-full accent-amber-400" />
                <label className="mt-2 flex min-h-10 items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3 text-xs font-semibold text-amber-100/75">
                  <span>{isMuted ? (appSettings.language === 'bn' ? 'সাউন্ড বন্ধ' : 'Sound muted') : (appSettings.language === 'bn' ? 'সাউন্ড চালু' : 'Sound on')}</span>
                  <input type="checkbox" checked={!isMuted} onChange={(event) => { audioRef.current.setMuted(!event.target.checked); updateAppSettings({ muted: !event.target.checked }); }} className="h-4 w-4 accent-amber-400" />
                </label>
              </div>

              <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3">
                <div>
                  <p className="text-xs font-bold text-amber-100/80">{t('haptics')}</p>
                  {typeof navigator !== 'undefined' && typeof navigator.vibrate !== 'function' && <p className="text-[10px] text-amber-100/45">{appSettings.language === 'bn' ? 'এই browser-এ নেই' : 'Not supported by this browser'}</p>}
                </div>
                <button type="button" aria-pressed={appSettings.haptics} onClick={() => updateAppSettings({ haptics: !appSettings.haptics })} className={`min-w-16 rounded-md px-3 py-1.5 text-xs font-bold ${appSettings.haptics ? 'bg-emerald-400 text-[#08130e]' : 'bg-white/10 text-amber-100/60'}`}>
                  {appSettings.haptics ? t('hapticsOn') : t('hapticsOff')}
                </button>
              </div>

              <fieldset className="space-y-1.5 rounded-lg border border-white/10 bg-black/15 p-3">
                <legend className="px-1 text-xs font-bold text-amber-100/80">{t('accessibility')}</legend>
                {([
                  ['largeText', appSettings.largeText, 'largeText'],
                  ['reduceMotion', appSettings.reduceMotion, 'reduceMotion'],
                  ['highContrast', appSettings.highContrast, 'highContrast'],
                ] as const).map(([key, checked, labelKey]) => (
                  <label key={key} className="flex min-h-10 items-center justify-between gap-3 rounded-md px-1 text-xs text-amber-100/80">
                    <span>{t(labelKey)}</span>
                    <input type="checkbox" checked={checked} onChange={(event) => updateAppSettings({ [key]: event.target.checked })} className="h-4 w-4 accent-amber-400" />
                  </label>
                ))}
              </fieldset>

              <button type="button" onClick={cycleGraphicsMode} className="min-h-11 w-full rounded-lg border border-sky-400/30 bg-sky-950/25 px-3 py-2 text-xs font-bold uppercase tracking-wider text-sky-100">
                {t('graphics')}: {graphicsQuality === 'medium' ? 'MED' : graphicsQuality.toUpperCase()}
              </button>
              <button type="button" onClick={() => setSettingsOpen(false)} className="min-h-11 w-full rounded-lg bg-amber-400 px-3 py-2 text-sm font-extrabold text-[#11151d]">{t('close')}</button>
            </div>
          </section>
        </div>
      )}

      {achievementsOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-[#07090e]/85 p-3 sm:p-5">
          <section role="dialog" aria-modal="true" aria-labelledby="achievements-title" className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-amber-400/25 bg-[#10151d] p-4 shadow-2xl sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300/70">{Object.keys(achievementProgress.unlockedAt).length}/{ACHIEVEMENTS.length}</p><h2 id="achievements-title" className="mt-1 text-xl font-black text-amber-50">{t('achievements')}</h2></div>
              <button type="button" aria-label={t('close')} onClick={() => setAchievementsOpen(false)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-amber-100/70 hover:bg-white/5"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-2">
              {ACHIEVEMENTS.map((achievement) => {
                const unlockedAt = achievementProgress.unlockedAt[achievement.id];
                return (
                  <div key={achievement.id} className={`flex items-start gap-3 rounded-xl border p-3 ${unlockedAt ? 'border-amber-400/35 bg-amber-400/5' : 'border-white/8 bg-black/15 opacity-60'}`}>
                    <span className="text-xl" aria-hidden="true">{unlockedAt ? achievement.icon : '🔒'}</span>
                    <div className="min-w-0"><p className="text-sm font-extrabold text-amber-50">{appSettings.language === 'bn' ? achievement.titleBn : achievement.title}</p><p className="mt-0.5 text-xs leading-relaxed text-amber-100/65">{appSettings.language === 'bn' ? achievement.descriptionBn : achievement.description}</p></div>
                    {unlockedAt && <span className="ml-auto shrink-0 text-[9px] font-bold uppercase text-emerald-300">✓</span>}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {feedbackOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#07090e]/85 p-3 sm:p-5">
          <section role="dialog" aria-modal="true" aria-labelledby="feedback-title" className="w-full max-w-md rounded-2xl border border-emerald-400/25 bg-[#10151d] p-4 shadow-2xl sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 id="feedback-title" className="text-xl font-black text-amber-50">{t('feedbackTitle')}</h2>
              <button type="button" aria-label={t('close')} onClick={() => setFeedbackOpen(false)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-amber-100/70 hover:bg-white/5"><X className="h-4 w-4" /></button>
            </div>
            <label htmlFor="feedback-type" className="mb-1.5 block text-xs font-bold text-amber-100/75">{t('feedbackType')}</label>
            <select id="feedback-type" value={feedbackType} onChange={(event) => setFeedbackType(event.target.value as 'bug' | 'idea' | 'other')} className="mb-3 min-h-11 w-full rounded-lg border border-white/15 bg-[#090c12] px-3 text-sm text-amber-50">
              <option value="bug">{t('feedbackBug')}</option><option value="idea">{t('feedbackIdea')}</option><option value="other">{t('feedbackOther')}</option>
            </select>
            <textarea value={feedbackText} onChange={(event) => setFeedbackText(event.target.value.slice(0, 500))} maxLength={500} rows={4} placeholder={t('feedbackPlaceholder')} className="w-full resize-y rounded-lg border border-white/15 bg-[#090c12] p-3 text-sm leading-relaxed text-amber-50 outline-none focus:border-emerald-300" />
            <p className="mt-1 text-right text-[10px] tabular-nums text-amber-100/45">{feedbackText.length}/500</p>
            <p className="mt-1 text-[10px] leading-relaxed text-amber-100/50">{appSettings.language === 'bn' ? 'নাম, ফোন নম্বর বা অন্য ব্যক্তিগত তথ্য দিও না।' : 'Please don’t include your name, phone number, or other personal details.'}</p>
            {feedbackMessage && <p role="status" className="mt-3 text-xs font-bold text-emerald-300">{feedbackMessage}</p>}
            {feedbackError && <p role="status" className="mt-3 text-xs text-amber-200">{feedbackError}</p>}
            <button type="button" disabled={feedbackSending || feedbackText.trim().length < 5} onClick={handleSendFeedback} className="mt-3 min-h-11 w-full rounded-lg bg-emerald-400 px-3 py-2 text-sm font-extrabold text-[#08130e] disabled:opacity-50">
              {feedbackSending ? 'Sending…' : t('feedbackSend')}
            </button>
          </section>
        </div>
      )}

      {leaderboardOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#07090e]/85 p-3 sm:p-5">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="leaderboard-title"
            data-testid="leaderboard-modal"
            className="max-h-[90dvh] w-full max-w-md overflow-hidden rounded-2xl border border-sky-400/30 bg-[#10151d] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-5">
              <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300/75">{appSettings.language === 'bn' ? 'সর্বোচ্চ রান স্কোর' : 'Top run scores'}</p>
                <h2 id="leaderboard-title" className="mt-0.5 text-xl font-black text-amber-50">{t('leaderboard')}</h2>
              </div>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setLeaderboardOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-amber-100/70 hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[calc(90dvh-4.5rem)] space-y-3 overflow-y-auto p-4 sm:p-5">
              <div className="rounded-xl border border-sky-400/20 bg-sky-400/5 p-3 text-xs leading-relaxed text-sky-100/80">
                {appSettings.language === 'bn'
                  ? `প্রতি run শেষ হলে তোমার দেওয়া নাম “${sanitizeStudentName(playerName) || '—'}” দিয়ে স্কোর অটো-সেভ হবে। নাম, স্কোর ও পৌঁছানো বিষয় সবার জন্য দেখা যায়।`
                  : `Run scores save automatically as “${sanitizeStudentName(playerName) || '—'}”. Your name, score, and stage reached are public.`}
              </div>

              {leaderboardMessage && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300">{leaderboardMessage}</p>}
              {leaderboardError && (
                <p role="status" className="rounded-lg border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs leading-relaxed text-amber-100/80">
                  {leaderboardError}
                </p>
              )}

              <div className="overflow-hidden rounded-xl border border-white/10">
                <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] gap-2 bg-white/5 px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-amber-100/55">
                  <span>#</span><span>{appSettings.language === 'bn' ? 'ডাকনাম' : 'Nickname'}</span><span>{appSettings.language === 'bn' ? 'স্কোর · বিষয়' : 'Score · Stage'}</span>
                </div>
                {leaderboardLoading ? (
                  <p className="px-3 py-6 text-center text-xs text-amber-100/60">{appSettings.language === 'bn' ? 'স্কোর লোড হচ্ছে…' : 'Loading scores…'}</p>
                ) : leaderboardEntries.length ? (
                  leaderboardEntries.slice(0, 10).map((entry, index) => (
                    <div key={entry.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 border-t border-white/5 px-3 py-2.5 text-sm">
                      <span className="font-bold tabular-nums text-amber-400">{index + 1}</span>
                      <span className="truncate font-semibold text-amber-50">{entry.display_name}</span>
                      <span className="text-right"><strong className="font-black tabular-nums text-emerald-300">{Number(entry.score).toLocaleString()}</strong><span className="ml-1.5 text-[10px] tabular-nums text-emerald-100/45">{entry.subjects}/{TOTAL_SUBJECTS}</span></span>
                    </div>
                  ))
                ) : !leaderboardError ? (
                  <p className="px-3 py-6 text-center text-xs text-amber-100/55">{appSettings.language === 'bn' ? 'এখনও স্কোর নেই। প্রথম স্কোর জমা দাও!' : 'No scores yet. Post the first run!'}</p>
                ) : null}
              </div>
              <p className="text-center text-[10px] leading-relaxed text-amber-100/45">
                {appSettings.language === 'bn' ? 'প্রতি গেম-নামের সেরা স্কোর · অসম্পূর্ণ রানও চলবে · অ্যাকাউন্ট লাগবে না' : 'Best score per game name · Partial runs count · No account required'}
              </p>
            </div>
          </section>
        </div>
      )}

      {showBrainWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07090e]/90 p-4 sm:p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="brain-warning-title"
            aria-describedby="brain-warning-copy"
            data-testid="brain-warning-modal"
            className="my-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-amber-400/55 bg-[#12151d] p-5 text-center shadow-[0_0_48px_rgba(245,158,11,0.2)] sm:p-7"
          >
            <div aria-hidden="true" className="mb-3 text-4xl">
              🧠🚨
            </div>
            <p className="mb-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-400">
              {appSettings.language === 'bn' ? 'পরীক্ষার হলের সতর্কতা' : 'Exam Hall Warning'}
            </p>
            <h2
              id="brain-warning-title"
              className="mb-3 text-2xl font-black tracking-tight text-amber-50 sm:text-3xl"
            >
              {appSettings.language === 'bn' ? 'মাথায় ১২টা বাজানোর সতর্কতা!' : 'Warning: this may scramble your brain!'}
            </h2>
            <p
              id="brain-warning-copy"
              className="mx-auto mb-5 max-w-sm text-sm leading-relaxed text-amber-100/85"
            >
              {appSettings.language === 'bn' ? 'Sir-এর fake-out, দ্রুত কপি, আর Higher Math-এর 99% trap মাথা একটু ঘুরিয়ে দিতে পারে। ভয় নেই—Sir শুধু game-এর ভেতরেই, আর চাইলে যেকোনো সময় pause করা যাবে!' : 'Sir’s fake-outs, fast copying, and the 99% Higher Math trap can scramble your brain. No worries—Sir stays in the game, and you can pause whenever you like!'}
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                autoFocus
                data-testid="brain-warning-continue"
                onClick={confirmBrainWarning}
                className="min-h-12 rounded-xl bg-amber-400 px-4 py-3 text-sm font-extrabold text-[#0b0d12] transition-colors hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-100 cursor-pointer"
              >
                {appSettings.language === 'bn' ? 'আমি রেডি — পরীক্ষা শুরু!' : 'I’m ready — start the exam!'}
              </button>
              <button
                type="button"
                data-testid="brain-warning-cancel"
                onClick={cancelBrainWarning}
                className="min-h-12 rounded-xl border border-white/15 px-4 py-3 text-sm font-bold text-amber-100/80 transition-colors hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-100 cursor-pointer"
              >
                {appSettings.language === 'bn' ? 'একটু পরে' : 'Maybe later'}
              </button>
            </div>
            <p className="mt-4 text-[11px] text-amber-200/50">
              {appSettings.language === 'bn' ? 'Enter = শুরু · Esc = ফিরে যাও' : 'Enter = Start · Esc = Back'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
