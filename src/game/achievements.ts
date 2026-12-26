import { getNewYearEvent } from './newYearEvent';

export type AchievementId = 'first_escape' | 'no_fail_escape' | 'star_scholar' | 'close_call_pro' | 'new_year_champion';

export interface AchievementDefinition {
  id: AchievementId;
  icon: string;
  title: string;
  description: string;
  titleBn: string;
  descriptionBn: string;
}

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { id: 'new_year_champion', icon: '🎆', title: 'New Year Champion', description: 'Escape during the New Year event.', titleBn: 'নববর্ষ চ্যাম্পিয়ন', descriptionBn: 'নববর্ষ ইভেন্টে পরীক্ষার হল থেকে পালাও।' },
  { id: 'first_escape', icon: '🚪', title: 'First Escape', description: 'Clear all six subjects and leave the exam hall.', titleBn: 'প্রথম পালানো', descriptionBn: '৬টি বিষয় শেষ করে পরীক্ষার হল থেকে বের হও।' },
  { id: 'no_fail_escape', icon: '🧊', title: 'Cool Under Pressure', description: 'Escape without failing a subject in this run.', titleBn: 'ঠান্ডা মাথা', descriptionBn: 'এই রানে কোনো বিষয়ে না হেরে পালাও।' },
  { id: 'star_scholar', icon: '🌟', title: 'Star Scholar', description: 'Earn 15 or more stars across a full run.', titleBn: 'তারকা মেধাবী', descriptionBn: 'এক রানে সব মিলিয়ে ১৫ বা তার বেশি স্টার পাও।' },
  { id: 'close_call_pro', icon: '🎯', title: 'Close-Call Pro', description: 'Land five close-call bonuses in a full run.', titleBn: 'ক্লোজ-কল প্রো', descriptionBn: 'এক রানে ৫টি close-call bonus পাও।' },
];

export interface AchievementProgress {
  unlockedAt: Partial<Record<AchievementId, string>>;
}

const STORAGE_KEY = 'sirghurleishesh.achievements.v1';

export function loadAchievementProgress(): AchievementProgress {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as AchievementProgress | null;
    if (!parsed || !parsed.unlockedAt || typeof parsed.unlockedAt !== 'object') return { unlockedAt: {} };
    const allowed = new Set(ACHIEVEMENTS.map((achievement) => achievement.id));
    const unlockedAt: AchievementProgress['unlockedAt'] = {};
    for (const [id, date] of Object.entries(parsed.unlockedAt)) {
      if (allowed.has(id as AchievementId) && typeof date === 'string') unlockedAt[id as AchievementId] = date;
    }
    return { unlockedAt };
  } catch {
    return { unlockedAt: {} };
  }
}

export function unlockAchievements(
  progress: AchievementProgress,
  run: { noFails: boolean; totalStars: number; closeCalls: number },
  now = new Date()
): { progress: AchievementProgress; newlyUnlocked: AchievementId[] } {
  const next: AchievementProgress = { unlockedAt: { ...progress.unlockedAt } };
  const newlyUnlocked: AchievementId[] = [];
  const conditions: Record<AchievementId, boolean> = {
    new_year_champion: getNewYearEvent(now.getTime()).active,
    first_escape: true,
    no_fail_escape: run.noFails,
    star_scholar: run.totalStars >= 15,
    close_call_pro: run.closeCalls >= 5,
  };
  for (const achievement of ACHIEVEMENTS) {
    if (conditions[achievement.id] && !next.unlockedAt[achievement.id]) {
      next.unlockedAt[achievement.id] = now.toISOString();
      newlyUnlocked.push(achievement.id);
    }
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The run still completes even if achievements cannot be persisted.
  }
  return { progress: next, newlyUnlocked };
}
