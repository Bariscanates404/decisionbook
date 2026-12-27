// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `pin` through the real bin where an add-on answers `releaseHeld`: the team holds the version, so a pin changes nothing and says the
// add-on's words, the update notice and doctor name the team's release, and a pin file left beside it is named and taken off.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { testing: { registryOnThisMachine } } = require('@atlasbound/kit');
const { makeWorld, setupRepo, run, startedRun, lineOf, tmp, PASSWD, textOrNone } = require('./support.cjs');

const { version: VERSION } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'release.json'), 'utf8')); // the checkout's own
const PIN = '.atlasbound-version';
const HELD = { by: 'team', mode: 'stable', version: '0.31.0', outside: true, install: 'npm install -g atlasbound@0.31.0 an-add-on@0.31.0',
  said: 'From 2027-01-05 00:00 UTC it cannot send to Team.', holds: 'Team holds this repository\'s version (stable 0.31.0)' };
const TEAMED = makeWorld({ product: VERSION, fakes: { team: { manifest: { provides: { releaseHeld: 'releaseHeld' } },
  body: `{ releaseHeld: () => (${JSON.stringify(HELD)}) }` } } });
const TERMINAL_ERR = { NODE_OPTIONS: `${PASSWD} --require ${path.join(__dirname, 'tty-preload.cjs')}`, TTY_PRELOAD_ERR: '1' };


test('where the team holds the version a pin changes nothing, in the add-on\'s words; a pin left beside it is named, taken off', async () => {
  const repo = setupRepo(TEAMED).repo;
  const at = (...words) => run(TEAMED.bin, [...words, '--target', repo]);
  assert.equal(at('setup', '--with', 'team').code, 0);
  const held = at('pin', '0.31.0');
  assert.deepEqual([held.code, held.err.split('\n')[0], textOrNone(repo, PIN)], [1, `atlasbound: pin-held: ${HELD.holds} (nothing was changed here)`, null]);
  fs.writeFileSync(path.join(repo, PIN), '0.29.0\n'); // a pin from before the team held the version
  assert.equal(at('pin').out, `${HELD.holds}\n${HELD.said} Install: ${HELD.install}\n${PIN} is left here and ignored, since the team holds ` +
    `the version; to remove it, at your own terminal: atlasbound pin off\n    if it is not found there: "${process.execPath}" "${TEAMED.bin}" pin off\n`);
  assert.ok(lineOf(at('doctor').out, 'version pin').endsWith(`${HELD.holds}; this computer is outside it: ${HELD.said} fix: ${HELD.install}; ` +
    `${PIN} is left here and ignored, since the team holds the version; to remove it, at your own terminal: atlasbound pin off ` +
    `(if it is not found there: "${process.execPath}" "${TEAMED.bin}" pin off)`));
  const registry = await registryOnThisMachine({ atlasbound: '99.0.0' });
  try {
    const notice = await startedRun(TEAMED.bin, { args: ['status', '--target', repo],
      env: { HOME: tmp('cli-home-'), npm_config_registry: registry.url, ...TERMINAL_ERR } });
    assert.equal(notice.err, `Your team stays on AtlasBound 0.31.0 (this computer has ${VERSION}). ` +
      `${HELD.said} Install: ${HELD.install}\n`, 'the team\'s release, never the pin\'s or the latest');
    assert.deepEqual(registry.asked, []);
  } finally {
    await registry.close();
  }
  assert.equal(at('pin', 'off').code, 0);
  assert.equal(textOrNone(repo, PIN), null);
});
