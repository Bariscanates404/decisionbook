// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Which of a plan's questions each reader still counts: one of every state (answered, waiting, put off, put off with an assumption standing
// in for it; asked of the person or parked with a teammate; blocking or not), and beside it what every reader makes of the same plan, as a
// draft, as normal work already READY and as critical work already READY.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers, answers } = require('@atlasbound/decisionbook');
const { bookWorld, logFile, wire, writeConfig, editEvent, sentBy, stepRows, textOf, starting, committedAs, onSecond, BOUND } = require('./world.cjs');

const FILE = 'src/report/export.js';
const ID = 'p-asks';
const EMMA = { to: 'Emma (BA)', source: 'the issue: "the rules are hers"' };
const askedAs = (q, more = {}) => ({ t: 'question', q, text: `what holds for ${q}?`, decides: `export.${q}`, whyNotCode: 'a product rule', at: onSecond(10), ...more });
const putOff = (q) => ({ t: 'later', answers: q, by: 'Amy', said: 'We talk about it later.', at: onSecond(20) });
const stands = (q) => ({ t: 'assumption', q, text: `the default of ${q}`, why: 'it goes on', at: onSecond(21) });
const ASKED = [askedAs('parked', EMMA), askedAs('parkedOff', EMMA), askedAs('parkedAssumed', EMMA), askedAs('waits'), askedAs('off'), askedAs('assumed'), askedAs('done'), askedAs('free', { blocking: false }),
  askedAs('freeAssumed', { blocking: false }), ...['off', 'assumed', 'freeAssumed', 'parkedOff', 'parkedAssumed'].map(putOff),
  ...['assumed', 'freeAssumed', 'parkedAssumed'].map(stands),
  { t: 'decision', key: 'export.done', value: 'yes', why: 'their rule', by: 'Amy', said: 'yes', answers: 'done', effect: [`file:${FILE}`], at: onSecond(22) }];
const IDS = ASKED.filter((record) => record.t === 'question').map(({ q }) => q);
const HEAD = { t: 'plan', schema: 'decisionbook-record/1', id: ID, branch: 'feat/export', head: 'h0', title: 'Export rows', why: 'large exports time out',
  success: 'it finishes', kind: 'feature', at: onSecond(1) };
const PLANNED = [{ t: 'link', rel: 'plans', to: `file:${FILE}`, why: 'the export', at: onSecond(2) },
  { t: 'item', kind: 'no-fork', text: 'read whole: nothing else is open', file: FILE, at: onSecond(2) }];

/** A world whose one plan at `level` holds the questions of ASKED (`only`: these), a draft or (`ready`) asked after it went READY. */
function askedPlan(level, { ready = false, only = IDS, more = [], branch = HEAD.branch } = {}) {
  const frozen = ready ? [{ t: 'confirm', by: 'Amy', said: 'yes, go ahead', at: onSecond(3) }, { t: 'ready', head: 'h0', scope: [FILE], level, at: onSecond(4),
    ...BOUND }] : [];
  const io = bookWorld({ files: { [FILE]: 'a\n', [logFile(ID)]: `${[{ ...HEAD, level, branch }, ...PLANNED, ...frozen,
    ...ASKED.filter((record) => only.includes(record.q ?? record.answers)), ...more].map(wire).join('\n')}\n` } });
  writeConfig(io, { protect: ['src/**'], ...(level === 'critical' && { method: { default: 'standard' } }) });
  return io;
}
/** The questions a text names, each as the readers write one: its id, then its words. */
const questionsNamed = (text) => IDS.filter((q) => String(text).includes(`${q}: what holds for ${q}?`));
/** What every reader makes of the plan of `io`. */
async function readings(io) {
  const show = (await verbs.show(io, { rest: [ID] })).out.questions;
  const rows = (await verbs.inbox(io, {})).out.here;
  const [plan] = await answers.plans(io);
  const denied = await handlers.preEdit(editEvent(FILE), io);
  const asked = await verbs.ready(io, { rest: [ID] });
  const start = textOf(await handlers.session(starting('s2'), io));
  const said = await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's2', prompt: 'ok' }, io);
  return { answered: show.filter((q) => q.answered).map(({ q }) => q), later: show.filter((q) => q.later).map(({ q }) => q),
    assumed: show.filter((q) => q.assumed).map(({ q }) => q), inbox: rows.filter((r) => r.waits === 'question').map((r) => r.q),
    inboxParked: rows.filter((r) => r.waits === 'parked').map((r) => r.q), plansOpen: plan.open.map((line) => line.split(':')[0]), plansUnmet: plan.unmet,
    gate: [denied.verdict, denied.code, ...questionsNamed(denied.reason)], gateAsks: stepRows(io, 'decisionbook.gate').at(-1).n.asks ?? 0,
    unmet: asked.out.unmet.map((row) => row.code), handed: (sentBy(asked.text, `add ${ID}`) ?? []).map((record) => record.answers ?? record.t),
    waiting: asked.out.unmet.find((row) => row.id === 'answers')?.waiting ?? null, start: questionsNamed(start), whose: (said.say ?? []).map((one) => one.key) };
}

