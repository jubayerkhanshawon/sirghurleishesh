import type { ClassroomTheme } from './appSettings';

export interface ClassroomThemePalette {
  background: number;
  fog: number;
  wall: number;
  floor: number;
  desks: number;
  sky: number;
  ground: number;
  keyLight: number;
  boardGlow: number;
}

export const CLASSROOM_THEME_PALETTES: Record<ClassroomTheme, ClassroomThemePalette> = {
  classic: {
    background: 0x111920, fog: 0x111920, wall: 0x252e36, floor: 0xc29a70,
    desks: 0x76583b, sky: 0x7696ad, ground: 0x252a2b, keyLight: 0xc7d6dc, boardGlow: 0x6e9b78,
  },
  night: {
    background: 0x080e1b, fog: 0x0a1222, wall: 0x8293b4, floor: 0x9b8069,
    desks: 0x756055, sky: 0x516da4, ground: 0x171c2c, keyLight: 0x9bb8ff, boardGlow: 0x536cbd,
  },
  mint: {
    background: 0x10201d, fog: 0x12241f, wall: 0xb2d0bd, floor: 0xb9976e,
    desks: 0x76583b, sky: 0x91cdbb, ground: 0x303d34, keyLight: 0xffd7a6, boardGlow: 0x6fba91,
  },
};
