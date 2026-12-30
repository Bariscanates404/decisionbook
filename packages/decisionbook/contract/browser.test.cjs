// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A browser proof before close (ADR I-41): a method's done.browser asks close to wait for a screenshot of the work it ships (required;
// when-ui: only where the work touches a file a person sees). ONE agent makes it, the screen runner (decisionbook-screen-runner, on
// haiku, or on the model a company's own method names for it). The proof is kept at its own stop alone, from a sound image at the one
// path the product handed that run at its start: a screenshot a session takes itself is at no such path and keeps none, whatever a
// runner's answer names; a run whose transcript does not read keeps none either, and the person decides; a run that ends blocked or
// uncertain keeps none and the turn's end tells the person, once (nothing runs again on a stronger model by itself). With no browser
// tool in the session, a decision of key done.browser says so and the close goes on, traced, never pretended.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, writeConfig, closeAnswer, committedAs, added, stepRows, begin, SCREEN_RUNNER, screenAnswer, runnerStops,
  runnerRan, screenRun, turnStops, logFile } = require('./world.cjs');

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000, 7)]);
const AT_PATH = String.raw`\.atlasbound\/shots\/[0-9a-f]{12}\.(jpg|png)`;
// a run of the screen runner on a plan's proof: it saves `bytes` at the path it was handed (null: nothing) and names that file
// (`over`: what its answer says otherwise; `more`: the run, as world's screenRun takes it) -> its stop's answer
const proved = async (io, over = {}, { bytes = PNG, ...more } = {}) => (await screenRun(io, { bytes,
  said: (file) => screenAnswer('proof', { pass: true, shots: [file], ...over }), ...more })).ended;
const reviewCodes = (io) => Object.keys(stepRows(io, 'decisionbook.review').at(-1).codes).sort();
const SEEN = (browser, more = {}) => `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'seen', title: 'Seen', extends: 'standard',
  done: { proof: 'none', browser, ...more } })}\n`;
const seenWorld = (browser, file, more) => {
  const io = bookWorld({ files: { [file]: 'a\n', '.decisionbook/methods/seen.json': SEEN(browser, more) } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'seen' } });
  return io;
};
const browserCall = (io, name, input = {}, more = {}) => handlers.browser({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: name,
  tool_input: input, ...more }, io);
// a READY plan whose method requires a browser proof (`more`: its method's other done fields), its work committed
async function owingWorld(more) {
  const io = seenWorld('required', 'src/report/export.js', more);
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  committedAs(io, 'c1', 'b\n');
  return { io, id };
}

test('[I-41] a required browser proof: the session\'s own screenshot keeps none, whatever a runner names; the run\'s own does', async () => {
  const { io, id } = await owingWorld();
  assert.match((await closeAnswer(io, id))[1], /^close-unproven: [^:]+: a browser proof of the user-visible path[^;]*the agent decisionbook-screen-runner takes it/u);
  assert.deepEqual(await browserCall(io, 'mcp__playwright__browser_navigate', { url: 'http://localhost:3000' }), { code: 'browser-call' });
  for (const [name, input] of [['mcp__claude-in-chrome__computer', { action: 'screenshot' }], ['mcp__playwright__browser_take_screenshot', {}]]) {
    const own = await browserCall(io, name, input);
    assert.equal(own.code, 'browser-call', name);
    assert.match(own.context, /^a screenshot counts as a browser proof, and as the evidence of a bug a person sees, only from the screen runner's own run[^\n]*PROOF: <plan id>/u);
    assert.equal((await closeAnswer(io, id))[0], 'close-unproven', `${name}: the session's own screenshot is no proof`);
  }
  assert.deepEqual(await browserCall(io, 'mcp__playwright__browser_take_screenshot', {}, { agent_type: SCREEN_RUNNER }), { code: 'browser-call' },
    'inside the runner\'s run nothing is said, and the call itself keeps no proof: its stop does');
  assert.deepEqual(Object.keys(stepRows(io, 'decisionbook.check').at(-1).codes).sort(), ['browser-call', 'browser-playwright'], 'which tool ran, traced');
  // the session saves its own screenshot and has a runner name it: a sound image, on disk, at no path any run was handed
  io.fs.writeAtomic('shots/mine.png', PNG);
  const nothing = await proved(io, { shots: ['shots/mine.png'] }, { bytes: null });
  assert.deepEqual([nothing.verdict, nothing.code], ['deny', 'proof-unsound'], 'the runner saved nothing at its own path');
  assert.match(nothing.reason, new RegExp(`^no screenshot is at ${AT_PATH}, the one path this run was handed at its start`, 'u'));
  const elsewhere = await proved(io, { shots: ['shots/mine.png'] });
  assert.match(elsewhere.reason, new RegExp(`^shots/mine\\.png is not the path this run was handed: its screenshot is the file at ${AT_PATH}`, 'u'));
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'named by a runner or not, the session\'s own screenshot keeps no proof');
  assert.deepEqual(await proved(io), { code: 'browser-shot', plan: id }, 'the file at the run\'s own path, named by its answer');
  assert.deepEqual(reviewCodes(io), ['browser-shot']);
  assert.equal(await closeAnswer(io, id), null);
  assert.ok(stepRows(io, 'plan.flow').at(-1).codes['browser-proven']);
  io.state.changed = [logFile(id)]; // no commit holds the close yet: more work under it is proven as before it
  committedAs(io, 'c2', 'c\n');
  assert.deepEqual([(await closeAnswer(io, id))?.[0], await proved(io), await closeAnswer(io, id)], ['close-unproven', { code: 'browser-shot', plan: id }, null]);
});

