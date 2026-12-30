// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// where a task prompt is told to plan (no READY plan of this
// session), DecisionBook pushes the plan pack once, in 2,400 characters: the area's binding decisions (a replaced one never), the assumptions no person confirmed,
// how the area is checked, its files, the level this task runs at with what READY needs there (the gate's own code), and the two calls in ONE sentence.
// Without the pack an AI asks related/show/find and greps for what it holds.
const test = require('node:test');
const assert = require('node:assert/strict');
const decisionbook = require('@atlasbound/decisionbook');
const { host: { draftsOf } } = require('@atlasbound/kit');
const { AFFECTS, bookWorld, readyOne, added, starting, writeConfig, textOf, planTextOf, lastN, readOf, sentBy, noForks, planRecords, readFor, readyOnceRead } = require('./world.cjs');

const { handlers, verbs } = decisionbook;
const PACK = { budget: 6438 }; // contracts/bounds.json `pack`; the normal layout alone is about 4,000 characters
const FILES = { 'lib/sched/index.js': 'x\n', 'lib/sched/parse.js': 'y\n', 'test/sched.test.js': 't\n' };
const TASK = 'Add tenants and quotas to lib/sched/index.js, with tests';
// the calls text (words.json `packCalls`) stands between these two lines
const [CALLS_FIRST, CALLS_LAST] = ['If this changes a protected file, in this order:', 'If it changes none, go on.'];
/** A pack's lines in its parts: those before the calls text, that text, those after it. */
function partsOf(pack) {
  const lines = pack.split('\n');
  const [from, to] = [lines.indexOf(CALLS_FIRST), lines.findIndex((line) => line.endsWith(CALLS_LAST)) + 1];
  assert.ok(from >= 0 && to > from, pack);
  return { before: lines.slice(0, from), calls: lines.slice(from, to).join('\n'), after: lines.slice(to) };
}
// a prompt naming no file is laid out as normal work, and ONE line says the small form
// the light form: the rows a blank plan misses at each level
const UNNAMED = 'this task runs as normal work (the prompt names no file, so the plan is laid out for several files); READY there needs: success, research 3, plan, '
  + 'checks, command, impact, answers 3, confirm';
// an area no earlier plan holds says so, apart from a record that could not be read and a file no plan touched
const NONE = 'no record here: no earlier plan relates to this work';
const SMALL_FORM = 'A small fix instead ("level":"micro","kind":"refactor") where nothing anyone sees, pays or loses changes, as in a rename; it needs only: research, plan, impact, confirm';
const CRITICAL_NEEDS = 'success, research 5, feature, plan, checks 2, command, tasks, actors, edges 3, impact, answers 5, risk, rollback, confirm';
// one line says what a
// blank must hold where its published type is not free text
const SHAPED = 'where a blank is not free text: `kind`: bug, feature, chore or refactor';
// without this line a request that only sets a value ("the fee is 100") became a small fix with a yes and no decision: nothing to compare later
const STATED = 'A value the person\'s message sets, or says stays, is a decision at any level, unasked, recorded in the new by the rule of whose words a decision '
  + 'holds, its "value" saying no more than their words; a pointer to earlier work ("it builds on #4") sets none. Of the same thing as a decision above: '
  + 'its key, naming it in "supersedes" (changed) or "keeps" (it stays; in that decision\'s own plan under a key of its own).';
const S1 = draftsOf('s1'); // the drafts folder of the session the prompts come from
const NORMAL_NEW = `write this JSON with your Write tool (it makes the folder; no shell write) to ${S1}new.json:\n{"title":"","why":"","success":"","kind":"","level":"normal","records":[`;
const NAMED = 'this task runs as normal work (from its files, as the gate decides: a change someone may see, pay for or lose by (its "kind" is not "refactor")); READY there needs: success, research 3, plan, '
  + 'checks, command, impact, answers 3, confirm';
const READ_BLANK = '{"t":"research","tool":"read","asked":"","answer":"","source":""}';
// the two calls such work sends, as the pack hands them; each a draft to write and the call that reads it
const CALLS = (file) => [...`${NORMAL_NEW}${[READ_BLANK, READ_BLANK, READ_BLANK].join(',')},{"t":"link","rel":"plans","to":"file:${file}","why":""},{"t":"check","id":"AC-1","text":"","command":""},{"t":"item","kind":"impact","text":""}]}`.split('\n'),
  `then run: atlasbound decisionbook new --file ${S1}new.json`, `write this JSON with your Write tool (it makes the folder; no shell write) to ${S1}<id>.json:`,
  '[{"t":"confirm","by":"","said":""}]', `then run: atlasbound decisionbook add <id> --file ${S1}<id>.json`];
