// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Development methods (ADR I-38): `method` lists the built-ins and the repository's own, every file refused named with its code; a
// refused file is never offered; `method show <id>` gives one as it resolves; an id no method holds is refused with the known ones.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { verbs } = require('@atlasbound/decisionbook');
const { bookWorld } = require('./world.cjs');

const methodFile = (value) => `${JSON.stringify({ schema: 'decisionbook-method/1', title: 'House', ...value })}\n`;

test('[I-38] method lists the built-ins and the repository\'s own; a refused file is named with its code and never offered', async () => {
  const io = bookWorld({ files: { '.decisionbook/methods/house.json': methodFile({ id: 'house', extends: 'standard',
    done: { proof: 'checks', also: ['npm run lint'] } }), '.decisionbook/methods/cheap.json': methodFile({ id: 'cheap', extends: 'economy',
    build: { model: 'haiku', floor: 'haiku' } }) } });
  const { out, text } = await verbs.method(io, { rest: [] });
  assert.deepEqual(out.methods.map((one) => [one.id, one.source]), [['economy', 'built-in'], ['standard', 'built-in'], ['house', 'repository']]);
  assert.deepEqual(out.refused.map((one) => [one.file, one.code]), [['.decisionbook/methods/cheap.json', 'method-floor-low'],
    ['.decisionbook/methods/cheap.json', 'method-floor-low']]);
  assert.ok(text.includes('.decisionbook/methods/cheap.json: method-floor-low: build.model is haiku'), text);
  const shown = await verbs.method(io, { rest: ['show', 'house'] });
  assert.ok(shown.text.includes('done: {"proof":"checks","also":["npm run lint"]}'), shown.text);
  assert.ok(shown.text.includes('review: [{"step":"decisions-diff","by":"agent","model":"opus","effort":"high","rounds":2}]'), shown.text);
  await assert.rejects(verbs.method(io, { rest: ['show', 'cheap'] }), (err) => err.code === 'method-unknown'
    && err.message.includes('economy, standard, house'));
});

const { handlers } = require('@atlasbound/decisionbook');
const { BOUND, ROOT, readyOne, added, editEvent, planRecords, writeConfig, ruling, MODES, committedAs, closeAnswer } = require('./world.cjs');
const HOUSE = methodFile({ id: 'house', extends: 'economy', review: [{ step: 'decisions-diff', by: 'person' }] });
const runs = (res) => [res.out.method.id, res.out.method.by];
const PICKED = 'Build this one with the standard method, checks and a review.';

test('[I-38] a plan runs one method, in one order: the person\'s own pick, a path rule, the policy\'s default, the product\'s', async () => {
  const plain = bookWorld({ files: { 'src/report/a.js': 'a\n' }, method: null });
  const made = await readyOne(plain);
  assert.deepEqual(runs(made.res), ['standard', 'product']);
  assert.equal(planRecords(plain, made.id).find((r) => r.t === 'ready').methodDigest, BOUND.methodDigest,
    'READY binds what standard does with the switch\'s default laid over it (a bug hunt where the person asks)');
  assert.notEqual((await verbs.method(plain, { rest: ['show', 'standard'] })).out.method.digest, BOUND.methodDigest, 'the file alone is not what runs');
  const io = bookWorld({ files: { 'src/report/a.js': 'a\n', 'src/pay/b.js': 'b\n', '.decisionbook/methods/house.json': HOUSE } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'economy', paths: [{ glob: 'src/pay/**', method: 'house' }] } });
  const report = await readyOne(io);
  assert.deepEqual(runs(report.res), ['economy', 'default']);
  const pay = await readyOne(io, { plans: ['src/pay/**'], title: 'Pay' });
  assert.deepEqual([...runs(pay.res), planRecords(io, pay.id).at(-1).method], ['house', 'path', 'house']);
  // the person's pick, in their own words, binds; the AI's own pick counts nothing
  await added(io, pay.id, { t: 'decision', key: 'plan.method', value: 'standard', why: 'the AI thinks so', whose: 'assumed' });
  assert.deepEqual(runs(await verbs.ready(io, { rest: [pay.id] })), ['house', 'path']);
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, io);
  io.session = 's1';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: PICKED }, io);
  await added(io, pay.id, { t: 'decision', key: 'plan.method', value: 'standard', why: 'the person picked it', whose: 'person', said: PICKED,
    supersedes: [`${pay.id}/plan.method`] });
  assert.deepEqual([...runs(await verbs.ready(io, { rest: [pay.id] })), planRecords(io, pay.id).at(-1).method], ['standard', 'pick', 'standard'],
    'the write that records their pick binds it');
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/pay/b.js'), io)), ['allow', 'gate-in-scope']);
  // a lock holds the person's pick; an allow list holds what it does not name: either is a row READY does not meet
  writeConfig(io, { protect: ['src/**'], method: { default: 'economy', lock: true } });
  assert.deepEqual((await verbs.ready(io, { rest: [pay.id] })).out.unmet.map((u) => u.code), ['method-locked']);
  writeConfig(io, { protect: ['src/**'], method: { allow: ['house'] } });
  assert.deepEqual((await verbs.ready(io, { rest: [report.id] })).out.unmet.map((u) => u.code), ['method-not-allowed']);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/pay/b.js'), io)), ['deny', 'plan-method-moved']);
});

