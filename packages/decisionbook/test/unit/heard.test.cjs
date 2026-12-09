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
const { yesOf, comparedUnsaid, answersYes } = require('../../core/heard.cjs');

const minuteAt = (minute) => `2026-11-02T06:${String(minute).padStart(2, '0')}:00.000Z`;
const typed = (text, minute) => ({ t: 'prompt', at: minuteAt(minute), said: keptSaid(text) });
/** A session's evidence over its prompts: the person acts through their last one. */
const heardIn = (heard, turns = []) => ({ actor: { who: 'prompt', why: 'prompt-row', at: heard.at(-1).at }, person: 'Amy', heard,
  turns: turns.map((minute) => ({ t: 'turn', at: minuteAt(minute) })) });
const PLAN = { t: 'plan', id: 'p1', title: 'Round the fee once', at: minuteAt(1) };
const yesOn = (rows, evidence, said, stand) => yesOf({ t: 'confirm', said }, evidence,
  { rows, view: foldPlan(rows), danger: [], risk: null, stand });
const yesSaid = (yes) => (yes.refused ? yes.refused[0] : [yes.said ?? null, yes.amended]);

test('a yes stands on words typed after the plan was made, and after its newest keep unless it quotes the keep itself', () => {
  const before = [typed('Yes, go ahead.', 0)];
  const after = [...before, typed('Fine. Yes, round it once.', 3)];
  assert.deepEqual([yesSaid(yesOn([PLAN], heardIn(after), 'round it once')), yesSaid(yesOn([PLAN], heardIn(after), 'go ahead'))],
    [['Yes, round it once.', []], 'said-not-theirs'], 'their whole sentence is kept; words from before the plan are no yes to it');
  const keep = { t: 'decision', key: 'fee.cap', value: '5', why: 'kept', by: 'Amy', said: 'Yes, round it once.', keeps: ['p0/fee.cap'], at: minuteAt(4) };
  const later = [...after, typed('And yes, build it.', 5)];
  assert.deepEqual([yesSaid(yesOn([PLAN, keep], heardIn(later), 'Fine')), yesSaid(yesOn([PLAN, keep], heardIn(later), 'round it once')),
    yesSaid(yesOn([PLAN, keep], heardIn(later), 'build it'))], ['said-not-theirs', ['Yes, round it once.', []], ['And yes, build it.', []]],
  'words from before the keep are no yes after it, unless they are the keep\'s own message; words typed after it are');
  assert.deepEqual(yesSaid(yesOf({ t: 'confirm', said: 'anything' }, { actor: { who: 'terminal' }, heard: null, turns: [] },
    { rows: [PLAN], view: foldPlan([PLAN]), danger: [], risk: null })), [null, []], 'at their terminal a yes covers as typed');
});

test('a yes covers what was before the person when they typed it; the yes their answers give is judged at their last message', () => {
  const note = { t: 'note', text: 'a teammate wrote this between two turns', at: minuteAt(4) };
  const heard = [typed('Yes, round it once.', 5)];
  const [shown, unshown] = [heardIn(heard, [4]), heardIn(heard, [3])].map((evidence) => yesSaid(yesOn([PLAN, { ...note, at: minuteAt(3) }, note], evidence, 'round it once')));
  assert.deepEqual([shown, unshown], [['Yes, round it once.', []], 'confirm-not-asked'], 'a record that reached the plan after the last turn was not shown');
  const stand = { at: heard.at(-1).at };
  assert.deepEqual([yesSaid(yesOn([PLAN, note], heardIn(heard, [3]), 'their answers', stand)), yesSaid(yesOn([PLAN, note], heardIn(heard, [4]), 'their answers', stand)),
    yesSaid(yesOn([PLAN, note], heardIn(heard), 'their answers', stand))], ['confirm-not-asked', [null, []], [null, []]],
  'the same check, with no words looked for: its words are their answers\'; no turn on record covers as before');
  const asked = { t: 'question', q: 'q1', text: 'Half up or half even?', decides: 'fee.rounding', at: minuteAt(2) };
  const answer = { t: 'decision', key: 'fee.rounding', value: 'half up', why: 'they said', by: 'Amy', said: 'Half up.', answers: 'q1', at: minuteAt(6) };
  const view = foldPlan([PLAN, asked, answer]);
  assert.deepEqual([answersYes(view, [answer], heardIn(heard)), answersYes(view, [{ ...answer, saidBy: 'Lee' }], heardIn(heard))],
    [{ confirm: { t: 'confirm', by: 'Amy', said: 'Half up.' }, stand }, null], 'their own answer to every blocking question; a relayed one is no yes');
});

test('a compared link is the person\'s on words typed after the line it names was written, or as typed at their terminal', () => {
  const link = { t: 'link', rel: 'compared', to: lineRef({ plan: 'p0', key: 'fee.cap', at: minuteAt(4) }), why: 'the code caps at 5', said: 'keep the cap' };
  const [early, late] = [[typed('Keep the cap.', 3)], [typed('Keep the cap.', 3), typed('Yes, keep the cap.', 5)]];
  assert.deepEqual([comparedUnsaid(link, heardIn(early))?.[0], comparedUnsaid(link, heardIn(late)), comparedUnsaid(link, { actor: { who: 'terminal' }, heard: null }),
    comparedUnsaid({ ...link, said: undefined }, { actor: { who: 'terminal' }, heard: null })?.[0]], ['said-not-theirs', null, null, 'said-not-theirs']);
});
