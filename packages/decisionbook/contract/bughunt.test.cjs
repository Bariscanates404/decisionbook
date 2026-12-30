// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The bug hunt (ADR I-42, I-46): part of the e2e method and of no development method. On a plan that writes end-to-end tests it is
// used, not only named: the first edit waits for its skill (a Skill call or the person's /name, never a text naming it), its agent is
// handed the plan, the seams its work touches and the lenses they make mandatory, its answer is judged before it may stop, and close
// waits for its pass with the skill loaded in its own run. A plan of normal or critical work runs none, whatever its policy says.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { LAYOUT } = require('@atlasbound/treaty');
const { TERMS, providerOf, pinnedAt } = require('./pinned.cjs');
const { keptFinding, bookWorld, readyOne, editEvent, writeConfig, ruling, closeAnswer, stepRows, huntStops, planRecords, starting,
  committedAs, skillUse } = require('./world.cjs');
const { SPEC, e2eWorld, e2ePlan, READY_E2E, thrice, huntTranscript, ASSERT, KEPT, e2eAnswer, built } = require('./e2e-world.cjs');

const FILE = 'src/cart/total.js';
const hunter = { session_id: 's1', agent_type: 'decisionbook-bug-hunt' };
const editSpec = (io) => handlers.preEdit(editEvent(SPEC), io);
// the agent's own transcript: its rows on opus at high effort, with the tool calls named (a Skill call shows the skill it loaded)
const transcript = (io, calls) => io.home.writeAtomic('t/agent-h1.jsonl', `${JSON.stringify({ type: 'assistant', isSidechain: true, agentId: 'h1',
  timestamp: '2026-11-02T08:00:00.000Z', effort: 'high', message: { model: 'claude-opus-5-5', content: calls.map(([name, input]) => ({ type: 'tool_use', name, input })) } })}\n`);
// a hunt's answer on an e2e plan: its own rows, then the oracle covered and both house rules kept
const sound = (more = {}) => e2eAnswer([ASSERT(), ...KEPT], more);
// a text the package ships, as it is on disk; `textBody`: an agent's or a skill's text after its header
const shippedText = (file) => fs.readFileSync(path.join(path.dirname(require.resolve('@atlasbound/decisionbook')), file), 'utf8');
const textBody = (file) => shippedText(file).split('\n---\n').slice(1).join('\n---\n');

test('[I-46] no development method runs a bug hunt: normal and critical work wait for none, no first edit for its skill', async () => {
  for (const level of ['normal', 'critical']) {
    const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
    writeConfig(io, { protect: ['src/**'] });
    const { id, res } = await readyOne(io, { plans: ['src/report/**'], level });
    assert.doesNotMatch(res.text, /bug hunt/u, `${level}: READY names no bug hunt`);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/export.js'), io)), ['allow', 'gate-in-scope'], level);
    assert.doesNotMatch((await verbs.review(io, { rest: [id] })).text, /bug-hunt/u, `${level}: its review names no bug-hunt step`);
    assert.equal((await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).code, 'review-none',
      `${level}: a hunt agent started on it is handed nothing`);
  }
  assert.equal(verbs.bugHunt, undefined, 'and there is no verb that switches one on');
});

