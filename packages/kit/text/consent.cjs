// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a message agrees to, read from the WHOLE message as it was typed: an approval of what it asks for, or a word to begin beside
// a question it puts off. No meaning is guessed, so its shape carries it: one typed line that quotes and asks nothing, at most one sentence
// of request, then the agreement in whole forms of a closed list (said.json `agrees`). A second sentence could hold the agreement back in
// words no list knows, so it makes the message no agreement; in the one that is left any word of `waits` or `limits` does.
const RULES = require('./said.json');
const { sentencesOf } = require('./said.cjs');
const { lowered, letterRuns, holdsAny, roleList } = require('./said-words.cjs');
const { halfWidth, tight, isLoose } = require('./unspaced.cjs');

const AGREES = Object.values(RULES.languages).map(({ agrees }) => agrees).filter(Boolean);
const formsOf = (name) => AGREES.flatMap((language) => language[name] ?? []);
const [APPROVES, STARTS, BESIDE, PUTS_OFF, JOINS, THANKS] = ['approves', 'starts', 'beside', 'putsOff', 'joins', 'thanks'].map(formsOf);
const [YES_OPENS, YES_CLOSES] = ['opens', 'closes'].map((end) => AGREES.flatMap(({ yes }) => yes?.[end] ?? []));
const [TALKS, WORK, IDLES] = ['talks', 'work', 'idles'].map((name) => roleList(AGREES, name));
const ASIDES = [',', ';', '—', '–', '、'];
const CLAUSE_ENDS = [...ASIDES, ':', ...JOINS];
// marks that set words apart as another's, a sample, a paste or struck out, and a second line; read in their plain width
const MARKS = [...'"“”„«»「」『』‹›<>`~?؟', '\n', '\r', '\u2028', '\u2029'];
const EDGES = [...' .!…。・*_\'()[]-'];

const isWordCharacter = (char) => char !== undefined && letterRuns(char).length > 0;
/** Whether a message quotes, asks or runs over a line's end; an apostrophe inside a word quotes nothing. */
function isMarked(message) {
  const chars = [...halfWidth(message).replaceAll('‘', "'").replaceAll('’', "'")];
  return chars.some((char, i) => MARKS.includes(char) || (char === "'" && !(isWordCharacter(chars[i - 1]) && isWordCharacter(chars[i + 1]))));
}

function withoutEdges(clause) {
  const chars = [...clause];
  const from = chars.findIndex((char) => !EDGES.includes(char));
  return from < 0 ? '' : chars.slice(from, chars.findLastIndex((char) => !EDGES.includes(char)) + 1).join('');
}
/** A sentence's clauses, in one case, spacing and end marks aside. */
const clausesOf = (sentence) => CLAUSE_ENDS.reduce((parts, end) => parts.flatMap((part) => part.split(end)), [halfWidth(lowered(sentence))])
  .map((clause) => withoutEdges(tight(clause).split(' ').filter(Boolean).join(' '))).filter(Boolean);

/** Whether a sentence only agrees: each clause a whole form of the lists, never of `beside` alone. */
function onlyAgrees(sentence) {
  const clauses = clausesOf(sentence);
  return clauses.length > 0 && clauses.every((clause) => [APPROVES, STARTS, BESIDE].some((forms) => forms.includes(clause)));
}
/** What stands in `clause` before the form it ends in, or null where it does not end in it as words of its own. */
function beforeForm(clause, form) {
  if (!clause.endsWith(form)) return null;
  const before = clause.slice(0, clause.length - form.length);
  return !before || before.endsWith(' ') || isLoose(form[0]) ? before : null;
}
/** Whether `clause` opens with a form as words of its own. */
const opensWith = (clause, form) => clause.startsWith(form)
  && (clause.length === form.length || clause[form.length] === ' ' || isLoose(form.at(-1)));
/** Whether a person's sentences hold a yes to what they were shown: a clause that opens with one ("yes, the whole folder") or closes in
 * one, an approval or a word to begin ("I like it, go ahead"). A test of words: it never says what the yes is to. */
const saysYes = (sentences) => sentences.flatMap(({ text }) => clausesOf(text))
  .some((clause) => YES_OPENS.some((form) => opensWith(clause, form))
    || [...YES_CLOSES, ...APPROVES, ...STARTS].some((form) => beforeForm(clause, form) !== null));
/** Whether a sentence puts a question off: a clause of it ends in a form that does, with no negation before it ("not later" does not). */
const putsOff = (sentence) => clausesOf(sentence).some((clause) => PUTS_OFF.map((form) => beforeForm(clause, form))
  .some((before) => before !== null && !AGREES.some(({ negates }) => negates && holdsAny(negates, before))));

const IN_FILE_NAMES = [...'abcdefghijklmnopqrstuvwxyz0123456789_-./@~'];
/** A text without its file names: a run of a path's characters with a dot inside it ("src/report/plan.js" says no "report"; what a script
 * without spaces writes beside it stays, and so does "before/after"). */
function withoutFileNames(text) {
  const runs = [...text].reduce((read, char, i, all) => {
    const isName = IN_FILE_NAMES.includes(char);
    if (i === 0 || isName !== IN_FILE_NAMES.includes(all[i - 1])) read.push({ isName, run: '' });
    read.at(-1).run += char;
    return read;
  }, []);
  return runs.map(({ isName, run }) => (isName && withoutEdges(run).includes('.') ? ' ' : run)).join('');
}
/** Whether a sentence reads as a change asked for in one language's forms: by its first word or two, one it holds, or what it ends in. */
const readsAsChange = (text, { opens, holds, closes }) => [1, 2].some((words) => opens.includes(letterRuns(text).slice(0, words).join(' ')))
  || holdsAny({ words: holds, parts: [] }, text)
  || closes.some((form) => beforeForm(clausesOf(text).at(-1) ?? '', form) !== null);
