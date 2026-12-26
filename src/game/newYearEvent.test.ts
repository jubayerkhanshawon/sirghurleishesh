import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getNewYearEvent } from './newYearEvent';

test('event dates and countdown use Bangladesh time', () => {
  const before = getNewYearEvent(Date.parse('2026-12-31T17:59:59Z'));
  assert.equal(before.active, true);
  assert.equal(before.year, 2027);
  assert.equal(before.remaining, 1000);
  const midnight = getNewYearEvent(Date.parse('2026-12-31T18:00:00Z'));
  assert.equal(midnight.active, true);
  assert.equal(midnight.year, 2027);
  assert.equal(midnight.remaining, 0);
});

test('event ends after January 15 in Bangladesh', () => {
  assert.equal(getNewYearEvent(Date.parse('2027-01-15T17:59:59Z')).active, true);
  assert.equal(getNewYearEvent(Date.parse('2027-01-15T18:00:00Z')).active, false);
});
