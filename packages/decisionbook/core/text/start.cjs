// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a session start (and `resume`) says of the branch's open plan, in its byte budget: of a READY plan, frozen, the intake a new
// session builds from (ADR I-6): settled decisions with the person's sentences, files, what research found, questions parked with someone
// else; else the draft, what it lacks and its one call; or that there is none; and what changed in the protection.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { start: shown }, branchWord } = require('../../contracts/codes.cjs');
const { isDraft, isUnsealed } = require('../../contracts/planstate.cjs');
const { isShown, isSettled, decisionRef } = require('../../contracts/line.cjs');
const { scopeOf } = require('../fold.cjs');
const { byTime } = require('../../base/time.cjs');
const { bytes, boundedLines } = require('./budget.cjs');
const { showCall, replaceLine, jsonCall } = require('./calls.cjs');
const { draftWhy, asideWay, heldTitles } = require('./gate.cjs');
const { openLines, unreadOurs, NONE } = require('./open.cjs');
const { heldCauses, onlyCommitFrees } = require('../rubric.cjs');
const { pinnedLines } = require('./contract.cjs');
const { lineAs, DECISION_SETTLED, findingLines, stepLine, openQuestionLines, parkedLines, teamLines, confirmLines,
  assumptionLine, levelLine } = require('./records.cjs');

const { says: { start: { bytes: START_BYTES, open: OPEN_SHOWN, assumed: ASSUMED_SHOWN,
  listMin: LIST_MIN } } } = require('../../contracts/bounds.json');

/** The branch's draft, the first thing a session does: that it is the work in progress, to be finished before any research or edit;
 * what it lacks, whose each part is and the one call that shows it (the gate's own sentence); other work only on the person's answer. */
function draftLines(view, branch) {
  const slots = { id: view.id, level: view.level.level, branch: shown.branch(branchWord(branch)), title: shown.title(view.title) };
  return [filled(WORDS.draftOpen, slots), filled(WORDS.draftNotReady, { why: draftWhy(view) }), asideWay(view.id)];
}

/** What the AI chose by itself, no one's decision: an assumption, or a decision it took. */
const choiceLine = (one) => (one.key ? `- ${lineAs(one, DECISION_SETTLED)}` : assumptionLine(one));
/** Under the decisions: how a person replaces one, the open questions, the AI's last choices, the last note,
 * where more is; a heading stands only over its lines. */
function tailLines(view, decided) {
  const replace = decided.length ? [replaceLine(decisionRef({ plan: view.id, key: '<key>' }))] : [];
  const questions = openQuestionLines(view);
  const open = questions.length ? [WORDS.open, ...questions.slice(0, OPEN_SHOWN)] : [];
  const chosen = [...view.assumptions, ...view.decisions.filter((d) => isShown(d) && !isSettled(d))].sort(byTime).slice(-ASSUMED_SHOWN);
  const assumed = chosen.length ? [WORDS.assumed, ...chosen.map(choiceLine)] : [];
  const note = view.notes.slice(-1).map((n) => filled(WORDS.lastNote, { note: shown.text(n.text) }));
  return [...replace, ...open, ...assumed, ...note, WORDS.more];
}

function readyPlanLines(view, branch, max) {
  const held = heldCauses(view).map((cause) => cause.code); // every cause that holds it, as the gate reads it: no edit passes
  const heldTitle = held.length ? `, ${heldTitles(held)},` : '';
  const title = filled(WORDS.startTitle,
    { id: view.id, held: heldTitle, branch: shown.branch(branchWord(branch)), title: shown.title(view.title) });
  const goal = view.goal ? [filled(WORDS.goalLine, { goal: shown.goal(view.goal) })] : [];
  const top = [title, ...(held.length ? held.map((code) => WORDS.held[code].line) : [WORDS.frozen]), WORDS.data, levelLine(view.level),
    filled(WORDS.whyLine, { why: shown.why(view.why) }), ...goal,
    filled(WORDS.filesLine, { files: shown.files(scopeOf(view).join(', ')) })];
  const decided = view.decisions.filter((d) => isShown(d) && isSettled(d)).map((d) => `- ${lineAs(d, DECISION_SETTLED)}`);
  const heading = filled(WORDS.settled, { call: showCall(view.id, 'decisions') });
  const settled = [...confirmLines(view.confirm, view.amended), ...(decided.length ? [heading] : [])];
  const tail = tailLines(view, decided);
  const room = max - bytes([...top, ...settled, ...tail]);
  const each = Math.floor((room - Math.min(bytes(decided), Math.floor(room / 2))) / 2); // the decisions first, up to half the room
  // the steps and the findings, each a list under its heading in its share; none, or no room for more than its heading: no line
  const lists = [[WORDS.stepsLeft, view.steps.map(stepLine), 'plan'], [WORDS.found, findingLines(view), 'research']]
    .flatMap(([heading, list, node]) => (list.length && each >= LIST_MIN
      ? boundedLines({ head: [heading], list, tail: [], max: each, more: showCall(view.id, node) }) : []));
  const head = [...top, ...lists, ...settled];
  return boundedLines({ head, list: decided, tail, max, more: showCall(view.id, 'decisions') });
}

