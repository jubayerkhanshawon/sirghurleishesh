// Bangladesh Standard Time is UTC+06:00.
export function getNewYearEvent(now: number) {
  const local = new Date(now + 6 * 60 * 60 * 1000);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const eventYear = month === 11 ? year + 1 : year;
  const midnight = Date.UTC(eventYear, 0, 1) - 6 * 60 * 60 * 1000;
  const active = (month === 11 && day >= 20) || (month === 0 && day <= 15);
  return { active, year: eventYear, remaining: Math.max(0, midnight - now) };
}