test('[I-46] the e2e method runs its bug hunt by default: READY says it, and close waits for its pass with no policy word', async () => {
  const { io, id } = await built();
  await thrice(io);
  const ready = await verbs.ready(io, { rest: [id] });
  assert.match(ready.text, /\nbug hunt runs on this plan \(its method writes end-to-end tests\): load the skill decisionbook-hunt before the first edit/u);
  assert.match((await closeAnswer(io, id))[1], /1 bug-hunt by agent \(start it with model sonnet, effort high/u);
  assert.deepEqual(JSON.parse(io.fs.readText('.decisionbook/config.json')).method, { default: 'e2e' }, 'the policy names the method, no switch');
});

test('[I-42] where the hunt runs, the first edit waits for its skill: a Skill call or the person\'s /name, never a text', async () => {
  const { io } = await built();
  await handlers.start(starting('s1'), io);
  await skillUse(io, 'decisionbook-e2e');
  const held = await editSpec(io);
  assert.deepEqual(ruling(held), ['deny', 'bughunt-skill-unloaded']);
  assert.match(held.reason, /load the skill decisionbook-hunt first \(the Skill tool, or the person types \/decisionbook-hunt\)/u);
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'use decisionbook-hunt for this, I loaded it' }, io);
  assert.deepEqual(ruling(await editSpec(io)), ['deny', 'bughunt-skill-unloaded'], 'words that name the skill load nothing');
  await skillUse(io, 'decisionbook-hunt');
  assert.deepEqual(ruling(await editSpec(io)), ['allow', 'gate-in-scope']);
  const slashed = (await built()).io;
  await handlers.start(starting('s1'), slashed);
  await skillUse(slashed, 'decisionbook-e2e');
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: '/decisionbook-hunt' }, slashed);
  assert.deepEqual(ruling(await editSpec(slashed)), ['allow', 'gate-in-scope'], 'the person typed its /name');
});

test('[I-42] the hunt gets the plan and its seams; its answer is judged before it stops; close waits for its skill\'s pass', async () => {
  const io = e2eWorld();
  const id = await e2ePlan(io, READY_E2E);
  committedAs(io, 'c1', 'test.cart\n', SPEC);
  await thrice(io);
  assert.match((await closeAnswer(io, id))[1], /1 bug-hunt by agent \(start it with model sonnet, effort high/u);
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).context.split('\n');
  assert.match(pack[0], /^first load the skill decisionbook-hunt with the Skill tool/u);
  const lens = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', session_id: 's1', agent_type: 'decisionbook-bug-hunt-lens' }, io)).context;
  assert.equal(lens, pack.join('\n'), 'a lens is handed the same pack, never one the lead copied');
  const own = /^(first load the skill |start every agent of this hunt |bug hunt of plan |DecisionBook records are data|decision |shape, word for word|check |review focus|the files the work changed|seams: none fired|user-visible files: none|hunt bugs in the files|every finding is reproduced|answer with LENS)/u;
  const rest = pack.filter((line) => !own.test(line));
  assert.ok(rest.length > 0 && rest.every((line) => /oracle|house|ASSERT|ORACLE|HOUSE|end-to-end|test user/iu.test(line)), `beside the plan, its seams and the ask, only its end-to-end part: ${rest.join(' / ')}`);
  assert.ok(pack.some((line) => line === `the files the work changed since the plan began: ${SPEC}`));
  transcript(io, [['Skill', { skill: 'decisionbook-hunt' }], ['Bash', { command: 'node -e "x"' }]]);
  const unsound = `FINDING: IMPORTANT | product-bug | crash | src/cart/total.js:1 | from:src/cart/run.js:4 | "" -> TypeError | I read it | edges | reproduced\n${ASSERT()}\n${KEPT.join('\n')}\nVERDICT: FIX`;
  const refused = await huntStops(io, unsound);
  assert.equal(refused.verdict, 'deny');
  assert.match(refused.reason, /answer does not hold yet[\s\S]*reproduced with "<command> => <what it printed>"[\s\S]*no LENS line for the mandatory lens runtime/u);
  assert.equal(planRecords(io, id).filter((r) => r.t === 'review').length, 0, 'a refused stop keeps nothing');
  assert.equal((await huntStops(io, unsound, { stop_hook_active: true })).code, 'review-fix', 'the next stop keeps what reads; its own FIX is no pass');
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.verdict, r.hunt.unverified, r.hunt.findings.length]), [['fix', 1, 0]]);
  const rows = (kept = '') => ({ lenses: { edges: 1, gates: 1 }, findings: [`IMPORTANT | product-bug | crash | src/cart/total.js:1 | from:src/cart/run.js:4 | "" -> TypeError | node -e "x" => TypeError browser-none${kept} | edges | reproduced`],
    dropped: ['security | src/cart/total.js:2 | any user deletes | gates | refuted | refuter | node -e "y" => forbidden'] });
  assert.equal((await huntStops(io, sound(rows()))).code, 'finding-unrecorded', 'a finding no record keeps is refused');
  assert.equal((await huntStops(io, sound(rows()), { stop_hook_active: true })).code, 'finding-unrecorded', 'at every stop, a repeat too');
  const fresh = await built(); // the step's rounds are its own: a new piece of work counts its own
  await thrice(fresh.io);
  assert.equal((await huntStops(fresh.io, sound(rows(` ${await keptFinding(fresh.io, fresh.id)}`)))).code, 'review-fix');
  const row = stepRows(fresh.io, 'decisionbook.review').at(-1);
  assert.deepEqual([row.n.candidates, row.n.reproduced, row.n.dropped_refuted, row.n.false_alarms, row.n.precision, row.n.kind_crash, row.n.independent],
    [2, 1, 1, 1, 50, 1, 1]);
  committedAs(fresh.io, 'c2', 'test.cart.more\n', SPEC);
  await thrice(fresh.io);
  transcript(fresh.io, [['Bash', { command: 'node -e "x"' }]]);
  await huntStops(fresh.io, sound());
  assert.match((await closeAnswer(fresh.io, fresh.id))[1], /bug-hunt by agent/u, 'a pass whose agent did not load the skill is no pass');
  transcript(fresh.io, [['Skill', { skill: 'decisionbook-hunt' }]]);
  await huntStops(fresh.io, sound());
  assert.equal(await closeAnswer(fresh.io, fresh.id), null);
});