const askAt =(io, text = TASK, session = 's1') => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: session, prompt: text }, io);
const packOf = (said) => (said.say || []).find((s) => s.key === 'decisionbook.pack');
// the decisions a pack lists, `key = value` as it says them, the decider cut off
const listedOf = async (io) => packOf(await askAt(io)).text.split('\n').filter((line) => line.startsWith('- report.export.'))
  .map((line) => line.slice(2).replace(/ \(Amy\)$/, ''));

/** Five earlier plans of lib/sched on another branch (three planned parse.js, two index.js); the fourth replaces a decision of the newest; one assumption no
 * person confirmed. The work is on a new branch with no plan. */
async function fiveEarlier() {
  const io = bookWorld({ files: FILES, branch: 'feat/old' });
  writeConfig(io, { protect: ['lib/**'] });
  const ids = [];
  for (const [i, title] of ['One', 'Two', 'Three', 'Four', 'Five'].entries()) {
    ids.push((await readyOne(io, { plans: [i % 2 ? 'lib/sched/index.js' : 'lib/sched/parse.js'], title })).id);
  }
  await added(io, ids[3], { t: 'decision', key: 'report.export.five.rule1', value: 'v9', why: 'changed', whose: 'person', supersedes: [`${ids[4]}/report.export.five.rule1`] });
  await added(io, ids[2], { t: 'assumption', text: 'ticks are whole numbers', why: 'the parser reads integers', changes: 'nothing-seen' });
  io.state.branch = 'feat/sched';
  return { io, ids };
}

const ORDER = ['Say to the person in ONE short line, before anything else, that the file is protected, so you research first',
  'Research (the issue thread whole; past plans: this pack; git log of the files, the issues; then the code)', 'before you write a method down, run that very expression at several half or boundary values (1.005, 10.075) and one either side',
  '{"t":"research","tool":"run","command":"","observed":""}', 'send it once, before you ask or edit anything', 'is a question, never invented nor asked to reach a number',
  '{"t":"question","q":"Q1","text":"","decides":"<area.topic>","whyNotCode":"","proposal":"","blocking":true}',
  '{"t":"assumption","text":"<what you will do>","why":"<file:line>","changes":"<nothing-seen | outcome>"}',
  'What a number someone pays, is paid or is shown comes out as is never one, nor is reversing a rule the code or its comments name as someone\'s', '"outcome" is refused',
  'EVERY question with your proposal (of a number: what each option gives at those values), never the proposals as a whole', 'ask no yes to the plan there, nor call their answer one; stop',
  'show the plan as it now stands (files, checks, assumptions) and ask for the yes, their NEXT message', 'None is open: say "no open decision" and what settles it',
  '"to":"<who>", "source":"<where they are named>"'];
const ASKED_FIRST = 'In any file, before you edit: a rule the code cannot answer and a person must decide (what a user, a customer or an operator sees, pays or loses), or reversing a rule the code, its comments or an issue name as someone\'s, is asked first, with what each option gives; edit nothing until they answer.';
test('a request is told the loop in its order; with nothing protected too, what a person must decide is asked first', async () => {
  const told = async (protect, prompt = 'Round the total in lib/sched/index.js to two decimals.') => {
    const io = bookWorld({ files: FILES });
    writeConfig(io, { protect });
    const said = await askAt(io, prompt);
    return { said, text: textOf(said) };
  };
  const { said, text } = await told(['lib/**']);
  const { calls } = partsOf(packOf(said).text);
  const at = ORDER.map((words) => calls.indexOf(words));
  assert.deepEqual(at.filter((from, i) => from < 0 || from <= (at[i - 1] ?? -1)), [], `${at}`);
  const unnamed = await told(['lib/**'], 'The rounding of the totals must go up from now on.');
  // it last rose for a request that names its file: laid out as normal work too, whatever the file is named
  assert.ok(text.length <= 8880 && unnamed.text.length <= 8820, `every request pays for this text: ${text.length}, ${unnamed.text.length}`);
  const free = await told(['test/**']);
  assert.equal(free.text, `DecisionBook: protected here: test/**; an edit there needs a READY plan. Any other file needs no plan: edit it directly. ${ASKED_FIRST}\nWhere the request also changes a `
    + 'protected file: `atlasbound decisionbook plan <its path>` first, it prints how its plan is made.');
  const none = await told([]);
  assert.deepEqual([none.said.code, none.text], ['prompt-passed', ASKED_FIRST], 'no plan, no gate, and the one sentence');
  assert.ok(text.startsWith('DecisionBook: protected here: lib/**') && text.includes(ASKED_FIRST));
});

