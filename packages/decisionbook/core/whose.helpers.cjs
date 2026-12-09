// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/whose's helper module: a decision as its sender claims it, read where a record is taken and where a call's draft is put
// to the person; and the AI's `by`.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { otherOf } = require('../contracts/line.cjs');
const { WORDS } = require('../contracts/codes.cjs');

const AI = 'ai'; // the AI's `by`, and why a record is not the person's: an AI's own
/** A decision as its sender states whose words it holds: `whose` (the person, a teammate by name, `assumed`: the AI's own) is the one way
 * in, never a `by` or `saidBy` it wrote; an answer takes from its question what it leaves out (key, a why naming it, the proposal as its
 * value). -> the record as judged (`by`: the AI's or claimed as the person's; `saidBy`: the teammate) | null: no `whose` */
function claimed({ whose, ...sent }, person, view) {
  if (typeof whose !== 'string' || !whose.trim()) return null;
  const asked = view.questions.find((q) => q.q === sent.answers);
  const word = whose.trim().toLowerCase();
  const other = !WORDS.whose.person.includes(word) && otherOf({ saidBy: whose }, person) ? whose.trim() : undefined;
  const taken = asked && { key: asked.decides, why: filled(WORDS.answerWhy, asked) };
  return { ...taken, ...(asked?.proposal && { value: asked.proposal }), ...sent,
    by: WORDS.whose.assumed.includes(word) ? AI : '', saidBy: WORDS.whose.assumed.includes(word) ? undefined : other };
}

module.exports = { claimed, AI };
