export type CosmeticCategory = 'pen' | 'cover' | 'deskItem';

export interface CosmeticItem {
  id: string;
  category: CosmeticCategory;
  name: string;
  description: string;
  unlockPoints: number;
  unlockStreak: number;
  primaryColor: number;
  accentColor: number;
  swatchCss: string;
}

export interface CosmeticUnlockStats {
  totalPoints: number;
  bestStreak: number;
  availablePoints?: number;
  purchasedIds?: readonly string[];
}

export interface EquippedCosmetics {
  penId: string;
  coverId: string;
  deskItemId: string;
}

export const DEFAULT_EQUIPPED_COSMETICS: EquippedCosmetics = {
  penId: 'classic_amber',
  coverId: 'slate_classic',
  deskItemId: 'none',
};

export const DEFAULT_PURCHASED_COSMETICS: readonly string[] = [
  'classic_amber',
  'slate_classic',
  'none',
];

export const PEN_STYLES: CosmeticItem[] = [
  {
    id: 'classic_amber',
    category: 'pen',
    name: 'Amber Ballpoint',
    description: 'Standard issue classroom pen.',
    unlockPoints: 0,
    unlockStreak: 0,
    primaryColor: 0xf59e0b,
    accentColor: 0xd4d4d8,
    swatchCss: '#f59e0b',
  },
  {
    id: 'cobalt_gel',
    category: 'pen',
    name: 'Cobalt Gel',
    description: 'Smooth quick-dry blue ink runner.',
    unlockPoints: 1800,
    unlockStreak: 99,
    primaryColor: 0x2563eb,
    accentColor: 0x93c5fd,
    swatchCss: '#2563eb',
  },
  {
    id: 'emerald_quill',
    category: 'pen',
    name: 'Emerald Viper',
    description: 'Anodized jade barrel with silver tip.',
    unlockPoints: 3500,
    unlockStreak: 99,
    primaryColor: 0x059669,
    accentColor: 0x6ee7b7,
    swatchCss: '#10b981',
  },
  {
    id: 'crimson_fountain',
    category: 'pen',
    name: 'Crimson Fountain',
    description: 'Ruby lacquer barrel with brass nib.',
    unlockPoints: 6500,
    unlockStreak: 99,
    primaryColor: 0xb91c1c,
    accentColor: 0xfbbf24,
    swatchCss: '#b91c1c',
  },
  {
    id: 'violet_carbon',
    category: 'pen',
    name: 'Violet Carbon',
    description: 'Stealth purple carbon-weave chassis.',
    unlockPoints: 10000,
    unlockStreak: 99,
    primaryColor: 0x6d28d9,
    accentColor: 0xc4b5fd,
    swatchCss: '#7c3aed',
  },
  {
    id: 'obsidian_gold',
    category: 'pen',
    name: 'Obsidian Gold',
    description: 'Matte black executive 24k trim.',
    unlockPoints: 16000,
    unlockStreak: 99,
    primaryColor: 0x18181b,
    accentColor: 0xf59e0b,
    swatchCss: '#fbbf24',
  },
];

export const COVER_STYLES: CosmeticItem[] = [
  {
    id: 'slate_classic',
    category: 'cover',
    name: 'Charcoal Khata',
    description: 'Plain dark school notebook.',
    unlockPoints: 0,
    unlockStreak: 0,
    primaryColor: 0x262932,
    accentColor: 0x3b4252,
    swatchCss: '#3b4252',
  },
  {
    id: 'emerald_honors',
    category: 'cover',
    name: 'Emerald Honors',
    description: 'Forest green cover with gold spine.',
    unlockPoints: 2200,
    unlockStreak: 99,
    primaryColor: 0x14532d,
    accentColor: 0xd97706,
    swatchCss: '#15803d',
  },
  {
    id: 'crimson_hardbound',
    category: 'cover',
    name: 'Crimson Scholar',
    description: 'Deep burgundy linen with ivory trim.',
    unlockPoints: 4800,
    unlockStreak: 99,
    primaryColor: 0x7f1d1d,
    accentColor: 0xfde68a,
    swatchCss: '#991b1b',
  },
  {
    id: 'royal_indigo',
    category: 'cover',
    name: 'Royal Indigo',
    description: 'Midnight blue hardbound cover.',
    unlockPoints: 8500,
    unlockStreak: 99,
    primaryColor: 0x1e3a8a,
    accentColor: 0x94a3b8,
    swatchCss: '#3b82f6',
  },
  {
    id: 'sunset_leather',
    category: 'cover',
    name: 'Amber Leather',
    description: 'Stitched sienna journal cover.',
    unlockPoints: 14000,
    unlockStreak: 99,
    primaryColor: 0x7c2d12,
    accentColor: 0xfbbf24,
    swatchCss: '#c2410c',
  },
  {
    id: 'midnight_gold',
    category: 'cover',
    name: 'Valedictorian Foil',
    description: 'Jet obsidian cover with 24k spine.',
    unlockPoints: 20000,
    unlockStreak: 99,
    primaryColor: 0x09090b,
    accentColor: 0xfbbf24,
    swatchCss: '#eab308',
  },
];

