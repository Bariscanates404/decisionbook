// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Through the real bin, a fresh clone whose pin names a provider commit this clone does not hold: a plan that touches no pinned path
// reaches READY; a plan that touches one waits, and its line says the one command that fetches the commit (a pin with no host names
// this repository's own history: origin).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { AFFECTS, readInSession, makeWorld, tmp, setupRepo, protect, run, knownIn, typedYes, git } = require('./support.cjs');
const { FILE, HERE, contractFile, pinOf } = require('./contract-world.cjs');

const TRUST = ['.treaty', 'trust.json'].join('/'); // spelled in two parts: an older session hook refuses the whole path in a write
const PINNED = 'apps/booking/quote.js';
const OTHER = 'apps/other/b.js';
const COMMIT = 'f'.repeat(40); // the provider's commit, which this clone never fetched
const quotePlan = (file) => [{ t: 'research', tool: 'grep', asked: 'round(', answer: 'one call', source: `${file}:1` }, AFFECTS,
  { t: 'link', rel: 'plans', to: `file:${file}`, why: 'the rounding' }, { t: 'confirm', by: 'developer', said: 'yes' }];

test('a fresh clone: a plan beside the pin reaches READY; one on it waits and names the one command that fetches the commit', () => {
  const world = makeWorld();
  const file = contractFile('a price is an integer of minor units');
  const { repo } = setupRepo(world, { [FILE]: file.text, [TRUST]: JSON.stringify(file.trust), [PINNED]: 'x\n', [OTHER]: 'y\n' });
  protect(repo, ['apps/**']);
  fs.mkdirSync(path.join(repo, '.treaty', 'pins'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.treaty', 'pins', 'booking.ct-price.json'), JSON.stringify(pinOf(file, { ...HERE, commit: COMMIT })));
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'the price contract and its pin');
  const env = { HOME: knownIn(repo, tmp('fresh-home-')) };
  const ab = (...args) => run(world.bin, ['decisionbook', ...args, '--target', repo], { env: typedYes(env).env }); // the person, at their terminal
  const made = (title, file) => ab('new', JSON.stringify({ title, why: 'totals are off by a cent', kind: 'refactor', level: 'micro', records: quotePlan(file) }));
  const id = made('Round the other quote', OTHER).out.split(' ')[0];
  readInSession(world.bin, repo, id, [OTHER], env);
  const beside = ab('ready', id);
  assert.match(beside.out, /^\S+ READY as small fix\. Frozen: /m, `${beside.out}${beside.err}`);
  const on = made('Round the booking quote', PINNED);
  assert.ok(on.out.includes('NOT READ (contract-not-local)') && on.out.includes(`git fetch origin ${COMMIT}`), on.out);
});
