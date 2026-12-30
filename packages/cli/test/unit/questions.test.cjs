// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup's steps over an io with no install behind it: the one line each ends with, where the person gave no answer above all.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { io: kitIo, testing: { memoryFs, fixedClock }, person: { personTypes } } = require('@atlasbound/kit');
const { STEPS } = require('../../contracts/shapes.cjs');
const { isCode } = require('../../contracts/codes.cjs');
const { createTerminal } = require('../../adapters/terminal.cjs');
const { putQuestions } = require('../../steps/questions.cjs');
const { keptPerson } = require('../../steps/keptperson.cjs');

/** The steps answered with the lines `typed`, git naming the person `git` -> { ended: each step's last line, person: setup's row of the name,
 * asked: its rows of the paths, kept: the name kept }. */
async function stepsWith(typed, git) {
  let shown = '';
  const terminal = createTerminal({ in: Readable.from(typed.map((line) => `${line}\n`)), err: { write: (text) => (shown += text) }, person: () => true });
  const offer = { out: { answer: null, current: false, candidates: [{ glob: 'src/**', files: 2, total: 2 }], leftOutLine: null }, text: '' };
  const io = { root: '/shop', home: memoryFs(), clock: fixedClock(), run: 'r1', terminal, git: { me: async () => ({ name: git }) }, actor: () => ({ who: 'terminal' }),
    self: { node: '/n/node', bin: '/i/atlasbound.cjs' }, trace: kitIo.createTrace({ fs: memoryFs(), clock: fixedClock() }).forPackage('cli', { steps: STEPS, isCode }), absent: (name) => (name === 'protect' ? null : 'not-installed'),
    answer: async () => offer };
  const { person, asked } = await putQuestions(io, 'setup');
  const kept = keptPerson(io.home, io.root)?.name ?? null;
  return { ended: shown.split('\n').filter((line) => ['chosen', 'no answer', 'is kept'].some((word) => line.includes(word))).map((line) => line.slice(line.lastIndexOf(':  ') + 1).trim()), person, asked, kept, io };
}

test('an input that ends chooses nothing: git\'s name is kept as git\'s, and nothing is protected yet', async () => {
  const { ended, person, asked, kept } = await stepsWith([], 'Ada');
  assert.deepEqual(ended, ['no answer: "Ada" is kept, as git names you', 'no answer, so nothing is protected yet']);
  assert.ok(person.startsWith('  you are Ada here (kept on this machine since 2026-11-02, as git named you; no answer came)'), person);
  assert.deepEqual([asked, kept], [['protect: no answer, so nothing is protected yet; setup asks again next time'], 'Ada']);
  assert.equal((await stepsWith([''], 'Ada')).ended[0], 'chosen: Ada', 'Enter is an answer');
});

test('where git gives no name that can be used and the person none, the step says that no name is kept, and why', async () => {
  for (const [typed, git, why] of [[[], '', 'git names no one in this clone'], [['the AI'], '', 'that name is one the AI\'s own records are signed with, so no person is recorded under it here']]) {
    const { ended, person, kept, io } = await stepsWith(typed, git);
    assert.deepEqual([ended[0], kept], [`no name is kept: ${why}`, null]);
    assert.equal(person, `  no name is kept for you here (${why}), so no decision of yours can be recorded: in your own terminal, ${personTypes(io, 'whoami --name "<name>"', { under: true })}`);
  }
});
