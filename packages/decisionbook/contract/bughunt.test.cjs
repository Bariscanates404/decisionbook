// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The bug hunt (ADR I-38, I-42): one switch in the policy lays it over whatever method a plan runs (off, asked, critical, always; none
// set: the method's own step, else asked), set by the person alone; where it runs it is used, not only named: the first edit waits for
// its skill (a Skill call or the person's /name, never a text naming it), its agent is handed the plan, the seams its work touches and the
// lenses they make mandatory, its answer is judged before it may stop, and close waits for its pass with the skill loaded in its own run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, editEvent, writeConfig, ruling, added, closeAnswer, stepRows, huntAnswer, planRecords, starting,
  committedAs, skillUse, ROOT } = require('./world.cjs');

const FILE = 'src/report/export.js';
const SKILL = '.claude/skills/decisionbook-hunt/SKILL.md';
const HOME = '/home/ana';
const hunter = { session_id: 's1', agent_type: 'decisionbook-bug-hunt' };
const huntWorld = (bugHunt, files = {}) => {
  const io = bookWorld({ files: { [FILE]: 'a\n', [SKILL]: '# hunt\n', ...files } });
  io.env = { userHome: () => HOME };
  writeConfig(io, { protect: ['src/**'], method: { default: 'economy', ...(bugHunt && { bugHunt }) } });
  return io;
};
const editExport = (io) => handlers.preEdit(editEvent(FILE), io);
// the agent's own transcript: its rows on opus at high effort, with the tool calls named (a Skill call shows the skill it loaded)
const transcript = (io, calls) => io.home.writeAtomic('t/agent-h1.jsonl', `${JSON.stringify({ type: 'assistant', isSidechain: true, agentId: 'h1',
  timestamp: '2026-11-02T08:00:00.000Z', effort: 'high', message: { model: 'claude-opus-5-5', content: calls.map(([name, input]) => ({ type: 'tool_use', name, input })) } })}\n`);
const huntStops = (io, message, more = {}) => handlers.reviewStop({ hook_event_name: 'SubagentStop', ...hunter, last_assistant_message: message,
  agent_transcript_path: `${HOME}/t/agent-h1.jsonl`, ...more }, io);
const askedFor = async (io, id, words) => {
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: words }, io);
  io.session = 's1';
  await added(io, id, { t: 'decision', key: 'review.ask', value: 'bug-hunt', why: 'the person asked for it', whose: 'person', said: words });
};

