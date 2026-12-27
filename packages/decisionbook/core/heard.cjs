// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE person's words, one owner: where a record's quoted words stand (typed here, after what; or read at `source`), the whole
// sentences kept, when typed, and what their yes covers (ADR I-13, "What a yes covers"). Every judgement reads one evidence record
// (steps/heard): { actor, heard, turns, allowed }. Whose a record is and the lines it must place: core/whose.
const { person: { saidAfter, isAiName }, said: { sentencesOf, quotedAt, wholeOf, voicedBy, putsOff },
  text: { lines: { filled } } } = require('@atlasbound/kit');
const { saidOf, personSigned, otherOf, conflictsIn, namedInConflict } = require('../contracts/line.cjs');
const { wordCut, sameWords } = require('../base/words.cjs');
const { isAfter } = require('../base/time.cjs');
const { said: SAID_MAX } = require('../contracts/bounds.json');
const { WORDS } = require('../contracts/codes.cjs');
const { foldPlan, planChange, scopeOf } = require('./fold.cjs');
const { grownSince } = require('./level.cjs');
const { allAnswered, answersKeep } = require('./ready.cjs');
const { notSaid, refusedRefs, yesOutgrown, yesUnseen, yesUnshown } = require('./text/refused.cjs');
const { unproven } = require('./text/whose.cjs');
const { requestYes } = require('./agreement.cjs');
const { wholeAt, foundIn, theirWords, unsaid, sinceOf } = require('./typed.cjs');

const NOT_THEIRS = 'said-not-theirs'; // a record made as the person's whose words they did not type in this session
const UNASKED = 'conflict-unasked'; // an answer ending a conflict that no question on record showed the person before they typed it
const UNPROVEN = 'said-unproven'; // someone's words the person did not type, which the product could not read where the record says
const NOT_ASKED = 'confirm-not-asked'; // a confirm that is no yes of the person's
const UNSEEN = ['amend', 'task', 'check']; // the plan's goal, tasks and checks: a yes covers them only once the person saw them

/** Why `said` is not where the product read the record's source itself (`read`: { text } | { unread: why }), or null where it is. */
const notRead = (read, said) => (!read && 'no-source') || read.unread
  || (quotedAt(said, sentencesOf(read.text)).length ? null : 'not-there');
/** The whole sentences of the source the words stand in, as stored. */
function sourceWords(read, said) {
  const units = sentencesOf(read.text);
  return wordCut(wholeOf(units, quotedAt(said, units)[0]), SAID_MAX);
}

/** Where typed words (`found`) stand: a teammate's by format or the person's Allow (`allowed`); else the person's own, the whole
 * sentence. No format names them: only a quote of whole sentences is put to the person (`asks`: whom); a part proves nothing. */
function typedAs({ record, person, allowed = [] }, found, other) {
  const voiced = other ? found.places.find((place) => voicedBy(found.units, place, other)) : undefined;
  const whole = wholeAt(found, voiced);
  const said = wordCut(whole, SAID_MAX);
  const asks = !voiced && sameWords(whole, saidOf(record)) && other;
  const allow = asks && allowed.find((one) => one.items.some((item) => item.who === other && item.said === said));
  const theirs = voiced || allow ? other : undefined;
  return { by: person, said, saidBy: theirs, source: theirs && WORDS.saidInSession, words: saidOf(record),
    asks, ...(allow && { confirmed: filled(WORDS.whoseConfirmed, allow) }) };
}

/** Words found nowhere the record may stand on: typed before the question that ends a conflict, else not theirs, or not read. */
const unfound = ({ record, heard, ended }, other, why) => (ended.length && theirWords(heard, saidOf(record)) !== null
  && refusedRefs(UNASKED, ended))
  || (other ? [UNPROVEN, unproven(why, { who: other, source: record.source, heard })] : unsaid(NOT_THEIRS, heard));

