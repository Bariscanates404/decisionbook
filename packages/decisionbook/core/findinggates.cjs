// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The gates of the findings a plan keeps, as judges (steps/finding asks them): at a turn's end, at an agent's and at the close.
// G1 'finding-unrecorded': a finding is kept the moment it is found: every FINDING of a hunt's or an end-to-end agent's answer names the
//   bug record its plan keeps for it (`bug:<id>` in its proof), and the close asks the same of each finding its hunt's passes kept.
// G2 'finding-unproven': no end while a finding is open with no try in the running app. No single nudge: the same findings hold every end,
//   until the record says reproduced, dropped or blocked with why. After ASKS refusals the end is held with 'finding-ask-person' until the
//   message asks the person about each of them by its id and ends on the question; then it goes on, traced 'finding-asked'.
// G3 'finding-evidence-missing': every finding tried as reproduced holds the rule for its surface with the bytes on disk (core/evidence);
//   a plan file or line not read that can be this work's holds the end too: the gate fails closed on its own records.
// G5 'close-findings-open': none is left open at the close: each is issued, dropped, blocked, a duplicate, or decided by the person (their
//   own decision of key finding.<id> that stands). (G4, an issue's check, is core/issuegate.)
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { bugIdsIn } = require('../contracts/bug.cjs');
const { personsDecisions } = require('../contracts/line.cjs');
const { finding: { asks: ASKS } } = require('../contracts/bounds.json');
const { mentions } = require('../base/words.cjs');
const { bugProven } = require('./evidence.cjs');

const W = WORDS.bug.gate;
const NAMES = 'bug:'; // how a proof names its record: this word, then the finding's id

/** The bug id a finding's proof names (a word that starts `bug:<id>`); none: null. */
const bugNamed = (text) => String(text ?? '').replaceAll('\n', ' ').split(' ').filter((word) => word.startsWith(NAMES))
  .map((word) => bugIdsIn(word).find((id) => word.startsWith(`${NAMES}${id}`))).find(Boolean) ?? null;

/** Every finding of `findings` (each { at, bug? }) that names no bug record `known` holds (the ids of plan `plan`'s findings), in words;
 * [] when each is kept. */
const findingsUnkept = (findings, known, plan) => findings.filter((one) => !one.bug || !known.has(one.bug))
  .map((one) => (one.bug ? filled(W.unknownBug, { at: one.at, bug: one.bug, plan }) : filled(W.unrecorded, { at: one.at, plan })));

/** The findings the hunt's passes of `view` kept that name no bug record (`known`: its findings' ids), each as the close says it. */
const unrecordedAtClose = (view, known) => view.reviews.flatMap((one) => one.hunt?.findings ?? [])
  .filter((one) => !one.bug || !known.has(one.bug)).map((one) => filled(W.closeUnrecorded, { at: one.at }));

/** The findings of `found` (each { plan, bug }) open with no try in the running app. */
const untried = (found) => found.filter(({ bug }) => bug.outcome.state === 'open' && !bug.verified);

/** Each of `held` (each { plan, bug }) in words with what to do next, and the ids the ask names -> { said, ids }; none held: both
 * empty. */
const untriedSaid = (held) => ({ ids: held.map(({ bug }) => bug.id),
  said: [...held.map(({ bug }) => filled(W.unproven, { bug: bug.id, title: bug.title })), ...(held.length ? [W.unprovenNext] : [])] });

/** Whether `message` asks the person about each finding of `ids`: it names every id and ends on a question. */
function askedAbout(message, ids) {
  const text = String(message ?? '').trim();
  const after = text.slice(text.lastIndexOf('?') + 1).trim(); // what closes a question: a quote, a bracket, bold
  return ids.length > 0 && ids.every((id) => mentions(text, id)) && text.includes('?') && after.length <= 3 && !after.includes(' ');
}

/** The end of a turn held by `ids` (the findings and unreadable plans its gate named, as data) for the `times`-th time before this
 * one (0: the first): its code, and the words of the ask once the refusals reached ASKS; asked: the message asks the person about
 * each, so the end goes on. */
function heldAgain(times, ids, message) {
  if (times < ASKS) return { code: null };
  if (askedAbout(message, ids)) return { code: 'finding-asked' };
  return { code: 'finding-ask-person', said: filled(W.askPerson, { times, ids: ids.join(', ') }) };
}

/** What `found` (each { plan, bug }) and `refused` (the plan files and lines not read, { id, why }) lack -> { said: in words, ids: each
 * such plan and each finding that does not hold, as the ask names them }, both empty when every reproduced finding holds. `filesOf(plan,
 * bug)`: a finding's bytes as the disk holds them; `atCapture`: the screen runner's own end, which asks no runner's mark (its stop
 * writes its own); `unread`: the sha256 of each screenshot a run took here that could not be read. */
function unevidenced(found, refused, filesOf, { atCapture = false, unread = [] } = {}) {
  const tried = found.filter(({ bug }) => bug.verified?.result === 'reproduced' && ['open', 'issued'].includes(bug.outcome.state));
  const lacking = tried.map(({ plan, bug }) => ({ id: bug.id, whys: bugProven(bug, filesOf(plan, bug), atCapture, unread).problems }))
    .filter(({ whys }) => whys.length);
  return { ids: [...refused.map(({ id }) => id), ...lacking.map(({ id }) => id)],
    said: [...refused.map((one) => one.why),
      ...lacking.flatMap(({ id, whys }) => whys.map((why) => filled(W.evidence, { bug: id, why })))] };
}

/** The findings of `bugs` (one plan's, folded) left open at the close of `view`, in words; [] when none is. */
const unsettled = (bugs, view) => bugs.filter((bug) => bug.outcome.state === 'open'
  && !personsDecisions(view, `finding.${bug.id}`).length)
  .map((bug) => filled(W.open, { bug: bug.id, state: bug.verified?.result ?? bug.outcome.state, title: bug.title }));

module.exports = { ASKS, bugNamed, findingsUnkept, unrecordedAtClose, untried, untriedSaid, heldAgain, unevidenced, unsettled };
