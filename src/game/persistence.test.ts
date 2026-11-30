import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCompletedPaperStats,
  applyFailedRunStats,
  consumePowerUpInStats,
  createDefaultPersistentStats,
  getAvailablePoints,
  loadPersistentStats,
  purchaseCosmeticInStats,
  purchasePowerUpInStats,
  resetPersistentStats,
  SAVE_STORAGE_KEY,
  savePersistentStats,
  StorageLike,
} from './persistence';
import { PEN_STYLES } from './cosmetics';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('persistence saves, loads, clamps invalid values, and resets cleanly', () => {
  const store = createMemoryStorage();
  let stats = { ...createDefaultPersistentStats(), playerName: 'Rafid' };
  stats = applyCompletedPaperStats(stats, {
    newStreak: 2,
    paperScore: 1250,
    stageUnlocked: 1,
    closeCalls: 4,
  });
  stats = applyFailedRunStats(stats, {
    progress: 87.6,
    wasCaught: true,
    earnedScore: 300,
  });

  assert.equal(stats.playerName, 'Rafid');
  assert.equal(stats.bestStreak, 2);
  assert.equal(stats.totalPapersCompleted, 1);
  assert.equal(stats.totalCloseCalls, 4);
  assert.equal(stats.totalCaught, 1);
  assert.equal(stats.highestFailedProgress, 87);
  assert.equal(stats.totalPoints, 1550);
  assert.equal(stats.highestStageUnlocked, 1);

  savePersistentStats(stats, store);
  const loaded = loadPersistentStats(store);
  assert.deepEqual(loaded, stats);

  // Corrupt JSON recovers safely
  store.setItem(SAVE_STORAGE_KEY, '{not-valid-json');
  assert.deepEqual(loadPersistentStats(store), createDefaultPersistentStats());

  const reset = resetPersistentStats(store);
  assert.deepEqual(reset, createDefaultPersistentStats());
  assert.deepEqual(loadPersistentStats(store), createDefaultPersistentStats());
});

test('store purchases deduct spendable points, unlock & equip item, and reject insufficient funds', () => {
  let stats = createDefaultPersistentStats();
  stats = applyCompletedPaperStats(stats, {
    newStreak: 1,
    paperScore: 2000,
    stageUnlocked: 1,
  });
  assert.equal(getAvailablePoints(stats), 2000);

  const expensivePen = PEN_STYLES[PEN_STYLES.length - 1];
  const failBuy = purchaseCosmeticInStats(stats, expensivePen);
  assert.equal(failBuy.purchased, false);
  assert.equal(getAvailablePoints(failBuy.nextStats), 2000);

  const cobaltPen = PEN_STYLES[1]; // 1800 PTS
  const okBuy = purchaseCosmeticInStats(stats, cobaltPen);
  assert.equal(okBuy.purchased, true);
  assert.equal(getAvailablePoints(okBuy.nextStats), 2000 - cobaltPen.unlockPoints);
  assert.equal(okBuy.nextStats.equipped.penId, cobaltPen.id);
  assert.ok(okBuy.nextStats.purchasedCosmeticIds.includes(cobaltPen.id));

  // Power-up purchase & consume
  const buyPu = purchasePowerUpInStats(stats, 'chalkToss');
  assert.equal(buyPu.purchased, true);
  assert.equal(buyPu.nextStats.inventory.chalkToss, 1);
  const usePu = consumePowerUpInStats(buyPu.nextStats, 'chalkToss');
  assert.equal(usePu.consumed, true);
  assert.equal(usePu.nextStats.inventory.chalkToss, 0);
});
