// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A browser proof before close (ADR I-41): a method's done.browser asks close to wait for a screenshot a browser tool took on the work it
// ships (required; when-ui: only where the work touches a file a person sees); a browser call that left no screenshot proves nothing; with
// no browser tool in the session, a decision of key done.browser says so and the close goes on, traced, never pretended.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, writeConfig, closeAnswer, committedAs, added, stepRows, begin } = require('./world.cjs');

const SEEN = (browser) => `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'seen', title: 'Seen', extends: 'economy',
  done: { proof: 'none', browser } })}\n`;
const seenWorld = (browser, file) => {
  const io = bookWorld({ files: { [file]: 'a\n', '.decisionbook/methods/seen.json': SEEN(browser) } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'seen', bugHunt: 'off' } });
  return io;
};
const browserCall = (io, name, input = {}) => handlers.browser({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: name,
  tool_input: input }, io);

test('[I-41] a required browser proof: close waits for a screenshot a browser tool took on the work it ships', async () => {
  const io = seenWorld('required', 'src/report/export.js');
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  committedAs(io, 'c1', 'b\n');
  assert.match((await closeAnswer(io, id))[1], /^close-unproven: [^:]+: a browser proof of the user-visible path/u);
  assert.equal((await browserCall(io, 'mcp__playwright__browser_navigate', { url: 'http://localhost:3000' })).code, 'browser-call');
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'a call that left no screenshot proves nothing');
  assert.equal((await browserCall(io, 'mcp__claude-in-chrome__computer', { action: 'screenshot' })).code, 'browser-shot');
  assert.equal(await closeAnswer(io, id), null);
  assert.ok(stepRows(io, 'plan.flow').at(-1).codes['browser-proven']);
});

test('[I-41] when-ui: asked only where the work touches a file a person sees; no browser tool is said, never pretended', async () => {
  const plain = seenWorld('when-ui', 'src/report/export.js');
  const one = await readyOne(plain, { plans: ['src/report/**'] });
  committedAs(plain, 'c1', 'b\n');
  assert.equal(await closeAnswer(plain, one.id), null, 'no file a person sees: no browser proof asked');
  const ui = seenWorld('when-ui', 'src/report/page.html');
  const { id } = await readyOne(ui, { plans: ['src/report/**'] });
  committedAs(ui, 'c1', 'b\n', 'src/report/page.html');
  assert.match((await closeAnswer(ui, id))[1], /a browser proof of the user-visible path/u);
  await added(ui, id, { t: 'decision', key: 'done.browser', value: 'none', why: 'no browser tool in this session', whose: 'assumed' });
  assert.equal(await closeAnswer(ui, id), null);
  assert.ok(stepRows(ui, 'plan.flow').at(-1).codes['browser-none']);
});

test('[I-41] the built-ins ask it where the work touches a page: READY and method check say so; no browser tool, said none', async () => {
  const io = bookWorld({ files: { 'src/views/page.html': 'a\n', 'src/report/export.js': 'a\n' } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'economy', bugHunt: 'off' } });
  const page = await readyOne(io, { plans: ['src/views/page.html'], level: 'micro' });
  assert.match(page.res.text, /\nbrowser proof before close \(the plan touches a file a person sees\): load the skill decisionbook-browser-proof[^\n]+record the decision of key done\.browser with the value none, and the close goes on, traced(\n|$)/u);
  committedAs(io, 'c1', 'b\n', 'src/views/page.html');
  assert.match((await closeAnswer(io, page.id))[1], /a browser proof of the user-visible path/u, 'economy is when-ui: the close waits');
  await added(io, page.id, { t: 'decision', key: 'done.browser', value: 'none', why: 'no browser tool in this session', whose: 'assumed' });
  assert.equal(await closeAnswer(io, page.id), null, 'under when-ui the session\'s own word that it has no browser tool is enough');
  assert.ok(stepRows(io, 'plan.flow').at(-1).codes['browser-none']);
  const plain = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  writeConfig(plain, { protect: ['src/**'], method: { bugHunt: 'off' } });
  assert.doesNotMatch((await readyOne(plain, { plans: ['src/report/**'] })).res.text, /browser proof/u, 'no file a person sees: nothing said');
  const team = (done) => JSON.stringify({ schema: 'decisionbook-method/1', id: 'team', title: 'Team', extends: 'standard', ...(done && { done }) });
  for (const [done, said] of [[{ proof: 'checks' }, 'off'], [{ proof: 'checks', browser: 'required' }, 'on every plan \\(required\\)'],
    [null, 'where the work touches a file a person sees \\(when-ui\\)']]) {
    io.fs.writeAtomic('team.json', team(done));
    assert.match((await verbs.methodCheck(io, { rest: ['team.json'] })).text, new RegExp(`\\nbrowser proof before close: ${said}\\n`, 'u'));
  }
});

test('[I-41] no placed text shows a record the store refuses by its kind: the proof is the screenshot call, never a record', async () => {
  const dir = path.dirname(require.resolve('@atlasbound/decisionbook'));
  const placed = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).atlasbound.commands.map((row) => row.src);
  const shown = placed.flatMap((src) => [...fs.readFileSync(path.join(dir, src), 'utf8').matchAll(/\{"t":"([^"]+)"/gu)].map((m) => [src, m[1]]));
  assert.ok(shown.length >= 10 && placed.includes('commands/browser-proof-skill.md'), 'the commands, skills and agent texts setup places');
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  const id = await begin(io);
  for (const [src, t] of shown) { // each shown kind, bare: refused for its missing fields, never as a kind the store does not know
    const refused = await added(io, id, { t }).then(() => '', (err) => err.message);
    assert.doesNotMatch(refused, /\.t is not one of/u, `${src} shows {"t":"${t}"}`);
  }
  const live = { t: 'proof', kind: 'browser', tool: 'playwright', steps: ['1 open http://localhost:8124'], expect: 'a footer', seen: 'a footer', shot: 'pw/out/proof.png' };
  await assert.rejects(added(io, id, live), { code: 'record-invalid' }, 'the record of the live test: the store never took one');
});