test('[I-38] a READY plan whose method moved is held until ready binds it again; a READY record of no method is held', async () => {
  const io = bookWorld({ files: { 'src/report/a.js': 'a\n' }, method: null });
  writeConfig(io, { protect: ['src/**'] });
  const { id } = await readyOne(io);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['allow', 'gate-in-scope']);
  io.fs.writeAtomic('.decisionbook/methods/house.json', HOUSE);
  writeConfig(io, { protect: ['src/**'], method: { default: 'house' } });
  const held = await handlers.preEdit(editEvent('src/report/a.js'), io);
  assert.deepEqual(ruling(held), ['deny', 'plan-method-moved']);
  assert.match(held.reason, /made READY on the method standard; it now runs house \(the policy's default\)/u);
  assert.match((await verbs.inbox(io, {})).text, /held: its development method moved/u, 'the inbox names it too');
  assert.equal((await verbs.ready(io, { rest: [id] })).out.ready, true);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['allow', 'gate-in-scope']);
  io.fs.writeAtomic('.decisionbook/methods/house.json', HOUSE.replace('"by":"person"', '"by":"agent","model":"opus"'));
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['deny', 'plan-method-moved'], 'what it does moved');
  io.fs.append(`.decisionbook/${id}.jsonl`, `${JSON.stringify({ t: 'ready', scope: ['src/report/**'], level: 'normal' })}\n`);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['deny', 'plan-method-moved'], 'no method bound');
});

