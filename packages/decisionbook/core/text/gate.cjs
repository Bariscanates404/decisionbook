// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the gate says when it denies or asks: the code, the file, the code's sentence and why in this case; the one line for a
// file the frozen plan took in; the same for a shell command's writes and for the stop check.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { gate: shown } } = require('../../contracts/codes.cjs');
const { WAITED_FOR, questionState, questionsIn, conflictsIn } = require('../../contracts/line.cjs');
const { rivalText, putOffSaid, assumedLines } = require('./records.cjs');
const { instead } = require('./gate.helpers.cjs');

/** A cause as every refusal says it: its code's sentence, or `said`, its own words here, and what of it holds in this case. */
const causeText = ({ code, why, said }, types) => `${said ?? shortOf(code, types)}${why ? ` (${why})` : ''}`;
/** `why`: what holds in this case; `noOne`: the host asks nobody here (gate.helpers `instead`; `plan`: the plan judged); `types`: codes
 * shortOf; `said`: the words of this case where the code's own name a way that is not open in it. */
function gateReason({ code, file, plan, why = '', noOne = false, types, said }) {
  return `${WORDS.gatePrefix} ${code}: ${file}: ${causeText({ code, why, said }, types)}${instead(code, { noOne, file, plan, types })}`;
}

/** How an open plan is left for other work: only on the person's answer, recorded on it as theirs (one record, in the sentence). */
const asideWay = (id) => filled(WORDS.asideWay, { id, record: JSON.stringify({ t: 'aside', by: '', said: WORDS.asideSaid }) });

/** Why a file is outside the READY plan (`named`: a path names it, but only since the person's yes), and the higher level it brings. */
const outsideWhy = (plan, level, named) => [filled(named ? WORDS.outsideUnseen : WORDS.outsidePlan, { id: plan.id }),
  ...(level !== plan.ready.level ? [filled(WORDS.outsideGrows, { level: WORDS.levels[level] })] : [])].join('; ');

const SHOWN_OR_ASKED = 'gaps'; // the row of the AI's choices: a line it read fills it, or the person's answer
/** The choices of the AI in a draft that nothing it saw is named for, and what it does with each before any yes; none: ''. */
function gapsWhy({ unmet }) {
  const row = unmet.find(({ id }) => id === SHOWN_OR_ASKED);
  return row ? filled(WORDS.draftGaps, { choices: row.gaps.map((text) => `"${shown.text(text)}"`).join('; ') }) : '';
}
/** The branch's draft, the same at a session's start and at a denied edit: its id, the rows it lacks, which of them the AI fills now with
 * no one asked, each choice of its own it shows a line for or asks before any yes, the ONE thing needed of the person as a plain question
 * (each blocking question with no answer of theirs and, where forks are short, each fork asked and not answered; else, with no such choice
 * left, their yes), and the one call that shows it all as an add to fill. */
function draftWhy(draft) {
  const rows = draft.unmet.map((row) => row.id);
  if (!rows.length) return filled(WORDS.draftWhole, { id: draft.id });
  const mine = draft.unmet.filter((row) => !row.theirs && row.id !== SHOWN_OR_ASKED).map((row) => row.id);
  // one parked with someone else (`to`) is theirs to answer, never the person's to be asked
  const asked = questionsIn(draft, WAITED_FOR).filter((q) => !q.to && (q.blocking || (rows.includes('answers') && q.decides)));
  const open = asked.map((q) => `${shown.q(q.q)}: ${shown.text(q.text)}${putOffSaid(questionState(draft, q).later)}`);
  const gaps = gapsWhy(draft);
  const yes = rows.includes('confirm') && !gaps ? [WORDS.draftYes, ...assumedLines(draft).map((line) => `${line} `)].join('') : '';
  const ask = open.length ? filled(WORDS.draftAsk, { questions: open.join('; ') }) : yes;
  return filled(WORDS.draftHere, { id: draft.id, rows: rows.join(', '), ask: `${gaps}${ask}`,
    mine: mine.length ? filled(WORDS.draftMine, { rows: mine.join(', ') }) : '' });
}

