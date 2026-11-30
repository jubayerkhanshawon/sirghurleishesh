const DHAKA_TIME_ZONE = 'Asia/Dhaka';
const DAILY_STATS_STORAGE_KEY = 'sirghurleishesh.daily-challenge-stats.v1';

export interface DailyChallengeStats {
  streak: number;
  bestScore: number;
  lastCompletedDate: string | null;
}

const EMPTY_DAILY_STATS: DailyChallengeStats = {
  streak: 0,
  bestScore: 0,
  lastCompletedDate: null,
};

export function loadDailyChallengeStats(): DailyChallengeStats {
  try {
    const stored = localStorage.getItem(DAILY_STATS_STORAGE_KEY);
    if (!stored) return EMPTY_DAILY_STATS;
    const parsed = JSON.parse(stored) as Partial<DailyChallengeStats>;
    return {
      streak: Number.isFinite(parsed.streak) ? Math.max(0, parsed.streak ?? 0) : 0,
      bestScore: Number.isFinite(parsed.bestScore) ? Math.max(0, parsed.bestScore ?? 0) : 0,
      lastCompletedDate: parseChallengeId(parsed.lastCompletedDate ?? null),
    };
  } catch {
    return EMPTY_DAILY_STATS;
  }
}

export function recordDailyChallengeClear(
  challengeId: string,
  score: number
): DailyChallengeStats {
  const current = loadDailyChallengeStats();
  const today = getTodayChallengeId();
  if (challengeId !== today || current.lastCompletedDate === today) return current;

  const yesterday = new Date(`${today}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayId = yesterday.toISOString().slice(0, 10);
  const next: DailyChallengeStats = {
    streak: current.lastCompletedDate === yesterdayId ? current.streak + 1 : 1,
    bestScore: Math.max(current.bestScore, Math.floor(score)),
    lastCompletedDate: today,
  };
  try {
    localStorage.setItem(DAILY_STATS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Daily progress remains playable when local storage is unavailable.
  }
  return next;
}

export function getTodayChallengeId(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DHAKA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function parseChallengeId(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? null
    : value;
}

export function createChallengeRandom(challengeId: string): () => number {
  let seed = 2166136261;
  for (let i = 0; i < challengeId.length; i++) {
    seed ^= challengeId.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
