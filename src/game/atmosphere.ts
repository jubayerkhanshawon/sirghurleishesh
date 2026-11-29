export interface AtmosphereTarget {
  t: number; // 0 = Day (cool light), 1 = Late Afternoon (deep amber)
  hemiIntensity: number;
  keyIntensity: number;
  podiumLampIntensity: number;
  deskAccentIntensity: number;
  windowEmissiveIntensity: number;
}

export const DAY_COLORS = {
  hemiSky: 0x7696ad,
  hemiGround: 0x252a2b,
  keyLight: 0xc7d6dc,
  windowColor: 0xa9c7d0,
  windowEmissive: 0x4a91a5,
  bgFog: 0x111920,
};

export const LATE_AFTERNOON_COLORS = {
  hemiSky: 0xb57f59,
  hemiGround: 0x24170f,
  keyLight: 0xffd4ad,
  windowColor: 0xffc98c,
  windowEmissive: 0xc47d49,
  bgFog: 0x1d1712,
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
    hemiIntensity: 0.78 - clamped * 0.1,
    keyIntensity: 1.82 + clamped * 0.28,
    podiumLampIntensity: 2.5 + clamped * 1.25,
    deskAccentIntensity: 0.78 + clamped * 0.62,
    windowEmissiveIntensity: 0.38 + clamped * 0.48,
  };
}
