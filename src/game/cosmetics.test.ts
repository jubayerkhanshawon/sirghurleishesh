import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAffordCosmetic,
  COVER_STYLES,
  DEFAULT_EQUIPPED_COSMETICS,
  DEFAULT_PURCHASED_COSMETICS,
  DESK_ITEMS,
  isCosmeticOwned,
  isCosmeticUnlocked,
  PEN_STYLES,
  sanitizeEquippedCosmetics,
} from './cosmetics';

test('default cosmetics are owned at 0 points, while store items require purchasing with steep points', () => {
  const zeroStats = {
    totalPoints: 0,
    bestStreak: 0,
    purchasedIds: DEFAULT_PURCHASED_COSMETICS,
  };
  assert.equal(isCosmeticUnlocked(PEN_STYLES[0], zeroStats), true);
  assert.equal(isCosmeticUnlocked(PEN_STYLES[1], zeroStats), false);
  assert.equal(isCosmeticUnlocked(COVER_STYLES[1], zeroStats), false);
  assert.equal(isCosmeticUnlocked(DESK_ITEMS[1], zeroStats), false);

  // Steep store prices prevent easy grinding
  assert.ok(PEN_STYLES[1].unlockPoints >= 1500);
  assert.ok(PEN_STYLES[PEN_STYLES.length - 1].unlockPoints >= 15000);
  assert.equal(canAffordCosmetic(PEN_STYLES[1], 1000, DEFAULT_PURCHASED_COSMETICS), false);
  assert.equal(canAffordCosmetic(PEN_STYLES[1], 1800, DEFAULT_PURCHASED_COSMETICS), true);
  assert.equal(isCosmeticOwned(PEN_STYLES[1], ['classic_amber', 'cobalt_gel']), true);
});

test('sanitizeEquippedCosmetics falls back to defaults for unowned or unknown ids', () => {
  const sanitized = sanitizeEquippedCosmetics(
    {
      penId: 'obsidian_gold',
      coverId: 'nonexistent',
      deskItemId: 'chai_cup',
    },
    {
      totalPoints: 5000,
      bestStreak: 3,
      purchasedIds: DEFAULT_PURCHASED_COSMETICS,
    }
  );

  assert.equal(sanitized.penId, DEFAULT_EQUIPPED_COSMETICS.penId);
  assert.equal(sanitized.coverId, DEFAULT_EQUIPPED_COSMETICS.coverId);
  assert.equal(sanitized.deskItemId, DEFAULT_EQUIPPED_COSMETICS.deskItemId);
});
