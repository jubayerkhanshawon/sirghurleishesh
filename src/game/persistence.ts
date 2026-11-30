import {
  ALL_COSMETICS,
  CosmeticItem,
  DEFAULT_EQUIPPED_COSMETICS,
  DEFAULT_PURCHASED_COSMETICS,
  EquippedCosmetics,
  isCosmeticOwned,
  POWER_UP_ITEMS,
  PowerUpId,
  sanitizeEquippedCosmetics,
} from './cosmetics';
import { sanitizeStudentName } from './studentNames';

export const SAVE_STORAGE_KEY = 'sir_ghurlei_shesh_save_v1';

export interface PowerUpInventory {
  chalkToss: number;
  silentGel: number;
}

export interface PersistentStats {
  playerName: string;
  bestStreak: number;
  highestFailedProgress: number;
  totalPapersCompleted: number;
  totalCaught: number;
  totalPoints: number;
  spentPoints: number;
  totalCloseCalls: number;
  rageQuits: number;
  highestStageUnlocked: number;
  purchasedCosmeticIds: string[];
  equipped: EquippedCosmetics;
  inventory: PowerUpInventory;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export function createDefaultPersistentStats(): PersistentStats {
  return {
    playerName: '',
    bestStreak: 0,
    highestFailedProgress: 0,
    totalPapersCompleted: 0,
    totalCaught: 0,
    totalPoints: 0,
    spentPoints: 0,
    totalCloseCalls: 0,
    rageQuits: 0,
    highestStageUnlocked: 0,
    purchasedCosmeticIds: [...DEFAULT_PURCHASED_COSMETICS],
    equipped: { ...DEFAULT_EQUIPPED_COSMETICS },
    inventory: { chalkToss: 0, silentGel: 0 },
  };
}

export function getAvailablePoints(stats: Pick<PersistentStats, 'totalPoints' | 'spentPoints'>): number {
  return Math.max(0, stats.totalPoints - stats.spentPoints);
}

function getSafeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function clampNonNegInt(val: unknown, max = 1_000_000_000): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(max, Math.floor(val)));
}

function sanitizePurchasedIds(raw: unknown): string[] {
  const validSet = new Set(ALL_COSMETICS.map((c) => c.id));
  const out = new Set<string>(DEFAULT_PURCHASED_COSMETICS);
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (typeof id === 'string' && validSet.has(id)) {
        out.add(id);
      }
    }
  }
  return Array.from(out);
}

export function loadPersistentStats(
  storage?: StorageLike | null
): PersistentStats {
  const store = getSafeStorage(storage);
  if (!store) return createDefaultPersistentStats();

  try {
    const raw = store.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultPersistentStats();
    const parsed = JSON.parse(raw) as Partial<PersistentStats>;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultPersistentStats();
    }

    const playerName =
      typeof parsed.playerName === 'string'
        ? sanitizeStudentName(parsed.playerName)
        : '';
    const bestStreak = clampNonNegInt(parsed.bestStreak);
    const totalPoints = clampNonNegInt(parsed.totalPoints);
    const spentPoints = Math.min(totalPoints, clampNonNegInt(parsed.spentPoints));
    const totalCloseCalls = clampNonNegInt(parsed.totalCloseCalls);
    const highestFailedProgress = clampNonNegInt(
      parsed.highestFailedProgress,
      99
    );
    const totalPapersCompleted = clampNonNegInt(parsed.totalPapersCompleted);
    const totalCaught = clampNonNegInt(parsed.totalCaught);
    const rageQuits = clampNonNegInt(parsed.rageQuits);
    const highestStageUnlocked = clampNonNegInt(parsed.highestStageUnlocked, 5);
    const purchasedCosmeticIds = sanitizePurchasedIds(parsed.purchasedCosmeticIds);
    const rawInv = parsed.inventory as Partial<PowerUpInventory> | undefined;
    const inventory: PowerUpInventory = {
      chalkToss: clampNonNegInt(rawInv?.chalkToss, 3),
      silentGel: clampNonNegInt(rawInv?.silentGel, 3),
    };

    return {
      playerName,
      bestStreak,
      highestFailedProgress,
      totalPapersCompleted,
      totalCaught,
      totalPoints,
      spentPoints,
      totalCloseCalls,
      rageQuits,
      highestStageUnlocked,
      purchasedCosmeticIds,
      equipped: sanitizeEquippedCosmetics(parsed.equipped, {
        bestStreak,
        totalPoints,
        purchasedIds: purchasedCosmeticIds,
      }),
      inventory,
    };
  } catch {
    return createDefaultPersistentStats();
  }
}