const PUT_OFF = ['parkedOff', 'parkedAssumed', 'off', 'assumed', 'freeAssumed'];
const STANDS = ['parkedAssumed', 'assumed', 'freeAssumed']; // an assumption stands in for it, but in critical work
const CLOSED_BY = ['parkedOff', 'parkedAssumed', 'waits', 'off', 'assumed', 'freeAssumed'];
const PARKED = ['parked', 'parkedOff', 'parkedAssumed'];
const OWN = ['waits', 'off', 'assumed', 'free', 'freeAssumed']; // asked of the person, and not answered
const asOwn = ({ handed, unmet, ...rest }) => ({ ...rest, handed: handed.filter((one) => IDS.includes(one)), open: unmet.includes('ready-open-question') });
/** What closing the plan of `io` once its work is committed is refused with: the questions the refusal names; null: it closed. */
async function closeNames(io, flags = {}) {
  committedAs(io, 'c1', 'b\n', FILE);
  return verbs.close(io, { rest: [ID], flags }).then(() => null, (err) => [err.code, ...questionsNamed(err.message)]);
}

test('of a draft\'s questions each reader counts its own: what the person is asked, what holds READY, what is shown open', async () => {
  const same = { answered: ['done'], later: PUT_OFF, inbox: OWN, inboxParked: PARKED, plansOpen: ['waits', 'off', 'assumed'], open: true, whose: ['decisionbook.answers'] };
  const { plansUnmet: lacks, ...normal } = asOwn(await readings(askedPlan('normal')));
  assert.deepEqual(normal, { ...same, assumed: STANDS, handed: ['waits', 'off', 'free'], waiting: ['waits', 'off', 'free'], gateAsks: 2,
    gate: ['deny', 'plan-draft-here', 'waits', 'off', 'free'], start: ['waits', 'off', 'free'] }, 'one parked with a teammate is theirs to answer: the person is not asked');
  assert.ok(lacks.includes('ready-open-question') && lacks.includes('ready-no-confirm'), 'a draft is counted with every row it lacks');
  const { plansUnmet, ...critical } = asOwn(await readings(askedPlan('critical')));
  assert.deepEqual(critical, { ...same, assumed: [], handed: OWN, waiting: OWN, gateAsks: 3, gate: ['deny', 'plan-draft-here', ...OWN], start: OWN },
    'critical work goes on with no assumption: each one put off waits');
  assert.ok(plansUnmet.includes('ready-open-question'));
});

test('a blocking question asked after READY holds the edit until answered; one put off in critical work alone, and every close', async () => {
  const same = { answered: ['done'], later: PUT_OFF, inbox: OWN, inboxParked: PARKED, plansOpen: ['waits', 'off', 'assumed'], plansUnmet: ['ready-open-question'],
    gateAsks: 0, open: true, waiting: null, start: OWN, whose: ['decisionbook.answers'] };
  const normal = askedPlan('normal', { ready: true });
  assert.deepEqual(asOwn(await readings(normal)), { ...same, assumed: STANDS, handed: ['waits'], gate: ['deny', 'ready-open-question', 'waits'] });
  const critical = askedPlan('critical', { ready: true });
  assert.deepEqual(asOwn(await readings(critical)), { ...same, assumed: [], handed: ['waits', 'off', 'assumed'], gate: ['deny', 'ready-open-question', 'waits', 'off', 'assumed'] });
  for (const io of [normal, critical]) assert.deepEqual(await closeNames(io, { subject: 'the rows' }), ['ready-open-question', ...CLOSED_BY]);
});

