// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a person at a terminal is shown beside a verb's answer, through the real bin: doctor's lines coloured by their verdict where a
// terminal reads them, and the update notice on stderr after the answer, asked of a registry on this machine (npm_config_registry names
// it: nothing leaves) and kept in the person's home.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, makeRepo, run, startedRun, traceRows, tmp, PASSWD } = require('./support.cjs');
const { testing: { registryOnThisMachine } } = require('@atlasbound/kit');

const world = makeWorld({ real: ['handoff'] });
const TTY_PRELOAD = path.join(__dirname, 'tty-preload.cjs');
const CHECKOUT_BIN = path.join(__dirname, '..', 'bin', 'atlasbound.cjs');
const CODES = ['\u001b[32m', '\u001b[31m', '\u001b[33m', '\u001b[39m'];
const withoutColour = (text) => CODES.reduce((plain, code) => plain.replaceAll(code, ''), text);
const RED = '\u001b[31m';

test('doctor colours its verdicts at a terminal and keeps every word; a pipe, NO_COLOR and an AI session get none', () => {
  const repo = makeRepo();
  const doctor = (env) => run(world.bin, ['doctor', '--target', repo], { plain: true, env });
  const terminal = { NODE_OPTIONS: `${PASSWD} --require ${TTY_PRELOAD}`, TTY_PRELOAD_OUT: '1' };
  const [piped, coloured, noColour, forced, inSession] = [doctor({}), doctor(terminal), doctor({ ...terminal, NO_COLOR: '1' }),
    doctor({ FORCE_COLOR: '1' }), doctor({ ...terminal, CLAUDECODE: '1' })];
  assert.ok(coloured.out.split('\n').some((line) => line.startsWith(`${RED}doctor: problem`)), coloured.out);
  assert.equal(withoutColour(coloured.out), piped.out, 'the words are the same, only colour is added');
  assert.equal(forced.out, coloured.out, 'FORCE_COLOR colours a pipe');
  [piped, noColour, inSession].forEach((res) => assert.ok(!res.out.includes('\u001b['), res.out));
});

const TERMINAL_ERR = { NODE_OPTIONS: `${PASSWD} --require ${TTY_PRELOAD}`, TTY_PRELOAD_ERR: '1' };
const VERSION = '9.8.7'; // an install's root manifest states it, as the product reads it (the public tree's release data states none)
/** `status` by the bin of a world that states VERSION, in `repo`, with `home` and the registry at `registry`. */
const statusIn = (repo, home, registry, more = {}) => startedRun(makeWorld({ real: ['handoff'], product: VERSION }).bin, {
  args: ['status', '--target', repo], env: { HOME: home, npm_config_registry: registry.url, ...more } });
const installRecordIn = (home) => JSON.parse(fs.readFileSync(path.join(home, '.atlasbound', 'update-notice', 'atlasbound.json'), 'utf8'));

test('a newer release the registry names is said on stderr after a verb at a terminal, asked once a day, never in a pipe', async () => {
  const registry = await registryOnThisMachine({ atlasbound: '99.0.0' });
  try {
    const home = tmp('cli-home-');
    const told = await statusIn(makeRepo(), home, registry, TERMINAL_ERR);
    assert.deepEqual([told.code, told.err], [0, `A newer AtlasBound is out: 99.0.0 (you have ${VERSION}). Update: npm install -g atlasbound\n`]);
    assert.deepEqual([installRecordIn(home).latest, installRecordIn(home).unanswered], ['99.0.0', null]);
    assert.equal((await statusIn(makeRepo(), home, registry, TERMINAL_ERR)).err, told.err, 'the kept answer speaks again');
    assert.equal((await statusIn(makeRepo(), home, registry)).err, '', 'a pipe is told nothing');
    assert.deepEqual(registry.asked, ['/atlasbound/latest'], 'one ask in the day, through telemetry\'s port');
  } finally {
    await registry.close();
  }
});

test('a registry that refuses fails no verb: no line, its code a row of the repository\'s trace and in the kept answer', async () => {
  const registry = await registryOnThisMachine({ atlasbound: 503 });
  try {
    const home = tmp('cli-home-');
    const repo = makeRepo();
    assert.equal(run(CHECKOUT_BIN, ['setup', '--target', repo], { env: { HOME: home } }).code, 0);
    const said = await statusIn(repo, home, registry, TERMINAL_ERR);
    assert.deepEqual([said.code, said.err, installRecordIn(home).unanswered], [0, '', 'registry-unanswered']);
    assert.ok(traceRows(repo).some((row) => row.err?.code === 'registry-unanswered' && row.err.msg === 'update notice'), 'its trace row');
  } finally {
    await registry.close();
  }
});
