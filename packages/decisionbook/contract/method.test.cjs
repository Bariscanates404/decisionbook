// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Development methods (ADR I-38, I-46): `method` lists the built-ins and the repository's own, every file refused named with its code,
// and says the ladder (what each level runs here); a refused file is never offered; `method show <id>` gives one as it runs here, with
// its models; an id no method holds is refused with the known ones. A plan's level picks its method where nothing else does (a small
// fix: none; normal work: standard; critical work: critical); the person's words, a path rule, the policy's levels and its default come
// first; a level that rises after READY holds the plan until ready binds the method it then runs. The built-ins run on sonnet, or on
// the model the policy names; an id of an earlier version and the earlier bug-hunt switch are refused by name.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { errors } = require('@atlasbound/kit');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { READING, BOUND, ROOT, bookWorld, readyOne, begin, added, readFor, recordsFor, editEvent, planRecords, writeConfig, ruling, MODES, committedAs,
  closeAnswer, handed } = require('./world.cjs');

const methodFile = (value) => `${JSON.stringify({ schema: 'decisionbook-method/1', title: 'House', ...value })}\n`;
const NAMES_NEW = /economy is no method id any more: what it did is now `standard`, and the method that waits for checks and a review is now `critical`/u;

test('[I-38] method lists the built-ins and the repository\'s own; a refused file is named with its code and never offered', async () => {
  const io = bookWorld({ files: { '.decisionbook/methods/house.json': methodFile({ id: 'house', extends: 'critical',
    done: { proof: 'checks', also: ['npm run lint'] } }), '.decisionbook/methods/cheap.json': methodFile({ id: 'cheap', extends: 'standard',
    build: { model: 'haiku', floor: 'haiku' } }) } });
  const { out, text } = await verbs.method(io, { rest: [] });
  assert.deepEqual(out.methods.map((one) => [one.id, one.source]), [['standard', 'built-in'], ['critical', 'built-in'], ['e2e', 'built-in'],
    ['house', 'repository']]);
  assert.deepEqual(out.refused.map((one) => [one.file, one.code]), [['.decisionbook/methods/cheap.json', 'method-floor-low'],
    ['.decisionbook/methods/cheap.json', 'method-floor-low']]);
  assert.ok(text.includes('.decisionbook/methods/cheap.json: method-floor-low: build.model is haiku'), text);
  const shown = await verbs.method(io, { rest: ['show', 'house'] });
  assert.ok(shown.text.includes('done: {"proof":"checks","also":["npm run lint"]}'), shown.text);
  assert.ok(shown.text.includes('review: [{"step":"decisions-diff","by":"agent","model":"sonnet","effort":"high","rounds":2}]'), shown.text);
  await assert.rejects(verbs.method(io, { rest: ['show', 'cheap'] }), (err) => err.code === 'method-unknown'
    && err.message.includes('standard, critical, e2e, house'));
});