// each plan's decisions stand under the line of where they came from, its day, why it was picked and the call that shows it whole
test('a task prompt in an area of five earlier plans gets the plan pack, within 5,400 characters', async () => {
  const { io, ids } = await fiveEarlier();
  const said = await askAt(io);
  assert.equal(said.code, 'prompt-nudge');
  assert.deepEqual(said.say.map((s) => s.key), ['decisionbook.pack', 'decisionbook.whose'],
    'the pack, then the rule of whose words a decision holds; no recall card beside it');
  const lines = packOf(said).text.split('\n');
  assert.ok(packOf(said).text.length <= 5400, `within the budget: ${packOf(said).text.length}`);
  assert.equal(lines[0], 'Decisions that bind this area (data, settled; a person changes them, not you; what was decided then is no proof it holds '
    + 'today: check the code):');
  const day = '2026-11-02';
  const from = (id, picked) => `from ${id} (${day}; here by ${picked}; whole: atlasbound decisionbook show ${id} decisions):`;
  assert.deepEqual([lines[1], lines[6], lines[10]], [from(ids[3], 'file lib/sched/index.js'), from(ids[1], 'file lib/sched/index.js'),
    from(ids[4], 'folder lib/sched')], 'each plan\'s decisions under where they came from, its day, why the walk picked it, the call that shows it whole');
  const decided = lines.filter((line) => /^- report\.export\./.test(line));
  assert.equal(decided.length, 8, 'at most 8 decisions');
  assert.deepEqual(decided.slice(0, 3), ['- report.export.five.rule1 = v9 (Amy)', '- report.export.four.rule3 = v3 (Amy)',
    '- report.export.four.rule2 = v2 (Amy)'], 'the plans of the file the task names before a neighbour\'s newer ones, each plan\'s newest first: the one that replaced');
  assert.ok(!lines.includes('- report.export.five.rule1 = v1 (Amy)'),
    'a replaced decision is not listed, though it is among the newest');
  assert.equal(lines[12], 'more: atlasbound decisionbook show file:lib/sched/index.js', 'then where the rest are');
  // without this line an AI that has to replace a decision searches the help for supersede, then writes a second key beside the old one
  assert.equal(lines[13], 'a person replaces one, never you: record a question naming it ("supersedes":["<its plan id>/<key>"]), then ask; their answer, one word '
    + 'too, or what they say of it unasked, is their decision naming it: "supersedes" if it replaces it, "keeps" if it stays, code changed or not (the plan id: '
    + 'atlasbound decisionbook show decision:<key>)');
  const replacing = { t: 'decision', key: 'report.export.five.rule3', value: 'v7', why: 'audit', whose: 'person', supersedes: [`${ids[4]}/report.export.five.rule3`] };
  await added(io, ids[3], replacing); // at their own terminal the person replaces one with the record itself
  assert.match((await verbs.show(io, { rest: ['decision:report.export.five.rule3'] })).text,
    new RegExp(`= v3 \\(.*\\) superseded by ${ids[3]}/report\\.export\\.five\\.rule3 \\(Amy, 2026-11-02\\)`), 'the old one shows as superseded, with who replaced it and when');
  assert.equal(lines[14], `- ticks are whole numbers (assumed in ${ids[2]}, no person confirmed it)`, 'the unconfirmed assumption, marked');
  assert.equal(lines[15], 'how this area is checked: `npm test -- export` (5 plans)', 'the distinct check commands, most used first');
  assert.equal(lines[16], 'files earlier plans planned and built: lib/sched/parse.js (3), lib/sched/index.js (2)', 'files with the count of plans');
  assert.deepEqual(lines.slice(17, 19), [NAMED, SMALL_FORM], 'the level line, from core/level and the rubric rows a plan with nothing yet misses at that level');
  assert.deepEqual(partsOf(packOf(said).text).after, [STATED, SHAPED, ...CALLS('lib/sched/index.js')], 'the two calls last, as fill-in JSON');
  assert.equal(lastN(io, 'decisionbook.prompt').packed, 1, 'the trace counts the pack');
});

// Two task prompts that name no file. Handed the small-fix skeleton for such a prompt, an AI writes its own `new` (eight
// unmet rows, then several adds). The task is normal work, so the skeleton handed is the normal one; the small form is one line.
const LOG_TASK = 'The scheduler needs a history. Keep a list of what it ran and add a way to print it:\n\n- `scheduler.history()` returns the list as '
  + 'text, one entry per line.\n- An entry it cannot print is reported to the caller by name.\n\nAdd tests in the style this repository already uses.';
const COST_TASK = 'Jobs should be able to wait for each other. Add two things to the job language:\n\n- `after <name>` on a job: it starts only when '
  + 'that job has ended.\n- `turns <n>` as a statement: at most n jobs start in one tick.\n\nAdd tests in the style this repository already uses.';
