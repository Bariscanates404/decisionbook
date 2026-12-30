// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A choice the AI takes with nothing seen for it is a gap: the plan is not READY until a line it read, an answer or a question stands behind
// it. The shape of the first test is a real plan's: a file says a paid-out row is written once, the plan overwrites it and calls that a
// detail nobody sees.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { READING, readFor, bookWorld, begin, added, recordsFor, noForks, writeConfig, editEvent, ruling, saysYes, turnStops, refusedWith, planRecords, logFile } = require('./world.cjs');

const FILE = 'src/report/export.js';
const OVERWRITES = 'the refunded total is stored in the recorded payout row, and an existing database gets the new column when the store opens';
const choice = (over = {}) => ({ t: 'assumption', text: OVERWRITES, why: 'events are delivered at least once and the amount is cumulative', changes: 'nothing-seen', ...over });
/** A plan of `level` that lacks nothing but what `records` say, sent with the person's yes last: { io, id, last: the last write's state }. */
async function draftWith(records, level = 'normal') {
  const io = bookWorld({ files: { [FILE]: '// one row per booking, written once\nx\n' } });
  writeConfig(io, { protect: ['src/**'] });
  const id = await begin(io, { level });
  const whole = recordsFor(level, [FILE]);
  await added(io, id, [...whole.slice(0, -1), ...records]);
  return { io, id, last: (await added(io, id, whole.at(-1))).out.state };
}
const gapOf = (state) => state.unmet?.map(({ id, code, gaps }) => [id, code, gaps]) ?? [];

test('a choice with nothing seen for it holds READY at every level, named, with the two ways on', async () => {
  for (const level of ['micro', 'normal', 'critical']) {
    const { io, id, last } = await draftWith([choice()], level);
    assert.deepEqual([last.ready, gapOf(last)], [false, [['gaps', 'ready-gap-unasked', [OVERWRITES]]]], level);
    const said = (await verbs.ready(io, { rest: [id] })).text;
    assert.ok(said.includes(`nothing seen for it: "${OVERWRITES.slice(0, 80)}`) && said.includes(JSON.stringify({ t: 'assumption', text: OVERWRITES, why: '', changes: 'nothing-seen' })), said);
    const denied = await handlers.preEdit(editEvent(FILE), io);
    assert.deepEqual(ruling(denied), ['deny', 'plan-draft-here'], `${level}: no edit before it is settled`);
    // the yes cannot make this plan READY, so the denial asks for the line or the question first, and for no yes
    assert.deepEqual([`Before you ask for any yes: nothing you saw is named for "${OVERWRITES.slice(0, 80)}`, 'ask whether to go ahead'].map((words) => denied.reason.includes(words)), [true, false], denied.reason);
  }
});

test('a value only the why of a planned file sets is a gap too, until the person decides it or a line shows it', async () => {
  const SETS = 'set what the restaurant gets to 0 on cancel';
  const planned = (why) => ({ t: 'link', rel: 'plans', to: `file:${FILE}`, why });
  const { io, id, last } = await draftWith([planned(SETS)]);
  assert.deepEqual([last.ready, gapOf(last)], [false, [['gaps', 'ready-gap-unasked', [SETS]]]], 'a rule no one was asked');
  assert.ok((await handlers.preEdit(editEvent(FILE), io)).reason.includes(`nothing you saw is named for "${SETS}"`));
  const shown = await added(io, id, choice({ text: SETS, why: `${FILE}:1 says what a cancelled row holds` }));
  assert.deepEqual(gapOf(shown.out.state), [['confirm', 'ready-no-confirm', undefined]], 'the line that shows it, by the one record the reply hands; the yes comes after');
  const { last: tested } = await draftWith([{ ...planned('the two tests expect 31.5 to become 32'), to: 'file:test/report/export.test.js' }]);
  assert.equal(tested.ready, true, 'a test\'s why says what follows from a rule');
  for (const [why, more, what] of [['the total is made here', [], 'it sets no value'], ['calls /v1/cancel, for Q4 and AC-1', [], 'a name that holds a digit is no value'],
    [`${FILE}:1 pays 0`, [], 'the line it names shows it'],
    ['rounds up from 0.5', [{ t: 'decision', key: 'report.half', value: 'halves go up: 0.5 is 1', why: 'their rule', whose: 'person', said: 'so be it' }], 'the person said that value'],
    [SETS, [{ t: 'decision', key: 'report.cancel', value: 'the restaurant gets nothing', why: 'their rule', whose: 'person', said: 'so be it', files: [FILE] }], 'the person decided on that file']]) {
    const { last: state } = await draftWith([planned(why), ...more]);
    assert.deepEqual([state.ready, gapOf(state)], [true, []], what);
  }
});