test('[I-46] method says the ladder: what each level runs here and who picked it (the ladder, the policy\'s levels or default)', async () => {
  const io = bookWorld({ files: { 'src/a.js': 'a\n' } });
  const plain = (await verbs.method(io, { rest: [] })).text;
  assert.match(plain, /^what a plan runs here, by its level \(the person's own pick for a plan comes first, then the policy's first path rule/u);
  assert.ok(plain.includes('\n  small fix: no method (no checks, no review and no browser proof are waited for) (the ladder)\n'
    + '  normal work: standard (the ladder)\n  critical work: critical (the ladder)\n'), plain);
  writeConfig(io, { protect: ['src/**'], method: { levels: { micro: 'standard' }, default: 'critical' } });
  const set = (await verbs.method(io, { rest: [] })).text;
  assert.ok(set.includes('\n  small fix: standard (the policy\'s levels)\n  normal work: critical (the policy\'s default)\n'
    + '  critical work: critical (the policy\'s default)\n'), set);
});

const runs = (res) => [res.out.method.id, res.out.method.by];
const critical = async (io, title) => readyOne(io, { level: 'critical', plans: ['src/report/**'], ...(title && { title }) });

test('[I-46] the ladder: a small fix binds no method, normal work runs standard, critical work runs critical', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', 'src/report/a.js': 'a\n' } });
  writeConfig(io, { protect: ['src/**'] });
  const small = await readyOne(io, { level: 'micro', plans: ['src/report/a.js'], title: 'Small' });
  assert.deepEqual(runs(small.res), [null, 'ladder']);
  assert.match(small.res.text, /\nmethod: none \(its level: small fix\): a small fix runs no method steps, so its close waits for no checks, no review and no browser proof\n/u);
  const bound = planRecords(io, small.id).find((r) => r.t === 'ready');
  assert.deepEqual([bound.method, bound.methodDigest], [undefined, undefined], 'its READY record binds none');
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['allow', 'gate-in-scope'], 'a plan that binds none is held by none');
  const normal = await readyOne(io, { title: 'Normal' });
  assert.deepEqual(runs(normal.res), ['standard', 'ladder']);
  assert.match(normal.res.text, /\nmethod: standard \(its level: normal work\): Plan to READY/u);
  assert.equal(planRecords(io, normal.id).find((r) => r.t === 'ready').methodDigest, BOUND.methodDigest, 'READY binds what standard does');
  assert.equal((await verbs.method(io, { rest: ['show', 'standard'] })).out.method.digest, BOUND.methodDigest);
  const high = await critical(io, 'High');
  assert.deepEqual(runs(high.res), ['critical', 'ladder']);
  assert.match(high.res.text, /\nmethod: critical \(its level: critical work\): Standard, and done only when the plan's checks ran green/u);
});

test('[I-46] what a close waits for by the ladder: a small fix and normal work no checks and no review; critical work both', async () => {
  for (const [level, plans, refusal] of [['micro', ['src/report/export.js'], null], ['normal', ['src/report/**'], null],
    ['critical', ['src/report/**'], 'close-unproven']]) {
    const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
    writeConfig(io, { protect: ['src/**'] });
    const { id } = await readyOne(io, { level, plans });
    committedAs(io, 'c1', 'b\n');
    assert.equal((await closeAnswer(io, id))?.[0] ?? null, refusal, level);
  }
});

const HOUSE = methodFile({ id: 'house', extends: 'standard', review: [{ step: 'decisions-diff', by: 'person' }] });
const PICKED = 'Build this one with the critical method, checks and a review.';

test('[I-38] what picks before the ladder, in one order: the person\'s own pick, a path rule, the policy\'s levels, its default', async () => {
  const io = bookWorld({ files: { 'src/report/a.js': 'a\n', 'src/report/export.js': 'a\n', 'src/pay/b.js': 'b\n', '.decisionbook/methods/house.json': HOUSE } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'house', levels: { normal: 'critical' }, paths: [{ glob: 'src/pay/**', method: 'house' }] } });
  const report = await readyOne(io);
  assert.deepEqual(runs(report.res), ['critical', 'levels'], 'the policy\'s levels name this plan\'s level: before its default');
  assert.match(report.res.text, /\nmethod: critical \(the policy's levels: normal work\): /u);
  const small = await verbs.ready(io, { rest: [await begin(io, { level: 'micro', title: 'Small' })] });
  assert.deepEqual([small.out.planOn.id, small.out.planOn.by], ['house', 'default'], 'a level the levels do not name: the policy\'s default, before the ladder');
  const pay = await readyOne(io, { plans: ['src/pay/**'], title: 'Pay' });
  assert.deepEqual([...runs(pay.res), planRecords(io, pay.id).at(-1).method], ['house', 'path', 'house'], 'a path rule comes before the levels');
  // the person's pick, in their own words, binds; the AI's own pick counts nothing
  await added(io, pay.id, { t: 'decision', key: 'plan.method', value: 'critical', why: 'the AI thinks so', whose: 'assumed' });
  const own = await verbs.ready(io, { rest: [pay.id] });
  assert.deepEqual([own.out.planOn.id, own.out.planOn.by, own.out.unmet.map((u) => u.code)], ['house', 'path', ['ready-no-confirm']]);
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, io);
  io.session = 's1';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: PICKED }, io);
  await added(io, pay.id, { t: 'decision', key: 'plan.method', value: 'critical', why: 'the person picked it', whose: 'person', said: PICKED,
    supersedes: [`${pay.id}/plan.method`] });
  const picked = await verbs.ready(io, { rest: [pay.id] });
  assert.deepEqual([...runs(picked), planRecords(io, pay.id).at(-1).method], ['critical', 'pick', 'critical'], 'the write that records their pick binds it');
  assert.match(picked.text, /\nmethod: critical \(the person's own pick\): /u);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/pay/b.js'), io)), ['allow', 'gate-in-scope']);
  // a lock holds the person's pick; an allow list holds what it does not name: either is a row READY does not meet
  writeConfig(io, { protect: ['src/**'], method: { default: 'standard', lock: true } });
  assert.deepEqual((await verbs.ready(io, { rest: [pay.id] })).out.unmet.map((u) => u.code), ['method-locked']);
  writeConfig(io, { protect: ['src/**'], method: { allow: ['house'] } });
  assert.deepEqual((await verbs.ready(io, { rest: [report.id] })).out.unmet.map((u) => u.code), ['method-not-allowed']);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/pay/b.js'), io)), ['deny', 'plan-method-moved']);
});