/** What a session of another task is told of the branch's READY plan, with its task and at a denied edit alike: the plan stands, and what
 * is done with each thing the person's message may ask for. */
const otherTaskWhy = (plan) => filled(WORDS.otherTask, { id: plan.id, title: shown.title(plan.title),
  record: JSON.stringify({ t: 'resume', why: WORDS.otherTaskWhy }), aside: JSON.stringify({ t: 'aside', by: '', said: WORDS.asideSaid }) });
/** Why a plan whose person's decisions hold a conflict covers no edit: each conflict, its lines, who and their words. */
const conflictWhy = (plan) => conflictsIn(plan.decisions).map(rivalText).join(' ');
/** Why the branch's draft holds no edit of a file it does not name. */
const elsewhereWhy = (draft) => filled(WORDS.draftElsewhere, { id: draft.id });

/** Why (`why`) a READY plan waits for its next `ready`, then the rows it lacks for it, where it lacks any. */
const lackingWhy = (plan, why) => (plan.unmet.length ? `${why}; ${draftWhy(plan)}` : why);
/** Why a READY plan whose level rose covers no edit: the level it is now, what made it so, and what that level still lacks. */
const outgrownWhy = (plan) => `${filled(WORDS.outgrown, { level: WORDS.levels[plan.level.level], why: shown.text(plan.level.signals.join(', ')) })}; ${draftWhy(plan)}`;

/** Why a policy write is the person's: the globs it takes out. */
const takesOutWhy = (globs) => shown.takesOut(filled(WORDS.takesOut, { globs: globs.join(', ') }));
/** Why a READY plan is asked about once: who committed it, or that no yes to it is recorded on this machine. */
const cameFromWhy = (author) => (author ? `${WORDS.cameWith} ${shown.author(author)}` : WORDS.notMadeHere);

/** A shell command whose writes cannot be placed; `what`: the folder it writes, or why it was not read, or ''; `said`: its own words
 * where the code's do not fit (git's merge family). */
function unplacedReason(what, said = shortOf('shell-unplaced'), noOne = false, types = undefined) {
  const about = what ? `${what}: ` : '';
  return `${WORDS.gatePrefix} shell-unplaced: ${about}${said}${instead('shell-unplaced', { noOne, types })}`;
}
/** A shell read's ask (`noOne`: gate.helpers `instead`): too long to read (`unread`), behind a cd to no folder that is there (`lost`), a
 * command's own words for files it never names (`shellUnnamed`), or a write not placed. */
function unplacedOf(read, { unread, lost }, noOne = false, types = undefined) {
  if (unread || lost) return unplacedReason(unread ? WORDS.shellUnread : WORDS.shellLost, undefined, noOne, types);
  const own = read.why.find((w) => w.code === 'shell-writes-unnamed' && Object.hasOwn(WORDS.shellUnnamed, w.word));
  return own ? unplacedReason(own.word, WORDS.shellUnnamed[own.word], noOne, types) : unplacedReason('', undefined, noOne, types);
}

/** The gate's reason for the file a shell command writes, then that the command writes it and what lets it pass. */
const shellReason = (reason, file) => [reason, `${WORDS.shellWrites} ${file}; ${WORDS.shellNext}`].join('\n');

/** Every reason one write is refused for, in one reply, so one round fixes them all: each cause that holds its plan, then the promise's. */
const everyReason = (reasons) => reasons.join(' ; ');

/** The Stop check's block: its code, the files (or the plan) it names, the code's sentence. */
const stopReason = (code, named) => `${WORDS.stopPrefix} ${code}: ${shown.files(named.join(', '))}: ${shortOf(code)}`;

/** The titles of the causes that hold a READY plan (core/rubric heldCauses), in their order: what a session's start and the inbox say. */
const heldTitles = (codes) => codes.map((code) => WORDS.held[code].title).join('; ');

module.exports = { causeText, gateReason, heldTitles, conflictWhy, otherTaskWhy, outsideWhy, outgrownWhy, lackingWhy, elsewhereWhy,
  draftWhy, asideWay, takesOutWhy, cameFromWhy, unplacedReason, unplacedOf, shellReason, everyReason, stopReason };