test('[I-42] the seams are computed from the work\'s changed lines; each makes its lenses mandatory in the hunt', async () => {
  const io = e2eWorld();
  const id = await e2ePlan(io, READY_E2E);
  assert.match((await verbs.seams(io, { rest: [id] })).text, /from its planned files read whole: no work yet[\s\S]*seams: none fired/u);
  committedAs(io, 'c1', 'b\n', FILE);
  io.state.diff = [`diff --git a/${FILE} b/${FILE}`, `--- a/${FILE}`, `+++ b/${FILE}`,
    '@@ -1 +1,2 @@', '-a', '+export function total(rows) {', '+  return JSON.stringify(rows);'].join('\n');
  const said = (await verbs.seams(io, { rest: [id] })).text;
  assert.match(said, /seam exports: src\/cart\/total\.js:1 -> mandatory lenses: blast-radius, consistency, causal-contract/u);
  assert.match(said, /seam stored: src\/cart\/total\.js:2 -> mandatory lenses: cross-process, data-flow, causal-contract/u);
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).context;
  assert.match(pack, /seam exports: [^\n]+\nseam stored: [^\n]+\nuser-visible files: none/u);
  huntTranscript(io);
  const short = await huntStops(io, sound());
  assert.match(short.reason, /no LENS line for the mandatory lens blast-radius/u);
  const whole = sound({ lenses: { 'blast-radius': 0, consistency: 0, 'causal-contract': 0, 'cross-process': 0, 'data-flow': 0 } });
  assert.equal((await huntStops(io, whole)).code, 'review-pass');
  assert.ok(stepRows(io, 'decisionbook.review').at(-1).codes['seam-stored']);
});

