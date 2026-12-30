// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A turn's end whose check never came to an answer (its deadline cut it, a read failed) holds nothing; the person's next message says what it
// would have held. And what one end asks of git: each question once, whatever its parts ask.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const path = require('node:path');
const kit = require('@atlasbound/kit');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { bookWorld, writeConfig, readyOne, ruling, turnStops, starting, textOf } = require('./world.cjs');
const { realRepo, writePlan } = require('./repo.cjs');

const FILE = 'src/report/export.js';
const says = async (io, prompt = 'ok') => (await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io)).context ?? '';
/** The turn's end as a loaded machine leaves it: git's status is stopped before it answers. */
async function cutEnd(io) {
  const { statusZ } = io.git;
  io.git.statusZ = async () => { throw Object.assign(new Error('git-failed: status: stop SIGTERM'), { code: 'git-failed' }); };
  await assert.rejects(turnStops(io), { code: 'git-failed' });
  io.git.statusZ = statusZ;
}

test('a turn\'s end cut before it answered is said by the next message, once, with what it holds', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n' }, method: 'standard' });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start(starting('s1'), io);
  io.fs.writeAtomic(FILE, 'b\n'); // changed with no plan at all
  io.state.changed = [FILE];
  await cutEnd(io);
  const said = await says(io);
  assert.ok(said.startsWith('DecisionBook: the check at the end of the last turn ran out of time, so nobody was told what it holds. It holds this: '
    + `DecisionBook: stop-unrecorded: ${FILE}: `), said);
  assert.ok(!(await says(io)).includes('ran out of time'), 'said once');
  assert.deepEqual(ruling(await turnStops(io)), ['deny', 'stop-unrecorded'], 'the next end judges it anew');
  assert.ok(!(await says(io)).includes('ran out of time'), 'near miss: an end that answered leaves nothing to say');
});

test('a cut end over finished work of a plan names the plan at the next message; one that held nothing says nothing', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n' }, method: 'standard' });
  writeConfig(io, { protect: ['src/**'] });
  const { id } = await readyOne(io);
  io.session = 's1';
  io.state.changed = [FILE];
  await cutEnd(io);
  assert.ok((await says(io)).includes(`It holds this: DecisionBook: stop-unclosed: ${id}: `));
  assert.deepEqual(ruling(await turnStops(io)), ['allow', 'stop-clean'], 'told for this tree: the end does not hold it a second time');
  io.state.changed = [];
  await cutEnd(io);
  assert.ok(!(await says(io)).includes('ran out of time'), 'nothing was held, so nothing is said');
});

test('one turn\'s end asks git each question once: thirteen children at most, on the branch that carries the plan too', async () => {
  const repo = realRepo();
  nodeFs.writeFileSync(path.join(repo.root, '.decisionbook/config.json'), JSON.stringify({ protect: ['src/**'], method: { default: 'standard' } }));
  const head = repo.commit(FILE, 'export const a = 1;\n', 'start');
  await handlers.start(starting('s1'), repo.io);
  writePlan(repo.root, { id: 'a-export', title: 'Report export', head, plan: 'src/report/**', day: 1, branch: 'main' });
  repo.git('switch', '-q', '-c', 'feat/export');
  repo.commit(FILE, 'export const a = 2;\n', 'Stream the export');
  const asked = [];
  const proc = { ...kit.io.proc, run: (child) => { asked.push(child.args.join(' ')); return kit.io.proc.run(child); } };
  repo.io.git = kit.io.createGit({ proc, root: repo.root, env: { PATH: process.env.PATH }, still: true }); // as the hook port hands it
  assert.deepEqual(ruling(await turnStops(repo.io)), ['allow', 'stop-clean']);
  assert.deepEqual([asked.length <= 13, new Set(asked).size], [true, asked.length], asked.join('\n'));
  assert.equal((await verbs.inbox(repo.io, {})).out.here.length, 1);
  assert.ok(textOf(await handlers.session(starting('s2'), repo.io)).includes('a-export'));
});
