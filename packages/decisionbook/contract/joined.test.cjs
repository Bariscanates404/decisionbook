// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A file the work needs that the READY plan did not name, where the person says their yes in the chat (a host that can show no ask, as
// `claude -p`): the AI plans the path, and the gate, which holds a path planned after the yes outside, says how that yes is recorded.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { bookWorld, writeConfig, wire, recordsFor, editEvent, planRecords, readOf } = require('./world.cjs');

const head = { title: 'Stream the export', why: 'large exports time out', success: 'a 10,000 row export finishes in 5 s', kind: 'refactor', level: 'micro' };
const [EXPORT, CSV] = ['src/report/export.js', 'src/report/csv.js'];
const PERSONS = ['question', 'decision', 'confirm']; // the person's part of a plan, left out of the draft the AI sends

test('a file planned after the yes is outside the gate, which says how the yes the person typed is recorded; then it opens', async () => {
  const io = bookWorld({ files: { [EXPORT]: 'a\nb\nc\n', [CSV]: 'x\n' } });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, io);
  io.session = 's1';
  await handlers.recall(readOf(EXPORT), io);
  const says = (prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
  const adds = (id, records) => verbs.add(io, { rest: [id, wire(records)] });
  const gate = async (file) => {
    const said = await handlers.preEdit(editEvent(file), io);
    return [said.verdict, said.code, said.reason];
  };
  await says('Stream the export rows');
  const { id } = (await verbs.create(io, { rest: [wire({ ...head, records: recordsFor('micro', [EXPORT]).filter((r) => !PERSONS.includes(r.t)) })] })).out;
  await handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io);
  await says('yes, go ahead');
  await adds(id, [{ t: 'confirm', by: '', said: 'yes, go ahead' }]);
  const outside = 'DecisionBook gate: plan-outside: src/report/csv.js: a protected file outside the READY plan: open a new plan for this file with one '
    + '`atlasbound decisionbook new`, or ask the person: their yes to this edit (Edit or Write) adds the file to the plan';
  assert.deepEqual(await gate(CSV), ['ask', 'plan-outside', `${outside} (plan ${id} does not name it)`]);
  await handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io);
  await says('Yes, add src/report/csv.js to the plan.');
  await adds(id, [{ t: 'link', rel: 'plans', to: `file:${CSV}`, why: 'the csv writer' }]);
  assert.deepEqual(await gate(CSV), ['ask', 'plan-outside', `${outside} (plan ${id} names it only since the person's yes, and a path planned after `
    + 'their yes needs it recorded again: the go-ahead they typed since is that yes, so record it now ({"t":"confirm","by":"","said":"<their words>"} '
    + 'in an add); none typed since: show them the file and ask)'], 'the plan names the file now: the gate says so, and the one step left');
  await adds(id, [{ t: 'confirm', by: '', said: 'Yes, add src/report/csv.js to the plan.' }]);
  assert.deepEqual((await gate(CSV)).slice(0, 2), ['allow', 'gate-in-scope'], 'the yes they typed before the path was planned, in the same turn');
  assert.deepEqual(planRecords(io, id).findLast((r) => r.t === 'confirm').amended, ['plans'], 'and the yes says what joined the plan after they saw it');
});