export function savePersistentStats(
  stats: PersistentStats,
  storage?: StorageLike | null
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function resetPersistentStats(
  storage?: StorageLike | null
): PersistentStats {
  const defaults = createDefaultPersistentStats();
  const store = getSafeStorage(storage);
  if (store) {
    try {
      if (store.removeItem) {
        store.removeItem(SAVE_STORAGE_KEY);
      } else {
        store.setItem(SAVE_STORAGE_KEY, JSON.stringify(defaults));
      }
    } catch {
      // Ignore storage errors
    }
  }
  return defaults;
}

export function applyCompletedPaperStats(
  prev: PersistentStats,
  opts: {
    newStreak: number;
    paperScore: number;
    stageUnlocked: number;
    closeCalls?: number;
  }
): PersistentStats {
  const bestStreak = Math.max(prev.bestStreak, Math.max(0, opts.newStreak));
  const totalPoints = prev.totalPoints + Math.max(0, Math.floor(opts.paperScore));
  return {
    ...prev,
    bestStreak,
    totalPapersCompleted: prev.totalPapersCompleted + 1,
    totalPoints,
    totalCloseCalls: prev.totalCloseCalls + Math.max(0, Math.floor(opts.closeCalls ?? 0)),
    highestStageUnlocked: Math.max(
      prev.highestStageUnlocked,
      Math.min(5, Math.max(0, opts.stageUnlocked))
    ),
    equipped: sanitizeEquippedCosmetics(prev.equipped, {
      bestStreak,
      totalPoints,
      purchasedIds: prev.purchasedCosmeticIds,
    }),
  };
}

export function applyFailedRunStats(
  prev: PersistentStats,
  opts: {
    progress: number;
    wasCaught: boolean;
    earnedScore: number;
  }
): PersistentStats {
  const clampedFailProg = Math.max(0, Math.min(99, Math.floor(opts.progress)));
  const totalPoints = prev.totalPoints + Math.max(0, Math.floor(opts.earnedScore));
  return {
    ...prev,
    highestFailedProgress: Math.max(
      prev.highestFailedProgress,
      clampedFailProg
    ),
    totalCaught: prev.totalCaught + (opts.wasCaught ? 1 : 0),
    totalPoints,
    equipped: sanitizeEquippedCosmetics(prev.equipped, {
      bestStreak: prev.bestStreak,
      totalPoints,
      purchasedIds: prev.purchasedCosmeticIds,
    }),
  };
}

export function purchaseCosmeticInStats(
  prev: PersistentStats,
  item: CosmeticItem
): { purchased: boolean; nextStats: PersistentStats } {
  if (isCosmeticOwned(item, prev.purchasedCosmeticIds)) {
    return { purchased: false, nextStats: prev };
  }
  const available = getAvailablePoints(prev);
  if (available < item.unlockPoints) {
    return { purchased: false, nextStats: prev };
  }

  const nextPurchased = Array.from(
    new Set([...prev.purchasedCosmeticIds, item.id])
  );
  const nextEquipped: EquippedCosmetics = { ...prev.equipped };
  if (item.category === 'pen') nextEquipped.penId = item.id;
  if (item.category === 'cover') nextEquipped.coverId = item.id;
  if (item.category === 'deskItem') nextEquipped.deskItemId = item.id;

  return {
    purchased: true,
    nextStats: {
      ...prev,
      spentPoints: prev.spentPoints + item.unlockPoints,
      purchasedCosmeticIds: nextPurchased,
      equipped: sanitizeEquippedCosmetics(nextEquipped, {
        bestStreak: prev.bestStreak,
        totalPoints: prev.totalPoints,
        purchasedIds: nextPurchased,
      }),
    },
  };
}

export function purchasePowerUpInStats(
  prev: PersistentStats,
  powerUpId: PowerUpId
): { purchased: boolean; nextStats: PersistentStats } {
  const cfg = POWER_UP_ITEMS.find((p) => p.id === powerUpId);
  if (!cfg) return { purchased: false, nextStats: prev };
  const currentQty = prev.inventory[powerUpId] ?? 0;
  if (currentQty >= cfg.maxStack) {
    return { purchased: false, nextStats: prev };
  }
  if (getAvailablePoints(prev) < cfg.price) {
    return { purchased: false, nextStats: prev };
  }

  return {
    purchased: true,
    nextStats: {
      ...prev,
      spentPoints: prev.spentPoints + cfg.price,
      inventory: {
        ...prev.inventory,
        [powerUpId]: currentQty + 1,
      },
    },
  };
}

export function consumePowerUpInStats(
  prev: PersistentStats,
  powerUpId: PowerUpId
): { consumed: boolean; nextStats: PersistentStats } {
  const currentQty = prev.inventory[powerUpId] ?? 0;
  if (currentQty <= 0) {
    return { consumed: false, nextStats: prev };
  }
  return {
    consumed: true,
    nextStats: {
      ...prev,
      inventory: {
        ...prev.inventory,
        [powerUpId]: currentQty - 1,
      },
    },
  };
}