test('[I-46] a level that rises after READY moves the method the ladder picks: the plan is held until ready binds it again', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  writeConfig(io, { protect: ['src/**'] });
  // normal work that already holds what critical work asks, so only its method stands between it and READY again
  const id = await begin(io, { level: 'normal' });
  await readFor(io, id, ['src/report/export.js']);
  let last = null;
  for (const record of recordsFor('critical', ['src/report/**'])) last = await added(io, id, record);
  assert.deepEqual(runs({ out: last.out.state }), ['standard', 'ladder']);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/export.js'), io)), ['allow', 'gate-in-scope']);
  writeConfig(io, { protect: ['src/**'], risk: ['report'] }); // its paths are a risk area now: the same plan is critical work
  const held = await handlers.preEdit(editEvent('src/report/export.js'), io);
  assert.deepEqual(ruling(held), ['deny', 'plan-method-moved']);
  assert.match(held.reason, /made READY on the method standard; it now runs critical \(its level: critical work\)/u);
  committedAs(io, 'c1', 'b\n');
  assert.equal((await closeAnswer(io, id))?.[0], 'plan-method-moved', 'what holds its edits holds its close');
  const again = await verbs.ready(io, { rest: [id] });
  assert.deepEqual([again.out.ready, ...runs(again), planRecords(io, id).at(-1).method], [true, 'critical', 'ladder', 'critical']);
  assert.equal((await closeAnswer(io, id))?.[0], 'close-unproven', 'bound again, its close waits for what critical asks');
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/export.js'), io)), ['allow', 'gate-in-scope']);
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
  const { text } = await verbs.review(io, { rest: [id] });
  assert.ok(['the plan is held, and its close with it: ', 'it now runs house'].every((words) => text.includes(words)), 'and its review, as its close would refuse it');
  assert.equal((await verbs.ready(io, { rest: [id] })).out.ready, true);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['allow', 'gate-in-scope']);
  io.fs.writeAtomic('.decisionbook/methods/house.json', HOUSE.replace('"by":"person"', '"by":"agent","model":"opus"'));
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['deny', 'plan-method-moved'], 'what it does moved');
  io.fs.append(`.decisionbook/${id}.jsonl`, `${JSON.stringify({ t: 'ready', scope: ['src/report/**'], level: 'normal' })}\n`);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/a.js'), io)), ['deny', 'plan-method-moved'], 'no method bound');
});