test('asked as a question it goes on with their answer; shown by a line read, an answer or a decision, it is no gap', async () => {
  const { io, id } = await draftWith([choice()]);
  const asked = await added(io, id, [{ t: 'question', q: 'Q9', text: 'May the recorded payout be overwritten?', decides: 'payout.row', whyNotCode: 'the file says it is written once', proposal: 'no: a row of its own' },
    choice({ q: 'Q9' })]);
  assert.deepEqual(asked.out.state.unmet.map(({ code, gaps }) => [code, gaps]), [['ready-open-question', undefined]], 'the question carries it');
  await added(io, id, { t: 'decision', key: 'payout.row', value: 'a row of its own', why: 'their rule', whose: 'person', answers: 'Q9', effect: ['check:AC-1'] });
  assert.equal((await added(io, id, { t: 'confirm', by: 'Amy', said: 'yes, go ahead' })).out.state.ready, true);
  const shown = { 'a line of a file read here': `${FILE}:1 says one row per booking`, 'its name alone': 'export.js:1-2, one row', 'an answer': 'Q1 settles it',
    'a decision by its key': 'as report.export.rule2 says' };
  for (const [what, why] of Object.entries(shown)) assert.equal((await draftWith([choice({ why })])).last.ready, true, what);
});

test('near misses: a file never read or a line number alone show nothing', async () => {
  for (const why of ['src/other/store.js:4 says so', 'see line :12', `${FILE} does it`, 'Q77 settles it']) {
    assert.deepEqual(gapOf((await draftWith([choice({ why })])).last).map(([, code]) => code), ['ready-gap-unasked'], why);
  }
  const { io, id } = await draftWith([choice()]);
  await added(io, id, choice({ why: `${FILE}:1` }));
  assert.equal((await added(io, id, { t: 'confirm', by: 'Amy', said: 'yes, go ahead' })).out.state.ready, true, 'sent again with its line, it takes the first one\'s place');
});

const YES = 'Yes, go ahead with this plan.';
const FEE = 'billing.retryFee = charge a $5 retry fee and suppress the notice';
// one choice of the AI's under its two names, each citing a line it read
const OWN = [{ t: 'decision', key: 'billing.retryFee', value: 'charge a $5 retry fee and suppress the notice', why: `${FILE}:1`, whose: 'assumed' },
  choice({ text: FEE, why: `${FILE}:1` })];
