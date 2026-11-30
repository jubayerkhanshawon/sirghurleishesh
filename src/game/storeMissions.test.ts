import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultPersistentStats } from './persistence';
import { LocalCareerStats } from './localCareerStats';
import { getStoreMissionProgress, STORE_MISSIONS } from './storeMissions';

test('career mission progress reads its matching lifetime stats and caps at target', () => {
  const save = {
    ...createDefaultPersistentStats(),
    totalPapersCompleted: 16,
    bestStreak: 6,
    totalCloseCalls: 14,
  };
  const career: LocalCareerStats = {
    runsStarted: 5,
    bestEscapeScore: 8400,
    bestClearTime: 31.2,
  };

  assert.equal(getStoreMissionProgress(STORE_MISSIONS[0], save, career), 3);
  assert.equal(getStoreMissionProgress(STORE_MISSIONS[1], save, career), 12);
  assert.equal(getStoreMissionProgress(STORE_MISSIONS[2], save, career), 6);
  assert.equal(getStoreMissionProgress(STORE_MISSIONS[3], save, career), 12);
  assert.equal(getStoreMissionProgress(STORE_MISSIONS[4], save, career), 1);
});

test('full escape mission stays incomplete until a six-subject escape has a saved score', () => {
  const save = createDefaultPersistentStats();
  const career: LocalCareerStats = {
    runsStarted: 1,
    bestEscapeScore: 0,
    bestClearTime: null,
  };

  assert.equal(getStoreMissionProgress(STORE_MISSIONS[4], save, career), 0);
  assert.equal(getStoreMissionProgress(STORE_MISSIONS[0], save, career), 1);
});