test('an empty area and a prompt that names no file: the level line of normal work, one line of the small form, the calls', async () => {
  const io = bookWorld({ files: FILES });
  writeConfig(io, { protect: ['lib/**'] });
  const pack = packOf(await askAt(io, LOG_TASK)).text;
  const { before, after } = partsOf(pack);
  assert.deepEqual([before, after.slice(0, 2), after.length], [[NONE, UNNAMED, SMALL_FORM], [STATED, SHAPED], 8]);
  assert.ok(after.slice(2).join('\n').startsWith(NORMAL_NEW), after[2]);
  assert.deepEqual(callsOf(pack).made.records.map((r) => [r.t, r.to ?? r.id ?? r.tool ?? r.kind]), [...Array(3).fill(['research', 'read']), ['link', 'file:'], ['check', 'AC-1'], ['item', 'impact']],
    'the skeleton holds what was read, the planned path to fill, one check with its command and who else it affects: no step row is asked');
  assert.ok(pack.length <= PACK.budget, `${pack.length}`);
});

test('where another package names the research to do first, the calls line sends the research there before the pack', async () => {
  const io = bookWorld({ files: FILES, research: 'the calls named above' });
  writeConfig(io, { protect: ['lib/**'] });
  const { calls } = partsOf(packOf(await askAt(io, LOG_TASK)).text);
  assert.ok(calls.includes('Research (the calls named above; then the issue thread whole; past plans: this pack;'), calls);
});

test('the level line comes from the gate\'s own rule: a risk area or a hard path the prompt names raises it, its words never',
  async () => {
  const io = bookWorld({ files: { ...FILES, 'lib/billing/hook.js': 'h\n' } });
  writeConfig(io, { protect: ['lib/**'] });
  assert.equal(packOf(await askAt(io, 'Add a payment webhook to the scheduler language')).text.split('\n')[1], UNNAMED, 'words alone raise nothing');
  io.state.branch = 'feat/hook'; // a prompt of its own, on a branch with no draft
  assert.equal(packOf(await askAt(io, 'Add a webhook to lib/billing/hook.js')).text.split('\n')[1], 'this task runs as critical work (from its files, as the '
    + `gate decides: a risk area in a planned path (billing: lib/billing/hook.js)); READY there needs: ${CRITICAL_NEEDS}`); // tasks too, from the level's rows whole
  const hard = bookWorld({ files: { ...FILES, 'db/schema.rb': 's\n' }, branch: 'feat/old' });
  writeConfig(hard, { protect: ['lib/**', 'db/**'] });
  await readyOne(hard, { plans: ['db/schema.rb'], level: 'critical' });
  hard.state.branch = 'feat/new';
  assert.match(packOf(await askAt(hard, 'Change db/schema.rb so quotas have a column')).text, /^this task runs as critical work \(from its files, as the gate decides: a schema path \(db\/schema\.rb\)\); /m);
});

// the level line is what `new` for THIS prompt is judged on, the files it names, never the area's history
test('a one-file, test-only prompt in an area of normal work: the pack says small fix, and a new runs as one',
  async () => {
  const files = { 'lib/sched/a.js': 'a\n', 'lib/sched/b.js': 'b\n', 'lib/sched/c.js': 'c\n', 'test/sched.test.js': 't\n' };
  const io = bookWorld({ files, branch: 'feat/old' });
  writeConfig(io, { protect: ['lib/**', 'test/**'] });
  await readyOne(io, { plans: Object.keys(files), title: 'Old' });
  io.state.branch = 'feat/new';
  io.state.changed = ['lib/sched/a.js', 'lib/sched/b.js', 'lib/sched/c.js']; // the branch's own changes seed the walk, not the level
  const said = packOf(await askAt(io, 'Add a case for an empty source to test/sched.test.js'));
  assert.match(said.text, /\nfiles earlier plans planned and built: [^\n]*lib\/sched\/c\.js/, 'the area holds the normal plan\'s files');
  assert.match(said.text, /^this task runs as small fix \(from its files, as the gate decides\); /m, said.text);
  const made = await verbs.create(io, { rest: [JSON.stringify({ title: 'Empty source case', why: 'w', level: 'micro',
    records: [readOne('test/sched.test.js'), { t: 'link', rel: 'plans', to: 'file:test/sched.test.js', why: 'the case' }] })] });
  assert.equal(made.out.state.level.level, 'micro', 'the gate judges the same plan as small fix');
});

