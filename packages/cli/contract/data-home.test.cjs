// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The data home mark of a repository whose clones an earlier release connected to Team: `update` in a connected clone writes it for a
// person to commit, and a colleague's clone that is not connected yet is held by it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { home: { HOME, homeText } } = require('@atlasbound/kit');
const { makeWorld, makeRepo, run, git, tmp, textOrNone, writeFiles } = require('./support.cjs');

const { bin } = makeWorld();
/** The two files `connect` of 0.30.2 left in a clone of `server`: the connection, and its line in the clone's own exclude file. */
function connectedBefore(repo, server) {
  writeFiles(repo, { [HOME.connection]: `${JSON.stringify({ schema: 'team-connection/2', id: 'c1c1c1c1c1c1', seq: 7, on: true, server, name: 'app',
    key: 'A'.repeat(43), machine: 'dev laptop', tokenFile: '/nowhere/app.token' }, null, 2)}\n` });
  fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), `/${HOME.connection}\n`);
}
const colleagueOf = (repo) => {
  const at = path.join(tmp('cli-clone-'), 'clone');
  git(repo, 'clone', '-q', repo, at);
  return at;
};
const done = (verb, repo) => {
  const said = run(bin, [verb, '--target', repo]);
  assert.equal(said.code, 0, said.err);
  return said.out;
};
const homeSeen = (repo) => JSON.parse(run(bin, ['telemetry', 'status', '--json', '--target', repo]).out).home;
const allCommitted = (repo) => ['add', 'commit'].forEach((verb) => git(repo, verb, ...(verb === 'add' ? ['-A'] : ['-qm', 'files'])));

test('update in a clone 0.30.2 connected writes the mark for its person to commit; a colleague\'s clone of it is held', () => {
  for (const server of ['https://team.example.invalid', 'https://team.atlasbound.dev/o/shop']) {
    const repo = makeRepo({ 'src/a.js': 'x\n' });
    done('setup', repo);
    allCommitted(repo);
    assert.equal(homeSeen(colleagueOf(repo)).to, 'vendor', 'the gap: no mark, not connected');
    connectedBefore(repo, server);
    for (const time of ['first', 'not committed yet']) {
      const said = done('update', repo);
      assert.ok(said.includes(`commit these, they hold no machine path: ${HOME.file}; `) && said.includes(HOME.commit), `${time}: ${said}`);
      assert.deepEqual([textOrNone(repo, HOME.file), git(repo, 'status', '--porcelain', '-uall').trim()], [homeText(server), `?? ${HOME.file}`], time);
    }
    allCommitted(repo);
    assert.ok(!done('update', repo).includes(HOME.commit), 'said until it is committed');
    const colleague = colleagueOf(repo);
    done('setup', colleague);
    assert.deepEqual([homeSeen(colleague).to, homeSeen(colleague).server], ['held', server]);
  }
});

test('where git ignores the mark, update says at each run how it is committed all the same, until it is', () => {
  const repo = makeRepo({ '.gitignore': '.team/\n' });
  done('setup', repo);
  connectedBefore(repo, 'https://team.example.invalid');
  for (const time of ['first', 'again']) assert.ok(done('update', repo).includes(HOME.commit) && HOME.commit.includes(`git add -f ${HOME.file}`), time);
  git(repo, 'add', '-f', HOME.file);
  allCommitted(repo);
  assert.ok(!done('update', repo).includes(HOME.commit));
});

test('update leaves a mark that is there, and writes none beside one the team\'s own branch has: a pull would be refused', () => {
  const repo = makeRepo({ [HOME.file]: homeText('https://new.example.invalid') });
  const [moved, behind] = [colleagueOf(repo), colleagueOf(repo)];
  connectedBefore(moved, 'https://old.example.invalid');
  done('update', moved);
  assert.equal(textOrNone(moved, HOME.file), homeText('https://new.example.invalid'));
  git(behind, 'rm', '-q', HOME.file);
  git(behind, 'commit', '-qm', 'a branch from before the mark');
  connectedBefore(behind, 'https://new.example.invalid');
  assert.ok(!done('update', behind).includes(HOME.commit));
  assert.equal(textOrNone(behind, HOME.file), null);
  const never = makeRepo();
  done('update', never);
  assert.equal(textOrNone(never, HOME.file), null, 'a clone never connected gets none');
});