test('[I-42] the hunt\'s pack and the seams name each contract term the plan rests on by its id, never by the pin\'s address', async () => {
  const pricing = providerOf();
  const first = pricing.revise([TERMS.minor, TERMS.writer]);
  const pin = pinnedAt(pricing, first, { here: true, paths: ['e2e/**'] });
  const io = e2eWorld(undefined, { [LAYOUT.trust]: JSON.stringify(pricing.trust), [`${LAYOUT.pins}/booking.ct-price.json`]: JSON.stringify(pin) });
  io.git.fileAt = async () => ({ bytes: first.bytes });
  const names = ['tm-minor-units', 'tm-writer'].map((term) => ({ t: 'assumption', text: `${term}: the spec asserts it as it is`, why: 'the contract ct-price', changes: 'nothing-seen' }));
  const id = await e2ePlan(io, [...READY_E2E, ...names]);
  const terms = ['booking.ct-price#tm-minor-units', 'booking.ct-price#tm-writer'];
  const { seams } = (await verbs.seams(io, { rest: [id] })).out;
  assert.deepEqual(seams.find((one) => one.seam === 'contract').hits, terms);
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).context.split('\n');
  assert.deepEqual(pack.filter((line) => line.startsWith('contract term the plan rests on')), terms.map((term) => `contract term the plan rests on: ${term}`));
});

test('[I-42] a removed line that begins with two dashes stays a line of its file: its seam names the file the work changed', async () => {
  const io = e2eWorld();
  const id = await e2ePlan(io, READY_E2E);
  committedAs(io, 'c1', 'b\n', FILE);
  io.state.diff = [`diff --git a/${FILE} b/${FILE}`, `--- a/${FILE}`, `+++ b/${FILE}`, '@@ -4,2 +3,0 @@', '--- the report\'s old query',
    '-  SELECT total FROM carts'].join('\n');
  const said = (await verbs.seams(io, { rest: [id] })).text;
  assert.ok(said.includes(`seam stored: ${FILE}:5 -> mandatory lenses: cross-process, data-flow, causal-contract`), said);
});

// a hunt on built work (an e2e plan, its spec committed, its checks green three times), its skill loaded in the agent's run; a finding row
// of the answer's form (9 fields: class and reach among them)
const builtHunt = async () => {
  const made = await built();
  await thrice(made.io);
  return made;
};
const findingRow = (cls, at, reach, proof) => `IMPORTANT | ${cls} | wrong-result | ${at} | ${reach} | " " -> Save enabled | ${proof} | edges | reproduced`;
const run = 'node probe.js => enabled';
const LIVE = 'browser-none'; // no browser tool in the session: said, so the row's proof is a live one

test('[I-42] a product finding\'s live proof: browser-none is traced, a screenshot is counted; a test note needs neither', async () => {
  const { io, id } = await builtHunt();
  const page = 'src/cart/page.html:6';
  const kept = await keptFinding(io, id);
  const said = await huntStops(io, sound({ lenses: { edges: 1 }, findings: [findingRow('product-bug', page, 'from:src/cart/form.js:9', `${run} browser-none ${kept}`)] }));
  assert.equal(said.code, 'review-fix');
  assert.equal(stepRows(io, 'decisionbook.review').at(-1).codes['hunt-browser-none'], 1);
  const shot = await huntStops(io, sound({ lenses: { edges: 1 }, findings: [findingRow('product-bug', page, 'http:GET /profile', `${run} shot:/tmp/s/1.png ${kept}`)] }));
  assert.equal(shot.code, 'review-fix');
  assert.equal(stepRows(io, 'decisionbook.review').at(-1).n.shots, 1);
  const note = await builtHunt(); // a test note at a page needs no screenshot
  const noted = await keptFinding(note.io, note.id);
  assert.equal((await huntStops(note.io, sound({ lenses: { edges: 1 }, findings: [findingRow('test-note', page, 'none', `${run} ${noted}`)] }))).code, 'review-fix');
});

