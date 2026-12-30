// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the agreement a message of the person holds (kit's agreementOf, kept on its prompt row as the message was typed) opens, and
// nothing beyond it: the one yes given before a plan is seen (ADR I-13), of the first plan its request opens, a small fix inside that
// request; and the start of work beside a question it puts off. In every doubt the person is asked again.
const { person: { saidAfter }, repo: { fileRole, isSecretFile }, said: { sentencesOf, quotedAt, putsOff, answersNothing, letterRuns },
 text: { lines: { filled } }, paths: { nameOf, dirOf } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { QUIET_ROLES, SEEN_FIRST } = require('../contracts/rubric.cjs');
const { isTheirs, isTypedHere, ASKED, UNANSWERED, questionState, questionsIn } = require('../contracts/line.cjs');
const { said: SAID_MAX } = require('../contracts/bounds.json');
const { wordCut } = require('../base/words.cjs');
const { isGlob } = require('../base/glob.cjs');
const { scopeOf } = require('./fold.cjs');
const { planLevel } = require('./level.cjs');
const { lateChoices, choiceText } = require('./choices.cjs');
const { unitsKept, foundIn, wholeAt, theirWords } = require('./typed.cjs');
const { ownChoice } = require('./text/refused.cjs');
const { wordsInName, isSeenFirst } = require('./patharea.cjs');

/** Whether a file is plain source: code in a source folder. */
const isPlainSource = (file) => (({ role, basis }) => role === 'source' && basis !== 'residue' && !isSeenFirst(file))(fileRole(file));
/** Whether a file is a doc of the work itself: a README or one of a docs folder, and named for nothing of SEEN_FIRST.docs. */
function isPlainDoc(file) {
  const holds = (names) => wordsInName(file).some((word) => names.includes(word));
  return fileRole(file).role === 'docs' && !isSeenFirst(file) && holds(SEEN_FIRST.docs.of) && !holds(SEEN_FIRST.docs.not);
}
/** Whether a test or its data is the own one of `source` by its name: the source's or its folder's, with nothing but a
 * test's mark beside it. */
function isOwnOf(source, file) {
  const [own, stem] = [file, source].map((one) => nameOf(one).split('.')[0].toLowerCase());
  return [stem, nameOf(dirOf(source) ?? '').toLowerCase()].some((name) => name && own.includes(name)
    && letterRuns(own.replace(name, ' ')).every((word) => SEEN_FIRST.testMarks.includes(word)));
}

/** Of the planned `files`, the source files, and those that a yes to an unseen plan does not cover: a file that is neither plain source,
 * the own test of one or that test's data, nor a doc beside them: a small fix changes nothing anyone sees, so its docs follow it. One that
 * steers the AI itself (`AGENTS.md`) or binds the company does not. */
function coverOf(files) {
  // no secret, no script, and nothing in a folder whose name starts with a dot: a tool's
  const open = files.filter((file) => !isSecretFile(file) && !SEEN_FIRST.endings.some((ending) => file.toLowerCase().endsWith(ending))
    && !file.split('/').some((name) => name.startsWith('.')));
  const sources = open.filter(isPlainSource);
  const tests = open.filter((file) => ['test', 'fixture'].includes(fileRole(file).role) && sources.some((source) => isOwnOf(source, file)));
  const docs = open.filter((file) => sources.length && isPlainDoc(file));
  return { sources, uncovered: files.filter((file) => ![...sources, ...tests, ...docs].includes(file)) };
}

const { beyond: BEYOND, missed: MISSED } = WORDS.requestYes;
const wholeSaid = (message) => unitsKept(message.said).map(({ text }) => text).join(' ');

/** What the person's newest message agrees to before any plan (`heard`: their prompts, oldest first). `opens`: the agreement that may open
 * a plan by itself, an approval only as the session's first message, a word to begin only beside the sentence that asks for the work;
 * `missed`: why the approval the message ends in opens none. Each null where there is none. */
function requestAgreement(heard) {
  const agrees = heard?.at(-1)?.agrees ?? {};
  const isLate = agrees.kind === 'approves' && agrees.asks && heard.length > 1;
  return { opens: agrees.asks && !isLate ? agrees : null, missed: MISSED[isLate ? 'later' : agrees.missed] ?? null };
}

/** Why the planned files go beyond the ones the message names for change (`named`: steps/opening filesAsked), or null: every one named is
 * planned, every planned one is named but a test, fixture or doc, and each is one a yes to an unseen plan covers; a message that names none
 * covers one source file and its own test. */
function filesBeyond(view, { files, isClear }) {
  const planned = scopeOf(view);
  const isNamed = (file) => !files.length || files.includes(file) || QUIET_ROLES.includes(fileRole(file).role);
  const extra = planned.filter((file) => isGlob(file) || !isNamed(file));
  const left = files.filter((file) => !planned.includes(file));
  if (!isClear) return BEYOND.unclear;
  if (extra.length) return filled(BEYOND.files, { files: extra.join(', ') });
  if (left.length) return filled(BEYOND.part, { files: left.join(', ') });
  const { sources, uncovered } = coverOf(planned);
  if (uncovered.length) return filled(BEYOND.role, { files: uncovered.join(', ') });
  return !files.length && sources.length > 1 ? filled(BEYOND.many, { files: sources.join(', ') }) : null;
}
/** Why the plan's open questions keep the message from opening it, or null: an approval leaves none; a word to begin only ones this very
 * message (`at`) put off, each with the AI's assumption, and ones parked with someone else. */
function questionsBeyond(view, { kind, at }) {
  const open = questionsIn(view, UNANSWERED);
  const beside = kind === 'starts' ? questionsIn(view, [ASKED.assumed]).filter((q) => questionState(view, q).later.start === at) : [];
  if (kind === 'starts' && !beside.length) return BEYOND.starts;
  const asked = open.filter((q) => !beside.includes(q) && !(kind === 'starts' && q.to));
  return asked.length ? filled(BEYOND.question, { q: asked.map((q) => q.q).join(', ') }) : null;
}
/** What of a plan goes beyond the message that agrees (`kind`, typed `at`), in the order it is said; null: nothing. */
function beyondRequest(view, { kind, at, named, isFirst, danger, risk }) {
  const { level, code, signals } = planLevel(view, danger, risk);
  if (!isFirst) return BEYOND.used;
  if (level !== 'micro' || code || signals.length) return filled(BEYOND.level, { why: signals.join(', ') || WORDS.levels[level] });
  const chosen = lateChoices(view, at).map(choiceText);
  return questionsBeyond(view, { kind, at }) ?? filesBeyond(view, named)
    ?? (chosen.length ? filled(BEYOND.decided, { choices: chosen.map(ownChoice).join('; ') }) : null);
}
/** THE judgement of the plan `view` by the message that may open it (`opening`: steps/opening openingOf, null where none may), for its yes
 * and for the reply that asks for one. -> null: the newest message agrees to nothing | { opens: its agreement (null: none that may open a
 * plan), beyond: what of the plan it does not cover, or why its approval does not count; null: it covers the plan } */
function requestJudged(view, { heard, opening, danger, risk }) {
  const { opens, missed } = requestAgreement(heard);
  if (!opens) return missed && { opens, beyond: missed };
  return { opens, beyond: beyondRequest(view, { kind: opens.kind, at: heard.at(-1).at, ...opening, danger, risk }) };
}
/** The yes of `confirm` where it quotes the agreement of the newest message and none came since the plan's `new`. `opening`:
 * steps/opening's { isFirst, named }, null for no such agreement. -> { said: the whole message, so the record holds what was agreed to,
 * request: when it was typed, open?: the questions it put off, amended } | { beyond: what the message does not cover, or why its approval
 * does not count } | null: no such agreement, or other words are quoted */
function requestYes(confirm, { actor, heard, view, opening, danger, risk }) {
  if (actor.who !== 'prompt' || saidAfter(actor, view.at) === 'yes') return null;
  const judged = requestJudged(view, { heard, opening, danger, risk });
  if (!judged || (judged.opens && !quotedAt(confirm.said, sentencesOf(judged.opens.said)).length)) return null;
  if (judged.beyond) return { beyond: judged.beyond };
  const message = heard.at(-1);
  const open = questionsIn(view, UNANSWERED).map((q) => q.q);
  return { said: wordCut(wholeSaid(message), SAID_MAX), request: message.at, amended: [], ...(open.length && { open }) };
}

/** When the message was typed that puts question `answers` off and tells the work to begin (`start` of its `later` record): the newest, in
 * a sentence of its own that puts off and stands for no other question; undefined: the question waits as any other. */
function startGiven({ answers, said }, { view, heard }) {
  const message = heard?.at(-1);
  const found = message?.agrees?.kind === 'starts' ? foundIn([message], said) : null;
  const sentence = found && wordCut(wholeAt(found), SAID_MAX);
  const isTaken = view.later.some((one) => one.start === message?.at && one.said === sentence && one.q !== answers);
  return sentence && putsOff(sentence) && !isTaken ? message.at : undefined;
}

/** Whether words answer nothing once the person put their question off (`mark`): typed before that, or they or the whole message they stand
 * in answer none (kit answersNothing). */
function isNoneSince(mark, answer, { sentences, heard }) {
  if (!mark) return false;
  const message = (foundIn(heard, answer.said)?.units ?? []).map(({ text }) => text);
  const isBefore = Boolean(heard) && isTypedHere(answer) && theirWords(heard, answer.said, mark.at) === null;
  return isBefore || [sentences, message].some(answersNothing);
}
/** Why a human's decision (`answer`, as it is signed) answers its question on words that are no answer, or null: they put it off, or it was
 * put off and they answer nothing since. */
function noAnswer(answer, { view, heard }) {
  if (answer.t !== 'decision' || !answer.answers || !isTheirs(answer)) return null;
  const sentences = sentencesOf(answer.said).map(({ text }) => text);
  const mark = view.later.findLast((one) => one.q === answer.answers);
  return sentences.some(putsOff) || isNoneSince(mark, answer, { sentences, heard })
    ? ['ready-open-question', filled(WORDS.noAnswer, { id: view.id, q: answer.answers })] : null;
}

module.exports = { requestAgreement, requestJudged, requestYes, startGiven, noAnswer };
