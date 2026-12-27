// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The deadline of one hook call: counted from the event's row, every share of it inside it, every cut named.
const test = require('node:test');
const assert = require('node:assert/strict');
const { deadlineOf } = require('../../adapters/deadline.cjs');

/** A clock a test moves by hand. */
function handClock() {
  let ms = 0;
  return { elapsedMs: () => ms, moveTo: (at) => { ms = at; } };
}
const ROWS = [{ event: 'Stop', timeout: 5 }, { event: 'PostToolUse', timeout: 10 }];

test('the deadline is the event\'s row\'s timeout less 2 s, from where the call began; the port\'s own row where none names it', () => {
  const clock = handClock();
  assert.deepEqual([deadlineOf(clock, ROWS, 'Stop', 0).left(), deadlineOf(clock, ROWS, 'PostToolUse', 0).left(), deadlineOf(clock, ROWS, 'Stop', 400).left(),
    deadlineOf(clock, [], 'PreToolUse', 0).left(), deadlineOf(clock, ROWS, 'NoSuchEvent', 0).left()], [3000, 8000, 3400, 8000, 8000]);
  const deadline = deadlineOf(clock, ROWS, 'Stop', 0);
  clock.moveTo(3000);
  assert.deepEqual([deadline.left(), deadline.past(), deadline.stopLeft()], [0, false, 1000], 'at the deadline: not past; a child is awaited half the spare more');
  clock.moveTo(3001);
  assert.deepEqual([deadline.left(), deadline.past(), deadline.stopLeft(), deadlineOf(clock, ROWS, 'Stop', -2000).stopLeft()], [-1, true, 999, 0], 'never below 0');
});

test('the port\'s read of a command is 300 ms and a handler\'s own deadline 1.5 s from where each starts, never past the call\'s', () => {
  const clock = handClock();
  const deadline = deadlineOf(clock, [], 'PreToolUse', 0);
  clock.moveTo(1000);
  const [read, handler] = [deadline.read(), deadline.handler()];
  assert.deepEqual([read.left(), handler.left(), handler.share(100).left(), handler.share(9000).left()], [300, 1500, 100, 1500]);
  clock.moveTo(1300);
  assert.deepEqual([read.past(), handler.past()], [false, false]);
  clock.moveTo(1301);
  assert.deepEqual([read.past(), handler.past()], [true, false]);
  clock.moveTo(7900);
  assert.deepEqual([deadline.read().left(), deadline.handler().left()], [100, 100], 'a share begun near the deadline ends with it');
  clock.moveTo(8200);
  assert.deepEqual([deadline.read().past(), deadline.handler().past()], [true, true], 'begun past the deadline: past at once');
});

test('a wait is cut at the deadline, a handler\'s sooner by its row less 1 s, never before 0.5 s; each cut a named hook-timeout', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clock = handClock();
  const deadline = deadlineOf(clock, [], 'PreToolUse', 0);
  const hang = new Promise(() => {});
  const ended = [];
  const watch = (wait) => wait.then((value) => ended.push(value), (err) => ended.push([err.code, err.message]));
  const waits = [watch(deadline.cut('notice', hang)), watch(deadline.cutHandler('one.h', hang, 1)), watch(deadline.cutHandler('five.h', hang, 5)),
    watch(deadline.cutHandler('ten.h', hang, 10)), watch(deadline.cut('port', ['a value'])), watch(deadline.cutHandler('quick.h', Promise.resolve({ verdict: 'deny' }), 10))];
  const after = async (ms) => {
    t.mock.timers.tick(ms);
    await new Promise((resolve) => { setImmediate(resolve); });
    return ended.splice(0);
  };
  assert.deepEqual(await after(499), [['a value'], { verdict: 'deny' }], 'what answers in time is handed on as it is');
  assert.deepEqual(await after(1), [['hook-timeout', 'hook-timeout: one.h']], 'a 1 s row: its own 0.5 s');
  assert.deepEqual([await after(3499), await after(1)], [[], [['hook-timeout', 'hook-timeout: five.h']]], 'a 5 s row: 4 s');
  assert.deepEqual([await after(3999), await after(1)], [[], [['hook-timeout', 'hook-timeout: notice'], ['hook-timeout', 'hook-timeout: ten.h']]],
    'a 10 s row is cut at the call\'s 8 s, not at its own 9 s');
  await Promise.all(waits);
  clock.moveTo(7000);
  const late = watch(deadline.cutHandler('late.h', hang, 10));
  assert.deepEqual([await after(999), await after(1)], [[], [['hook-timeout', 'hook-timeout: late.h']]], 'begun 1 s before the deadline: cut then');
  await late;
});