test('eight earlier plans of long values give a pack cut to its budget, and the calls are never cut', async () => {
  const long = 'x'.repeat(300);
  // the light form's calls are about 1,000 characters shorter, and the prompt of three files (4,737 characters, nothing
  // cut) no longer reaches the budget. So the eight newest decisions are all long ones and the prompt names thirteen files, each a link
  // of the `new` that is never cut
  const parts = Array.from({ length: 13 }, (_, i) => `lib/sched/part${i}.js`);
  const io = bookWorld({ files: { ...FILES, ...Object.fromEntries(parts.map((file) => [file, 'p\n'])) }, branch: 'feat/old' });
  writeConfig(io, { protect: ['lib/**'] });
  const ids = [];
  for (let i = 0; i < 8; i += 1) ids.push((await readyOne(io, { plans: ['lib/sched/parse.js'], title: `T${i}` })).id);
  for (const [i, id] of ids.entries()) {
    await added(io, id, [...['a', 'b', 'c'].map((n) => ({ t: 'decision', key: `sched.${'k'.repeat(70)}${i}${n}`, value: long, why: 'w', whose: 'person' })),
      { t: 'assumption', text: `${long} ${i}`, why: 'w', changes: 'nothing-seen' }, { t: 'check', id: `AC-${i}9`, text: 'c', command: `npm test -- ${long} ${i}` }]);
  }
  io.state.branch = 'feat/new';
  // normal work: its calls are the longest a small area gives, so the lists are cut (a small fix's fit whole in the budget)
  const lines = packOf(await askAt(io, `Add tenants to ${parts.join(', ')}`)).text.split('\n');
  assert.ok(lines.join('\n').length <= PACK.budget, `${lines.join('\n').length}`);
  assert.ok(lines.join('\n').length > PACK.budget - 300, `cut no further than the budget asks: ${lines.join('\n').length}`);
  const decided = lines.filter((line) => /^- (sched|report)\./.test(line)).length;
  assert.ok(decided >= 1 && decided < 8, `decisions cut last: ${decided} said`);
  assert.equal(JSON.parse(lines.at(-5)).records.filter((r) => r.rel === 'plans').length, parts.length, 'every file the prompt names is in the new');
  // a value cut at 80 can lose the part the AI then has to ask for again; a value keeps 160 characters
  assert.match(lines.find((line) => line.startsWith('- sched.')), / = x{159}~ \(Amy\)$/, 'a decision\'s value keeps 160 characters');
  assert.equal(lines.filter((line) => line.endsWith('no person confirmed it)')).length, 0, 'the assumptions cut before the decisions');
  assert.ok(!lines.some((line) => line.startsWith('files earlier plans')), 'the files line cut first');
  const { before, after } = partsOf(lines.join('\n'));
  assert.match(before.at(-1), /^this task runs as normal work /);
  assert.deepEqual(after.slice(0, -6), [STATED, SHAPED]);
  assert.deepEqual([lines.at(-6), lines.at(-4), lines.at(-3), lines.at(-1)], [`write this JSON with your Write tool (it makes the folder; no shell write) to ${S1}new.json:`,
    `then run: atlasbound decisionbook new --file ${S1}new.json`, `write this JSON with your Write tool (it makes the folder; no shell write) to ${S1}<id>.json:`,
    `then run: atlasbound decisionbook add <id> --file ${S1}<id>.json`],
    'the calls whole, last');
});

// the open READY plan is the work in progress whatever the message's words. It is frozen: the session's
// start gave it as the intake to build from, so a task prompt says nothing more, hands no resume call, and no pack sends the session
// to a new plan
test('an earlier session\'s READY plan is the start\'s frozen intake; a task prompt says it stands, and gives the pack', async () => {
  const io = bookWorld({ files: FILES });
  writeConfig(io, { protect: ['lib/**'] });
  const { id } = await readyOne(io, { plans: ['lib/sched/parse.js'] });
  await handlers.start(starting('s2'), io);
  const start = await handlers.session(starting('s2'), io);
  assert.deepEqual([start.code, start.say.map((s) => s.key)], ['session-ready', ['decisionbook.start', 'decisionbook.unnamed']]);
  const intake = planTextOf(start).split('\n');
  assert.deepEqual(intake.slice(0, 2), [`Plan ${id} READY on feat/export: Report export is slow`, 'Frozen: this plan is the settled intake of the work. Build from it; '
    + 'in a session that works on it, edits inside it pass in silence (a session that began with a new task plans its own); a protected file outside it is asked, and the person\'s yes to that edit adds it to the plan. /clear if the context is full, then continue '
    + 'from it: the next session starts from this plan.']);
  assert.ok(intake.includes('files: lib/sched/parse.js') && intake.includes('- report.export.rule1 = v1 (support; by Amy, 2026-11-02)'), textOf(start));
  assert.doesNotMatch(textOf(start), /"t":"resume"|earlier session/, 'no resume call, no word of an earlier session');
  const said = await askAt(io, TASK, 's2');
  assert.deepEqual([said.code, textOf(said).includes(`plan ${id} (Report export is slow) stands READY on this branch`), textOf(said).includes('"t":"research"')], ['prompt-nudge', true, true],
    'a task of its own is planned beside it, or goes on with it: as the person\'s message says');
});

