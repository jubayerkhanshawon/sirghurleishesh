export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GraphicsQualityProfile {
  pixelRatioCap: number;
  shadows: boolean;
  shadowMapSize: number;
  anisotropy: number;
  confettiCount: number;
  writingParticleCount: number;
}

export const GRAPHICS_QUALITY_PROFILES: Record<
  GraphicsQuality,
  GraphicsQualityProfile
> = {
  low: {
    pixelRatioCap: 0.85,
    shadows: false,
    shadowMapSize: 256,
    anisotropy: 1,
    confettiCount: 40,
    writingParticleCount: 10,
  },
  medium: {
    pixelRatioCap: 1.25,
    shadows: true,
    shadowMapSize: 768,
    anisotropy: 4,
    confettiCount: 90,
    writingParticleCount: 20,
  },
  high: {
    pixelRatioCap: 1.75,
    shadows: true,
    shadowMapSize: 1536,
    anisotropy: 8,
    confettiCount: 140,
    writingParticleCount: 32,
  },
};

export const GRAPHICS_QUALITY_STORAGE_KEY = 'sirghurleishesh.graphics-quality';

export function isGraphicsQuality(value: unknown): value is GraphicsQuality {
  return value === 'low' || value === 'medium' || value === 'high';
}

export function detectInitialGraphicsQuality(
  signals: {
    cores?: number;
    memory?: number;
    pixelRatio?: number;
    smallTouchScreen?: boolean;
  }
): GraphicsQuality {
  const cores = signals.cores ?? 0;
  const memory = signals.memory ?? 0;
  const pixelRatio = signals.pixelRatio ?? 1;
  const smallTouchScreen = signals.smallTouchScreen ?? false;

  if (
    (cores > 0 && cores <= 4) ||
    (memory > 0 && memory <= 4) ||
    (smallTouchScreen && cores < 8 && memory < 8) ||
    (pixelRatio >= 3 && (cores < 8 || memory < 8))
  ) {
    return 'low';
  }

  if (cores >= 8 && memory >= 8) return 'high';
  return 'medium';
}

export function nextGraphicsQuality(
  quality: GraphicsQuality
): GraphicsQuality {
  if (quality === 'low') return 'medium';
  if (quality === 'medium') return 'high';
  return 'low';
}