const TEAM = methodFile({ id: 'team', extends: 'standard' });
// what stops a READY plan's method from resolving: [what, the files at READY, the policy at READY, what changes then, the why said]
const UNRESOLVED = [
  ['a typo in the policy\'s default', {}, { bugHunt: 'off' }, (io) => writeConfig(io, { protect: ['src/**'], method: { default: 'standrad', bugHunt: 'off' } }),
    /the method it would run now, standrad \(the policy's default\), does not resolve here: method-unknown: standrad: economy, standard/u],
  ['its method file no longer validates', { '.decisionbook/methods/team.json': TEAM }, { default: 'team', bugHunt: 'off' },
    (io) => io.fs.writeAtomic('.decisionbook/methods/team.json', TEAM.replace('"id"', '"done":{"proof":"check"},"id"')), /does not resolve here: method-unknown: team: /u],
  ['the bug hunt switched on where its skill is placed nowhere', {}, { bugHunt: 'off' },
    (io) => writeConfig(io, { protect: ['src/**'], method: { bugHunt: 'always' } }), /does not resolve here: method-skill-missing: review 2: decisionbook-hunt/u],
];
test('[I-38] a READY plan whose method no longer resolves cannot close: held as its edits are, with why, until ready binds one', async () => {
  for (const [what, files, policy, breaks, why] of UNRESOLVED) {
    const io = bookWorld({ files: { 'src/report/export.js': 'a\n', ...files } });
    writeConfig(io, { protect: ['src/**'], method: policy });
    const { id } = await readyOne(io, { plans: ['src/report/**'] });
    committedAs(io, 'c1', 'b\n');
    assert.equal((await closeAnswer(io, id))[0], 'close-unproven', `${what}: before it, the method asks its checks`);
    breaks(io);
    const refused = await closeAnswer(io, id);
    assert.equal(refused?.[0], 'plan-method-moved', `${what}: no close with no check, review or proof asked`);
    assert.match(refused[1], why, what);
    assert.match((await handlers.preEdit(editEvent('src/report/export.js'), io)).reason, why, `${what}: the edit gate says the same why`);
    assert.match((await verbs.review(io, { rest: [id] })).text, why, `${what}: the review verb says it, not that the method names no review`);
  }
});

test('[I-38] the methods here are the person\'s: a session\'s write tool or shell command is refused there, protected or not', async () => {
  const io = bookWorld({ files: { 'src/a.js': 'a\n', '.decisionbook/methods/house.json': HOUSE, 'team.json': HOUSE.replace('house', 'team') } });
  for (const [mode] of MODES) {
    const said = await handlers.preEdit({ ...editEvent('.decisionbook/methods/house.json', 'Write'), permission_mode: mode }, io);
    assert.deepEqual(ruling(said), ['deny', 'method-sealed'], String(mode));
  }
  const shell = (command) => handlers.preShell({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command },
    cwd: ROOT }, io);
  assert.deepEqual(ruling(await shell('echo "{}" > .decisionbook/methods/new.json')), ['deny', 'method-sealed']);
  assert.deepEqual(ruling(await shell('rm -rf .decisionbook')), ['deny', 'method-sealed'], 'a folder that holds them');
  writeConfig(io, { protect: ['src/**'], method: { default: 'standard' } });
  const edit = { ...editEvent('.decisionbook/config.json'), tool_input: { file_path: `${ROOT}/.decisionbook/config.json`,
    old_string: '"standard"', new_string: '"economy"' } };
  assert.equal((await handlers.preEdit(edit, io)).code, 'policy-narrowed', 'the method section is changed by the person alone');
  const add = await verbs.methodAdd(io, { flags: { file: 'team.json' } });
  assert.equal(add.out.file, '.decisionbook/methods/team.json');
  assert.equal(JSON.parse(io.fs.readText('.decisionbook/methods/team.json')).id, 'team');
  io.fs.writeAtomic('bad.json', HOUSE.replace('house', 'cheap').replace('"economy"', '"economy","speed":1'));
  await assert.rejects(verbs.methodAdd(io, { flags: { file: 'bad.json' } }), (err) => err.code === 'method-block-unknown');
  assert.equal(io.fs.exists('.decisionbook/methods/cheap.json'), false, 'refused whole, nothing written');
});

test('[I-38] method check judges a file as method add would: each refusal by code, else the method and skills; writes nothing', async () => {
  const io = bookWorld({ files: { 'team.json': methodFile({ id: 'team', extends: 'standard',
    build: { model: 'sonnet', effort: 'high', floor: 'sonnet', skill: { name: 'team-tdd', required: true } } }),
  'bad.json': methodFile({ id: 'bad', extends: 'economy', budget: { cents: 500 },
    review: [{ step: 'bug-hunt', by: 'agent', model: 'opus', when: 'sometimes', maxCost: 100 }] }) } });
  const ok = await verbs.methodCheck(io, { rest: ['team.json'] });
  assert.equal(ok.exit, undefined);
  assert.match(ok.text, /^team\.json: the one validator takes it as the method team, as method add would; nothing was written or bound\n/u);
  assert.match(ok.text, /\n {2}build: \{"model":"sonnet","effort":"high","floor":"sonnet","skill":\{"name":"team-tdd","required":true\}\}\n/u);
  assert.match(ok.text, /skill for build: team-tdd \(found nowhere\)/u, 'a required skill found nowhere is said before READY refuses it');
  const bad = await verbs.methodCheck(io, { rest: ['bad.json'] });
  assert.equal(bad.exit, 1);
  assert.deepEqual(bad.out.refused.map((one) => [one.code, one.what.split(' ')[0]]), [['method-block-unknown', '"budget"'],
    ['method-block-unknown', '"review.0.maxCost"'], ['method-value-unknown', 'review.0.when']], 'no budget, no cost cap: each refused by its name');
  assert.deepEqual([io.fs.exists('.decisionbook/methods/team.json'), io.fs.exists('.decisionbook/methods/bad.json')], [false, false]);
  io.fs.writeAtomic('mine.json', methodFile({ id: 'standard', extends: 'economy' }));
  const taken = await verbs.methodCheck(io, { rest: ['mine.json'] });
  assert.deepEqual([taken.exit, taken.out.refused.map((one) => one.code), taken.text.split('\n')[0]], [1, ['method-id-taken'],
    'mine.json: refused, as method add would refuse it; nothing was written or bound:'], 'a built-in\'s id is never taken');
  const format = JSON.parse(fs.readFileSync(path.join(path.dirname(require.resolve('@atlasbound/decisionbook')), 'contracts/method.json'), 'utf8'));
  assert.deepEqual([...format.blocks, ...Object.values(format.fields).flatMap(Object.keys)].filter((key) => /budget|cost|cent|token|spend|limit|cap/iu
    .test(key)), [], 'no block or field of a method caps what a plan or a review step spends');
});

test('[I-38] the README\'s methods: the built-ins are the files the package ships, and its company example passes method check', async () => {
  const shipped = (file) => fs.readFileSync(path.join(path.dirname(require.resolve('@atlasbound/decisionbook')), file), 'utf8');
  const section = shipped('README.md').split('## Development methods\n')[1].split('\n## ')[0];
  const blocks = [...section.matchAll(/```json\n([\s\S]*?)\n```/gu)].map(([, text]) => text);
  for (const id of ['economy', 'standard']) {
    assert.equal(blocks.find((text) => JSON.parse(text).id === id), shipped(`contracts/methods/${id}.json`).trimEnd(), id);
  }
  const example = blocks.find((text) => JSON.parse(text).schema && !['economy', 'standard'].includes(JSON.parse(text).id));
  const io = bookWorld({ files: { 'acme.json': `${example}\n` } });
  const checked = await verbs.methodCheck(io, { rest: ['acme.json'] });
  assert.deepEqual([checked.exit, checked.out.refused], [undefined, []], checked.text);
  assert.deepEqual(checked.out.method.method.review.map((one) => one.step), ['decisions-diff', 'bug-hunt']);
});

test('[I-38] a plan\'s first answer says the model and effort its method plans on', async () => {
  const io = bookWorld({ files: { 'src/report/a.js': 'a\n' } });
  const made = await verbs.create(io, { rest: [JSON.stringify({ title: 'Report export is slow', why: 'large exports time out', level: 'normal' })] });
  assert.match(made.text, /method standard: plan on opus \(\/model opus, \/effort high\); READY says what builds it/u);
});