// what the pack said is not said again in that session; a file card says only what is new for its file. The SessionStart text holds the
// branch's READY plan, which the walk never makes a card or a pack line (heldOf), so the pack does not repeat it.
test('a file card after the pack does not repeat a decision the pack listed; another session\'s card still says it', async () => {
  const { io } = await fiveEarlier();
  // `key = value` as the pack says it; a card says `key = value (by …)`; the replaced five.rule1 = v1 is history the pack does not list, so a card may say it
  const listed = await listedOf(io);
  assert.equal(listed.length, 8);
  const card = textOf(await handlers.recall(readOf('lib/sched/parse.js'), io));
  assert.match(card, /^- \S+ ready \(2026-11-02\): Five$/m, 'the card still comes: its title, why here and what it built');
  assert.deepEqual(listed.filter((said) => card.includes(`${said} (by`)), [], 'no listed decision again');
  const other = textOf(await handlers.recall(readOf('lib/sched/parse.js', 's9'), io));
  assert.ok(listed.some((said) => other.includes(`${said} (by`)), 'a session the pack was not given to: the card says them');
});

// say-once is for the cards DecisionBook pushes; a verb asked always answers whole, and a compaction or clear forgets what the
// pack said, since the context that held it is gone
test('in the pack\'s session the related verb lists the decisions the pack said; after a compact a file card says them again',
  async () => {
  const { io } = await fiveEarlier();
  const listed = await listedOf(io);
  const named = (text) => listed.filter((said) => text.includes(`${said} (by`)).length;
  const asked = await verbs.related(Object.assign(io, { session: 's1' }), { rest: ['lib/sched/parse.js'] });
  assert.ok(named(asked.text) > 0, `a verb answers whole: ${asked.text}`);
  assert.equal(named(textOf(await handlers.recall(readOf('lib/sched/parse.js'), io))), 0, 'a pushed card of the same context does not');
  await handlers.session(starting('s1', 'compact'), io);
  assert.ok(named(textOf(await handlers.recall(readOf('lib/sched/index.js'), io))) > 0, 'after the compaction a pushed card says them again');
});

test('debug decisionbook lists the decision keys the pack said in the session, keys only, and none after a compaction', async () => {
  const { io } = await fiveEarlier();
  const keys = packOf(await askAt(io)).text.split('\n').filter((line) => line.startsWith('- report.export.')).map((line) => line.slice(2).split(' = ')[0]);
  io.session = 's1';
  const line = async () => (await decisionbook.debug.decisionbook(io, {})).text.split('\n').find((l) => l.startsWith('the pack said in session s1: '));
  assert.equal(await line(), `the pack said in session s1: ${keys.join(', ')}`);
  assert.ok(!(await line()).includes(' = '), 'keys, never values');
  await handlers.session(starting('s1', 'compact'), io);
  assert.equal(await line(), undefined, 'a compaction ended the context that held them');
});

// after a compaction, or when the prompt named no area, the same pack by hand
test('decisionbook plan <path|words> prints the pack the task prompt gives, read-only and traced', async () => {
  const { io, ids } = await fiveEarlier();
  const records = () => ids.map((id) => io.fs.readText(`.decisionbook/${id}.jsonl`)).join('');
  const before = records();
  io.session = 's2'; // the AI session that typed the task runs the verb: its calls name the same drafts folder
  const asked = packOf(await askAt(io, TASK, 's2')).text;
  const byHand = await verbs.pack(io, { rest: TASK.split(' ') });
  assert.equal(byHand.text, `${asked}\n`, 'the prompt said the line of no source beside its pack, once a session');
  assert.equal(records(), before, 'nothing written');
  assert.equal(lastN(io, 'decisionbook.pack').packed, 1);
  const words = await verbs.pack(io, { rest: ['tenants', 'quotas'] });
  const { before: head, after } = partsOf(words.text);
  assert.deepEqual([head, after.slice(0, 2)], [[NONE, UNNAMED, SMALL_FORM], [STATED, SHAPED]], 'words no plan holds: no record here, the level, the small form and the calls');
  assert.ok(after.slice(2).join('\n').startsWith(NORMAL_NEW.replace(S1, draftsOf('s2'))));
});