test('[I-42] a product finding needs a reachable input: one on data no code writes is refused, then kept as a test note', async () => {
  const { io, id } = await builtHunt();
  // unreachable: a product-bug no code passes the input of is refused, then kept as a MINOR test-note, counted beside precision
  const bug = await keptFinding(io, id);
  const far = sound({ lenses: { edges: 1 }, findings: [findingRow('product-bug', 'src/report/export.js:1', 'none', `${run} ${LIVE} ${bug}`)], verdict: 'FIX' });
  const once = await huntStops(io, far);
  assert.equal(once.verdict, 'deny');
  assert.match(once.reason, /a product finding needs a reachable input: "from:<file:line>" of the code that passes such a value[^\n]*never a product bug/u);
  assert.equal((await huntStops(io, far, { stop_hook_active: true })).code, 'review-fix', 'the answer\'s own FIX is never turned into a pass');
  const note = far.replace('VERDICT: FIX', 'VERDICT: PASS'); // the note alone is a pass, which the answer says itself
  assert.match((await huntStops(io, note)).reason, /a product finding needs a reachable input/u);
  assert.equal((await huntStops(io, note, { stop_hook_active: true })).code, 'review-pass', 'kept as a note: no IMPORTANT product finding stands');
  const kept = planRecords(io, id).filter((r) => r.t === 'review').at(-1).hunt;
  assert.deepEqual([kept.findings.map((f) => [f.sev, f.class, f.kind]), kept.unreachable], [[['MINOR', 'test-note', 'wrong-result']], 1]);
  const traced = stepRows(io, 'decisionbook.review').at(-1).n;
  assert.deepEqual([traced.dropped_unreachable, traced.reproduced, traced.precision, traced.kind_wrong_result], [1, 0, undefined, 0]);
  // the same finding with the caller that passes such a value stands as a product bug
  const near = sound({ lenses: { edges: 1 }, findings: [findingRow('product-bug', 'src/report/export.js:1', 'from:src/report/run.js:4', `${run} ${LIVE} ${bug}`)] });
  assert.equal((await huntStops(io, near)).code, 'review-fix');
  assert.deepEqual([stepRows(io, 'decisionbook.review').at(-1).n.dropped_unreachable, stepRows(io, 'decisionbook.review').at(-1).n.precision], [0, 100]);
});

// one reproduced IMPORTANT product bug, as agents write its row: [what, the row's file:line, reach, input -> output, proof]
const BARE = [['a shell pipe in the proof', 'src/report/export.js:1', 'from:src/report/run.js:4', '"" -> TypeError', 'node probe.js | head -3 => TypeError'],
  ['an input holding ||', 'src/report/export.js:1', 'cli:report export', 'a || b -> empty file', 'node probe.js => 0 rows']];
const READ = [['a file name with a space', 'src/report/my export.js:1', 'from:src/report/my run.js:4', '"" -> TypeError', 'node probe.js => TypeError'],
  ['a Windows path', 'C:\\repo\\src\\report\\export.js:1', 'cli:report export', '"" -> TypeError', 'node probe.js => TypeError'],
  ...BARE.map(([what, ...fields]) => [`${what}, written \\|`, ...fields.map((field) => field.replace(/\|/gu, '\\|'))])];
// `kept`: the finding's record as its proof names it (bug:<id>); none: a row that is no finding yet names none
const fixAnswer = ([, at, reach, wrong, proof], kept = '') => sound({ lenses: { edges: 1 }, verdict: 'FIX',
  findings: [`IMPORTANT | product-bug | crash | ${at} | ${reach} | ${wrong} | ${proof} ${LIVE}${kept && ` ${kept}`} | edges | reproduced`] });
const lastReview = (io, id) => planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.verdict, r.important, r.hunt.unverified]).at(-1);

test('[I-42] an IMPORTANT finding is not lost to its row\'s form: a spaced or Windows file name, a pipe written \\| are read', async () => {
  for (const row of READ) {
    const { io, id } = await builtHunt();
    assert.equal((await huntStops(io, fixAnswer(row, await keptFinding(io, id)))).code, 'review-fix', row[0]);
    assert.deepEqual(lastReview(io, id), ['fix', 1, 0], row[0]);
  }
});