test('[I-46] the old id economy is refused by name wherever a method id is read, with the new names; never mapped', async () => {
  // the policy: its default, a path rule, its levels, its allow list; a policy that names it does not read, so every write asks
  for (const method of [{ default: 'economy' }, { paths: [{ glob: 'src/**', method: 'economy' }] }, { levels: { normal: 'economy' } },
    { allow: ['economy', 'standard'] }]) {
    const io = bookWorld({ files: { 'src/a.js': 'a\n' } });
    writeConfig(io, { protect: ['lib/**'], method });
    const asked = await handlers.preEdit(editEvent('src/a.js'), io);
    assert.deepEqual(ruling(asked), ['ask', 'policy-unreadable'], JSON.stringify(method));
    assert.match(asked.reason, NAMES_NEW, JSON.stringify(method));
  }
  // the person's own words for a plan: a row READY does not meet, said with the new names
  const io = bookWorld({ files: { 'src/report/a.js': 'a\n' } });
  writeConfig(io, { protect: ['src/**'] });
  const { id } = await readyOne(io);
  const said = 'Build this one with the economy method.';
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, io);
  io.session = 's1';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: said }, io);
  await added(io, id, { t: 'decision', key: 'plan.method', value: 'economy', why: 'the person picked it', whose: 'person', said });
  const unmet = (await verbs.ready(io, { rest: [id] })).out.unmet;
  assert.deepEqual(unmet.map((u) => u.code), ['method-renamed']);
  assert.match((await verbs.ready(io, { rest: [id] })).text, NAMES_NEW);
  // a method file that extends it
  io.fs.writeAtomic('old.json', methodFile({ id: 'old', extends: 'economy' }));
  const checked = await verbs.methodCheck(io, { rest: ['old.json'] });
  assert.deepEqual(checked.out.refused.map((one) => one.code), ['method-renamed']);
  assert.match(checked.text, NAMES_NEW);
});

test('[I-46] a policy that still holds method.bugHunt is refused by that name, with what to do; until then every write asks', async () => {
  const io = bookWorld({ files: { 'src/a.js': 'a\n' } });
  writeConfig(io, { protect: ['lib/**'], method: { bugHunt: 'always' } });
  const asked = await handlers.preEdit(editEvent('src/a.js'), io);
  assert.deepEqual(ruling(asked), ['ask', 'policy-unreadable'], 'a file outside what it protects is asked too: the policy does not read');
  assert.match(asked.reason, /method\.bugHunt: the policy holds no bug-hunt switch any more: the bug hunt is part of the e2e method, and development methods no longer run it; take the key out of \.decisionbook\/config\.json/u);
  writeConfig(io, { protect: ['lib/**'], method: {} });
  assert.equal((await handlers.preEdit(editEvent('src/a.js'), io)).code === 'policy-unreadable', false, 'the key taken out: it reads again');
  writeConfig(io, { protect: ['lib/**'], method: { levels: { huge: 'standard' } } });
  assert.match((await handlers.preEdit(editEvent('src/a.js'), io)).reason, /method\.levels huge: the policy's words are micro, normal, critical/u,
    'a level the rubric does not know is refused by its name too');
});

