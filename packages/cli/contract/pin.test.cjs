// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `pin` through the real bin: a person pins a repository to one AtlasBound release in a file they commit, which the update notice and
// doctor then name (they warn, never block), or takes the pin off; an AI session cannot run it, its shell is denied at the hook and its
// write tool asks for the file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { testing: { registryOnThisMachine } } = require('@atlasbound/kit');
const { makeWorld, setupRepo, run, startedRun, fire, portRow, hookDecisionOf, editOf, tmp, PASSWD, textOrNone } = require('./support.cjs');

const { version: VERSION } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'release.json'), 'utf8')); // the checkout's own
const PIN = '.atlasbound-version';
const OTHER = VERSION === '0.31.0' ? '0.31.1' : '0.31.0'; // a release other than the installed one, whatever the checkout's version
const WORLD = makeWorld({ product: VERSION });
const TERMINAL_ERR = { NODE_OPTIONS: `${PASSWD} --require ${path.join(__dirname, 'tty-preload.cjs')}`, TTY_PRELOAD_ERR: '1' };

/** `status` at a person's terminal in `repo`, with `home` and the registry at `registry`: -> what it said on stderr. */
const noticeIn = async (world, repo, home, registry) => (await startedRun(world.bin, { args: ['status', '--target', repo],
  env: { HOME: home, npm_config_registry: registry.url, ...TERMINAL_ERR } })).err;

test('[I-72] a person pins one release in a file to commit; the update notice names it and asks no registry while it holds', async () => {
  const { repo } = setupRepo(WORLD);
  const at = (...words) => run(WORLD.bin, [...words, '--target', repo]);
  assert.ok(at('pin').out.startsWith('no version is pinned here: '));
  const kept = at('pin', OTHER);
  assert.equal(kept.code, 0, kept.err);
  assert.equal(kept.out, `pinned: this repository stays on AtlasBound ${OTHER}, kept in ${PIN}; commit it so that every clone is told the same\n` +
    `you have ${VERSION}: npm install -g atlasbound@${OTHER}\n`);
  assert.equal(textOrNone(repo, PIN), `${OTHER}\n`);
  const registry = await registryOnThisMachine({ atlasbound: '99.0.0' });
  try {
    const home = tmp('cli-home-');
    assert.equal(await noticeIn(WORLD, repo, home, registry), `This repository stays on AtlasBound ${OTHER} (you have ${VERSION}). Install: ` +
      `npm install -g atlasbound@${OTHER}\n`);
    assert.equal(at('pin', VERSION).code, 0);
    assert.equal(await noticeIn(WORLD, repo, home, registry), '', 'the pinned release is installed: nothing to say');
    assert.deepEqual(registry.asked, [], 'a pinned repository never asks for the latest');
    assert.equal(at('pin', 'off').out, `the pin is gone (${PIN} removed): commit that; the update notice names the latest release again\n`);
    assert.equal(textOrNone(repo, PIN), null);
    assert.equal(await noticeIn(WORLD, repo, home, registry), `A newer AtlasBound is out: 99.0.0 (you have ${VERSION}). Update: npm install -g atlasbound@99.0.0\n`);
  } finally {
    await registry.close();
  }
  assert.equal(at('pin', 'off').out, 'no version was pinned here: nothing was changed\n');
  const wrong = at('pin', '0.31');
  assert.deepEqual([wrong.code, wrong.err.split('\n')[0]], [2, 'atlasbound: pin-invalid: 0.31 (pin takes a release version (x.y.z) or off)']);
});

test('an AI session cannot pin: the verb refuses it, its shell naming the verb is denied, its write tool asks for the file', () => {
  const { repo } = setupRepo(WORLD);
  const refused = run(WORLD.bin, ['pin', '0.31.0', '--target', repo], { ai: true });
  assert.ok(refused.err.startsWith('atlasbound: person-only: pin (found: the AI, no-terminal); the person types: atlasbound pin 0.31.0'), refused.err);
  assert.equal(textOrNone(repo, PIN), null);
  const shell = hookDecisionOf(fire(repo, portRow(repo, 'PreToolUse', 'Bash'), { session_id: 's1', cwd: repo, hook_event_name: 'PreToolUse',
    tool_name: 'Bash', tool_input: { command: 'atlasbound pin 0.31.0' } }));
  assert.deepEqual([shell.permissionDecision, shell.permissionDecisionReason.startsWith('atlasbound: person-only: `atlasbound pin`')], ['deny', true]);
  const write = hookDecisionOf(fire(repo, portRow(repo, 'PreToolUse', 'Edit'), editOf(repo, PIN)));
  assert.deepEqual([write.permissionDecision, write.permissionDecisionReason.startsWith(`atlasbound: own-file: ${PIN}: `)], ['ask', true]);
});