// whose the branch's open plan is to a session (steps/open openFor) where it is said in one line: its words and the key it is said by
const ONE_LINE = { teammate: { words: WORDS.draftTheirs, key: 'decisionbook.draft' },
  earlier: { words: WORDS.draftLeft, key: 'decisionbook.draft' } };
/** `open`: the branch's open plan; `whose` it is to the session; `items`: the open items (steps/touch); `parked`: questions waiting with
 * someone on the team (steps/teammate), said whatever the plan, as the open items are, each in a share of the room (where a plan file that
 * does not read can be this work's, no plan is asked for); under the plan, each pin that applies in one line and its call. */
function startText(open, branch, { max = START_BYTES, whose = 'mine', items = NONE, parked = [], idle, carried = [] } = {}) {
  const waiting = parkedLines(parked);
  const after = [
    ...boundedLines({ head: waiting.slice(0, 1), list: waiting.slice(1), tail: teamLines(parked), max: Math.floor(max / 3), more: jsonCall('inbox') }),
    ...boundedLines({ head: [], list: openLines(items), tail: [], max: Math.floor(max / 2), more: jsonCall('inbox') })];
  const around = (lines) => [...lines, ...after].join('\n');
  if (!open) return around(unreadOurs(items.unread).length ? [] : idle); // `idle`: what a branch with no plan is told (steps/start)
  return around(planPart(open, branch, { whose, max, around: after, carried }));
}
// the open plan's part: one line where the session is told it in one, or it is unsealed (its commit is said first, steps/start, and alone
// where nothing else frees it); else
// the draft, or the READY plan in the room the rest leaves, then
// each pin it rests on (and whether it is read here), then what its method carries across /clear (`carried`: core/carry), in that
// frame's own room
function planPart(open, branch, { whose, max, around, carried }) {
  const slots = { id: open.id, branch: shown.branch(branchWord(branch)), title: shown.title(open.title),
    files: shown.openFiles(scopeOf(open).join(', ')) };
  if (ONE_LINE[whose]) return [filled(ONE_LINE[whose].words, slots)];
  if (isUnsealed(open)) return onlyCommitFrees(open) ? [] : [filled(WORDS.closedOpen, slots)];
  const pinned = pinnedLines(open.receipts.pins, open.id);
  return [...(isDraft(open) ? draftLines(open, branch) : readyPlanLines(open, branch, max - bytes([...around, ...pinned, '']))),
    ...pinned, ...carried];
}

/** The start's text as the one thing said of the branch's open plan in a context (the cli's rule by key: the same text again says
 * nothing); `short`: the line that stands for it in a context that already holds an older one. A draft's one line has its own key,
 * so the draft said whole once a message is on it is said in full. */
const startSaid = (text, whose = 'mine') => ({ key: ONE_LINE[whose]?.key ?? 'decisionbook.start', text,
  short: `${text.split('\n')[0]}; ${WORDS.changedSince}` });
/** DecisionBook's part of a /resume-handoff, under its heading, after the person's handoff. */
const sharedPart = (text) => [WORDS.shared, text].join('\n');

/** What the protection lost and gained since the last session (core/policy), for the AI to tell the person. */
function changedLine({ gone, added, unreadable }) {
  const lost = gone.length ? [`${WORDS.noLonger} ${shown.gone(gone.join(', '))}`] : [];
  const gained = added.length ? [`${WORDS.newly} ${shown.added(added.join(', '))}`] : [];
  const torn = unreadable ? [WORDS.unreadable] : [];
  return `${WORDS.changed}: ${[...lost, ...gained, ...torn].join('; ')}.`;
}
/** What needs a plan here and that nothing else does (`config`: the policy as it reads), and what is asked first in any file, said with
 * each task prompt; where nothing is protected, only the latter. */
function scopeLine({ protect, danger }) {
  const all = [...new Set([...protect, ...danger])].join(', ');
  const globs = shown.protected(all);
  const scope = all ? [filled(WORDS.scope, { globs: globs === all ? all : `${globs}${WORDS.scopeCut}` })] : [];
  return [...scope, WORDS.askFirst].join(' ');
}
const unreadableLine = (why) => `${WORDS.tell} ${shortOf('policy-unreadable')} (${why}).`;

module.exports = { startText, startSaid, sharedPart, changedLine, scopeLine, unreadableLine };
