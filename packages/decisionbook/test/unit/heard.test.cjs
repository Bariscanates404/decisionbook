// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The person's words, pure (core/heard): the one rule for the time a record's words must have been typed after, on each of its routes
// (a yes, a yes beside a keep, a `compared` link), and the one judgement of a yes, a sent one's and the one their answers give.
const test = require('node:test');
const assert = require('node:assert/strict');
const { lineRef } = require('../../contracts/line.cjs');
const { keptSaid } = require('../../base/words.cjs');
const { foldPlan } = require('../../core/fold.cjs');
const { yesOf, comparedUnsaid } = require('../../core/heard.cjs');

const minuteAt = (minute) => `2026-11-02T06:${String(minute).padStart(2, '0')}:00.000Z`;
const typed = (text, minute) => ({ t: 'prompt', at: minuteAt(minute), said: keptSaid(text) });
/** A session's evidence over its prompts: the person acts through their last one. */
const heardIn = (heard, turns = []) => ({ actor: { who: 'prompt', why: 'prompt-row', at: heard.at(-1).at }, person: 'Amy', heard,
  turns: turns.map((minute) => ({ t: 'turn', at: minuteAt(minute) })) });
const PLAN = { t: 'plan', id: 'p1', title: 'Round the fee once', at: minuteAt(1) };
const yesOn = (rows, evidence, said) => yesOf({ t: 'confirm', said }, evidence, { rows, view: foldPlan(rows), danger: [], risk: null });
const yesSaid = (yes) => (yes.refused ? yes.refused[0] : [yes.said ?? null, yes.amended]);

test('a yes stands on words typed after the plan was made, and after its last decision of theirs', () => {
  const before = [typed('Yes, go ahead.', 0)];
  const after = [...before, typed('Fine. Yes, round it once.', 3)];
  assert.deepEqual([yesSaid(yesOn([PLAN], heardIn(after), 'round it once')), yesSaid(yesOn([PLAN], heardIn(after), 'go ahead'))],
    [['Yes, round it once.', []], 'said-not-theirs'], 'their whole sentence is kept; words from before the plan are no yes to it');
  const keep = { t: 'decision', key: 'fee.cap', value: '5', why: 'kept', by: 'Amy', said: 'Yes, round it once.', keeps: ['p0/fee.cap'], at: minuteAt(4) };
  const later = [...after, typed('And yes, build it.', 5)];
  assert.deepEqual([yesSaid(yesOn([PLAN, keep], heardIn(later), 'Fine')), yesSaid(yesOn([PLAN, keep], heardIn(later), 'round it once')),
    yesSaid(yesOn([PLAN, keep], heardIn(later), 'build it'))], ['confirm-with-decision', 'confirm-with-decision', ['And yes, build it.', []]],
  'no word of the keep\'s own message is the yes, nor any before it; words typed after it are');
  assert.deepEqual(yesSaid(yesOf({ t: 'confirm', said: 'anything' }, { actor: { who: 'terminal' }, heard: null, turns: [] },
    { rows: [PLAN], view: foldPlan([PLAN]), danger: [], risk: null })), [null, []], 'at their terminal a yes covers as typed');
});

test('a message that decides is no yes: an answer or a rule stated unasked, only a message after its record holds the yes', () => {
  const ask = { t: 'question', q: 'Q1', text: 'Half up or half even?', decides: 'fee.rounding', at: minuteAt(2) };
  const answer = (said, minute, over = {}) => ({ t: 'decision', key: 'fee.rounding', value: 'half up', why: 'they said', by: 'Amy', said, answers: 'Q1',
    at: minuteAt(minute), ...over });
  const heard = [typed('Looks right. Yes.', 3), typed('Half up. Go ahead with the plan.', 5), typed('Yes.', 8)];
  const yes = (decision, said, upTo) => yesSaid(yesOn([PLAN, ask, decision], heardIn(heard.slice(0, upTo)), said));
  assert.deepEqual([yes(answer('Half up.', 6), 'Go ahead with the plan', 2), yes(answer('Half up.', 6), 'Looks right', 2), yes(answer('Half up.', 6), 'Yes.', 3)],
    ['confirm-with-decision', 'confirm-with-decision', ['Yes.', []]]);
  const stated = answer('Half up.', 6, { answers: undefined });
  assert.deepEqual([yes(stated, 'Go ahead with the plan', 2), yes(stated, 'Yes.', 3), yes({ ...stated, stated: true }, 'Go ahead with the plan', 2)],
    ['confirm-with-decision', ['Yes.', []], ['Go ahead with the plan.', []]], 'with no question asked too; what the task message stated was in the plan they saw');
  assert.deepEqual([yes(answer('Yes.', 4), 'Yes.', 3), yes(answer('Yes.', 9), 'Yes.', 3)], [['Yes.', []], 'confirm-with-decision'],
    'one word typed twice is two messages, once the answer is on record before the second');
  assert.deepEqual([yes(answer('Half up.', 6, { by: 'ai', said: undefined }), 'Go ahead with the plan', 2),
    yes(answer('Lee said half up.', 6, { saidBy: 'Lee', source: 'https://example.com/issues/1' }), 'Go ahead with the plan', 2)],
  ['confirm-not-asked', 'confirm-with-decision'], 'the AI\'s own answer is a choice they never saw; one read elsewhere decides');
});