test('[I-41] the runner\'s proof is refused where no sound image is at its own path: none, a stub, no image, two, no path', async () => {
  const { io, id } = await owingWorld();
  for (const [what, over, run, said] of [['no file', {}, { bytes: null }, new RegExp(`^no screenshot is at ${AT_PATH}, the one path this run was handed`, 'u')],
    ['a stub', {}, { bytes: PNG.subarray(0, 200) }, new RegExp(`^${AT_PATH}: 200 bytes is a stub, not a screenshot`, 'u')],
    ['no image', {}, { bytes: Buffer.alloc(3000, 65) }, new RegExp(`^${AT_PATH}: not a PNG, JPEG or WebP image$`, 'u')],
    ['two shots', { shots: ['a.png', 'b.png'] }, {}, new RegExp(`^a browser proof names ONE screenshot in shots, the file at ${AT_PATH}, and this answer names 2$`, 'u')],
    ['no shot', { shots: [] }, {}, /and this answer names 0$/u]]) {
    const held = await proved(io, over, run);
    assert.deepEqual([held.verdict, held.code], ['deny', 'proof-unsound'], what);
    assert.match(held.reason, said, what);
    assert.deepEqual(await proved(io, over, { ...run, more: { stop_hook_active: true } }), { code: 'proof-unsound' }, `${what}: the same again ends the run`);
    assert.equal((await closeAnswer(io, id))[0], 'close-unproven', `${what}: nothing kept`);
  }
  // a run whose start never reached the product was handed no path: its answer alone keeps nothing
  io.fs.writeAtomic('shots/own.png', PNG);
  const pathless = await runnerStops(io, screenAnswer('proof', { pass: true, shots: ['shots/own.png'] }), runnerRan(io, 'agent-x', 'claude-haiku-5-5'));
  assert.deepEqual([pathless.verdict, pathless.code], ['deny', 'proof-unsound']);
  assert.match(pathless.reason, /^this run was handed no path for its screenshot \(its start did not reach the product\), so no browser proof is kept/u);
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven');
  // a proof that did not pass is no refusal of the runner: it said what it saw; it is kept red and the close still waits
  assert.deepEqual(await proved(io, { pass: false, console_errors: ['TypeError: total is undefined'] }), { code: 'proof-failed', plan: id });
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven');
  assert.equal((await proved(io)).code, 'browser-shot');
  assert.equal((await proved(io, { pass: false })).code, 'proof-failed');
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'the newest proof on this work is red: the green one before it stands no more');
  const none = bookWorld({ files: {} });
  assert.deepEqual(await proved(none), { code: 'proof-no-plan' }, 'no READY plan of the branch: nothing to keep it for');
});

