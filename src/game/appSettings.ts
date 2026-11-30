export type UiLanguage = 'bn' | 'en';
export type ClassroomTheme = 'classic' | 'night' | 'mint';

export interface AppSettings {
  language: UiLanguage;
  theme: ClassroomTheme;
  volume: number;
  haptics: boolean;
  muted: boolean;
  largeText: boolean;
  reduceMotion: boolean;
  highContrast: boolean;
}

export const APP_SETTINGS_KEY = 'sirghurleishesh.app-settings.v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  language: 'bn',
  theme: 'classic',
  volume: 0.75,
  haptics: false,
  muted: false,
  largeText: false,
  reduceMotion: false,
  highContrast: false,
};

export function loadAppSettings(): AppSettings {
  try {
    const parsed = JSON.parse(localStorage.getItem(APP_SETTINGS_KEY) ?? 'null') as Partial<AppSettings> | null;
    if (!parsed) return { ...DEFAULT_APP_SETTINGS };
    return {
      language: parsed.language === 'en' ? 'en' : 'bn',
      theme: parsed.theme === 'night' || parsed.theme === 'mint' ? parsed.theme : 'classic',
      volume: typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : DEFAULT_APP_SETTINGS.volume,
      haptics: parsed.haptics === true,
      muted: parsed.muted === true,
      largeText: parsed.largeText === true,
      reduceMotion: parsed.reduceMotion === true,
      highContrast: parsed.highContrast === true,
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Settings remain active for this session if browser storage is unavailable.
  }
}
