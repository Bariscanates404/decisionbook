// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE one answer to whose a record is (`by` set here, never from the sender's fields; where its quoted words stand is core/heard's
// one check): which records the person signs and how each is taken before its words are judged (the AI's own, the person's act at their
// terminal), and the lines a person's decision must place (replaced, kept, a conflict's, another's named).
const { person: { saidAfter, isAiName }, said: { isAbout }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { saidOf, decisionRef, isKeep, isTheirs, locksKey, personsOwn, sameSlot, isLive, isKeeping, asList, refsNamed, namedInConflict,
  otherOf } = require('../contracts/line.cjs');
const { isDraftFiled } = require('../contracts/planstate.cjs');
const { shortOf, WORDS } = require('../contracts/codes.cjs');
const { unstanding } = require('./ready.cjs');
const { heldAs, withSince, typedWhen, UNASKED } = require('./heard.cjs');
const { theirWords } = require('./typed.cjs');
const { refusedRefs, unknownRefs, keptOtherValue } = require('./text/refused.cjs');
const { blanket } = require('./text/whose.cjs');

const AI = 'ai'; // the AI's `by`, and why a record is not the person's: an AI's own
/** A decision as its sender states whose words it holds: `whose` (the person, a teammate by name, `assumed`: the AI's own) is the one way
 * in, never a `by` or `saidBy` it wrote; an answer takes from its question what it leaves out (key, a why naming it, the proposal as its
 * value). `yes`, the person's words that credit a teammate (core/heard typedAs), is judged beside it and never stored.
 * -> { sent: the record as judged (`by`: the AI's or claimed as the person's; `saidBy`: the teammate), yes } | null: no `whose` */
function claimed({ whose, yes, ...sent }, person, view) {
  if (typeof whose !== 'string' || !whose.trim()) return null;
  const asked = view.questions.find((q) => q.q === sent.answers);
  const word = whose.trim().toLowerCase();
  const other = !WORDS.whose.person.includes(word) && otherOf({ saidBy: whose }, person) ? whose.trim() : undefined;
  const taken = asked && { key: asked.decides, why: filled(WORDS.answerWhy, asked) };
  return { yes, sent: { ...taken, ...(asked?.proposal && { value: asked.proposal }), ...sent,
    by: WORDS.whose.assumed.includes(word) ? AI : '', saidBy: WORDS.whose.assumed.includes(word) ? undefined : other } };
}

const BLANKET = 'replace-blanket'; // someone else's standing decision replaced on words that do not name it
const NO_WHOSE = 'decision-whose'; // a decision that does not say whose words it holds
const NO_VALUE = 'answer-no-value'; // an answer that leaves its value to a question that proposed nothing
const DECIDED = ['decision', 'unlink', 'waiver']; // the records whose `by` whoseRecord sets: the person's name, or the AI
const THEIRS = ['aside', 'later', 'skip', 'confirm']; // the person's alone: signed with their name here, judged theirs after (core/heard)
/** A record the person signs (theirs alone, a `compared` link, a decided one not the AI's) where no one is named as the person here:
 * refused with the one way to give the name (`types`: codes shortOf). -> [code, detail] | null */
function unnamedRefused(value, person, types) {
  const signs = THEIRS.includes(value?.t) || value?.rel === 'compared' || (DECIDED.includes(value?.t) && !isAiName(value.by));
  return signs && !person ? ['person-unnamed', shortOf('person-unnamed', types)] : null;
}
/** A record as sent, taken as the product signs it by who acts (`person`: who works here, by name) before its words are judged: one
 * that is the person's alone with their name (no one named here: as claimed, and refused for the name, unnamedRefused); a decided one by
 * decidedRecord; any other as it is. -> { value, refused? } | { sent, named, yes? } */
function takenRecord(raw, person, view) {
  const { t, by } = Object(raw);
  const named = person ?? by;
  if (THEIRS.includes(t)) return { value: isAiName(by) ? raw : { ...raw, by: named } };
  return DECIDED.includes(t) ? decidedRecord(raw, named, view) : { value: raw };
}
/** A decision as its sender states whose words it holds (claimed), a waiver or an unlink as sent: to judge (`sent`, by signedRecord), or
 * refused, judged as claimed (the person's) so no refusal names an empty `by`: it says no `whose`, or it is an answer that leaves its
 * value to a question that proposed nothing. */
function decidedRecord(raw, named, view) {
  const { sent, yes } = raw.t === 'decision' ? claimed(raw, named, view) ?? {} : { sent: raw };
  if (!sent) return { value: { ...raw, by: named ?? '' }, refused: [NO_WHOSE, shortOf(NO_WHOSE)] };
  const lacks = sent.value === undefined && view.questions.some((q) => q.q === sent.answers);
  return lacks ? { value: { ...sent, by: named ?? '' }, refused: [NO_VALUE, `${sent.answers}: ${shortOf(NO_VALUE)}`] } : { sent, named, yes };
}
/** Whether a taken record is judged against the web's decisions (the lines it must place): a decision, or one that keeps any. */
const namesLines = (sent) => sent.t === 'decision' || asList(sent.keeps).length > 0;
/** A taken record with whose it is, as stored (whoseRecord over `ask`: the write's evidence, the plan's view, the web's decisions where
 * it names lines, what the product read at its source), or why it is refused (`asks`: the words the person is asked about first).
 * -> { value, refused?, asks? } */
function signedRecord({ sent, named, yes }, ask) {
  const { refused, asks, ...signed } = whoseRecord({ ...ask, record: sent, person: named, yes });
  return { value: { ...sent, by: named, saidBy: undefined, stated: undefined, ...signed }, refused, asks };
}
/** A person's answer: each ref in its `supersedes` or `keeps` read as a question's (core/ready), and each its question names placed. */
function refsUnplaced(view, decisions, record) {
  const placed = refsNamed(record);
  const unknown = unstanding(view, decisions, placed);
  const unplaced = (view.questions.find((q) => q.q === record.answers)?.supersedes ?? []).filter((ref) => !placed.includes(ref));
  return (unknown.length && unknownRefs(unknown, decisions)) || (unplaced.length && refusedRefs('replace-unplaced', unplaced)) || null;
}

/** Whose a decision, a waiver or an unlink is -> { by, said?, saidBy?, source?, stated? } | { refused }: the AI's own is the AI's
 * and, as an answer read at its source, changes no person's decision; the person's at their terminal as typed, an unlink after their prompt
 * since `new`, else as its words stand (heldAs; typedWhen). `sent`: { actor, record, view, decisions, heard, asked, person, read } */
function whoseRecord(sent) {
  const ask = withSince(sent);
  const typing = ask.actor.who === 'terminal';
  const { words, ...held } = takenAs(ask, typing);
  if (held.refused) return held;
  const { read, ...other } = held; // read at its source: no typed words behind it, so it gives no yes
  if (other.by === AI || read) return othersOwn(other, ask);
  const refused = ask.record.t === 'decision' && decisionRefused(ask, typing, words);
  return refused ? { refused } : { ...other, ...typedWhen(ask, words) };
}
/** A person's decision that does not place the lines it must; in a session also each ref of its question, and no blanket answer over
 * someone else's line. -> [code, detail] | null */
const decisionRefused = (ask, typing, words) => unplacedLines(ask.view, ask.decisions, ask.record, { inSession: !typing, meets: ask.meets })
  || (!typing && (refsUnplaced(ask.view, ask.decisions, ask.record) || blanketOver(ask, words))) || null;

/** The decisions of someone else (a line a teammate recorded, an answer someone gave) that `record` replaces on words that do not
 * name them: what they are about, word by word, their key's or their value's (a value that is only a part of a word names nothing). */
const unnamedElses = (record, decisions, person) => decisions.filter((d) => asList(record.supersedes).includes(d.ref) && isTheirs(d)
  && Boolean(d.saidBy || otherOf({ saidBy: d.by }, person)) && !isAbout(saidOf(record), `${d.key} ${d.value}`));

/** A blanket answer covers the open questions, never someone else's standing decision: that is replaced on the person's words that
 * name it, or on their answer to a question that showed it (its `supersedes` names it), typed after it was asked. One message may
 * answer every question, those that show a decision to replace and the others. -> [code, detail] | null */
function blanketOver({ record, view, decisions, person, heard }, words) {
  const asked = view.questions.find((q) => q.q === record.answers);
  const shown = (d) => asList(asked?.supersedes).includes(d.ref) && theirWords(heard, words, asked.at) !== null;
  const own = unnamedElses(record, decisions, person);
  return own.length && !own.every(shown) ? [BLANKET, blanket(own)] : null;
}

/** What a record is taken as before its lines are placed: the AI's own, the person's act at their terminal (`typing`: as they typed
 * it), their unlink, else what its words are held as. */
function takenAs(ask, typing) {
  const { actor, record, view, person } = ask;
  if (record.proposed || (isAiName(record.by) && !record.saidBy)) return { by: AI };
  if (typing) return { by: person, saidBy: otherOf(record, person) ?? undefined };
  return record.t === 'unlink' ? { by: saidAfter(actor, view.at) === 'yes' ? person : AI } : heldAs(ask);
}

/** A record that stands on no words the person typed (`other`: the AI's own, or an answer read at its source), refused where it
 * replaces a human's line, keeps any, or decides a key a human decided in this plan: only the person's own words change those. A line
 * stated in the task message the person has not said yes to since locks nothing (core/fold). */
function othersOwn(other, { record, decisions, view }) {
  const theirs = decisions.filter(locksKey).map((d) => d.ref);
  const replaces = asList(record.supersedes).filter((ref) => theirs.includes(ref));
  if (replaces.length) return { refused: refusedRefs('supersede-theirs', [...new Set(replaces)]) };
  if (asList(record.keeps).length) return { refused: refusedRefs('keep-theirs', asList(record.keeps)) };
  const over = record.t === 'decision' && !record.proposed && view.decisions.some((d) => sameSlot(d, record) && locksKey(d));
  return over ? { refused: refusedRefs('decision-theirs', [decisionRef({ plan: view.id, key: record.key })]) } : other;
}

/** A READY plan's own value said again under its key, naming no line: a keep that would take the line's place, and a merge reads none. */
const ownValueAgain = (view, record, decisions, own) => !isDraftFiled(view) && !refsNamed(record).length
  && decisions.some((d) => d.ref === own && isLive(d) && personsOwn(d) && d.value === record.value);
/** Only a merge makes a conflict, never the write (ADR I-3): a person's decision of a key this plan holds a person's line of (another
 * value) names its own `<plan>/<key>`, and each line of another plan here it `meets` (core/validity: its key and scope, files that meet)
 * with another value; one answering a conflict names every line of it, replaced or kept; in a session it answers the replace question
 * naming them all (the person saw the conflict first). -> [code, detail: every ref it must name] | null */
function unplacedLines(view, decisions, record, { inSession, meets }) {
  const named = asList(record.supersedes);
  const own = decisionRef({ plan: view.id, key: record.key });
  if (asList(record.keeps).includes(own) || ownValueAgain(view, record, decisions, own)) return refusedRefs('keep-own-key', [own]);
  const ofSlot = (d) => !isKeep(record) && sameSlot(d, record) && isLive(d) && personsOwn(d);
  const differs = (d) => d.value !== record.value; // the same words with another value differ too
  const shown = asList(view.questions.find((q) => q.q === record.answers)?.supersedes); // the replace question it answers
  // a line it meets that its question shows is placed by the question's own rule (refsUnplaced), never named here
  const elsewhere = (d) => named.includes(d.ref) || ((meets ?? []).includes(d.ref) && differs(d) && !shown.includes(d.ref));
  const involved = [...decisions.filter((d) => ofSlot(d) && (d.plan === view.id ? differs(d) || d.conflict : elsewhere(d))),
    ...namedInConflict(record, decisions)];
  const lines = involved.flatMap((d) => d.conflict?.lines ?? [d]).filter((o) => o.plan !== view.id || differs(o)); // its own words: none
  const keeps = decisions.filter((k) => isKeeping(k) && !k.supersededBy && asList(k.keeps).some((ref) => named.includes(ref)));
  const needed = [...new Set([...lines, ...keeps].map((o) => o.ref))];
  const every = [...new Set([...lines, ...keeps])];
  const taken = asList(record.keeps).filter((ref) => every.filter((o) => o.ref === ref).length === 1); // a ref of one line of it
  const other = every.find((o) => taken.includes(o.ref) && o.value !== record.value); // a keep of a decision the answer does not take
  if (other) return keptOtherValue(other);
  const unnamed = taken.length > 1 || !needed.every((ref) => named.includes(ref) || taken.includes(ref));
  if (unnamed) return refusedRefs('decision-unnamed', needed);
  return inSession && involved.some((d) => d.conflict) && needed.some((ref) => !shown.includes(ref)) ? refusedRefs(UNASKED, needed) : null;
}

module.exports = { unnamedRefused, takenRecord, namesLines, signedRecord, NO_VALUE, AI };
