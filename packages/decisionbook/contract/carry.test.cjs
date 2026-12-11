// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What crosses /clear beside the plan (ADR I-39): a shape is a line of the task word for word, written only where it stands in a message
// the person typed; at READY the person's task as they wrote it is kept in their home; a later session's start gives both in one frame
// of data, in its own room, where the plan's method carries them, and nothing where it carries none.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers, codes: { WORDS } } = require('@atlasbound/decisionbook');
const { bookWorld, begin, added, refusedWith, planRecords, writeConfig, textOf } = require('./world.cjs');

const TASK = 'Export the report as CSV: the first line is the header id,name,email and every row follows it in that order.';
const told = async (io, prompt = TASK) => {
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, io);
  io.session = 's1';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
};
const YES = 'Yes, that is the plan, build it as it stands.';
// a small fix made READY in the session the person told the task in: its file, then their yes in their words
async function readyHere(io) {
  const id = await begin(io, { level: 'micro' });
  await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/report/export.js', why: 'the export' });
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: YES }, io);
  await added(io, id, { t: 'confirm', by: '', said: YES });
  return { id };
}
const afterClear = (io) => handlers.session({ hook_event_name: 'SessionStart', session_id: 's2', source: 'clear' }, io);

test('[I-39] a shape is written where it stands word for word in a message the person typed, and refused where it does not', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' }, method: 'standard' });
  await told(io);
  const { id } = await readyHere(io);
  await added(io, id, { t: 'shape', text: 'id,name,email', why: 'the CSV header' });
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'shape').map((r) => [r.text, r.why]), [['id,name,email', 'the CSV header']]);
  assert.equal((await refusedWith(io, id, { t: 'shape', text: 'id,name,e-mail', why: 'the CSV header' }))[0], 'shape-unquoted');
  assert.equal(planRecords(io, id).filter((r) => r.t === 'shape').length, 1, 'nothing of the refused call was written');
});

test('[I-39] after /clear the next session gets the task as the person wrote it and the shapes, as data, in their own room', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' }, method: 'standard' });
  await told(io);
  const { id } = await readyHere(io);
  await added(io, id, { t: 'shape', text: 'id,name,email', why: 'the CSV header' });
  const text = textOf(await afterClear(io));
  assert.ok(text.includes(WORDS.carryHead) && text.includes(WORDS.carryEnd), text);
  assert.ok(text.includes(`task: ${TASK}`), 'the task, word for word');
  assert.ok(text.includes('- id,name,email   (the CSV header)'), 'the shape, word for word');
  // a long task is cut in the carry's own room, with where the rest is
  const long = bookWorld({ files: { 'src/report/export.js': 'a\n' }, method: 'standard' });
  await told(long, `${TASK} ${'Every column keeps its order and its name. '.repeat(400)}`);
  await readyHere(long);
  const cut = textOf(await afterClear(long));
  const frame = cut.slice(cut.indexOf(WORDS.carryHead), cut.indexOf(WORDS.carryEnd) + WORDS.carryEnd.length);
  assert.ok(Buffer.byteLength(frame) <= 6144, `${Buffer.byteLength(frame)} bytes`);
  assert.ok(frame.includes('~'), 'cut with a mark');
});

test('[I-39] a method that carries nothing gives no frame; the plan alone crosses', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', '.decisionbook/methods/bare.json': `${JSON.stringify({
    schema: 'decisionbook-method/1', id: 'bare', title: 'Bare', extends: 'standard', carry: [] })}\n` } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'bare' } });
  await told(io);
  const { id } = await readyHere(io);
  assert.equal((await verbs.ready(io, { rest: [id] })).out.method.id, 'bare');
  assert.ok(!textOf(await afterClear(io)).includes(WORDS.carryHead));
});
