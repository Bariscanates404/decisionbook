// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contract suite's real repository: git's own branches, commits and merges under the package's io.
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const kit = require('@atlasbound/kit');
const { BOUND, bookWorld, onDay } = require('./world.cjs');

/** A real repository, main its first branch (the fake git has no branches): { root, git(...args), commit(file, text, subject) -> its sha, that file only, io:
 * the package's io on it }. */
function realRepo() {
  const root = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'fxplan-close-'));
  const env = { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T',
    GIT_COMMITTER_EMAIL: 't@x' };
  // a route's git step as written, its chatter kept out
  const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (file, text, subject) => {
    nodeFs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    nodeFs.writeFileSync(path.join(root, file), text);
    git('add', '--', file); // never a plan's file written before it
    git('commit', '-q', '-m', subject);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'T');
  git('config', 'user.email', 't@x'); // whom this clone commits as, as a person's own does
  nodeFs.mkdirSync(path.join(root, '.decisionbook'));
  nodeFs.writeFileSync(path.join(root, '.decisionbook', 'config.json'), JSON.stringify({ method: { default: 'standard' } }));
  nodeFs.appendFileSync(path.join(root, '.git', 'info', 'exclude'), '.decisionbook/config.json\n'); // the policy is no work of a plan
  return { root, git, commit, io: { ...bookWorld({ method: 'standard' }), fs: kit.io.createFs(root), root,
    git: kit.io.createGit({ proc: kit.io.proc, root, env: { PATH: process.env.PATH } }) } };
}
/** A plan of `branch` made READY at `head`, planning `plan`, as its file holds it; written after the last commit, so no commit carries it. */
function writePlan(root, { id, title, head, plan, day, branch = 'feat/export' }) {
  const rows = [{ schema: 'decisionbook-record/1', t: 'plan', id, title, branch, head }, { t: 'link', rel: 'plans', to: `file:${plan}`, why: 'code' },
    { t: 'ready', head, scope: [plan], level: 'normal', ...BOUND }];
  nodeFs.mkdirSync(path.join(root, '.decisionbook'), { recursive: true });
  nodeFs.writeFileSync(path.join(root, `.decisionbook/${id}.jsonl`), rows.map((r) => `${JSON.stringify({ ...r, at: onDay(day) })}\n`).join(''));
}

module.exports = { realRepo, writePlan };
