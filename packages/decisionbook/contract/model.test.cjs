// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The session's model (ADR I-40): the product calls none, it reads the session's own: the newest of the host's word (a switch's
// to_model, a start's model) and the transcript's last main-thread assistant row. An edit inside a READY plan on a model below the one its
// method builds on is refused; one read as sonnet or above passes and is traced by family; a model never read passes and is traced so.
const test = require('node:test');
const assert = require('node:assert/strict');
const { errors: { fail } } = require('@atlasbound/kit');
const { handlers } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, editEvent, writeConfig, ruling, stepRows, planRecords, begin, added } = require('./world.cjs');

const HOME = '/home/amy';
const PATH = `${HOME}/.claude/projects/fake/s1.jsonl`;
const assistantRow = (model, at, sidechain = false) => JSON.stringify({ type: 'assistant', isSidechain: sidechain, timestamp: at,
  message: { model, content: [{ type: 'text', text: 'working' }], usage: { input_tokens: 10, output_tokens: 5 } } });
// a world whose session s1 writes its transcript under the person's home, rows `lines`; `blocks`: those of a method of its own
function onModel(lines, blocks = null) {
  const own = blocks && { '.claude/skills/house-build/SKILL.md': '# how\n', '.decisionbook/methods/house.json': `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'house', title: 'House', extends: 'standard', ...blocks })}\n` };
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', ...own }, method: blocks ? 'house' : 'standard' });
  io.env = { userHome: () => HOME };
  io.home.writeAtomic('.claude/projects/fake/s1.jsonl', `${lines.join('\n')}\n`);
  writeConfig(io, { protect: ['src/**'] });
  return io;
}
const editOnModel = (io) => handlers.preEdit({ ...editEvent('src/report/export.js'), transcript_path: PATH }, io);
const lastCodes = (io) => Object.keys(stepRows(io, 'decisionbook.gate').at(-1).codes);

test('[I-40] an edit inside a READY plan is refused on a model below its method\'s builder, passes on sonnet or above, traced', async () => {
  const io = onModel([assistantRow('claude-haiku-5', '2026-11-01T09:00:00.000Z')]);
  await readyOne(io, { plans: ['src/report/**'] });
  const below = await editOnModel(io);
  assert.deepEqual(ruling(below), ['deny', 'method-model-below']);
  assert.match(below.reason, /this session runs haiku; the method standard builds on sonnet or above: \/model sonnet/u);
  io.home.writeAtomic('.claude/projects/fake/s1.jsonl', `${[assistantRow('claude-haiku-5', '2026-11-01T09:00:00.000Z'),
    assistantRow('claude-opus-5-5', '2026-11-01T09:05:00.000Z'), assistantRow('claude-haiku-5', '2026-11-01T09:06:00.000Z', true)].join('\n')}\n`);
  assert.deepEqual(ruling(await editOnModel(io)), ['allow', 'gate-in-scope'], 'a subagent\'s row is not the session\'s');
  assert.ok(lastCodes(io).includes('model-build-opus'), lastCodes(io).join());
  io.home.writeAtomic('.claude/projects/fake/s1.jsonl', '{"type":"user"}\n');
  assert.deepEqual(ruling(await editOnModel(io)), ['allow', 'gate-in-scope'], 'a model never read is never refused');
  assert.ok(lastCodes(io).includes('model-unread'));
});

test('[I-40] a transcript that does not read is on the trace by its code and stops no edit; a required skill still does', async () => {
  const unread = (io) => {
    const { readText } = io.home;
    io.home.readText = (key, opts) => {
      if (key.startsWith('.claude/')) throw fail('path-link', key); // ~/.claude a link to another folder
      return readText(key, opts);
    };
    return io;
  };
  const io = unread(onModel([assistantRow('claude-haiku-5', '2026-11-01T09:00:00.000Z')]));
  await readyOne(io, { plans: ['src/report/**'] });
  for (const edit of [1, 2]) assert.deepEqual(ruling(await editOnModel(io)), ['allow', 'gate-in-scope'], `edit ${edit}`);
  assert.ok(lastCodes(io).includes('model-unread'));
  assert.equal(stepRows(io, 'decisionbook.model').at(-1).err.code, 'path-link');
  const skilled = unread(onModel([], { build: { model: 'sonnet', effort: 'high', floor: 'sonnet', skill: { name: 'house-build', required: true } } }));
  await readyOne(skilled, { plans: ['src/report/**'] });
  assert.deepEqual(ruling(await editOnModel(skilled)), ['deny', 'method-skill-unloaded']);
});

test('[I-40] a switch the host reports is kept, and the newest of it and the transcript is the session\'s model', async () => {
  const io = onModel([assistantRow('claude-haiku-5', '2026-11-01T09:00:00.000Z')]);
  await readyOne(io, { plans: ['src/report/**'] });
  await handlers.model({ hook_event_name: 'PostModelSwitch', session_id: 's1', from_model: 'claude-haiku-5',
    to_model: 'claude-sonnet-5-5', transcript_path: PATH }, io);
  assert.deepEqual(ruling(await editOnModel(io)), ['allow', 'gate-in-scope']);
  assert.ok(lastCodes(io).includes('model-build-sonnet'));
});

test('[I-40] READY records the family of the model the plan was made on, and says what builds it next', async () => {
  const io = onModel([assistantRow('claude-opus-5-5', '2026-11-01T09:00:00.000Z')]);
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup', transcript_path: PATH }, io);
  io.session = 's1';
  const said = 'Yes, that is the plan, build it as it stands.';
  const id = await begin(io, { level: 'micro' });
  await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/report/export.js', why: 'the export' });
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: said }, io);
  const made = await added(io, id, { t: 'confirm', by: '', said });
  assert.equal(planRecords(io, id).at(-1).planModel, 'opus');
  assert.ok(made.text.includes('next: build from this plan now. Where the person wants a fresh session for it: /clear, then /model sonnet and /effort high, and say build'));
});