test('a question that holds no close still asks the closer what shipped, a parked one too; an answered one asks nothing', async () => {
  for (const q of ['free', 'parked']) {
    const io = askedPlan('normal', { ready: true, only: [q] });
    assert.deepEqual([(await closeNames(io))?.[0], await closeNames(io, { subject: 'the rows' })], ['plan-close-subject', null], q);
  }
  assert.equal(await closeNames(askedPlan('normal', { ready: true, only: ['done'] })), null);
});

test('the yes is handed to fill where no question waits for the person: beside one parked with a teammate or gone on with', async () => {
  const handsYes = async (only) => (await readings(askedPlan('normal', { only }))).handed.includes('confirm');
  assert.deepEqual([await handsYes(['parked']), await handsYes(STANDS), await handsYes(['free']), await handsYes(['off'])], [true, true, false, false]);
});

test('the rule of whose words count goes with each message while any question is unanswered, parked or gone on with too', async () => {
  const ruled = async (only) => (await readings(askedPlan('normal', { ready: true, only }))).whose;
  assert.deepEqual([await ruled(['parked']), await ruled(['assumed']), await ruled(['done'])], [['decisionbook.answers'], ['decisionbook.answers'], []]);
});

test('one put off holds the close until the person\'s own later words: an answer read elsewhere, or asking anew, ends nothing', async () => {
  const closes = (more) => closeNames(askedPlan('normal', { ready: true, only: ['off'], more }), { subject: 'the rows' });
  const answer = { t: 'decision', key: 'export.off', value: 'no', why: 'their rule', by: 'Amy', said: 'No.', answers: 'off', effect: [`file:${FILE}`], at: onSecond(30) };
  assert.deepEqual(await closes([{ ...answer, saidBy: 'Emma (BA)', source: 'docs/rules.md' }]), ['ready-open-question', 'off']);
  assert.equal(await closes([answer]), null);
  const anew = { ...askedAs('off', { blocking: false }), text: 'and what holds for off?', at: onSecond(30) };
  assert.equal((await closes([anew]))?.[0], 'ready-open-question', 'asked anew, not blocking: still theirs to answer');
  const shown = async (more) => (({ answered, later, assumed }) => [answered, Boolean(later), Boolean(assumed)])(
    (await verbs.show(askedPlan('normal', { only: ['off'], more: [stands('off'), anew, ...more] }), { rest: [ID] })).out.questions[0]);
  const again = { ...putOff('off'), at: onSecond(31) };
  assert.deepEqual([await shown([{ ...stands('off'), at: onSecond(31) }]), await shown([again]), await shown([again, { ...stands('off'), at: onSecond(32) }])],
    [[false, false, false], [false, true, false], [false, true, true]], 'words and an assumption of the question as it was say nothing of the one asked anew');
});

test('the pack shows an assumption until a person answers its question, and again once that is asked anew', async () => {
  const shows = async (only, more = []) => (await verbs.pack(askedPlan('normal', { ready: true, only, more, branch: 'feat/earlier' }), { rest: [FILE] })).text.includes('the default of');
  const later = { ...stands('done'), at: onSecond(23) };
  assert.deepEqual([await shows(['assumed']), await shows(['done'], [later]), await shows(['done'], [later, { ...askedAs('done'), text: 'and what holds for done?', at: onSecond(30) }])],
    [true, false, true]);
});

test('a READY plan is counted with what holds it, by the gate\'s own codes: a conflict too', async () => {
  const line = (value, second, more = {}) => ({ t: 'decision', key: 'export.row', value, why: 'their rule', by: 'Amy', said: value, at: onSecond(second), ...more });
  const io = askedPlan('normal', { ready: true, only: [], more: [line('one', 40), line('two', 41, { revises: [] })] }); // a merge kept both lines
  assert.deepEqual((await answers.plans(io)).map((plan) => plan.unmet), [['plan-conflict']]);
});
