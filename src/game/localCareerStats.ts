export interface LocalCareerStats {
  runsStarted: number;
  bestEscapeScore: number;
  bestClearTime: number | null;
}

const STORAGE_KEY = 'sirghurleishesh.local-career-stats.v1';
export const EMPTY_LOCAL_CAREER_STATS: LocalCareerStats = {
  runsStarted: 0,
  bestEscapeScore: 0,
  bestClearTime: null,
};

export function loadLocalCareerStats(): LocalCareerStats {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<LocalCareerStats> | null;
    if (!value) return { ...EMPTY_LOCAL_CAREER_STATS };
    return {
      runsStarted: Number.isFinite(value.runsStarted) ? Math.max(0, Math.floor(value.runsStarted!)) : 0,
      bestEscapeScore: Number.isFinite(value.bestEscapeScore) ? Math.max(0, Math.floor(value.bestEscapeScore!)) : 0,
      bestClearTime: Number.isFinite(value.bestClearTime) && value.bestClearTime! > 0 ? value.bestClearTime! : null,
    };
  } catch {
    return { ...EMPTY_LOCAL_CAREER_STATS };
  }
}

export function saveLocalCareerStats(stats: LocalCareerStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Keep local stats working in memory when browser storage is unavailable.
  }
}

export function recordLocalRun(stats: LocalCareerStats): LocalCareerStats {
  return { ...stats, runsStarted: stats.runsStarted + 1 };
}

export function recordLocalEscape(stats: LocalCareerStats, score: number, clearTime: number): LocalCareerStats {
  return {
    ...stats,
    bestEscapeScore: Math.max(stats.bestEscapeScore, Math.floor(Math.max(0, score))),
    bestClearTime: stats.bestClearTime === null ? clearTime : Math.min(stats.bestClearTime, clearTime),
  };
}

export function resetLocalCareerStats(): LocalCareerStats {
  const fresh = { ...EMPTY_LOCAL_CAREER_STATS };
  saveLocalCareerStats(fresh);
  return fresh;
}
