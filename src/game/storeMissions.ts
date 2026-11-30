import type { LocalCareerStats } from './localCareerStats';
import type { PersistentStats } from './persistence';

export type StoreMissionId =
  | 'hall_regular'
  | 'subject_collector'
  | 'streak_scholar'
  | 'close_call_pro'
  | 'full_escape';

export interface StoreMission {
  id: StoreMissionId;
  title: string;
  titleBn: string;
  description: string;
  descriptionBn: string;
  target: number;
  reward: number;
  source: 'career' | 'save';
  stat: 'runsStarted' | 'totalPapersCompleted' | 'bestStreak' | 'totalCloseCalls' | 'bestEscapeScore';
}

export const STORE_MISSIONS: readonly StoreMission[] = [
  {
    id: 'hall_regular',
    title: 'Hall Regular',
    titleBn: 'পরীক্ষার হলের নিয়মিত',
    description: 'Start 3 exam runs.',
    descriptionBn: '৩টি পরীক্ষার রান শুরু করো।',
    target: 3,
    reward: 250,
    source: 'career',
    stat: 'runsStarted',
  },
  {
    id: 'subject_collector',
    title: 'Subject Collector',
    titleBn: 'বিষয় সংগ্রাহক',
    description: 'Pass 12 subject papers.',
    descriptionBn: '১২টি বিষয়ের খাতা পাস করো।',
    target: 12,
    reward: 650,
    source: 'save',
    stat: 'totalPapersCompleted',
  },
  {
    id: 'streak_scholar',
    title: 'Streak Scholar',
    titleBn: 'টানা জয়ের মেধাবী',
    description: 'Build a 6-subject streak.',
    descriptionBn: 'টানা ৬টি বিষয়ে জয়ের streak গড়ো।',
    target: 6,
    reward: 800,
    source: 'save',
    stat: 'bestStreak',
  },
  {
    id: 'close_call_pro',
    title: 'Close-Call Specialist',
    titleBn: 'অল্পের জন্য বাঁচার বিশেষজ্ঞ',
    description: 'Earn 12 close-call bonuses.',
    descriptionBn: '১২টি close-call bonus অর্জন করো।',
    target: 12,
    reward: 900,
    source: 'save',
    stat: 'totalCloseCalls',
  },
  {
    id: 'full_escape',
    title: 'Exam Hall Escape',
    titleBn: 'পরীক্ষার হল থেকে পালানো',
    description: 'Escape after clearing all 6 subjects.',
    descriptionBn: '৬টি বিষয় শেষ করে হল থেকে পালাও।',
    target: 1,
    reward: 1500,
    source: 'career',
    stat: 'bestEscapeScore',
  },
];

const STORAGE_KEY = 'sirghurleishesh.store-missions.v1';

export function getStoreMissionProgress(
  mission: StoreMission,
  saveStats: PersistentStats,
  careerStats: LocalCareerStats
): number {
  const value = mission.source === 'career'
    ? careerStats[mission.stat as keyof LocalCareerStats]
    : saveStats[mission.stat as keyof PersistentStats];
  return Math.min(mission.target, typeof value === 'number' ? Math.max(0, Math.floor(value)) : 0);
}

export function loadStoreMissionClaims(): StoreMissionId[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    const allowed = new Set(STORE_MISSIONS.map((mission) => mission.id));
    return [...new Set(parsed.filter((id): id is StoreMissionId => typeof id === 'string' && allowed.has(id as StoreMissionId)))];
  } catch {
    return [];
  }
}

export function saveStoreMissionClaims(claims: readonly StoreMissionId[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(claims));
  } catch {
    // Mission rewards remain available for the current session if storage is blocked.
  }
}

export function resetStoreMissionClaims(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The main save reset should still complete if storage is blocked.
  }
}
