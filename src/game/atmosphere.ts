export interface AtmosphereTarget {
  t: number; // 0 = Day (cool light), 1 = Late Afternoon (deep amber)
  hemiIntensity: number;
  keyIntensity: number;
  podiumLampIntensity: number;
  deskAccentIntensity: number;
  windowEmissiveIntensity: number;
}

export const DAY_COLORS = {
  hemiSky: 0x8bb8f8,
  hemiGround: 0x1b2230,
  keyLight: 0xd6e8ff,
  windowColor: 0xbae6fd,
  windowEmissive: 0x38bdf8,
  bgFog: 0x0b0e15,
};

export const LATE_AFTERNOON_COLORS = {
  hemiSky: 0xd97724,
  hemiGround: 0x1c1009,
  keyLight: 0xff7b24,
  windowColor: 0xff9a3c,
  windowEmissive: 0xd9580c,
  bgFog: 0x130c09,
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
    hemiIntensity: 1.02 - clamped * 0.18,
    keyIntensity: 2.0 + clamped * 0.65,
    podiumLampIntensity: 2.6 + clamped * 2.1,
    deskAccentIntensity: 0.95 + clamped * 0.95,
    windowEmissiveIntensity: 0.55 + clamped * 0.65,
  };
}
