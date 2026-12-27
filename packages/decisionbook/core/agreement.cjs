// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the agreement a message of the person holds (kit's agreementOf, kept on its prompt row as the message was typed) opens, and
// nothing beyond it: the one yes given before a plan is seen (ADR I-13), of the first plan its request opens, a small fix inside that
// request; and the start of work beside a question it puts off. In every doubt the person is asked again.
const { person: { saidAfter }, repo: { fileRole }, said: { sentencesOf, quotedAt, putsOff, answersNothing },
  text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { QUIET_ROLES } = require('../contracts/rubric.cjs');
const { isTheirs, isTypedHere, isAnswered, assumedFor, putOff } = require('../contracts/line.cjs');
const { said: SAID_MAX } = require('../contracts/bounds.json');
const { wordCut } = require('../base/words.cjs');
const { isGlob } = require('../base/glob.cjs');
const { scopeOf } = require('./fold.cjs');
const { planLevel } = require('./level.cjs');
const { unitsKept, foundIn, wholeAt, theirWords } = require('./typed.cjs');
const { coverOf } = require('./agreement.helpers.cjs');

const { beyond: BEYOND } = WORDS.requestYes;
const wholeSaid = (message) => unitsKept(message.said).map(({ text }) => text).join(' ');

/** The agreement of the person's newest message that may open a plan by itself: an approval only as the session's first message, a word to
 * begin only beside the sentence that asks for the work; null: neither. `heard`: their prompts, oldest first. */
function openingAgreement(heard) {
  const agrees = heard?.at(-1)?.agrees;
  return agrees?.asks && (agrees.kind === 'starts' || heard.length === 1) ? agrees : null;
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
 * message (`at`) put off, each with the AI's assumption. */
function questionsBeyond(view, { kind, at }) {
  const open = view.questions.filter((q) => !isAnswered(view, q));
  const beside = open.filter((q) => kind === 'starts' && assumedFor(view, q) && putOff(view, q).start === at);
  if (kind === 'starts' && !beside.length) return BEYOND.starts;
  const asked = open.filter((q) => !beside.includes(q));
  return asked.length ? filled(BEYOND.question, { q: asked.map((q) => q.q).join(', ') }) : null;
}
/** What of a plan goes beyond the message that agrees, in the order it is said; null: nothing. */
function beyondRequest(view, { kind, at, named, isFirst, danger, risk }) {
  const { level, code, signals } = planLevel(view, danger, risk);
  if (!isFirst) return BEYOND.used;
  if (level !== 'micro' || code || signals.length) return BEYOND.level;
  return questionsBeyond(view, { kind, at }) ?? filesBeyond(view, named) ?? (view.decisions.every(isTheirs) ? null : BEYOND.decided);
}
/** The yes of `confirm` where it quotes the agreement of the newest message and none came since the plan's `new`. `opening`:
 * steps/opening's { isFirst, named }, null for no such agreement. -> { said: the whole message, so the record holds what was agreed to,
 * request: when it was typed, open?: the questions it put off, amended } | { beyond: what the message does not cover } | null: no such
 * agreement, or other words are quoted */
function requestYes(confirm, { actor, heard, view, opening, danger, risk }) {
  const agrees = openingAgreement(heard);
  if (!agrees || actor.who !== 'prompt' || saidAfter(actor, view.at) === 'yes') return null;
  if (!quotedAt(confirm.said, sentencesOf(agrees.said)).length) return null;
  const message = heard.at(-1);
  const beyond = beyondRequest(view, { kind: agrees.kind, at: message.at, ...opening, danger, risk });
  if (beyond) return { beyond };
  const open = view.questions.filter((q) => !isAnswered(view, q)).map((q) => q.q);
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

module.exports = { openingAgreement, requestYes, startGiven, noAnswer };
