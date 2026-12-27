// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the gate says when it denies or asks: the code, the file, the code's sentence and why in this case; the one line for a
// file the frozen plan took in; the same for a shell command's writes and for the stop check.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { gate: shown } } = require('../../contracts/codes.cjs');
const { isWaiting, putOff, conflictsIn } = require('../../contracts/line.cjs');
const { rivalText, putOffSaid } = require('./records.cjs');
const { instead } = require('./gate.helpers.cjs');

/** `why`: what holds in this case; `noOne`: the host asks nobody here (gate.helpers `instead`); `types`: codes
 * shortOf. */
function gateReason({ code, file, why = '', noOne = false, types }) {
  const inCase = why ? ` (${why})` : '';
  return `${WORDS.gatePrefix} ${code}: ${file}: ${shortOf(code, types)}${inCase}${instead(noOne, types)}`;
}

/** How an open plan is left for other work: only on the person's answer, recorded on it as theirs (one record, in the sentence). */
const asideWay = (id) => filled(WORDS.asideWay, { id, record: JSON.stringify({ t: 'aside', by: '', said: WORDS.asideSaid }) });

/** Why a file is outside the READY plan (`named`: a path names it, but only since the person's yes), and the higher level it brings. */
const outsideWhy = (plan, level, named) => [filled(named ? WORDS.outsideUnseen : WORDS.outsidePlan, { id: plan.id }),
  ...(level !== plan.ready.level ? [filled(WORDS.outsideGrows, { level: WORDS.levels[level] })] : [])].join('; ');

const PERSONS = ['questions', 'danger', 'standards', 'confirm']; // the rubric rows only a person's words fill
/** The branch's draft, the same at a session's start and at a denied edit: its id, the rows it lacks, which of them the AI fills now
 * with no one asked, the ONE thing needed of the person as a plain question (each blocking question with no answer of theirs and,
 * where forks are short, each fork asked and not answered; else their yes), and the one call that shows it all as an add to fill. */
function draftWhy(draft) {
  const rows = draft.unmet.map((row) => row.id);
  if (!rows.length) return filled(WORDS.draftWhole, { id: draft.id });
  const mine = rows.filter((row) => !PERSONS.includes(row));
  const asked = draft.questions.filter((q) => isWaiting(draft, q) && (q.blocking || (rows.includes('answers') && q.decides)));
  const open = asked.map((q) => `${shown.q(q.q)}: ${shown.text(q.text)}${putOffSaid(putOff(draft, q))}`);
  const yes = rows.includes('confirm') ? WORDS.draftYes : '';
  const ask = open.length ? filled(WORDS.draftAsk, { questions: open.join('; ') }) : yes;
  return filled(WORDS.draftHere, { id: draft.id, rows: rows.join(', '), ask,
    mine: mine.length ? filled(WORDS.draftMine, { rows: mine.join(', ') }) : '' });
}

/** Why the branch's READY plan covers no edit of a session of another task: the plan, and how the session goes on with it instead. */
const otherTaskWhy = (plan) => filled(WORDS.otherTask, { id: plan.id, record: JSON.stringify({ t: 'resume', why: WORDS.otherTaskWhy }) });
/** Why a plan whose person's decisions hold a conflict covers no edit: each conflict, its lines, who and their words. */
const conflictWhy = (plan) => conflictsIn(plan.decisions).map(rivalText).join(' ');
/** Why the branch's draft holds no edit of a file it does not name. */
const elsewhereWhy = (draft) => filled(WORDS.draftElsewhere, { id: draft.id });

/** Why a READY plan that grew past its level covers no edit: the level it is now, and what that level still lacks. */
const outgrownWhy = (plan) => `${filled(WORDS.outgrown, { level: WORDS.levels[plan.level.level] })}; ${draftWhy(plan)}`;

/** Why a policy write is the person's: the globs it takes out. */
const takesOutWhy = (globs) => shown.takesOut(filled(WORDS.takesOut, { globs: globs.join(', ') }));
/** Why a READY plan is asked about once: who committed it, or that no yes to it is recorded on this machine. */
const cameFromWhy = (author) => (author ? `${WORDS.cameWith} ${shown.author(author)}` : WORDS.notMadeHere);

/** A shell command whose writes cannot be placed; `what`: the folder it writes, or why it was not read, or ''; `said`: its own words
 * where the code's do not fit (git's merge family). */
function unplacedReason(what, said = shortOf('shell-unplaced'), noOne = false, types = undefined) {
  const about = what ? `${what}: ` : '';
  return `${WORDS.gatePrefix} shell-unplaced: ${about}${said}${instead(noOne, types)}`;
}
/** A shell read's ask (`noOne`: gate.helpers `instead`): too long to read, a command's own words for files it never names
 * (`shellUnnamed`), or a write not placed. */
function unplacedOf(read, unread, noOne = false, types = undefined) {
  if (unread) return unplacedReason(WORDS.shellUnread, undefined, noOne, types);
  const own = read.why.find((w) => w.code === 'shell-writes-unnamed' && Object.hasOwn(WORDS.shellUnnamed, w.word));
  return own ? unplacedReason(own.word, WORDS.shellUnnamed[own.word], noOne, types) : unplacedReason('', undefined, noOne, types);
}

/** The gate's reason for the file a shell command writes, then that the command writes it and what lets it pass. */
const shellReason = (reason, file) => [reason, `${WORDS.shellWrites} ${file}; ${WORDS.shellNext}`].join('\n');

/** Every reason one write is refused for, in one reply, so one round fixes them all: each cause that holds its plan, then the promise's. */
const everyReason = (reasons) => reasons.join(' ; ');

/** The Stop check's block: its code, the files (or the plan) it names, the code's sentence. */
const stopReason = (code, named) => `${WORDS.stopPrefix} ${code}: ${shown.files(named.join(', '))}: ${shortOf(code)}`;

/** The titles of the causes that hold a READY plan (core/gate heldCauses), in their order: what a session's start and the inbox say. */
const heldTitles = (codes) => codes.map((code) => WORDS.held[code].title).join('; ');

module.exports = { gateReason, heldTitles, conflictWhy, otherTaskWhy, outsideWhy, outgrownWhy, elsewhereWhy,
  draftWhy, asideWay, takesOutWhy, cameFromWhy, unplacedReason, unplacedOf, shellReason, everyReason, stopReason };
