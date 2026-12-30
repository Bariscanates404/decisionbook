// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// the plan costs the coding AI few calls: one call plans it, every write says its new state, a view is read once
// and then walked by node. Only the public entry and kit's fake io.
const test = require('node:test');
const assert = require('node:assert/strict');
const decisionbook = require('@atlasbound/decisionbook');
const { PERSON, bookWorld: world, recordsFor, logFile, planRecords, added, wire, readFor, readyOnceRead } = require('./world.cjs');

const { verbs } = decisionbook;
const HEAD = { title: 'Report export is slow', why: 'large exports time out', success: 'a 10,000 row export finishes in 5 s', kind: 'feature', level: 'normal' };
const econStart = (io, over = {}) => verbs.create(io, { rest: [wire({ ...HEAD, ...over })] });

test('one new call holds the whole plan; the text names what it recorded and the state, and a session\'s reading makes it READY', async () => {
  const io = world();
  const res = await econStart(io, { records: recordsFor('normal', ['src/report/**']) });
  const { id } = res.out;
  assert.deepEqual([res.out.state.unmet.map((u) => u.code), res.out.records, planRecords(io, id).map((r) => r.t).at(-1)], [['ready-research'], recordsFor('normal', ['src/report/**']).length, 'confirm'],
    'a person\'s own call: no session read what its research cites');
  assert.match(res.text, new RegExp(`^${id} started: \\.decisionbook/${id}\\.jsonl\\n${id}: \\d+ records recorded \\([^)]+\\)\\n${id} not READY as normal work: 16 of 17 rows met\\n`));
  const row = io.fs.readText('.atlasbound/trace/r1.ndjson').trim().split('\n').map((line) => JSON.parse(line)).find((r) => r.step === 'decisionbook.create');
  assert.deepEqual([row.ref, row.n.records, row.n.unmet], [{ file: `.decisionbook/${id}.jsonl`, plan: id }, res.out.records, 1],
    'debug trace answers which plan a write made and what it left, never its text');
  assert.equal((await readyOnceRead(io, id, ['src/report/export.js'])).out.ready, true);
  assert.equal(io.fs.readText(logFile(id)).trim().split('\n').length, recordsFor('normal', ['src/report/**']).length + 2, 'the head, the records, one ready');
});

test('without the person yes the same call leaves a draft and names the missing row; the yes alone then makes it READY', async () => {
  const io = world();
  const records = recordsFor('normal', ['src/report/**']);
  const res = await econStart(io, { records: records.slice(0, -1) });
  const { id } = res.out;
  assert.deepEqual([res.out.state.ready, res.out.state.unmet.map((u) => u.code)], [false, ['ready-research', 'ready-no-confirm']]);
  assert.deepEqual(res.out.state.rows, { met: 15, asked: 17 }, 'its progress: the rows met of the rows its level asks');
  assert.match(res.text, /not READY as normal work: 15 of 17 rows met\n {2}ready-research: /);
  await readFor(io, id, ['src/report/export.js']);
  const yes = await added(io, id, records.at(-1));
  assert.deepEqual([yes.out.state.ready, planRecords(io, id).at(-1).t], [true, 'ready'], 'the second and last call: the yes makes it READY');
  const { frozen, whoDecided, readyMethod, methodBy, methodModels, methodModelsFrom, readyNext, readyCarries } = decisionbook.codes.WORDS;
  const method = [readyMethod.replace('{id}', 'standard').replace('{by}', methodBy.ladder.replace('{level}', 'normal work')).replace('{about}',
    'Plan to READY; /clear; build from the plan, the task text and the shapes it names. Close waits for no checks and no review.'),
  methodModels.replace('{phases}', 'plan sonnet, build sonnet').replace('{from}', methodModelsFrom.default)].join('\n');
  const decided = [1, 2, 3].map((n) => `  you (${PERSON}) decided: report.export.rule${n} = v${n}`).join('\n');
  assert.equal(yes.text, `${id}: confirm recorded\n${id} READY as normal work. ${frozen}\n${method}\n${readyNext['after-ready'].replace('{model}', 'sonnet')
    .replace('{effort}', 'high').replace('{carry}', readyCarries).replace('{floor}', 'sonnet')}\nwho else it affects: the scheduler reads the same rows: unchanged\n${whoDecided}\n${decided}\n`,
    'READY says the freeze, and who decided what for the person to see');
  const again = await added(io, id, { t: 'note', text: 'more' });
  assert.deepEqual([again.out.state.ready, planRecords(io, id).filter((r) => r.t === 'ready').length], [true, 1], 'a later write tells READY, stores no second one');
});

// a refused new writes nothing, so the same new is sent again
test('a refused record in new writes nothing, not even the plan, and says so', async () => {
  const io = world();
  const bad = [{ t: 'question', q: 'Q1', text: 'which page size?', decides: 'report.page', whyNotCode: 'a rule', blocking: true }];
  await assert.rejects(econStart(io, { records: bad }), (err) => err.code === 'research-first' && err.message.startsWith('research-first: nothing written: the plan: '));
  assert.equal(io.fs.list('.decisionbook'), null, 'no file');
});

test('the first full show of a session ends with the node map, and a second bare show gives head and map only', async () => {
  const io = world();
  const { id } = (await econStart(io, { records: recordsFor('normal', ['src/report/export.js', 'src/report/csv.js']) })).out;
  await readyOnceRead(io, id, ['src/report/export.js']);
  io.session = 's1'; // the whole plan with its yes is a person's own call; a session then reads it
  const first = await verbs.show(io, { rest: [id] });
  assert.deepEqual([first.out.seen, first.out.steps.length, first.out.nodes.steps, first.out.nodes.gaps], [false, 2, 2, 7]);
  assert.match(first.text, new RegExp(`\\nnodes: [^\\n]*steps 2, gaps 7[^\\n]*; one node only: atlasbound decisionbook show ${id} <node>`));
  const second = await verbs.show(io, { rest: [id] });
  assert.deepEqual([second.out.seen, 'steps' in second.out, second.text.trim().split('\n').length], [true, false, 4], 'head, level, read-once word, map');
  assert.match(second.text, /given in full earlier in this session: fetch the node you need/);
  const full = await verbs.show(io, { rest: [id], flags: { full: true } });
  assert.deepEqual([full.out.seen, full.out.steps.length], [false, 2], '--full gives it all again');
  const step = await verbs.show(io, { rest: [id, 'steps.2'] });
  assert.deepEqual([step.out.steps.map((s) => s.file), 'gaps' in step.out], [['src/report/csv.js'], false], 'steps.<order> picks that step only');
  const gap = await verbs.show(io, { rest: [id, 'gaps.tests-proof'] });
  assert.deepEqual(gap.out.gaps.map((g) => g.gap), ['tests-proof'], 'gaps.<gap> picks that gap');
  assert.deepEqual((await verbs.show(io, { rest: [id, 'checks.0'] })).out.checks.map((c) => c.id), ['AC-1'], 'a 0-based index');
  await assert.rejects(verbs.show(io, { rest: [id, 'nothing.1'] }), (err) => err.code === 'plan-args' && /^plan-args: nothing: show takes /.test(err.message));
});