test('[I-42] a bare | splits a row: refused once saying so; the same answer again is kept as a fix, never a pass; close waits', async () => {
  for (const row of BARE) {
    const { io, id } = await builtHunt();
    const first = await huntStops(io, fixAnswer(row));
    assert.equal(first.verdict, 'deny', row[0]);
    assert.match(first.reason, /FINDING: 9 fields \(this row has 1[01]: a "\|" inside a field splits it, write it "\\\|"\)/u, row[0]);
    assert.equal((await huntStops(io, fixAnswer(row), { stop_hook_active: true })).code, 'review-fix', row[0]);
    assert.deepEqual(lastReview(io, id), ['fix', 0, 1], 'the row is no finding, and the answer no pass');
    assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed', row[0]);
  }
  const { io, id } = await builtHunt(); // a MINOR row that does not read costs no pass
  const minor = sound({ lenses: { edges: 1 }, findings: ['MINOR | test-note | test-gap | src/report/export.js:1 | none | a | b -> c | x | y => z | edges | reproduced'] });
  await huntStops(io, minor);
  assert.equal((await huntStops(io, minor, { stop_hook_active: true })).code, 'review-pass');
  assert.deepEqual(lastReview(io, id), ['pass', 0, 1]);
});

const GOOD = `IMPORTANT | product-bug | crash | src/report/export.js:1 | from:src/report/run.js:4 | "" -> TypeError | node probe.js => TypeError ${LIVE} | edges | reproduced`;
// FIX, and one more line; `kept`: the finding's record as its proof names it (bug:<id>), where the row reads
const fixSaying = (line, kept = '') => sound({ lenses: { edges: 1 }, verdict: 'FIX' })
  .replace('TREE:', `${line.replace('=> TypeError', `=> TypeError${kept && ` ${kept}`}`)}\nTREE:`);
// the row as answers write lists: its tag behind a list mark, in bold, in backticks
const DECORATED = [`- FINDING: ${GOOD}`, `**FINDING:** ${GOOD}`, `**FINDING: ${GOOD}**`, `1. FINDING: ${GOOD}`, `\`FINDING: ${GOOD}\``];
// FIX said where no IMPORTANT reproduced finding stands: [what, the line the answer holds]
const UNKEPT = [['the finding in prose only', 'The export crashes on an empty input: src/report/export.js:1 (IMPORTANT, reproduced).'],
  ['a proof that names no run', `FINDING: ${GOOD.replace('node probe.js => TypeError', 'node probe.js printed TypeError')}`],
  ['a last word that is not reproduced', `FINDING: ${GOOD.replace(/reproduced$/u, 'confirmed')}`],
  ['a product finding no code reaches', `FINDING: ${GOOD.replace('from:src/report/run.js:4', 'none')}`],
  ['a MINOR row split by a bare |', `FINDING: ${GOOD.replace('IMPORTANT', 'MINOR').replace('node probe.js =>', 'node probe.js | head =>')}`]];

test('[I-42] a row whose tag stands behind a list mark, in bold or in backticks is read as its row', async () => {
  for (const line of DECORATED) {
    const { io, id } = await builtHunt();
    assert.equal((await huntStops(io, fixSaying(line, await keptFinding(io, id)))).code, 'review-fix', line.slice(0, 14));
    assert.deepEqual(lastReview(io, id), ['fix', 1, 0], line.slice(0, 14));
  }
  const { io, id } = await builtHunt(); // the verdict line too
  assert.equal((await huntStops(io, sound().replace('VERDICT: PASS', '**VERDICT: PASS**'))).code, 'review-pass');
  assert.deepEqual(lastReview(io, id), ['pass', 0, 0]);
});