test('[I-41] the proof counts from a run on haiku, or on the model the plan\'s method names for the runner; no other', async () => {
  const { io, id } = await owingWorld();
  for (const model of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-5']) {
    const held = await proved(io, {}, { model, id: `agent-${model}` });
    assert.deepEqual([held.verdict, held.code], ['deny', 'runner-model'], model);
    assert.equal((await closeAnswer(io, id))[0], 'close-unproven', `${model}: no proof kept`);
  }
  assert.match((await proved(io, {}, { model: 'claude-sonnet-5-5' })).reason,
    /^this run was on sonnet, and the screen runner runs on haiku, so nothing it captured is judged: say in notes that it must be started again with no model override, and end$/u);
  // a company's own method names a model for the runner: a run on it counts, and is traced as the method's choice
  const named = await owingWorld({ screenModel: 'opus' });
  assert.match((await proved(named.io, {}, { model: 'claude-sonnet-5-5' })).reason,
    /^this run was on sonnet, and the screen runner runs on haiku, or on opus as this plan's method names for it, so nothing/u);
  assert.deepEqual(await proved(named.io, {}, { model: 'claude-opus-5-5' }), { code: 'browser-shot', plan: named.id });
  assert.deepEqual(reviewCodes(named.io), ['browser-shot', 'runner-method-model']);
  assert.equal(await closeAnswer(named.io, named.id), null);
  const own = await owingWorld({ screenModel: 'opus' });
  assert.equal((await proved(own.io)).code, 'browser-shot', 'haiku counts under every method');
  assert.deepEqual(reviewCodes(own.io), ['browser-shot'], 'its own model is no choice of the method');
});

test('[I-41] the method field that names the runner\'s model takes any family, haiku too; no built-in names one', async () => {
  const dir = path.dirname(require.resolve('@atlasbound/decisionbook'));
  const builtIn = fs.readdirSync(path.join(dir, 'contracts/methods')).map((file) => fs.readFileSync(path.join(dir, 'contracts/methods', file), 'utf8'));
  assert.ok(builtIn.length >= 3 && builtIn.every((text) => !text.includes('screenModel')), 'a built-in runs the runner on its own model');
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  const team = (screenModel) => JSON.stringify({ schema: 'decisionbook-method/1', id: 'team', title: 'Team', extends: 'standard',
    done: { proof: 'checks', screenModel } });
  for (const family of ['haiku', 'sonnet', 'opus']) {
    io.fs.writeAtomic('team.json', team(family));
    const said = (await verbs.methodCheck(io, { rest: ['team.json'] })).text;
    assert.doesNotMatch(said, /method-floor-low/u, `${family}: the floor of a method's build and review is not this field's`);
    assert.match(said, new RegExp(`^team\\.json: the one validator takes it[^\\n]*\\n[\\s\\S]*"screenModel":"${family}"`, 'u'), family);
  }
  io.fs.writeAtomic('team.json', team('gpt'));
  assert.match((await verbs.methodCheck(io, { rest: ['team.json'] })).text, /done\.screenModel[^\n]*gpt/u, 'a word of no family is refused by name');
});

test('[I-41] a run whose transcript does not read keeps no proof: no pass, and the person\'s own decision is the way on', async () => {
  const { io, id } = await owingWorld();
  for (const [what, run] of [['no transcript handed', { unread: true }], ['one outside the person\'s home', { more: { agent_transcript_path: '/elsewhere/agent-x.jsonl' } }],
    ['a model of no known family', { model: 'some-other-model' }]]) {
    const held = await proved(io, {}, run);
    assert.deepEqual([held.verdict, held.code], ['deny', 'runner-unread'], `${what}: its own sound file at its own path, and still no proof`);
    assert.match(held.reason, /^this run could not be read here, so the product cannot tell which model ran: no browser proof is kept\. Say so in notes and end; the session tells the person, and the person decides: their own decision of key done\.browser with the value none lets the close go on without the proof$/u);
    assert.deepEqual(await proved(io, {}, { ...run, more: { ...run.more, stop_hook_active: true } }), { code: 'runner-unread' }, `${what}: the same again ends the run`);
    assert.equal((await closeAnswer(io, id))[0], 'close-unproven', `${what}: nothing kept`);
  }
  assert.equal((await proved(io, { pass: false }, { unread: true })).code, 'runner-unread', 'a red proof is a proof row too: none is kept');
  await added(io, id, { t: 'decision', key: 'done.browser', value: 'none', why: 'the runner\'s run cannot be read here', whose: 'assumed' });
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'the method requires the proof: the session\'s own word does not waive it');
  const words = 'the screen runner cannot be read on this machine, close it without the browser proof';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: words }, io);
  io.session = 's1';
  await added(io, id, { t: 'decision', key: 'done.browser', value: 'none', why: 'the person decided it', whose: 'person', said: words });
  assert.equal(await closeAnswer(io, id), null, 'the person\'s own words settle it');
  assert.ok(stepRows(io, 'plan.flow').at(-1).codes['browser-none'], 'and the close says no proof stood');
});