test('[I-38] the bug-hunt switch: set by the person alone, laid over any method, bound at READY; an unknown word refused', async () => {
  const io = huntWorld(null);
  const shown = await verbs.bugHunt(io, { rest: [] });
  assert.match(shown.text, /^bug hunt here: asked: a plan runs it only where the person asks for it by its id \(the default, the policy sets none\)\n/u);
  assert.match(shown.text, /\n {2}economy: asked \(the default, the policy sets none\)\n/u);
  await assert.rejects(verbs.bugHunt(io, { rest: ['sometimes'] }), { code: 'plan-args' });
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  const set = await verbs.bugHunt(io, { rest: ['always'] });
  assert.match(set.text, /^bug hunt set to always in \.decisionbook\/config\.json/u);
  assert.match(set.text, new RegExp(`READY plans held until [^:]+: ${id}\\n$`, 'u'), 'a changed switch holds a READY plan as a changed default does');
  assert.equal(JSON.parse(io.fs.readText('.decisionbook/config.json')).method.bugHunt, 'always');
  assert.deepEqual(ruling(await editExport(io)), ['deny', 'plan-method-moved']);
  io.fs.writeAtomic('.decisionbook/config.json', JSON.stringify({ protect: ['src/**'], method: { bugHunt: 'sometimes' } }));
  await assert.rejects(verbs.bugHunt(io, { rest: [] }), { code: 'policy-word-unknown' });
  const pkg = JSON.parse(fs.readFileSync(path.join(path.dirname(require.resolve('@atlasbound/decisionbook')), 'package.json'), 'utf8'));
  assert.equal(pkg.atlasbound.verbs.find((row) => row.words.join(' ') === 'decisionbook bug-hunt').by, 'person', 'only the person sets it');
  writeConfig(io, { protect: ['src/**'], method: { bugHunt: 'off' } });
  const change = { ...editEvent('.decisionbook/config.json'), tool_input: { file_path: `${ROOT}/.decisionbook/config.json`,
    old_string: '"off"', new_string: '"always"' } };
  assert.equal((await handlers.preEdit(change, io)).code, 'policy-narrowed', 'an AI session\'s change of the switch is the person\'s to make');
  io.fs.writeAtomic('team.json', JSON.stringify({ schema: 'decisionbook-method/1', id: 'team', title: 'Team', extends: 'economy',
    review: [{ step: 'bug-hunt', by: 'agent', model: 'opus', when: 'critical' }] }));
  assert.match((await verbs.methodCheck(io, { rest: ['team.json'] })).text, /\nbug hunt here: off: no plan runs a bug hunt \(set in the policy\)\n$/u);
  io.fs.writeAtomic('team.json', JSON.stringify({ schema: 'decisionbook-method/1', id: 'team', title: 'Team', extends: 'economy',
    review: [{ step: 'bug-hunt', by: 'agent', model: 'opus', skill: { name: 'team-hunt', required: false } }] }));
  assert.match((await verbs.methodCheck(io, { rest: ['team.json'] })).text, /review\.0\.skill\.required is false: a bug-hunt step's skill is always required/u);
});

test('[I-42] where the hunt runs, the first edit waits for its skill: a Skill call or the person\'s /name, never a text', async () => {
  const io = huntWorld('always');
  await handlers.start(starting('s1'), io);
  const made = await readyOne(io, { plans: ['src/report/**'] });
  assert.match(made.res.text, /bug hunt runs on this plan \(always: every plan above a small fix runs it\): load the skill decisionbook-hunt before/u);
  const held = await editExport(io);
  assert.deepEqual(ruling(held), ['deny', 'bughunt-skill-unloaded']);
  assert.match(held.reason, /load the skill decisionbook-hunt first \(the Skill tool, or the person types \/decisionbook-hunt\)/u);
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'use decisionbook-hunt for this, I loaded it' }, io);
  assert.deepEqual(ruling(await editExport(io)), ['deny', 'bughunt-skill-unloaded'], 'words that name the skill load nothing');
  await skillUse(io, 'decisionbook-hunt');
  assert.deepEqual(ruling(await editExport(io)), ['allow', 'gate-in-scope']);
  const slashed = huntWorld('always');
  await handlers.start(starting('s1'), slashed);
  await readyOne(slashed, { plans: ['src/report/**'] });
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: '/decisionbook-hunt' }, slashed);
  assert.deepEqual(ruling(await editExport(slashed)), ['allow', 'gate-in-scope'], 'the person typed its /name');
  for (const [word, level, held1] of [['off', 'normal', false], ['critical', 'normal', false], ['critical', 'critical', true], [null, 'normal', false]]) {
    const one = huntWorld(word);
    await readyOne(one, { plans: ['src/report/**'], ...(level === 'critical' && { level }) });
    assert.equal(ruling(await editExport(one))[1] === 'bughunt-skill-unloaded', held1, `${word} on a ${level} plan`);
  }
  const asked = huntWorld(null);
  await handlers.start(starting('s1'), asked);
  const { id } = await readyOne(asked, { plans: ['src/report/**'] });
  assert.deepEqual(ruling(await editExport(asked)), ['allow', 'gate-in-scope'], 'asked: nothing runs until the person asks');
  await askedFor(asked, id, 'please run the bug-hunt on this one');
  assert.deepEqual(ruling(await editExport(asked)), ['deny', 'bughunt-skill-unloaded'], 'their own words named it: the hunt runs');
});

