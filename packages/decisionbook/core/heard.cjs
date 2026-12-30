// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE person's words, one owner: where a record's quoted words stand (typed here, after what; or read at `source`), the whole
// sentences kept, when typed, and what their yes covers (ADR I-13, "What a yes covers"). Every judgement reads one evidence record
// (steps/heard): { actor, heard, turns, asked }. Whose a record is and the lines it must place: core/whose.
const { person: { saidAfter, isAiName }, said: { sentencesOf, quotedAt, wholeOf, voicedBy, putsOff, onlyAgrees },
  text: { lines: { filled } } } = require('@atlasbound/kit');
const { saidOf, otherOf, conflictsIn, namedInConflict } = require('../contracts/line.cjs');
const { wordCut, sameWords } = require('../base/words.cjs');
const { isAfter } = require('../base/time.cjs');
const { said: SAID_MAX } = require('../contracts/bounds.json');
const { WORDS, shortOf } = require('../contracts/codes.cjs');
const { foldPlan, planChange } = require('./fold.cjs');
const { grownSince } = require('./level.cjs');
const { notSaid, refusedRefs, whoseUnasked, whoseNoYes, yesOutgrown, yesUnseen, yesUnshown } = require('./text/refused.cjs');
const { unproven } = require('./text/whose.cjs');
const { requestYes } = require('./agreement.cjs');
const { lateChoices, choiceText } = require('./choices.cjs');
const { unusedLook } = require('./looks.cjs');
const { wholeAt, foundIn, theirWords, yesTyped, unsaid, sinceOf, yesSince } = require('./typed.cjs');

const NOT_THEIRS = 'said-not-theirs'; // a record made as the person's whose words they did not type in this session
const UNASKED = 'conflict-unasked'; // an answer ending a conflict that no question on record showed the person before they typed it
const UNPROVEN = 'said-unproven'; // someone's words the person did not type, which the product could not read where the record says
const UNCREDITED = 'whose-unproven'; // words the person typed, given as someone else's, that no format names and they were not asked about
const NOT_ASKED = 'confirm-not-asked'; // a confirm that is no yes of the person's
const WITH_DECISION = 'confirm-with-decision'; // a yes no later than the plan's last decision of a person
const NO_YES = 'confirm-no-yes'; // words of theirs that say no yes
const UNSEEN = ['amend', 'task', 'check']; // the plan's goal, tasks and checks: a yes covers them, as a choice of the AI's, only once the person saw them

/** Why `said` is not where the product read the record's source itself (`read`: { text } | { unread: why }), or null where it is. */
const notRead = (read, said) => (!read && 'no-source') || read.unread
  || (quotedAt(said, sentencesOf(read.text)).length ? null : 'not-there');
/** The whole sentences of the source the words stand in, as stored. */
function sourceWords(read, said) {
  const units = sentencesOf(read.text);
  return wordCut(wholeOf(units, quotedAt(said, units)[0]), SAID_MAX);
}

/** Words the person typed (`said`), given as `who`'s, that no format names: they are put to the person first, whichever call sent them
 * (refused, `asks`: whose and what); `who`'s by their yes to that very question (`asked`: each as it was put to them, steps/heard; `yes`:
 * the words of theirs their AI sent as that yes, typed since); their own once they wrote on and no yes is sent.
 * -> { confirmed } | { isOwn } | { refused, asks? } */
function creditedAs({ heard, asked = [], yes }, who, said) {
  const put = asked.find((one) => one.items.some((item) => item.who === who && item.said === said)); // since they were first asked
  if (!put) return { refused: [UNCREDITED, whoseUnasked(who, said)], asks: { who, said } };
  const given = yesTyped(heard, yes, put.at);
  if (given?.isYes) return { confirmed: filled(WORDS.whoseConfirmed, { at: given.at, listing: put.listing }) };
  if ((yes ?? null) !== null) return { refused: [UNCREDITED, whoseNoYes(who, said)] };
  return heard.some((row) => isAfter(row.at, put.at)) ? { isOwn: true } : { refused: [UNCREDITED, whoseUnasked(who, said)] };
}
/** Where typed words (`found`) stand: a teammate's by format, or by the person's yes (creditedAs); else the person's own, the whole
 * sentence. Only a quote of whole sentences is put to the person: a part proves nothing. */
function typedAs(ask, found, other) {
  const { record, person } = ask;
  const voiced = other ? found.places.find((place) => voicedBy(found.units, place, other)) : undefined;
  const whole = wholeAt(found, voiced);
  const said = wordCut(whole, SAID_MAX);
  const own = { by: person, said, words: saidOf(record), saidBy: undefined, source: undefined };
  const theirs = { ...own, saidBy: other, source: WORDS.saidInSession };
  if (voiced) return theirs;
  if (!other || !sameWords(whole, saidOf(record))) return own;
  const { isOwn, ...credited } = creditedAs(ask, other, said);
  if (isOwn) return own;
  return credited.refused ? credited : { ...theirs, ...credited };
}

/** Words found nowhere the record may stand on: typed before the question that ends a conflict, else not theirs, or not read. */
const unfound = ({ record, heard, ended }, other, why) => (ended.length && theirWords(heard, saidOf(record)) !== null
  && refusedRefs(UNASKED, ended))
  || (other ? [UNPROVEN, unproven(why, { who: other, source: record.source, heard })] : unsaid(NOT_THEIRS, heard));

