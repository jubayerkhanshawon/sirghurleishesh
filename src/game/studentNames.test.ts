import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidPlayerName,
  MALE_STUDENT_NAMES,
  pickRandomMaleNames,
  sanitizeStudentName,
} from './studentNames';

test('isValidPlayerName rejects empty/whitespace names and accepts non-empty names', () => {
  assert.equal(isValidPlayerName(''), false);
  assert.equal(isValidPlayerName('   \t\n  '), false);
  assert.equal(isValidPlayerName('Saad'), true);
  assert.equal(isValidPlayerName('  Rafid Khan  '), true);
});

test('sanitizeStudentName collapses whitespace and enforces max length', () => {
  assert.equal(sanitizeStudentName('  Tanvir   Ahmed  '), 'Tanvir Ahmed');
  assert.equal(
    sanitizeStudentName('VeryLongStudentNameHere').length,
    16
  );
});

test('pickRandomMaleNames returns unique male boys names excluding Jubayer and player name', () => {
  const picked = pickRandomMaleNames(7, ['JUBAYER', 'saad', 'Tanvir']);
  assert.equal(picked.length, 7);
  assert.equal(new Set(picked).size, 7);
  for (const name of picked) {
    assert.ok(MALE_STUDENT_NAMES.includes(name));
    assert.notEqual(name.toUpperCase(), 'JUBAYER');
    assert.notEqual(name.toUpperCase(), 'SAAD');
    assert.notEqual(name.toUpperCase(), 'TANVIR');
  }
});
