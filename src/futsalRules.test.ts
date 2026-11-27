import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTeam,
  adjustScore,
  clearSchedule,
  createEmptyState,
  disbandTeam,
  getMyTeamStatus,
  moveQueueTeam,
  normalizeState,
  removeQueueTeam,
  resolveWin,
} from './futsalRules';

test('addTeam auto-fills empty court slots left then right, then appends to queue', () => {
  let state = createEmptyState();
  state = addTeam(state, '  Alpha  ', 't1');
  assert.equal(state.court.left?.name, 'Alpha');
  assert.equal(state.court.right, null);
  assert.equal(state.queue.length, 0);

  state = addTeam(state, 'Beta', 't2');
  assert.equal(state.court.left?.id, 't1');
  assert.equal(state.court.right?.id, 't2');
  assert.equal(state.queue.length, 0);

  state = addTeam(state, 'Gamma', 't3');
  assert.equal(state.queue.length, 1);
  assert.equal(state.queue[0].id, 't3');
});

test('adjustScore increments and clamps at zero', () => {
  let state = createEmptyState();
  state = adjustScore(state, 'left', 1);
  state = adjustScore(state, 'left', 1);
  assert.equal(state.score.left, 2);

  state = adjustScore(state, 'left', -1);
  state = adjustScore(state, 'left', -1);
  state = adjustScore(state, 'left', -1);
  assert.equal(state.score.left, 0);
});

test('resolveWin keeps winner with streak+1, sends loser to end of queue with streak 0, pulls queue #1', () => {
  let state = createEmptyState();
  state = addTeam(state, 'Alpha', 't1');
  state = addTeam(state, 'Beta', 't2');
  state = addTeam(state, 'Gamma', 't3');
  state = addTeam(state, 'Delta', 't4');
  state = adjustScore(state, 'left', 3);
  state = adjustScore(state, 'right', 1);

  state = resolveWin(state, 'left');
  assert.equal(state.court.left?.id, 't1');
  assert.equal(state.court.left?.streak, 1);
  assert.equal(state.court.right?.id, 't3');
  assert.equal(state.court.right?.streak, 0);
  assert.deepEqual(state.score, { left: 0, right: 0 });
  assert.deepEqual(
    state.queue.map((t) => t.id),
    ['t4', 't2']
  );
  assert.equal(state.queue[1].streak, 0);
});

test('moveQueueTeam and removeQueueTeam manipulate queue safely', () => {
  let state = createEmptyState();
  state = addTeam(state, 'A', 't1');
  state = addTeam(state, 'B', 't2');
  state = addTeam(state, 'C', 't3');
  state = addTeam(state, 'D', 't4');
  state = addTeam(state, 'E', 't5');

  state = moveQueueTeam(state, 2, -1);
  assert.deepEqual(
    state.queue.map((t) => t.id),
    ['t3', 't5', 't4']
  );

  state = removeQueueTeam(state, 1);
  assert.deepEqual(
    state.queue.map((t) => t.id),
    ['t3', 't4']
  );
});

test('disbandTeam removes team from queue or court and refills court from queue', () => {
  let state = createEmptyState();
  state = addTeam(state, 'A', 't1');
  state = addTeam(state, 'B', 't2');
  state = addTeam(state, 'C', 't3');
  state = adjustScore(state, 'left', 2);

  state = disbandTeam(state, 't1');
  assert.equal(state.court.left?.id, 't3');
  assert.equal(state.court.right?.id, 't2');
  assert.equal(state.queue.length, 0);
  assert.deepEqual(state.score, { left: 0, right: 0 });

  state = disbandTeam(state, 't3');
  assert.equal(state.court.left?.id, 't2');
  assert.equal(state.court.right, null);
});

test('getMyTeamStatus reports exact queue number or playing status', () => {
  let state = createEmptyState();
  state = addTeam(state, 'Solo', 't1');
  assert.equal(getMyTeamStatus(state, 't1')?.status, 'waiting_opponent');

  state = addTeam(state, 'Opp', 't2');
  assert.equal(getMyTeamStatus(state, 't1')?.status, 'playing');

  state = addTeam(state, 'NextUp', 't3');
  state = addTeam(state, 'Wait2', 't4');
  assert.equal(getMyTeamStatus(state, 't3')?.queueNumber, 1);
  assert.equal(getMyTeamStatus(state, 't4')?.queueNumber, 2);
  assert.equal(getMyTeamStatus(state, 't4')?.label, 'อยู่คิวที่ 2');
});

test('normalizeState handles Firebase RTDB omitted nulls and object-shaped queues', () => {
  const normalized = normalizeState({
    court: { left: { id: 't1', name: 'A', streak: 2 } },
    queue: { 0: { id: 't2', name: 'B' } },
  });
  assert.equal(normalized.court.left?.id, 't1');
  assert.equal(normalized.court.right, null);
  assert.deepEqual(normalized.score, { left: 0, right: 0 });
  assert.equal(normalized.queue.length, 1);
  assert.equal(normalized.queue[0].streak, 0);
});

test('clearSchedule resets court teams, scores, and queue to empty state', () => {
  let state = createEmptyState();
  state = addTeam(state, 'A', 't1');
  state = addTeam(state, 'B', 't2');
  state = addTeam(state, 'C', 't3');
  state = adjustScore(state, 'left', 4);
  state = adjustScore(state, 'right', 2);

  const cleared = clearSchedule();
  assert.deepEqual(cleared, {
    court: { left: null, right: null },
    score: { left: 0, right: 0 },
    queue: [],
  });
});