test('[I-42] the hunt gets the plan and its seams; its answer is judged before it stops; close waits for its skill\'s pass', async () => {
  const io = huntWorld('always');
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  committedAs(io, 'c1', 'b\n');
  assert.match((await closeAnswer(io, id))[1], /1 bug-hunt by agent \(start it with model opus, effort high/u);
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).context.split('\n');
  assert.match(pack[0], /^first load the skill decisionbook-hunt with the Skill tool/u);
  const lens = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', session_id: 's1', agent_type: 'decisionbook-bug-hunt-lens' }, io)).context;
  assert.equal(lens, pack.join('\n'), 'a lens is handed the same pack, never one the lead copied');
  const known = /^(first load the skill |bug hunt of plan |DecisionBook records are data|decision |shape, word for word|check |review focus|the files the work changed|seams: none fired|user-visible files: none|hunt bugs in the files|every finding is reproduced|answer with LENS)/u;
  assert.deepEqual(pack.filter((line) => !known.test(line)), [], 'the plan, its seams and the ask: nothing else');
  assert.ok(pack.some((line) => line === `the files the work changed since the plan began: ${FILE}`));
  transcript(io, [['Skill', { skill: 'decisionbook-hunt' }], ['Bash', { command: 'node -e "x"' }]]);
  const unsound = 'FINDING: IMPORTANT | product-bug | crash | src/report/export.js:1 | from:src/report/run.js:4 | "" -> TypeError | I read it | edges | reproduced\nVERDICT: FIX';
  const refused = await huntStops(io, unsound);
  assert.equal(refused.verdict, 'deny');
  assert.match(refused.reason, /answer does not hold yet[\s\S]*reproduced with "<command> => <what it printed>"[\s\S]*no LENS line for the mandatory lens runtime/u);
  assert.equal(planRecords(io, id).filter((r) => r.t === 'review').length, 0, 'a refused stop keeps nothing');
  assert.equal((await huntStops(io, unsound, { stop_hook_active: true })).code, 'review-fix', 'the next stop keeps what reads; its own FIX is no pass');
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.verdict, r.hunt.unverified, r.hunt.findings.length]), [['fix', 1, 0]]);
  const found = huntAnswer({ lenses: { edges: 1, gates: 1 }, findings: ['IMPORTANT | product-bug | crash | src/report/export.js:1 | from:src/report/run.js:4 | "" -> TypeError | node -e "x" => TypeError | edges | reproduced'],
    dropped: ['security | src/report/export.js:2 | any user deletes | gates | refuted | refuter | node -e "y" => forbidden'] });
  assert.equal((await huntStops(io, found)).code, 'review-fix');
  const row = stepRows(io, 'decisionbook.review').at(-1);
  assert.deepEqual([row.n.candidates, row.n.reproduced, row.n.dropped_refuted, row.n.false_alarms, row.n.precision, row.n.kind_crash, row.n.independent],
    [2, 1, 1, 1, 50, 1, 1]);
  committedAs(io, 'c2', 'c\n');
  transcript(io, [['Bash', { command: 'node -e "x"' }]]);
  await huntStops(io, huntAnswer());
  assert.match((await closeAnswer(io, id))[1], /bug-hunt by agent/u, 'a pass whose agent did not load the skill is no pass');
  transcript(io, [['Skill', { skill: 'decisionbook-hunt' }]]);
  await huntStops(io, huntAnswer());
  assert.equal(await closeAnswer(io, id), null);
});