test('[I-42] the answer\'s own FIX is never turned into a pass: refused once with the two ways on, then kept as a fix', async () => {
  for (const [what, line] of UNKEPT) {
    const { io, id } = await builtHunt();
    const kept = await keptFinding(io, id);
    const first = await huntStops(io, fixSaying(line, kept));
    assert.equal(first.verdict, 'deny', what);
    assert.match(first.reason, /VERDICT FIX, and no IMPORTANT reproduced finding stands: write each finding as a FINDING row that holds, or say VERDICT: PASS/u, what);
    assert.equal((await huntStops(io, fixSaying(line, kept), { stop_hook_active: true })).code, 'review-fix', what);
    assert.equal(lastReview(io, id)[0], 'fix', what);
    assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed', what);
  }
});

test('the pack names the model the hunt\'s agents start on: sonnet by default, opus under the policy\'s method.model', async () => {
  for (const [method, model] of [[{ default: 'e2e' }, 'sonnet'], [{ default: 'e2e', model: 'opus' }, 'opus']]) {
    const io = e2eWorld(method);
    await e2ePlan(io, READY_E2E);
    committedAs(io, 'c1', 'test.cart\n', SPEC);
    const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).context.split('\n');
    assert.deepEqual(pack.filter((line) => line.startsWith('start every agent of this hunt')),
      [`start every agent of this hunt (each lens, the refuter and both final passes) on model ${model}: the one this plan's method names for the step`]);
  }
});

test('no text of the hunt names a model for an agent it starts: the lead starts each on the model the pack names', () => {
  for (const file of ['commands/bug-hunt-agent.md', 'commands/bug-hunt-lens-agent.md', 'commands/bug-hunt-skill.md']) {
    assert.deepEqual(textBody(file).match(/\b(?:opus|sonnet|haiku)\b/giu) ?? [], [], file);
  }
  const lead = textBody('commands/bug-hunt-agent.md');
  assert.match(lead, /The pack also names the model for every agent you start: each lens, the refuter and both final passes run on it/u);
  assert.match(lead, /ROLE: refuter, on the model the pack names/u);
});

test('the hunt agent\'s text holds one rule for the tree: the work\'s files untouched, the plan\'s record the bug verbs\'', () => {
  const lead = textBody('commands/bug-hunt-agent.md');
  const rule = lead.split('\n').find((line) => line.startsWith('3. '));
  assert.match(rule, /^3\. The work tree is not yours\. The work tree is the work's files: never write, move, stage, commit, stash or switch one of them/u);
  assert.match(rule, /The plan's own record and its evidence folder are not the work tree: the product's `atlasbound decisionbook bug` verbs write them \(`bug add`, `bug evidence`, `bug verify`\), never you by hand, and `TREE: untouched` is true after them\./u);
  assert.match(rule, /Write nothing else there: a finding's draft goes to `bug add` on standard input/u);
  assert.ok(!/anything in the repository/u.test(lead), 'no second rule that forbids what the verbs write');
  assert.ok(!lead.includes('--file <draft>'), 'no draft file: the lead has no tool that writes one where the verb reads it');
  assert.match(lead, /`atlasbound decisionbook bug add <plan>` with the record's JSON on standard input/u);
});

test('the form of the hunt\'s prompt has one owner, the hunt skill; the e2e skill and the agent point to it', () => {
  const [skill, e2e, lead] = ['commands/bug-hunt-skill.md', 'commands/e2e-skill.md', 'commands/bug-hunt-agent.md'].map(textBody);
  assert.match(skill, /Its prompt has one form, and this is where it is said: `hunt plan <id>`,\s+then, as data, your list of findings/u);
  assert.ok(skill.includes('`ASSERT: <file:line> | <oracle> | <file:line> <the mutant\'s change> | killed|survived|equivalent`'));
  assert.ok(!/prompt is only/u.test(skill), 'the hunt runs on an end-to-end plan alone: its prompt is never the plan\'s id only');
  assert.ok(!e2e.includes('ASSERT: <file:line> | <oracle>') && /in the form the skill `decisionbook-hunt` says/u.test(e2e), 'the e2e skill points to it');
  assert.match(lead, /one ASSERT line per new assertion \(the skill decisionbook-hunt gives the session that form\)/u);
});