/** THE one judgement of a record made as a human's in a session: where its quoted words stand (typed here, or read at the record's
 * source). -> { by, said, saidBy?, source?, words?, read? } | { refused: [code, detail], asks? } */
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

/** A decision no question asked, on words typed before the plan, is `stated`: it locks its key only once the person's yes comes after it
 * (contracts/line locksKey). */
const typedWhen = ({ heard, view, record }, words) => (words !== undefined && record.t === 'decision' && !record.answers
  && theirWords(heard, words, view.at) === null ? { stated: true } : {});
// what the words of an act must say beyond being theirs: a question put off, words that put off (kit putsOff); a source left out, more
// than an agreement to whatever they were shown (kit onlyAgrees)
const SAYS = { later: (sentences) => sentences.some(({ text }) => putsOff(text)),
  skip: (sentences) => !sentences.every(({ text }) => onlyAgrees(text)) };
/** Whether an act only the person gives (set aside, put off, a source left out) is theirs: at their terminal, or on their own words of this
 * session (typed after `since`) that say it. */
function saidOwn({ actor, record, heard }, since) {
  if (actor.who === 'terminal') return true;
  const words = isAiName(record.by) ? null : theirWords(heard, saidOf(record), since);
  return words !== null && (!SAYS[record.t] || SAYS[record.t](sentencesOf(words)));
}
const OWN = { aside: 'aside-not-asked', later: 'later-not-said', skip: 'skip-not-said' }; // the records only the person gives, each with its refusal
/** A question put off (`later`) names a question this plan asks, whoever puts it off. -> [code, detail] | null */
const laterUnasked = (view, record) => (!view.questions.some((q) => q.q === record.answers)
  ? ['later-unasked', `${view.id}: ${record.answers}`] : null);
/** A source left out (`skip`) was recorded as one that could not be used, whoever leaves it out. -> [code, detail] | null */
const skipUnasked = (view, record) => (!unusedLook(view, record.source)
  ? ['skip-unasked', `${view.id}: ${record.source}: ${shortOf('skip-unasked')}`] : null);
/** An aside, a question put off or a source left out (OWN) that no person gave: refused, never stored as the AI's. Its words are
 * theirs, of a message of this session; a source's, typed after the record that it could not be used. -> [code, detail] | null */
function ownRefused(view, record, { actor, heard }) {
  const code = OWN[record.t];
  return saidOwn({ actor, record, heard }, record.t === 'skip' ? unusedLook(view, record.source).at : null) ? null : [code, `${view.id}: ${notSaid(code, actor.why !== 'no-prompt-row')}`];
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
  const chosen = lateChoices(view, actor.at).map(choiceText);
  return unseen.length || chosen.length ? { refused: yesUnseen(unseen, chosen) } : { amended };
}

/** A yes typed at `at` covers what was shown: `or` unless the plan's (`view`) `rows` hold some the person had not seen then, written
 * after the session's last turn before it (`turns`: each turn that ended, kept by the Stop hook): refused, naming them; no turn: or. */
function shownOr(rows, turns, { at, view, or }) {
  const ended = turns.filter((row) => !isAfter(row.at, at)).at(-1)?.at;
  const unshown = ended ? rows.filter((row) => isAfter(row.at, ended) && !isAfter(row.at, at)) : [];
  return unshown.length ? { refused: [NOT_ASKED, `${view.id}: ${yesUnshown(unshown)}`] } : or;
}
/** THE one judgement of a yes on the plan as the write leaves it (`rows`, `view`) -> { amended, said? } | { refused }: no person's yes is
 * refused, but the approval in the request itself (core/agreement; `opening`: what it may open); at their terminal it covers as typed; else
 * its words say a yes (yesTyped) and stand in a message of theirs after the plan's `new` and its last decision of theirs (core/typed
 * yesSince), typed once the plan as it then was shown. */
function yesOf(confirm, { actor, heard, turns }, { rows, view, danger, risk, opening = null }) {
  const early = requestYes(confirm, { actor, heard, view, opening, danger, risk });
  if (early?.request) return early;
  const yes = yesCovers({ actor, rows, view, danger, risk });
  if (yes.refused) return { refused: [NOT_ASKED, `${view.id}: ${early ? `${early.beyond}: ` : ''}${yes.refused}`] };
  if (actor.who === 'terminal') return yes;
  const typed = yesTyped(heard, confirm.said, view.at);
  if (!typed) return { refused: unsaid(NOT_THEIRS, heard) };
  if (!isAfter(typed.at, yesSince(view))) return { refused: [WITH_DECISION, `${view.id}: ${shortOf(WITH_DECISION)}`] };
  if (!typed.isYes) return { refused: [NO_YES, `${view.id}: ${shortOf(NO_YES)}`] };
  return shownOr(rows, turns, { at: typed.at, view, or: { ...yes, said: wordCut(typed.said, SAID_MAX) } });
}

module.exports = { heldAs, withSince, typedWhen, laterUnasked, skipUnasked, ownRefused, comparedUnsaid, saidKept, yesOf,
  UNASKED };