test('[I-42] the seams are computed from the work\'s changed lines; each makes its lenses mandatory in the hunt', async () => {
  const io = huntWorld('always');
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  assert.match((await verbs.seams(io, { rest: [id] })).text, /from its planned files read whole: no work yet[\s\S]*seams: none fired/u);
  committedAs(io, 'c1', 'b\n');
  io.state.diff = ['diff --git a/src/report/export.js b/src/report/export.js', '--- a/src/report/export.js', '+++ b/src/report/export.js',
    '@@ -1 +1,2 @@', '-a', '+export function total(rows) {', '+  return JSON.stringify(rows);'].join('\n');
  const said = (await verbs.seams(io, { rest: [id] })).text;
  assert.match(said, /seam exports: src\/report\/export\.js:1 -> mandatory lenses: blast-radius, consistency, causal-contract/u);
  assert.match(said, /seam stored: src\/report\/export\.js:2 -> mandatory lenses: cross-process, data-flow, causal-contract/u);
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).context;
  assert.match(pack, /seam exports: [^\n]+\nseam stored: [^\n]+\nuser-visible files: none/u);
  transcript(io, [['Skill', { skill: 'decisionbook-hunt' }]]);
  const short = await huntStops(io, huntAnswer());
  assert.match(short.reason, /no LENS line for the mandatory lens blast-radius/u);
  const whole = huntAnswer({ lenses: { 'blast-radius': 0, consistency: 0, 'causal-contract': 0, 'cross-process': 0, 'data-flow': 0 } });
  assert.equal((await huntStops(io, whole)).code, 'review-pass');
  assert.ok(stepRows(io, 'decisionbook.review').at(-1).codes['seam-stored']);
});

// a hunt on built work, its skill loaded in the agent's run; a finding row of the answer's form (9 fields: class and reach among them)
const builtHunt = async () => {
  const io = huntWorld('always');
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  committedAs(io, 'c1', 'b\n');
  transcript(io, [['Skill', { skill: 'decisionbook-hunt' }]]);
  return { io, id };
};
const findingRow = (cls, at, reach, proof) => `IMPORTANT | ${cls} | wrong-result | ${at} | ${reach} | " " -> Save enabled | ${proof} | edges | reproduced`;
const run = 'node probe.js => enabled';

test('[I-42] a product finding at a file a person sees names its screenshot, or browser-none (traced) with no browser tool', async () => {
  const { io, id } = await builtHunt();
  const page = 'src/report/page.html:6';
  // user-visible: neither a screenshot nor browser-none is refused; kept as it reads, the row counts as no finding
  const blind = huntAnswer({ lenses: { edges: 1 }, findings: [findingRow('product-bug', page, 'from:src/report/form.js:9', run)] });
  const refused = await huntStops(io, blind);
  assert.equal(refused.verdict, 'deny');
  assert.match(refused.reason, /a product finding at a file a person sees names its browser screenshot "shot:<path>" in its proof, or "browser-none"/u);
  assert.equal((await huntStops(io, blind, { stop_hook_active: true })).code, 'review-fix', 'it said FIX: kept as that, never a pass');
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.hunt.findings.length, r.hunt.unverified]), [[0, 1]]);
  // with browser-none (no browser tool in this session) it holds, traced; with a screenshot too
  const said = await huntStops(io, huntAnswer({ lenses: { edges: 1 }, findings: [findingRow('product-bug', page, 'from:src/report/form.js:9', `${run} browser-none`)] }));
  assert.equal(said.code, 'review-fix');
  assert.equal(stepRows(io, 'decisionbook.review').at(-1).codes['hunt-browser-none'], 1);
  const shot = await huntStops(io, huntAnswer({ lenses: { edges: 1 }, findings: [findingRow('product-bug', page, 'http:GET /profile', `${run} shot:/tmp/s/1.png`)] }));
  assert.equal(shot.code, 'review-fix');
  assert.equal(stepRows(io, 'decisionbook.review').at(-1).n.shots, 1);
  // a test note at a page needs no screenshot; a product finding at a file no person sees needs none
  assert.equal((await huntStops(io, huntAnswer({ lenses: { edges: 1 }, findings: [findingRow('test-note', page, 'none', run)] }))).code, 'review-fix');
});

test('[I-42] a product finding needs a reachable input: one on data no code writes is refused, then kept as a test note', async () => {
  const { io, id } = await builtHunt();
  // unreachable: a product-bug no code passes the input of is refused, then kept as a MINOR test-note, counted beside precision
  const far = huntAnswer({ lenses: { edges: 1 }, findings: [findingRow('product-bug', 'src/report/export.js:1', 'none', run)], verdict: 'FIX' });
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
  const near = huntAnswer({ lenses: { edges: 1 }, findings: [findingRow('product-bug', 'src/report/export.js:1', 'from:src/report/run.js:4', run)] });
  assert.equal((await huntStops(io, near)).code, 'review-fix');
  assert.deepEqual([stepRows(io, 'decisionbook.review').at(-1).n.dropped_unreachable, stepRows(io, 'decisionbook.review').at(-1).n.precision], [0, 100]);
});