test('[I-41] a run that ends blocked or uncertain keeps no proof, and the turn\'s end tells the person, once', async () => {
  const { io, id } = await owingWorld();
  for (const turn of [1, 2, 3]) assert.notEqual((await turnStops(io)).code, 'stop-screen-blocked', `turn ${turn}: no screen run yet`);
  assert.equal((await turnStops(io)).verdict, 'allow', 'what the work itself owed was said: this end is free');
  assert.deepEqual(await proved(io, { end: 'blocked', notes: 'the login form never showed' }), { code: 'runner-blocked', plan: id });
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'pass true beside a blocked end is no proof');
  await proved(io, { pass: false, shots: [], end: 'uncertain' }, { bytes: null, unread: true });
  const told = await turnStops(io);
  assert.deepEqual([told.verdict, told.code], ['deny', 'stop-screen-blocked']);
  assert.match(told.reason, /^the screen runner could not do the steps of proof and kept no proof\nthe screen runner could not judge what the screen of proof showed and kept no proof\ntell the person so now, in plain words: what was asked, what the runner could not do[^\n]*nothing runs again on a stronger model by itself\. Then stop and wait for their answer$/u);
  assert.equal((await turnStops(io)).verdict, 'allow', 'said once');
  assert.equal((await proved(io)).code, 'browser-shot', 'a later run that is done counts as any other');
  assert.equal((await turnStops(io)).verdict, 'allow');
});

test('[I-41] the old agent name is no agent of the product; the placed agent file pins its model, effort, turn cap and tools', async () => {
  const { io, id } = await owingWorld();
  const old = await handlers.reviewStop({ hook_event_name: 'SubagentStop', session_id: 's1', agent_type: 'decisionbook-bug-runner',
    last_assistant_message: screenAnswer('proof', { pass: true, shots: ['shots/own.png'] }) }, io);
  assert.equal(old.code, 'review-unread', 'not judged as the runner');
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven');
  const dir = path.dirname(require.resolve('@atlasbound/decisionbook'));
  const { hooks, commands } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).atlasbound;
  const stop = new RegExp(hooks.find((row) => row.event === 'SubagentStop').matcher, 'u');
  assert.deepEqual([stop.test(SCREEN_RUNNER), stop.test('decisionbook-bug-runner')], [true, false]);
  const agents = commands.filter((row) => /runner/u.test(row.dest));
  assert.deepEqual(agents.map((row) => row.dest), [`.claude/agents/${SCREEN_RUNNER}.md`], 'one runner, one name');
  const head = fs.readFileSync(path.join(dir, agents[0].src), 'utf8').split('\n---\n')[0].split('\n');
  assert.deepEqual(head.filter((line) => /^(name|model|effort|maxTurns|disallowedTools): /u.test(line)), [`name: ${SCREEN_RUNNER}`, 'model: haiku',
    'effort: low', 'maxTurns: 16', 'disallowedTools: Read, Grep, Glob, Edit, NotebookEdit, Agent']);
  const texts = commands.map((row) => [row.src, fs.readFileSync(path.join(dir, row.src), 'utf8')]);
  assert.deepEqual(texts.filter(([, text]) => /bug-runner/u.test(text)).map(([src]) => src), [], 'no placed text names the old agent');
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
  writeConfig(io, { protect: ['src/**'], method: { default: 'standard' } });
  const page = await readyOne(io, { plans: ['src/views/page.html'], level: 'micro' });
  assert.match(page.res.text, /\nbrowser proof before close \(the plan touches a file a person sees\): load the skill decisionbook-browser-proof[^\n]+record the decision of key done\.browser with the value none, and the close goes on, traced(\n|$)/u);
  committedAs(io, 'c1', 'b\n', 'src/views/page.html');
  assert.match((await closeAnswer(io, page.id))[1], /a browser proof of the user-visible path/u, 'standard is when-ui: the close waits');
  await added(io, page.id, { t: 'decision', key: 'done.browser', value: 'none', why: 'no browser tool in this session', whose: 'assumed' });
  assert.equal(await closeAnswer(io, page.id), null, 'under when-ui the session\'s own word that it has no browser tool is enough');
  assert.ok(stepRows(io, 'plan.flow').at(-1).codes['browser-none']);
  const plain = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  writeConfig(plain, { protect: ['src/**'], method: {} });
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