/** Whether a text is one clause: nothing with words of its own stands beside another behind a comma ("fix it, Emma objects"); a list of
 * files, their names taken out, leaves none. */
const isOneClause = (text) => ASIDES.reduce((parts, mark) => parts.flatMap((part) => part.split(mark)), [halfWidth(text)])
  .filter((part) => letterRuns(part).some((word) => !JOINS.includes(` ${word} `))).length <= 1;
/** Whether the sentence that asks is plain: one clause that reads as a change in a language the agreement (its `clauses`) is in, so a limit
 * in words the lists do not know rarely passes; no word of `waits` or `limits` of any language, and no ending of that language that says
 * either. */
function isPlainRequest(sentence, clauses) {
  const text = withoutFileNames(lowered(sentence));
  const spoken = AGREES.filter(({ approves = [], starts = [], asks }) => asks && readsAsChange(text, asks)
    && clauses.some((clause) => [...approves, ...starts].includes(clause)));
  return spoken.length > 0 && isOneClause(text) && !AGREES.some(({ waits, limits }) => holdsAny(waits, text) || holdsAny(limits, text))
    && !spoken.some(({ endings = [] }) => letterRuns(text).some((word) => endings.some((ending) => word.endsWith(ending))));
}

/** Whether a sentence that puts off leaves a question to settle ("we decide it later"), and not the work ("we apply it later"): it
 * speaks of settling, names no code and no file, and neither begins nor ends as a change does. */
function leavesQuestion(sentence) {
  const text = lowered(sentence);
  return holdsAny(TALKS, text) && !holdsAny(WORK, text) && withoutFileNames(text) === text
    && !AGREES.some(({ asks }) => asks && readsAsChange(text, { ...asks, holds: [] }));
}
const isBare = (clause) => BESIDE.includes(clause) || AGREES.some(({ negates }) => negates?.words.includes(clause));
/** What one sentence says to an open question: it `asks`, `waits` (or does not know), tells the work to go `on`, only `thanks`,
 * is a `bare` yes or no (thanks beside it or not), or may be an `answer`. */
function kindOfReply(sentence) {
  if (halfWidth(sentence).trimEnd().endsWith('?')) return 'asks';
  const clauses = clausesOf(sentence).filter((clause) => !THANKS.includes(clause));
  const rest = clauses.filter((clause) => !isBare(clause));
  if (!rest.length) return clauses.length ? 'bare' : 'thanks';
  if (!rest.every((clause) => onlyAgrees(clause) || holdsAny(IDLES, clause))) return 'answer';
  return rest.every(onlyAgrees) ? 'on' : 'waits';
}
/** Whether a person's sentences answer no question: each asks, waits, thanks, does not know or tells the work to go on. A bare "yes" or
 * "no" may answer one, but not where a sentence beside it waits ("No. Do not start before I answer."). */
function answersNothing(sentences) {
  const replies = sentences.map(kindOfReply);
  return replies.length > 0 && !replies.includes('answer') && (!replies.includes('bare') || replies.includes('waits'));
}

/** A typed message as the sentences before its agreement and the agreement itself; null where it is not of that shape: marked, a named
 * speaker's, a list's, or with no agreement at its end. */
function shapeRead(message) {
  const units = isMarked(message) ? [] : sentencesOf(message);
  const from = units.findIndex(({ text }) => onlyAgrees(text));
  if (from < 1 || units.some(({ head, lead }) => head || lead)) return null;
  const agreeing = units.slice(from).map(({ text }) => text);
  return agreeing.every(onlyAgrees) ? { before: units.slice(0, from).map(({ text }) => text), agreeing } : null;
}
/** Why a message that ends in an approval of the person's own holds no agreement: `marked`, more `sentences` than the one that asks, or a
 * `request` that reads as no plain change; null: it ends in none, a named speaker's or a list's, or in nothing else. */
function missedIn(message) {
  const units = sentencesOf(message);
  const before = units.findLastIndex(({ text }) => !onlyAgrees(text)) + 1;
  const isApproved = units.slice(before).some(({ text }) => clausesOf(text).some((clause) => APPROVES.includes(clause)));
  if (!before || !isApproved || units.some(({ head, lead }) => head || lead)) return null;
  const why = before > 1 ? 'sentences' : 'request';
  return { missed: isMarked(message) ? 'marked' : why };
}
/** What `message` agrees to -> { kind: `approves` (what it asks for) | `starts` (work beside the question it puts off), said: the words it
 * agrees in, asks: whether it holds the sentence that asks } | { missed: why its approval does not count } | null: nothing. */
function agreementOf(message) {
  const text = String(message ?? '').trim();
  const parts = shapeRead(text);
  if (!parts) return missedIn(text);
  const off = parts.before.filter(putsOff);
  const asking = parts.before.filter((sentence) => !off.includes(sentence));
  const clauses = parts.agreeing.flatMap(clausesOf);
  const agrees = clauses.some((clause) => (off.length ? STARTS : APPROVES).includes(clause));
  const isPlain = off.every((sentence) => leavesQuestion(sentence) && !AGREES.some(({ waits }) => holdsAny(waits, lowered(sentence))))
    && asking.every((sentence) => isPlainRequest(sentence, clauses));
  return agrees && isPlain && asking.length <= 1
    ? { kind: off.length ? 'starts' : 'approves', said: parts.agreeing.join(' '), asks: asking.length === 1 } : missedIn(text);
}

module.exports = { agreementOf, saysYes, onlyAgrees, putsOff, answersNothing };