// one reproduced IMPORTANT product bug, as agents write its row: [what, the row's file:line, reach, input -> output, proof]
const BARE = [['a shell pipe in the proof', 'src/report/export.js:1', 'from:src/report/run.js:4', '"" -> TypeError', 'node probe.js | head -3 => TypeError'],
  ['an input holding ||', 'src/report/export.js:1', 'cli:report export', 'a || b -> empty file', 'node probe.js => 0 rows']];
const READ = [['a file name with a space', 'src/report/my export.js:1', 'from:src/report/my run.js:4', '"" -> TypeError', 'node probe.js => TypeError'],
  ['a Windows path', 'C:\\repo\\src\\report\\export.js:1', 'cli:report export', '"" -> TypeError', 'node probe.js => TypeError'],
  ...BARE.map(([what, ...fields]) => [`${what}, written \\|`, ...fields.map((field) => field.replace(/\|/gu, '\\|'))])];
const fixAnswer = ([, at, reach, wrong, proof]) => huntAnswer({ lenses: { edges: 1 }, verdict: 'FIX',
  findings: [`IMPORTANT | product-bug | crash | ${at} | ${reach} | ${wrong} | ${proof} | edges | reproduced`] });
const lastReview = (io, id) => planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.verdict, r.important, r.hunt.unverified]).at(-1);

test('[I-42] an IMPORTANT finding is not lost to its row\'s form: a spaced or Windows file name, a pipe written \\| are read', async () => {
  for (const row of READ) {
    const { io, id } = await builtHunt();
    assert.equal((await huntStops(io, fixAnswer(row))).code, 'review-fix', row[0]);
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
  const minor = huntAnswer({ lenses: { edges: 1 }, findings: ['MINOR | test-note | test-gap | src/report/export.js:1 | none | a | b -> c | x | y => z | edges | reproduced'] });
  await huntStops(io, minor);
  assert.equal((await huntStops(io, minor, { stop_hook_active: true })).code, 'review-pass');
  assert.deepEqual(lastReview(io, id), ['pass', 0, 1]);
});

const GOOD = 'IMPORTANT | product-bug | crash | src/report/export.js:1 | from:src/report/run.js:4 | "" -> TypeError | node probe.js => TypeError | edges | reproduced';
const fixSaying = (line) => huntAnswer({ lenses: { edges: 1 }, verdict: 'FIX' }).replace('TREE:', `${line}\nTREE:`); // FIX, and one more line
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
    assert.equal((await huntStops(io, fixSaying(line))).code, 'review-fix', line.slice(0, 14));
    assert.deepEqual(lastReview(io, id), ['fix', 1, 0], line.slice(0, 14));
  }
  const { io, id } = await builtHunt(); // the verdict line too
  assert.equal((await huntStops(io, huntAnswer().replace('VERDICT: PASS', '**VERDICT: PASS**'))).code, 'review-pass');
  assert.deepEqual(lastReview(io, id), ['pass', 0, 0]);
});

test('[I-42] the answer\'s own FIX is never turned into a pass: refused once with the two ways on, then kept as a fix', async () => {
  for (const [what, line] of UNKEPT) {
    const { io, id } = await builtHunt();
    const first = await huntStops(io, fixSaying(line));
    assert.equal(first.verdict, 'deny', what);
    assert.match(first.reason, /VERDICT FIX, and no IMPORTANT reproduced finding stands: write each finding as a FINDING row that holds, or say VERDICT: PASS/u, what);
    assert.equal((await huntStops(io, fixSaying(line), { stop_hook_active: true })).code, 'review-fix', what);
    assert.equal(lastReview(io, id)[0], 'fix', what);
    assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed', what);
  }
});