// the pack hands the `new` the AI fills and sends once, built from the rubric rows of the level; the person's answers and yes are the `add`
const shapeName = (r) => (r.t === 'item' && ['step', 'gap'].includes(r.kind) ? { step: 'Step', gap: 'Gap' }[r.kind] : r.t);
const CHOSEN = { kind: 'feature' }; // the one enum a skeleton leaves to fill (a bug would ask repro too, which the reply then names)
/** Every "" filled as an AI would, by the field's published type (decisionbook.SHAPES): a word, a file:line that exists, the chosen value, else three words. */
let k = 0; // one count over every record, so two decisions never share a key
function fillIn(record, shape, cite) {
  return Object.fromEntries(Object.entries(record).map(([field, value]) => {
    if (value === 'file:') return [field, `file:${cite}`]; // the planned path a prompt naming no file leaves to fill, and its step's file
    if (value !== '') return [field, value];
    if (field === 'file') return [field, cite];
    if (shape === 'research' && field === 'source') return [field, `${cite}:1`]; // it cites the file the session read
    const type = String(decisionbook.SHAPES[shape][field]).replace(/\?$/, '');
    k += 1;
    const own = `${shape}${field}${k}`;
    return [field, (type === 'word' && `w.${own}`) || (type === 'ref' && `${cite}:1`) || CHOSEN[type] || `${own}a ${own}b ${own}c`];
  }));
}
const readOne = (file) => ({ t: 'research', tool: 'read', asked: 'how runs start', answer: 'build() starts them', source: `${file}:1` });
const callsOf = (text) => ({ made: sentBy(text, 'new'), add: sentBy(text, 'add <id>') });
const SCHED = { 'lib/sched/index.js': 'x\n', 'lib/sched/parse.js': 'y\n', 'lib/sched/run.js': 'r\n', 'test/sched.test.js': 't\n', 'lib/sched/README.md': 'd\n' };
const HOOK = 'lib/billing/hook.js'; // a path in a risk area: what makes a plan of it critical
/** `records` with `more` set before the person's yes: the filled add of a plan that asked nothing says of each planned file what was read. */
const beforeYes = (records, more) => [...records.filter((r) => r.t !== 'confirm'), ...more, ...records.filter((r) => r.t === 'confirm')];
for (const [level, prompt, file = 'lib/sched/index.js'] of [['micro', 'Spell the priority right in lib/sched/README.md', 'lib/sched/README.md'], ['normal', 'Fix the default priority in lib/sched/parse.js'],
  ['normal', 'Add workers to lib/sched/index.js, lib/sched/parse.js and lib/sched/run.js'],
  ['critical', `Add a webhook to ${HOOK}`, HOOK], ['normal', LOG_TASK], ['normal', COST_TASK]]) { // the two prompts that name no file
  test(`${level}: the pack's new with every blank filled is accepted at once, and its add makes it READY (${prompt.slice(0, 40)})`, async () => {
    const io = bookWorld({ files: { ...SCHED, [HOOK]: 'h\n' } });
    writeConfig(io, { protect: ['lib/**'] });
    const pack = packOf(await askAt(io, prompt)).text; // asked once: with its draft on the branch the prompt says that draft, no pack
    const { made, add } = callsOf(pack);
    assert.equal(made.level, level);
    const filledNew = { ...fillIn(made, 'plan', file), records: made.records.map((r) => fillIn(r, shapeName(r), file)) };
    const created = await verbs.create(io, { rest: [JSON.stringify(filledNew)] });
    assert.equal(created.out.state.level.level, level, 'the gate runs it at the level the pack said');
    // no blank question is handed at any level (it made the AI invent one). No blank no-fork item either (it made
    // the cheapest plan the one that asks nothing): the answers row stays open until the plan asked, or says of each planned file what was read
    // research counts once it rests on a file read in the plan's sessions: not yet, so the row names the file
    assert.deepEqual(created.out.state.unmet.map((u) => u.code), ['ready-research', ...(level === 'micro' ? [] : ['ready-answers']), 'ready-no-confirm'], created.text);
    const [asks, plans] = [made.records.filter((r) => r.t === 'research').length, filledNew.records.filter((r) => r.rel === 'plans').map((r) => r.to.slice('file:'.length))];
    assert.ok(created.text.includes(`0 of ${asks} research records cite a file read in this plan's sessions; the planned files here not read yet: ${plans.join(', ')}\n`), created.text);
    await readFor(io, created.out.id, [file]);
    assert.equal(made.records.filter((r) => r.t === 'question').length, 0, 'no blank question in the pack');
    assert.equal(made.records.filter((r) => r.kind === 'no-fork').length, 0, 'no blank no-fork item in the pack');
    // the add the reply hands is the pack's own add, and it is the one sent here
    const handed = sentBy(created.text, `add ${created.out.id}`);
    assert.deepEqual(handed, add, 'the reply\'s add is the pack\'s add');
    // the shapes line names every blank whose published type is a word, a ref or the kind, in the pack and in the reply, and no other
    const typed = (records) => [...new Set(records.flatMap((r) => Object.keys(r).filter((f) => r[f] === ''
      && ['word', 'ref', 'kind'].includes(String(decisionbook.SHAPES[shapeName(r)][f]).replace('?', '')))))].sort();
    const named = (text) => [...(text.split('where a blank is not free text: ')[1] || '').split('\n')[0].matchAll(/`(\w+)`/g)].map((m) => m[1]).sort();
    assert.deepEqual([named(pack), named(created.text)], [typed([{ t: 'plan', ...made }, ...made.records, ...add]), typed(add)]);
    const second = await verbs.add(io, { rest: [created.out.id, JSON.stringify(beforeYes(handed.map((r) => fillIn(r, shapeName(r), file)),
      noForks(planRecords(io, created.out.id))))] });
    assert.equal(second.out.state.ready, true, second.text);
  });
}
// a small plan is READY, the first write meets a file it did not name, two added files would make it normal
// work, and the rubric would then come in pieces, over many calls and a third turn. READY is the freeze, so the plan that grows by
// plain files stays READY at the level of its yes; only a danger path that joins it raises the level and asks the person's yes again
test('a third file keeps a small fix READY; a danger path joining says in one reply why the level rose and asks a new yes', async () => {
  const io = bookWorld({ files: SCHED });
  writeConfig(io, { protect: ['lib/**'] });
  const small = [readOne('lib/sched/index.js'), AFFECTS, { t: 'item', kind: 'feature', text: 'workers' },
    { t: 'link', rel: 'plans', to: 'file:lib/sched/index.js', why: 'the limit' }, { t: 'check', id: 'AC-1', text: 'the limit holds', command: 'npm test' },
    { t: 'item', kind: 'task', text: 'limit runs', covers: ['AC-1'] }, { t: 'confirm', by: 'Amy', said: 'yes' }];
  const { out: made } = await verbs.create(io, { rest: [JSON.stringify({ title: 'Workers', why: 'runs compete', success: 'a limit holds', kind: 'refactor', level: 'micro', records: small })] });
  assert.equal((await readyOnceRead(io, made.id, Object.keys(SCHED).slice(0, 3))).out.ready, true); // its research and its no-fork items rest on files a session read
  const more = ['lib/sched/parse.js', 'lib/sched/run.js'].map((file) => ({ t: 'link', rel: 'plans', to: `file:${file}`, why: 'the statement' }));
  const grown = await verbs.add(io, { rest: [made.id, JSON.stringify(more)] });
  const stored = () => planRecords(io, made.id).filter((r) => r.t === 'ready').map((r) => [r.level, r.scope.length]);
  assert.deepEqual(grown.text.split('\n').slice(0, 2).map((line) => line.split('.')[0]), [`${made.id}: 2 records recorded (link)`, `${made.id} READY as small fix`]);
  assert.deepEqual([grown.out.state.ready, stored()], [true, [['micro', 1]]], 'frozen: READY at the level of its yes, and nothing stored again');
  const danger = await verbs.add(io, { rest: [made.id, JSON.stringify([{ t: 'link', rel: 'plans', to: 'file:db/migrate/1.rb', why: 'a column' }])] });
  const lines = danger.text.split('\n');
  assert.equal(lines[0], 'level: critical work (proposed small fix: the level runs higher than proposed: code decides, going up is free: a schema path (db/migrate/1.rb))');
  assert.equal(lines[2], `${made.id} not READY as critical work: 15 of 23 rows met`);
  assert.ok(lines.includes('  the yes on record came before these danger paths joined the plan: db/migrate/1.rb: show the person and ask; their yes is needed again'), danger.text);
  assert.deepEqual(danger.out.state.unmet.at(-1).yesFor, ['db/migrate/1.rb']);
  assert.equal(sentBy(danger.text, `add ${made.id}`), null, 'a reply to an add says the rows; the one add of them comes with `ready`');
  const handed = sentBy((await verbs.ready(io, { rest: [made.id] })).text, `add ${made.id}`);
  assert.deepEqual(handed.map((r) => r.kind || r.t), [...Array(4).fill('research'), 'check', 'task', 'actor', 'edge', 'edge', 'edge', 'risk', 'rollback',
    'confirm'], 'every row the new level adds, at once');
  const sent = await verbs.add(io, { rest: [made.id, JSON.stringify(beforeYes(handed.map((r) => fillIn(r, shapeName(r), 'lib/sched/index.js')),
    noForks(planRecords(io, made.id))))] });
  assert.deepEqual([sent.out.state.ready, sent.out.state.level.level], [true, 'critical'], sent.text);
  assert.deepEqual(stored(), [['micro', 1], ['critical', 4]], 'the yes given again is a new READY, of the scope and level it covers');
});

for (const level of ['micro', 'normal', 'critical']) {
  test(`${level}: a new of its first reading alone is answered with one add of every missing row that, filled, is accepted and READY`, async () => {
    const io = bookWorld({ files: SCHED });
    writeConfig(io, { protect: ['lib/**'] });
    const { out, text } = await verbs.create(io, { rest: [JSON.stringify({ title: 'Workers in the scheduler', why: 'runs compete', ...(level === 'micro' && { kind: 'refactor' }), level, records: [readOne('lib/sched/index.js')] })] });
    await readFor(io, out.id, ['lib/sched/index.js']); // what the research will cite was read
    const filled = sentBy(text, `add ${out.id}`).map((r) => fillIn(r, shapeName(r), 'lib/sched/index.js'));
    const sent = await verbs.add(io, { rest: [out.id, JSON.stringify(beforeYes(filled, noForks(filled)))] });
    assert.deepEqual([sent.out.state.ready, sent.out.state.level.level], [true, level], sent.text);
  });
}