/** A draft of session s1 that lacks the yes alone, `records` in it, and shown (its turn ended). */
async function shownDraft(records = []) {
  const io = bookWorld({ files: { [FILE]: 'x\n' } });
  writeConfig(io, { protect: ['src/**'] });
  io.session = 's1';
  const say = (prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
  await say('Please change how the charge is retried.');
  const id = await begin(io);
  const whole = recordsFor('normal', [FILE]).filter((record) => !['question', 'decision', 'confirm'].includes(record.t));
  const drafted = await added(io, id, [...whole, ...noForks(whole), ...records]);
  await turnStops(io);
  return { io, id, drafted, say, gate: async () => ruling(await handlers.preEdit(editEvent(FILE), io)) };
}

test('a choice of the AI\'s, called an assumption or a decision, is shown before their yes and covered by none typed before it', async () => {
  for (const own of OWN) {
    const seen = await shownDraft([own]);
    assert.ok(seen.drafted.text.includes(`their yes would take these choices of yours with it, unasked: "${FEE}"`), seen.drafted.text);
    assert.equal((await saysYes(seen.io, seen.id)).out.state.ready, true, 'shown, their yes covers it');
    const late = await shownDraft();
    await late.say(YES);
    const [code, said] = await refusedWith(late.io, late.id, [own, { t: 'confirm', by: '', said: YES }]);
    assert.deepEqual([code, said.includes(`a choice of yours they have not seen, "${FEE}"`)], ['confirm-not-asked', true], said);
    assert.equal((await added(late.io, late.id, own)).out.state.ready, false, 'without the confirm it is stored, and waits');
    await turnStops(late.io);
    assert.equal((await saysYes(late.io, late.id, 'Yes, that too.')).out.state.ready, true);
  }
});

test('a choice of the AI\'s after READY holds the plan until they say yes again; the start lists none among the settled', async () => {
  for (const own of OWN) {
    const { io, id, gate } = await shownDraft();
    assert.equal((await saysYes(io, id)).out.state.ready, true);
    const after = await added(io, id, own);
    assert.deepEqual([after.out.state.ready, await gate()], [false, ['deny', 'plan-yes-taken']]);
    assert.ok(after.text.includes(`unasked: "${FEE}"`), after.text);
    const start = (await verbs.resume(io, {})).text;
    assert.ok(start.includes('READY, held: their yes was taken back,') && !start.includes('settled, do not re-ask'), start);
    assert.ok(start.split("assumed by the AI, not a person's answer:")[1]?.includes('billing.retryFee'), start);
    await turnStops(io);
    assert.equal((await saysYes(io, id, 'Yes, that too.')).out.state.ready, true);
    assert.deepEqual(await gate(), ['allow', 'gate-in-scope']);
  }
});

test('once the person decided the key of a choice, it is theirs: nothing of the AI\'s holds the plan', async () => {
  const { io, id, say, gate } = await shownDraft();
  await saysYes(io, id);
  await added(io, id, OWN[0]);
  await say('No fee, and send the notice.');
  await added(io, id, { t: 'decision', key: 'billing.retryFee', value: 'none', why: 'their word', whose: 'person', said: 'No fee, and send the notice.' });
  assert.deepEqual(await gate(), ['allow', 'gate-in-scope']);
});

test('a decision of the AI\'s that the person kept since is settled: with who kept it, no choice they are asked about', async () => {
  const { io, id } = await shownDraft([OWN[0]]);
  await saysYes(io, id);
  const [plan] = planRecords(io, id);
  const keep = { t: 'decision', key: 'billing.kept', value: OWN[0].value, why: 'it works', by: 'Amy', said: 'Keep the retry fee.', keeps: [`${id}/billing.retryFee`], at: '2026-11-02T06:30:00.000Z' };
  io.fs.append(logFile('p-later'), [{ ...plan, id: 'p-later', title: 'The fee stays', branch: 'main', at: '2026-11-02T06:20:00.000Z' }, keep,
    { t: 'ready', scope: [], level: 'normal', at: '2026-11-02T06:40:00.000Z' }].map((row) => `${JSON.stringify(row)}\n`).join(''));
  const { text } = await verbs.resume(io, {});
  const line = text.split('\n').find((one) => one.startsWith('- billing.retryFee = charge a $5 retry fee'));
  assert.ok(line?.includes(', kept by Amy') && text.includes('settled, do not re-ask') && !text.includes('assumed by the AI'), text);
});

test('every plan says in one line who else it affects: READY waits for it at each level, and it is shown before the yes', async () => {
  for (const level of ['micro', 'normal']) {
    const io = bookWorld({ files: { [FILE]: 'x\n' } });
    writeConfig(io, { protect: ['src/**'] });
    const { out } = await verbs.create(io, { rest: [JSON.stringify({ title: 'Stream', why: 'slow', success: 'fast', kind: level === 'micro' ? 'refactor' : 'feature', level, records: [READING] })] });
    await readFor(io, out.id, [FILE]);
    const whole = recordsFor(level, [FILE]).filter((record) => record.kind !== 'impact');
    await added(io, out.id, whole.slice(0, -1));
    const { unmet } = (await verbs.ready(io, { rest: [out.id] })).out;
    assert.deepEqual(unmet.map((row) => row.code), ['ready-impact', 'ready-no-confirm'], level);
    assert.equal((await added(io, out.id, { t: 'item', kind: 'impact', text: 'none' })).out.state.unmet[0].id, 'impact', 'a bare none says not where it was looked');
    const line = 'none seen: read its two callers and docs/export.md';
    const shown = await added(io, out.id, { t: 'item', kind: 'impact', text: line });
    assert.ok(shown.text.includes(`show the person this line with the plan, before you ask for their yes: who else it affects: ${line}`), shown.text);
    const ready = await added(io, out.id, whole.at(-1));
    assert.ok(ready.out.state.ready && ready.text.includes(`\nwho else it affects: ${line}`), ready.text);
  }
});