test('[I-46] the built-ins run on sonnet; the policy\'s method.model lays opus over them alone; any other word is refused', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', 'src/pay/b.js': 'b\n',
    '.decisionbook/methods/house.json': methodFile({ id: 'house', extends: 'critical', build: { model: 'sonnet', effort: 'high', floor: 'sonnet' } }) } });
  writeConfig(io, { protect: ['src/**'], method: { paths: [{ glob: 'src/pay/**', method: 'house' }] } });
  const high = await critical(io);
  assert.match(high.res.text, /\nmodels: plan sonnet, build sonnet, review 1 sonnet \(the built-in methods' default; method\.model in the policy chooses opus\)\n/u);
  writeConfig(io, { protect: ['src/**'], method: { model: 'opus', paths: [{ glob: 'src/pay/**', method: 'house' }] } });
  const held = await handlers.preEdit(editEvent('src/report/export.js'), io);
  assert.deepEqual(ruling(held), ['deny', 'plan-method-moved'], 'what its method does moved: held until ready binds it');
  const opus = await verbs.ready(io, { rest: [high.id] });
  assert.match(opus.text, /\nmodels: plan opus, build opus, review 1 opus \(the policy's method\.model\)\n/u);
  assert.match(opus.text, /\nnext: build from this plan now\. .*: \/clear, then \/model opus and \/effort high, and say build: .*\. An edit needs sonnet or above\n/u, 'the floor stays');
  const shown = (await verbs.method(io, { rest: ['show', 'critical'] }));
  assert.deepEqual([shown.out.method.method.plan.model, shown.out.method.method.build, shown.out.method.method.review[0].model],
    ['opus', { model: 'opus', effort: 'high', floor: 'sonnet' }, 'opus']);
  assert.match((await verbs.method(io, { rest: [] })).text, /\nthe built-in methods run on opus here \(the policy's method\.model\)\n/u);
  // a repository's own method keeps the fields it writes, and the blocks it takes from a built-in as that built-in ships them
  const pay = await readyOne(io, { plans: ['src/pay/**'], title: 'Pay' });
  assert.match(pay.res.text, /\nmodels: plan sonnet, build sonnet, review 1 sonnet \(as the repository's own method file writes them\)\n/u);
  writeConfig(io, { protect: ['src/**'], method: { paths: [{ glob: 'src/pay/**', method: 'house' }] } });
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/pay/b.js'), io)), ['allow', 'gate-in-scope'], 'the model taken out moves no plan of its own method');
  writeConfig(io, { protect: ['src/**'], method: { model: 'haiku' } });
  const low = await handlers.preEdit(editEvent('src/pay/b.js'), io);
  assert.deepEqual(ruling(low), ['ask', 'policy-unreadable'], 'below the floor, or any other word: the policy does not read');
  assert.match(low.reason, /method\.model haiku: the policy's words are sonnet, opus/u);
});

const TEAM = methodFile({ id: 'team', extends: 'critical' });
// what stops a READY plan's method from resolving: [what, the files at READY, the policy at READY, what changes then, the why said]
const UNRESOLVED = [
  ['a typo in the policy\'s default', {}, { default: 'critical' }, (io) => writeConfig(io, { protect: ['src/**'], method: { default: 'critcal' } }),
    /the method it would run now, critcal \(the policy's default\), does not resolve here: method-unknown: critcal: standard, critical/u],
  ['its method file no longer validates', { '.decisionbook/methods/team.json': TEAM }, { default: 'team' },
    (io) => io.fs.writeAtomic('.decisionbook/methods/team.json', TEAM.replace('"id"', '"done":{"proof":"check"},"id"')), /does not resolve here: method-unknown: team: /u],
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
    assert.deepEqual([...ruling(said), said.reason.endsWith(handed('decisionbook method add --file <path>'))], ['deny', 'method-sealed', true], `${mode}: ${said.reason}`);
  }
  const shell = (command) => handlers.preShell({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command },
    cwd: ROOT }, io);
  assert.deepEqual(ruling(await shell('echo "{}" > .decisionbook/methods/new.json')), ['deny', 'method-sealed']);
  assert.deepEqual(ruling(await shell('rm -rf .decisionbook')), ['deny', 'method-sealed'], 'a folder that holds them');
  writeConfig(io, { protect: ['src/**'], method: { default: 'critical' } });
  const edit = { ...editEvent('.decisionbook/config.json'), tool_input: { file_path: `${ROOT}/.decisionbook/config.json`,
    old_string: '"critical"', new_string: '"standard"' } };
  assert.equal((await handlers.preEdit(edit, io)).code, 'policy-narrowed', 'the method section is changed by the person alone');
  const add = await verbs.methodAdd(io, { flags: { file: 'team.json' } });
  assert.equal(add.out.file, '.decisionbook/methods/team.json');
  assert.equal(JSON.parse(io.fs.readText('.decisionbook/methods/team.json')).id, 'team');
  io.fs.writeAtomic('bad.json', HOUSE.replace('house', 'cheap').replace('"standard"', '"standard","speed":1'));
  await assert.rejects(verbs.methodAdd(io, { flags: { file: 'bad.json' } }), (err) => err.code === 'method-block-unknown');
  assert.equal(io.fs.exists('.decisionbook/methods/cheap.json'), false, 'refused whole, nothing written');
});

test('[I-38] method check judges a file as method add would: each refusal by code, else the method and skills; writes nothing', async () => {
  const io = bookWorld({ files: { 'team.json': methodFile({ id: 'team', extends: 'standard',
    build: { model: 'sonnet', effort: 'high', floor: 'sonnet', skill: { name: 'team-tdd', required: true } } }),
  'bad.json': methodFile({ id: 'bad', extends: 'standard', budget: { cents: 500 },
    review: [{ step: 'decisions-diff', by: 'agent', model: 'opus', when: 'sometimes', maxCost: 100 }] }) } });
  const ok = await verbs.methodCheck(io, { rest: ['team.json'] });
  assert.equal(ok.exit, undefined);
  assert.match(ok.text, /^team\.json: the one validator takes it as the method team, as method add would; nothing was written or bound\n/u);
  assert.match(ok.text, /\n {2}build: \{"model":"sonnet","effort":"high","floor":"sonnet","skill":\{"name":"team-tdd","required":true\}\}\n/u);
  assert.match(ok.text, /skill for build: team-tdd \(found nowhere\)/u, 'a required skill found nowhere is said before READY refuses it');
  assert.match(ok.text, /\nmodels: plan sonnet, build sonnet \(as the repository's own method file writes them\)\n/u, 'the model of each phase');
  const bad = await verbs.methodCheck(io, { rest: ['bad.json'] });
  assert.equal(bad.exit, 1);
  assert.deepEqual(bad.out.refused.map((one) => [one.code, one.what.split(' ')[0]]), [['method-block-unknown', '"budget"'],
    ['method-block-unknown', '"review.0.maxCost"'], ['method-value-unknown', 'review.0.when']], 'no budget, no cost cap: each refused by its name');
  assert.deepEqual([io.fs.exists('.decisionbook/methods/team.json'), io.fs.exists('.decisionbook/methods/bad.json')], [false, false]);
  io.fs.writeAtomic('mine.json', methodFile({ id: 'standard', extends: 'critical' }));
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
  const builtIns = JSON.parse(shipped('contracts/method.json')).builtIns;
  for (const id of builtIns) {
    assert.equal(blocks.find((text) => JSON.parse(text).id === id), shipped(`contracts/methods/${id}.json`).trimEnd(), id);
  }
  const example = blocks.find((text) => JSON.parse(text).schema && !builtIns.includes(JSON.parse(text).id));
  const io = bookWorld({ files: { 'acme.json': `${example}\n` } });
  const checked = await verbs.methodCheck(io, { rest: ['acme.json'] });
  assert.deepEqual([checked.exit, checked.out.refused], [undefined, []], checked.text);
  assert.deepEqual(checked.out.method.method.review.map((one) => [one.step, one.by]), [['decisions-diff', 'agent'], ['decisions-diff', 'person']]);
  assert.doesNotMatch(section, /economy|bugHunt|bug-hunt (off|asked|critical|always)/u, 'no word of an earlier version');
});

test('[I-38] a plan\'s first answer says the model and effort its method plans on', async () => {
  const io = bookWorld({ files: { 'src/report/a.js': 'a\n' } });
  const made = await verbs.create(io, { rest: [JSON.stringify({ title: 'Report export is slow', why: 'large exports time out', level: 'normal', records: [READING] })] });
  assert.match(made.text, /method standard: plan on sonnet \(\/model sonnet, \/effort high\); READY says what builds it/u);
  const small = await verbs.create(io, { rest: [JSON.stringify({ title: 'Typo in the report', why: 'a wrong word', kind: 'refactor', level: 'micro', records: [READING] })] });
  assert.doesNotMatch(small.text, /method \S+: plan on/u, 'a small fix runs no method: no model is named for it');
});

test('a method file with no schema line is refused with the line it must hold', async () => {
  const io = bookWorld({ files: { 'house.json': `${JSON.stringify({ id: 'house', title: 'House', extends: 'standard' })}\n` } });
  const { out } = await verbs.methodCheck(io, { rest: ['house.json'] });
  assert.deepEqual(out.refused.map((one) => [one.code, one.what]),
    [['method-invalid', 'no schema line: the file must hold "schema": "decisionbook-method/1"']]);
});

test('a methods folder the disk refuses to list is said as one refused entry, never as one that holds none', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  const { list } = io.fs;
  io.fs.list = (folder) => {
    if (folder.endsWith('/methods')) throw errors.fail('io-read-not-utf8', folder);
    return list(folder);
  };
  const { out, text } = await verbs.method(io, { rest: [] });
  assert.deepEqual([out.refused.map((one) => [one.file.endsWith('/methods'), one.code]), text.includes('the disk refuses to list this folder (io-read-not-utf8)')],
    [[[true, 'method-invalid']], true], text);
  assert.deepEqual(out.methods.map((one) => one.id), ['standard', 'critical', 'e2e'], 'the built-in methods stand');
});
