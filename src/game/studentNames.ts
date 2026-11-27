export const MALE_STUDENT_NAMES: readonly string[] = [
  'RAFID',
  'TANVIR',
  'SAAD',
  'ARAFAT',
  'FAHIM',
  'ABDUR',
  'FARHAN',
  'ZAYED',
  'MAHID',
  'SHAYOK',
  'TAHSIN',
  'IMRAN',
  'RAYHAN',
  'SAGOR',
  'LIKHON',
  'SAKIB',
  'NABIL',
  'TASIN',
];

export const MAX_STUDENT_NAME_LENGTH = 16;

/**
 * Normalizes a student name for display and 3D desk nameplates.
 */
export function sanitizeStudentName(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_STUDENT_NAME_LENGTH);
}

/**
 * A valid player name is required before starting a run.
 */
export function isValidPlayerName(raw: string): boolean {
  return sanitizeStudentName(raw).length > 0;
}

/**
 * Picks `count` unique random male boys' names for classmates' desk nameplates,
 * excluding any reserved names (such as Jubayer and the player's own name).
 */
export function pickRandomMaleNames(
  count: number,
  excludeNames: string[] = [],
  rng: () => number = Math.random
): string[] {
  const excluded = new Set(
    excludeNames
      .map((name) => sanitizeStudentName(name).toUpperCase())
      .filter(Boolean)
  );

  const pool = MALE_STUDENT_NAMES.filter(
    (name) => !excluded.has(name.toUpperCase())
  );

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const picked: string[] = [];
  for (let i = 0; i < count; i++) {
    if (i < pool.length) {
      picked.push(pool[i]);
    } else {
      picked.push(`BOY ${i + 1}`);
    }
  }
  return picked;
}
