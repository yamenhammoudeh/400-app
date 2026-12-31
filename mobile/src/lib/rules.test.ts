/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ALLOWED_BIDS, formatPoints, isGameCode, normalizeGameCode, runningTotals, seatScores, teamOfSeat,
  teamProgress, winningTeam,
} from './rules.ts';

test('seats 1 & 3 are team 1, seats 2 & 4 are team 2', () => {
  assert.deepEqual([1, 2, 3, 4].map(teamOfSeat), [1, 2, 1, 2]);
});

test('made bids add, missed bids subtract', () => {
  const rounds = [
    { bids: [5, 5, 5, 5], made: [true, true, false, false] },
    { bids: [41, 2, 3, 2], made: [true, true, true, true] },
  ];
  assert.deepEqual(seatScores(rounds), [46, 7, -2, -3]);
  assert.deepEqual(runningTotals(rounds), [[5, 5, -5, -5], [46, 7, -2, -3]]);
});

test('a team only wins when the partner is not negative', () => {
  assert.equal(winningTeam([46, 7, -2, -3]), null);
  assert.equal(winningTeam([46, 7, 0, -3]), 1);
  assert.equal(winningTeam([2, 3, 2, 41]), 2);
  assert.equal(winningTeam([10, 41, 0, -1]), null);
  assert.equal(winningTeam([21, 0, 0, 0], 21), 1);
});

test('progress follows the best partner and never leaves 0..1', () => {
  assert.equal(teamProgress([20, 0, 5, 0], 1, 40), 0.5);
  assert.equal(teamProgress([-10, 0, -3, 0], 1), 0);
  assert.equal(teamProgress([99, 0, 0, 0], 1), 1);
});

test('bid list matches the house rules', () => {
  assert.deepEqual([...ALLOWED_BIDS], [2, 3, 4, 5, 6, 7, 10, 12, 14, 16, 27, 41]);
});

test('points and codes format for display and input', () => {
  assert.equal(formatPoints(5), '+5');
  assert.equal(formatPoints(-5), '-5');
  assert.equal(formatPoints(0), '0');
  assert.equal(normalizeGameCode(' ab-c2 3d9 '), 'ABC23D');
  assert.ok(isGameCode('ABC23D'));
  assert.ok(!isGameCode('ABC10O'));
  assert.ok(!isGameCode('ABC'));
});