export const DESK_ITEMS: CosmeticItem[] = [
  {
    id: 'none',
    category: 'deskItem',
    name: 'Clean Desk',
    description: 'Nothing extra to draw suspicion.',
    unlockPoints: 0,
    unlockStreak: 0,
    primaryColor: 0x000000,
    accentColor: 0x000000,
    swatchCss: '#334155',
  },
  {
    id: 'rubiks_cube',
    category: 'deskItem',
    name: 'Mini Puzzle Cube',
    description: 'Pocket 3D cube on your desk corner.',
    unlockPoints: 2800,
    unlockStreak: 99,
    primaryColor: 0xef4444,
    accentColor: 0x3b82f6,
    swatchCss: '#ef4444',
  },
  {
    id: 'chai_cup',
    category: 'deskItem',
    name: 'Canteen Chai Cup',
    description: 'Warm ceramic cup for long periods.',
    unlockPoints: 5500,
    unlockStreak: 99,
    primaryColor: 0xe7e5e4,
    accentColor: 0xb45309,
    swatchCss: '#d97706',
  },
  {
    id: 'brass_hourglass',
    category: 'deskItem',
    name: 'Brass Hourglass',
    description: 'Antique sand timer for clutch runs.',
    unlockPoints: 11000,
    unlockStreak: 99,
    primaryColor: 0xd97706,
    accentColor: 0xfef3c7,
    swatchCss: '#f59e0b',
  },
  {
    id: 'golden_trophy',
    category: 'deskItem',
    name: 'Backbench Trophy',
    description: 'Brushed brass cup for Higher Math survivors.',
    unlockPoints: 18500,
    unlockStreak: 99,
    primaryColor: 0xfbbf24,
    accentColor: 0x1e293b,
    swatchCss: '#fbbf24',
  },
];

export const ALL_COSMETICS: CosmeticItem[] = [
  ...PEN_STYLES,
  ...COVER_STYLES,
  ...DESK_ITEMS,
];

export type PowerUpId = 'chalkToss' | 'silentGel';

export interface PowerUpItem {
  id: PowerUpId;
  name: string;
  hotkey: string;
  description: string;
  price: number;
  maxStack: number;
}

export const POWER_UP_ITEMS: PowerUpItem[] = [
  {
    id: 'chalkToss',
    name: 'Chalk Toss',
    hotkey: 'Q',
    description: 'Distracts Sir back to the board for 2.2s.',
    price: 650,
    maxStack: 3,
  },
  {
    id: 'silentGel',
    name: 'Silent Gel Refill',
    hotkey: 'E',
    description: '50% less Noise buildup for 8s.',
    price: 850,
    maxStack: 3,
  },
];

export function isCosmeticOwned(
  item: CosmeticItem,
  purchasedIds?: readonly string[]
): boolean {
  if (item.unlockPoints <= 0 && item.unlockStreak <= 0) return true;
  return Array.isArray(purchasedIds) && purchasedIds.includes(item.id);
}

export function canAffordCosmetic(
  item: CosmeticItem,
  availablePoints: number,
  purchasedIds?: readonly string[]
): boolean {
  if (isCosmeticOwned(item, purchasedIds)) return false;
  return availablePoints >= item.unlockPoints;
}

export function isCosmeticUnlocked(
  item: CosmeticItem,
  stats: CosmeticUnlockStats
): boolean {
  if (item.unlockPoints <= 0 && item.unlockStreak <= 0) return true;
  if (stats.purchasedIds !== undefined) {
    return isCosmeticOwned(item, stats.purchasedIds);
  }
  return stats.totalPoints >= item.unlockPoints;
}

export function getUnlockedCosmeticIds(stats: CosmeticUnlockStats): string[] {
  return ALL_COSMETICS.filter((item) => isCosmeticUnlocked(item, stats)).map(
    (item) => item.id
  );
}

export function getNewlyUnlockedCosmetics(
  prevStats: CosmeticUnlockStats,
  nextStats: CosmeticUnlockStats
): CosmeticItem[] {
  return ALL_COSMETICS.filter(
    (item) =>
      !isCosmeticUnlocked(item, prevStats) && isCosmeticUnlocked(item, nextStats)
  );
}

export function sanitizeEquippedCosmetics(
  selection: Partial<EquippedCosmetics> | null | undefined,
  stats: CosmeticUnlockStats
): EquippedCosmetics {
  const pen = PEN_STYLES.find(
    (item) => item.id === selection?.penId && isCosmeticUnlocked(item, stats)
  );
  const cover = COVER_STYLES.find(
    (item) => item.id === selection?.coverId && isCosmeticUnlocked(item, stats)
  );
  const deskItem = DESK_ITEMS.find(
    (item) =>
      item.id === selection?.deskItemId && isCosmeticUnlocked(item, stats)
  );

  return {
    penId: pen ? pen.id : DEFAULT_EQUIPPED_COSMETICS.penId,
    coverId: cover ? cover.id : DEFAULT_EQUIPPED_COSMETICS.coverId,
    deskItemId: deskItem ? deskItem.id : DEFAULT_EQUIPPED_COSMETICS.deskItemId,
  };
}