/** THE one judgement of a record made as a human's in a session: where its quoted words stand (typed here, or read at the record's
 * source). -> { by, said, saidBy?, source?, words?, read?, asks? } | { refused: [code, detail, ask?] } */
function heldAs(ask) {
  const { record, heard, since, person, read } = ask;
  const other = otherOf(record, person);
  const found = foundIn(heard, saidOf(record), since);
  const typed = found && typedAs(ask, found, other);
  const why = other && notRead(read, saidOf(record));
  const atSource = other && !why && { by: person, said: sourceWords(read, saidOf(record)), saidBy: other, source: record.source,
    read: true };
  return (typed?.saidBy && typed) || atSource || typed || { refused: unfound(ask, other, why) };
}

/** `sent` with the conflict lines its record's answer ends (`ended`) and the time its words must come after (`since`). */
function withSince(sent) {
  const ended = [...new Set(conflictsIn(namedInConflict(sent.record, sent.decisions)).flatMap((conflict) => conflict.refs))];
  return { ...sent, ended, since: sinceOf({ ...sent, ended }) };
}

/** When typed words stand: `fresh`, after `new`; a decision no question asked, on words from before the plan, is `stated`: it locks its
 * key only once the person's yes comes after it (contracts/line locksKey). */
function typedWhen({ heard, view, record }, words) {
  if (words === undefined) return {};
  const fresh = theirWords(heard, words, view.at) !== null;
  return { fresh, ...(!fresh && record.t === 'decision' && !record.answers && { stated: true }) };
}
/** Whether an act only the person gives (set aside, put off) is theirs: at their terminal, or on their own words of this session, which
 * put off what they are said to (kit putsOff). */
function saidOwn({ actor, record, heard }) {
  if (actor.who === 'terminal') return true;
  const words = isAiName(record.by) ? null : theirWords(heard, saidOf(record));
  return words !== null && (record.t !== 'later' || sentencesOf(words).some(({ text }) => putsOff(text)));
}
const OWN = { aside: 'aside-not-asked', later: 'later-not-said' }; // the records only the person gives, each with its refusal
const isOwnAct = (record) => Object.hasOwn(OWN, record.t);
/** A question put off (`later`) names a question this plan asks, whoever puts it off. -> [code, detail] | null */
const laterUnasked = (view, record) => (record.t === 'later' && !view.questions.some((q) => q.q === record.answers)
  ? ['later-unasked', `${view.id}: ${record.answers}`] : null);
/** An aside, or a question put off (isOwnAct), that no person gave: refused, never stored as the AI's. Its words are theirs, of a
 * message of this session. -> [code, detail] | null */
function ownRefused(view, record, { actor, heard }) {
  const code = OWN[record.t];
  return saidOwn({ actor, record, heard }) ? null : [code, `${view.id}: ${notSaid(code, actor.why !== 'no-prompt-row')}`];
}
/** A `compared` link is the person's answer to the lost item it names (core/lost): at their terminal their words as typed, else words
 * of a message they typed after the line it names was written, so the item was before them. -> [code, detail] | null */
function comparedUnsaid(link, { actor, heard }) {
  const theirs = actor.who === 'terminal' ? saidOf(link) !== '' : theirWords(heard, saidOf(link), sinceOf({ record: link })) !== null;
  return theirs ? null : unsaid(NOT_THEIRS, heard);
}
/** The words a record the person signs is stored with: their whole sentences where a message of theirs holds them, else as sent, cut. */
const saidKept = (record, heard) => theirWords(heard, saidOf(record)) ?? wordCut(saidOf(record), SAID_MAX);

/** `actor`: who acts (kit's answer over this session's prompt rows); `rows`: the plan's records as the batch leaves
 * them; `view`: their fold. -> { amended: the kinds of record that changed the plan after the person saw it }, or
 * { refused: why this confirm is no person's yes }. */
