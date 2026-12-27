// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. Where words stand among what the person typed, read by every judgement of them (core/heard, core/whose, core/requestyes): a prompt
// row's sentences as kit reads them, the whole sentences a found place stands in, how those words are stored, the refusal of words that
// are not theirs, and THE one rule for the time a record's words must have been typed after.
const { said: { wholeOf, quotedAt } } = require('@atlasbound/kit');
const { isKeep, lineRefAt } = require('../contracts/line.cjs');
const { wordCut } = require('../base/words.cjs');
const { isAfter } = require('../base/time.cjs');
const { said: SAID_MAX } = require('../contracts/bounds.json');
const { oneAnswer } = require('./ready.cjs');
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
/** The refusal of words that are not theirs (no message of theirs here: said first). -> [code, detail] */
const unsaid = (code, heard) => [code, notSaid(code, (heard || []).length > 0)];

/** A yes in the words `said` comes after the plan's `new`, or after its newest keep unless it quotes the keep's own message (the two
 * are one answer of the person's, core/ready oneAnswer). */
function yesSince(view, said) {
  const kept = view.decisions.filter(isKeep).reduce((last, d) => (!last || isAfter(d.at, last.at) ? d : last), null);
  return kept && !oneAnswer(kept, said) ? kept.at : view.at;
}
/** THE time a record's words must have been typed after, or null where any message of the session may hold them: a link's (a
 * `compared` one is the only link judged by its words) after the line it names was written; a confirm's by yesSince; a waiver's after
 * `new`; an answer's that ends a conflict (`ended`: its lines) after its replace question. */
function sinceOf({ record, view, heard, ended = [] }) {
  if (record.t === 'link') return lineRefAt(record.to);
  if (record.t === 'confirm') return yesSince(view, theirWords(heard, record.said) ?? record.said);
  return (record.t === 'waiver' && view.at) || (ended.length > 0 && view.questions.find((q) => q.q === record.answers)?.at) || null;
}

module.exports = { unitsKept, wholeAt, foundIn, theirWords, unsaid, sinceOf };