test('a yes that names an answer on record covers it; one that gives the answer itself is refused, in English and Turkish', () => {
  const ask = { t: 'question', q: 'Q1', text: 'What does an unknown coupon give?', decides: 'coupon.unknown', to: 'Bora', at: minuteAt(2) };
  const took = (said, minute) => ({ t: 'decision', key: 'coupon.unknown', value: '0, as Bora answered', why: 'his answer', by: 'Amy', said, answers: 'Q1', at: minuteAt(minute) });
  for (const [take, yes] of [['Did Bora answer? Take it and fix it.', 'No commit, I approve, fix it as Bora said.'],
    ['Bora cevapladı mı? Cevabı al, düzeltmeyi yap.', 'Commit yok, onaylıyorum, Bora\'nın dediği gibi düzelt.']]) {
    const heard = heardIn([typed(take, 3), typed(yes, 5)]);
    assert.deepEqual(yesSaid(yesOn([PLAN, ask, took(take, 4)], heard, yes)), [yes, []]);
    assert.equal(yesSaid(yesOn([PLAN, ask, took(yes, 6)], heard, yes)), 'confirm-with-decision', 'the answer is on record only by the words of the yes');
  }
});

test('words of theirs that say no yes are none, whatever the AI took them for: a rule, a question, a wait', () => {
  const said = (text) => yesSaid(yesOn([PLAN], heardIn([typed(text, 3)]), text));
  for (const text of ['Half values go up, only the grand total is rounded.', 'Yarım değerler yukarı (half up) olsun, yalnız genel toplam yuvarlansın, ara değerler yuvarlanmasın.', '切り上げでお願いします。',
    'What does it change?', 'Emma decides that.', 'Not yet.']) assert.equal(said(text), 'confirm-no-yes', text);
  for (const text of ['Yes.', 'It is what I meant, go ahead.', 'Evet, başla.', 'Hepsi olur, devam et.', 'はい、進めてください。', 'Ja, mach weiter.']) assert.deepEqual(said(text), [text, []]);
});

test('a yes covers what was before the person when they typed it: a record written after the last turn was not shown', () => {
  const note = { t: 'note', text: 'a teammate wrote this between two turns', at: minuteAt(4) };
  const heard = [typed('Yes, round it once.', 5)];
  const [shown, unshown] = [heardIn(heard, [4]), heardIn(heard, [3])].map((evidence) => yesSaid(yesOn([PLAN, { ...note, at: minuteAt(3) }, note], evidence, 'round it once')));
  assert.deepEqual([shown, unshown, yesSaid(yesOn([PLAN, note], heardIn(heard), 'round it once'))],
    [['Yes, round it once.', []], 'confirm-not-asked', ['Yes, round it once.', []]], 'no turn on record covers as before');
});

test('a compared link is the person\'s on words typed after the line it names was written, or as typed at their terminal', () => {
  const link = { t: 'link', rel: 'compared', to: lineRef({ plan: 'p0', key: 'fee.cap', at: minuteAt(4) }), why: 'the code caps at 5', said: 'keep the cap' };
  const [early, late] = [[typed('Keep the cap.', 3)], [typed('Keep the cap.', 3), typed('Yes, keep the cap.', 5)]];
  assert.deepEqual([comparedUnsaid(link, heardIn(early))?.[0], comparedUnsaid(link, heardIn(late)), comparedUnsaid(link, { actor: { who: 'terminal' }, heard: null }),
    comparedUnsaid({ ...link, said: undefined }, { actor: { who: 'terminal' }, heard: null })?.[0]], ['said-not-theirs', null, null, 'said-not-theirs']);
});