function yesCovers({ actor, rows, view, danger, risk }) {
  if (saidAfter(actor, view.at) !== 'yes') return { refused: notSaid(NOT_ASKED, actor.why !== 'no-prompt-row') };
  if (actor.who === 'terminal') return { amended: [] };
  const seen = foldPlan(rows.filter((row, i) => !i || !isAfter(row.at, actor.at)));
  const grown = grownSince(seen, view, danger, risk);
  if (grown.length) return { refused: yesOutgrown(grown) };
  const amended = rows.filter((row) => isAfter(row.at, actor.at)).map(planChange).filter(Boolean);
  const unseen = [...new Set(amended.filter((kind) => UNSEEN.includes(kind)))];
  return unseen.length ? { refused: yesUnseen(unseen) } : { amended };
}

/** A yes typed at `at` covers what was shown: `or` unless the plan's (`view`) `rows` hold some the person had not seen then, written
 * after the session's last turn before it (`turns`: each turn that ended, kept by the Stop hook): refused, naming them; no turn: or. */
function shownOr(rows, turns, { at, view, or }) {
  const ended = turns.filter((row) => !isAfter(row.at, at)).at(-1)?.at;
  const unshown = ended ? rows.filter((row) => isAfter(row.at, ended) && !isAfter(row.at, at)) : [];
  return unshown.length ? { refused: [NOT_ASKED, `${view.id}: ${yesUnshown(unshown)}`] } : or;
}
/** Where a confirm's words stand: the newest message of theirs after its time (sinceOf) that holds them, and the whole sentences it
 * is stored with; never a yes from a keep itself. -> { at, said } | null */
function yesTyped(confirm, view, heard) {
  const found = foundIn(heard, confirm.said, sinceOf({ record: confirm, view, heard }));
  return found && { at: found.at, said: wordCut(wholeAt(found), SAID_MAX) };
}
/** THE one judgement of a yes on the plan as the write leaves it (`rows`, `view`) -> { amended, said? } | { refused }: no person's yes is
 * refused, but the approval in the request itself (core/agreement; `opening`: what it may open); at their terminal it covers as typed; else
 * its words stand in a message of theirs (`stand`: of their answers' yes; else yesTyped), typed after the plan as it was then was shown. */
function yesOf(confirm, { actor, heard, turns }, { rows, view, danger, risk, stand, opening = null }) {
  const early = requestYes(confirm, { actor, heard, view, opening, danger, risk });
  if (early?.request) return early;
  const yes = yesCovers({ actor, rows, view, danger, risk });
  if (yes.refused) return { refused: [NOT_ASKED, `${view.id}: ${early ? `${early.beyond}: ` : ''}${yes.refused}`] };
  if (actor.who === 'terminal') return yes;
  const typed = stand ?? yesTyped(confirm, view, heard);
  if (!typed) return { refused: unsaid(NOT_THEIRS, heard) };
  return shownOr(rows, turns, { at: typed.at, view, or: { ...yes, ...(typed.said !== undefined && { said: typed.said }) } });
}

/** The yes the person's answers give, where no yes covers the plan as it is: every blocking question has their answer, none keeps an old
 * decision (a keep is no yes), and `added` (this write's records after `new`) brought one in their own words, never relayed. -> { confirm:
 * written by the product in their words, stand: where they stand (their last message) }, judged as any yes (yesOf) | null */
function answersYes(view, added, { person, heard }) {
  const covered = view.confirm && view.confirm.after === scopeOf(view).length;
  if (covered || !allAnswered(view) || answersKeep(view)) return null;
  const brought = added.filter((r) => r.t === 'decision' && personSigned(r) && !r.saidBy
    && view.questions.some((q) => q.blocking && q.q === r.answers));
  const said = brought.length ? wordCut([...new Set(brought.map((r) => r.said).filter(Boolean))].join(' '), SAID_MAX) : null;
  return said ? { confirm: { t: 'confirm', by: person, said }, stand: { at: heard?.at(-1)?.at } } : null;
}

module.exports = { heldAs, withSince, typedWhen, isOwnAct, laterUnasked, ownRefused, comparedUnsaid, saidKept, yesOf, answersYes, UNASKED };
