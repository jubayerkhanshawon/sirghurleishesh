export interface AtmosphereTarget {
  t: number; // 0 = Day (cool light), 1 = Late Afternoon (deep amber)
  hemiIntensity: number;
  keyIntensity: number;
  podiumLampIntensity: number;
  deskAccentIntensity: number;
  windowEmissiveIntensity: number;
}

export const DAY_COLORS = {
  // Warm daylight with cool window fill for a brighter, playful low-poly mood.
  hemiSky: 0xc8dcff,
  hemiGround: 0x4b3d32,
  keyLight: 0xffd6a3,
  windowColor: 0xb9e3ff,
  windowEmissive: 0x6fc9ff,
  bgFog: 0x39363a,
};

export const LATE_AFTERNOON_COLORS = {
  hemiSky: 0xe59a55,
  hemiGround: 0x302016,
  keyLight: 0xff9a4d,
  windowColor: 0xffbd78,
  windowEmissive: 0xe7782c,
  bgFog: 0x241710,
};

/**
 * Computes normalized session atmosphere progress [0..1]
 * 0.0 = Cool 'Day' light, 1.0 = Deep Amber 'Late Afternoon'
 */
export function computeAtmosphereProgress(
  progressPercent: number,
  elapsedSeconds: number,
  status: string
): number {
  if (status === 'title') {
    return 0;
  }
  const byProgress = Math.max(0, Math.min(1, progressPercent / 100));
  const byTime = Math.max(0, Math.min(1, elapsedSeconds / 32));
  const raw = Math.max(byProgress, byTime);
  // Smoothstep for gentle, natural temperature shift
  return raw * raw * (3 - 2 * raw);
}

export function computeAtmosphereRigParams(t: number): AtmosphereTarget {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    t: clamped,
    hemiIntensity: 1.08 - clamped * 0.18,
    keyIntensity: 2.15 + clamped * 0.65,
    podiumLampIntensity: 2.5 + clamped * 1.25,
    deskAccentIntensity: 0.78 + clamped * 0.62,
    windowEmissiveIntensity: 0.38 + clamped * 0.48,
  };
}
