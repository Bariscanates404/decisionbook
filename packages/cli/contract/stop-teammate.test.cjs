// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Through the real bin, in a temporary git repository with app/** protected: `atlasbound hook Stop` after a commit another author made
// in the session's checkout (a pull, or a teammate working there) and after a commit the clone's own author made.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, tmp, git, setupRepo, fire, portRow, replyJson, protect } = require('./support.cjs');

const WORLD = makeWorld();
const FILE = 'app/x.rb';

test('a teammate\'s commit of a protected file is not held against the session at its turn\'s end; the clone\'s own commit is', () => {
  const { repo } = setupRepo(WORLD, { [FILE]: 'class X\nend\n' });
  protect(repo, ['app/**']);
  git(repo, 'config', 'user.email', 'a@b.c'); // who this clone commits as
  const env = { HOME: tmp('stop-teammate-home-') };
  const said = (event, payload) => fire(repo, portRow(repo, event, ''), { session_id: 's1', cwd: repo, hook_event_name: event, ...payload }, env);
  const stop = () => replyJson(said('Stop', { stop_hook_active: false }));
  const commitAs = (mail, bytes) => {
    fs.writeFileSync(path.join(repo, FILE), bytes);
    git(repo, '-c', `user.email=${mail}`, 'commit', '-q', '-m', 'Wrap the longest lines', '--', FILE);
  };
  assert.equal(said('SessionStart', { source: 'startup' }).code, 0);
  commitAs('emma@example.invalid', 'class X\n  # a teammate wrote this line\nend\n');
  assert.deepEqual(stop(), {}, 'the session edited nothing: the teammate\'s commit is theirs');
  commitAs('A@B.C', 'class X\n  # written around the gate and committed\nend\n'); // git reads a mail in any case
  assert.match(stop().reason, /^DecisionBook: stop-unrecorded: app\/x\.rb: protected files changed in this session/u);
});
