// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Through the real bin: the person's key files are refused in any spelling the port resolves (`//`, `/./`, upper case, a search from a
// folder above, a shell glob or quotes that reach them, a walk from the home), while reviewing the trust list is not; and a make
// binding covers its runner files by their exact names, an absent one signed as absent, so one added later reads changed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, tmp, setupRepo, run, knownIn, fire, portRow, hookDecisionOf } = require('./support.cjs');
const { personSeat } = require('./seat.cjs');

const CARD = 'contracts/build/make-target.card.json';
const SPEC = 'test/make.test.mk';
const TERM = 'cli.make-target';
const BUILD_CARD = JSON.stringify({ card: 'contract-card/1', module: 'build', contract: 'make-target', level: 3, side: 'provides', with: 'ops',
  scope: ['src/build/**'], terms: [{ id: TERM, kind: 'cli', says: { command: 'make', args: ['-s'], format: 'text', output: [], exits: [0, 2] },
    text: 'Ops builds with make.' }] });

test('the key files are refused in every spelling the port resolves; reading the trust list for review is not', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { 'src/a.js': 'x\n' });
  const home = knownIn(repo, tmp('spell-home-'), 'Lee');
  const env = { HOME: home };
  personSeat(world.bin, repo, env);
  const gate = (tool, input) => hookDecisionOf(fire(repo, portRow(repo, 'PreToolUse', tool), { session_id: 's1', cwd: repo,
    hook_event_name: 'PreToolUse', permission_mode: 'bypassPermissions', tool_name: tool, tool_input: input }, env)).permissionDecision ?? 'none';
  const store = path.join(home, '.atlasbound');
  const spelled = [gate('Read', { file_path: `${store}//treaty/key.pem` }), gate('Read', { file_path: `${store}/./treaty/key.pem` }),
    gate('Read', { file_path: path.join(home, '.ATLASBOUND', 'TREATY', 'key.pem') }), gate('Read', { file_path: `${store}/x/../treaty/key.json` }),
    gate('Grep', { pattern: 'PRIVATE', path: store }), gate('Grep', { pattern: 'PRIVATE', path: home }),
    gate('Bash', { command: 'cat ~/.atlas*/treaty/key.pem' }), gate('Bash', { command: 'cat ~/.atlasbound/"treaty"/key.pem' }),
    gate('Bash', { command: 'find ~ -name key.pem -exec cat {} +' }), gate('Glob', { pattern: '**/key.pem', path: home })];
  assert.deepEqual(spelled, Array(10).fill('deny'));
  assert.deepEqual([gate('Read', { file_path: path.join(home, 'notes.txt') }), gate('Grep', { pattern: 'x', path: repo }),
    gate('Bash', { command: 'git diff .treaty/trust.json' }), gate('Bash', { command: 'ls -la .treaty/trust.json' })], Array(4).fill('none'));
});

test('a make binding covers its runner files by their exact names; one added after the confirmation reads changed', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: BUILD_CARD, Makefile: 'all:\n\t@true\n', [SPEC]: `# contract ${TERM}\nall:\n\t@true\n` });
  const env = { HOME: knownIn(repo, tmp('make-home-'), 'Lee') };
  personSeat(world.bin, repo, env);
  const contract = (args, ai = false) => run(world.bin, ['decisionbook', 'contract', ...args], { env, ai, cwd: repo });
  assert.equal(contract(['test', CARD, TERM, '--command', `make -s -f ${SPEC}`, '--file', SPEC], true).code, 0);
  assert.equal(contract(['confirm', CARD, TERM]).code, 0);
  const signed = JSON.parse(fs.readFileSync(path.join(repo, '.decisionbook', 'contract-tests.ndjson'), 'utf8')).confirmed.files;
  assert.deepEqual(signed.map((one) => [one.path, one.digest !== null]), [[SPEC, true], ['GNUmakefile', false], ['makefile', false], ['Makefile', true]],
    'the exact names the folder lists: Makefile there, makefile and GNUmakefile absent');
  const state = () => JSON.parse(contract(['check', '--run', '--json']).out).cards[0].terms[0].state;
  assert.equal(state(), 'verified');
  fs.writeFileSync(path.join(repo, 'GNUmakefile'), 'all:\n\t@true\n'); // read before Makefile by GNU make
  assert.equal(state(), 'test-changed');
});
