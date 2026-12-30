// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The written-tests switch (ADR I-44): told and traced, never gated: READY says it; the first edit of a source file it covers, with no test
// written yet in the session, hears "the failing test first"; each covered write is traced in its order, tests-first or tests-after.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { ROOT, bookWorld, readyOne, editEvent, writeConfig, stepRows, committedAs, logFile } = require('./world.cjs');

const TDD = `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'tdd', title: 'TDD', extends: 'standard',
  tests: { mode: 'written', scope: { paths: ['src/report/**'] } } })}\n`;
const wrote = (io, file) => handlers.postEdit({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Edit',
  tool_input: { file_path: `${ROOT}/${file}` } }, io);
const orderCodes = (io) => stepRows(io, 'decisionbook.trust').flatMap((row) => Object.keys(row.codes)).filter((code) => code.startsWith('tests-'));

test('[I-44] tests first: READY says it, the first covered edit hears it, and each covered write is traced in its order', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', 'src/report/export.test.js': 't\n', '.decisionbook/methods/tdd.json': TDD } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'tdd' } });
  const { id, res } = await readyOne(io, { plans: ['src/report/**'] });
  assert.match(res.text, /tests first, where the method asks it \(\{"paths":\["src\/report\/\*\*"\]\}\)/u);
  const told = await handlers.preEdit(editEvent('src/report/export.js'), io);
  assert.deepEqual([told.verdict, told.code], ['allow', 'gate-in-scope'], 'never a refusal');
  assert.match(told.context, /the failing test first here/u);
  await wrote(io, 'src/report/export.js');
  await wrote(io, 'src/report/export.test.js');
  assert.equal((await handlers.preEdit(editEvent('src/report/export.js'), io)).context, undefined, 'a test written: nothing more');
  await wrote(io, 'src/report/export.js');
  assert.deepEqual(orderCodes(io), ['tests-after', 'tests-first']);
  committedAs(io, 'c1', 'b\n');
  await verbs.close(io, { rest: [id] });
  io.state.changed = [logFile(id)];
  await wrote(io, 'src/report/export.js');
  assert.equal(orderCodes(io).length, 3, 'a close no commit holds: a write under it is traced in its order still');
});
