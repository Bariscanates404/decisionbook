// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What holds a repository's AtlasBound version, over a repository in memory: the word `pin` takes, the pin file read, and doctor's row
// (measured, or failed with the line that fixes it), from the pin or from an add-on's answer `releaseHeld`.
const test = require('node:test');
const assert = require('node:assert/strict');
const { testing: { memoryFs } } = require('@atlasbound/kit');
const { pinWord, pinRead } = require('../../core/pin.cjs');
const { pinProbe } = require('../../steps/pin.cjs');

const PIN = '.atlasbound-version';
const TEAM = { by: 'team', mode: 'stable', version: '0.31.0', outside: false, install: 'npm install -g a@0.31.0 t@0.31.0', said: '', holds: 'Team holds it' };
/** The io doctor's row reads: a repository holding `files`, this install at 0.30.1, an add-on that answers `team` (null: none). */
const pinIo = (files, team = null) => ({ root: '/repo', fs: memoryFs(files), version: '0.30.1', answer: async () => team,
  self: { node: '/n/node', bin: '/i/bin/atlasbound.cjs' } });

test('pin takes nothing, off or one release version; any other word, a prerelease or more words are refused', () => {
  assert.deepEqual([[], ['off'], ['0.31.0']].map(pinWord), [null, 'off', '0.31.0']);
  for (const words of [['0.31'], ['0.31.0-rc.1'], ['v0.31.0'], ['0.31.0', 'off'], ['on']]) {
    assert.throws(() => pinWord(words), { code: 'pin-invalid' }, words.join(' '));
  }
  assert.deepEqual(['0.31.0\n', ' 0.31.0 ', '0.31', '', 'off\n'].map(pinRead), ['0.31.0', '0.31.0', null, null, null]);
});

test('doctor\'s row says what holds the version and fails, naming the fix, where this install is outside it', async () => {
  const rows = [
    [{}, null, { state: 'measured', says: 'no version pinned here' }],
    [{ [PIN]: '0.30.1\n' }, null, { state: 'measured', says: 'this repository stays on 0.30.1, as installed' }],
    [{ [PIN]: '0.31.0\n' }, null, { state: 'failed', says: 'this repository stays on 0.31.0, you have 0.30.1; fix: npm install -g atlasbound@0.31.0' }],
    [{ [PIN]: 'latest\n' }, null, { state: 'failed', says: `${PIN} holds no release version (x.y.z), so it pins nothing; to write it again, or with off to remove it, ` +
      'at your own terminal: atlasbound pin <x.y.z> (if it is not found there: "/n/node" "/i/bin/atlasbound.cjs" pin <x.y.z>)' }],
    [{}, TEAM, { state: 'measured', says: 'Team holds it' }],
    [{}, { ...TEAM, outside: true, said: 'From then it cannot send.' }, { state: 'failed', says: 'Team holds it; this computer is outside it: ' +
      'From then it cannot send. fix: npm install -g a@0.31.0 t@0.31.0' }],
  ];
  for (const [files, team, row] of rows) assert.deepEqual(await pinProbe(pinIo(files, team)), row, JSON.stringify([files, team]));
});
