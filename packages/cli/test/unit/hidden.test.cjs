// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The terminal's secret question over a raw-mode input: the answer is kept as typed (its spaces too), a backspace is applied, Ctrl-D ends
// the line and is never part of it, Ctrl-C answers nothing, and the echo is back on after.
const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { createTerminal } = require('../../adapters/terminal.cjs');

function rawTerminal() {
  const input = Object.assign(new PassThrough(), { isTTY: true, modes: [] });
  input.setRawMode = (on) => input.modes.push(on);
  const err = new PassThrough();
  return { input, terminal: createTerminal({ in: input, err, person: () => true }) };
}

test('a secret keeps its spaces, applies a backspace, ends at Ctrl-D without it, and Ctrl-C answers nothing', async () => {
  const { input, terminal } = rawTerminal();
  const typed = (text) => {
    const answer = terminal.secret('passphrase: ');
    setImmediate(() => input.write(text));
    return answer;
  };
  assert.equal(await typed('  two words x\u007f  \r'), '  two words   ');
  assert.equal(await typed('ended by ctrl-d\u0004'), 'ended by ctrl-d');
  assert.equal(await typed('gone\u0003\r'), null);
  assert.deepEqual(input.modes, [true, false, true, false, true, false], 'raw mode on while typed, off after each');
  terminal.close();
});
