// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. Where words stand among what the person typed, read by every judgement of them (core/heard, core/whose, core/agreement): a prompt
// row's sentences as kit reads them, the whole sentences a found place stands in, how those words are stored, THE one reading of a yes
// among them, the refusal of words that are not theirs, and THE one rule for the time a record's words must have been typed after.
const { said: { wholeOf, quotedAt, sentencesOf, saysYes } } = require('@atlasbound/kit');
const { isTheirs, lineRefAt, questionState } = require('../contracts/line.cjs');
const { wordCut } = require('../base/words.cjs');
const { isAfter } = require('../base/time.cjs');
const { said: SAID_MAX } = require('../contracts/bounds.json');
const { notSaid } = require('./text/refused.cjs');

/** A prompt row's kept sentences ([text, head, lead, gap], base/words keptSaid) as kit's units. */
const unitsKept = (said) => (said || []).map(([text, head = '', lead = '', gap = ' ']) => ({ text: String(text), head, lead, gap }));
/** The whole sentences a found place (`place`: the first, unless named) stands in. */
const wholeAt = (found, place = found.places[0]) => wholeOf(found.units, place);

/** The newest of the person's prompt rows (after `since`) that holds `said`: { at, units, places } (where kit finds it), or null. */
const foundIn = (heard, said, since = null) => (heard || []).filter((row) => !since || isAfter(row.at, since))
  .map((row) => ({ at: row.at, units: unitsKept(row.said) })).map((m) => ({ ...m, places: quotedAt(said, m.units) }))
  .findLast((m) => m.places.length > 0) ?? null;
/** `said` as it is stored: the whole sentences of the person's message here (after `since`) it stands in (at `place`); else null. */
function theirWords(heard, said, since = null) {
  const found = foundIn(heard, said, since);
  return found && wordCut(wholeAt(found), SAID_MAX);
}
/** THE one reading of a yes: `said` as words of a message the person typed after `since`, whole sentences -> { at, said, isYes: whether
 * they hold one (kit saysYes) }; null: no such message holds them. What the yes is to is their own AI's to say, never read here. */
function yesTyped(heard, said, since) {
  const typed = typeof said === 'string' ? foundIn(heard, said, since) : null;
  const whole = typed && wholeAt(typed);
  return typed && { at: typed.at, said: whole, isYes: saysYes(sentencesOf(whole)) };
}
/** The refusal of words that are not theirs (no message of theirs here: said first). -> [code, detail] */
const unsaid = (code, heard) => [code, notSaid(code, (heard || []).length > 0)];

/** The time a yes is typed after, once they saw the plan so: its `new`, the last decision of a person it recorded (one stated before the
 * plan was in it), the last assumption standing in for a question they put off (but by a message that says to begin: `start`). */
const yesSince = (view) => [...view.decisions.filter((d) => isTheirs(d) && !d.stated),
  ...view.questions.map((q) => questionState(view, q)).filter(({ later }) => !later?.start).flatMap(({ assumed }) => assumed ?? [])]
  .map((record) => record.at)
  .reduce((last, at) => (isAfter(at, last) ? at : last), view.at);
/** THE time a record's words must have been typed after, or null where any message of the session may hold them: a link's (a
 * `compared` one is the only link judged by its words) after the line it names was written; a waiver's after `new`; an answer's that ends a
 * conflict (`ended`: its lines) after its replace question. A confirm's: yesSince. */
function sinceOf({ record, view, ended = [] }) {
  if (record.t === 'link') return lineRefAt(record.to);
  return (record.t === 'waiver' && view.at) || (ended.length > 0 && view.questions.find((q) => q.q === record.answers)?.at) || null;
}

module.exports = { unitsKept, wholeAt, foundIn, theirWords, yesTyped, unsaid, sinceOf, yesSince };
