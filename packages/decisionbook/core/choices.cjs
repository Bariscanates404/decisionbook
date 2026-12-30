// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the AI chose by itself in a plan, called an assumption or a decision: which choices stand, which of them no yes covers yet,
// and which name nothing that was seen for them.
const { repo: { fileRole } } = require('@atlasbound/kit');
const { QUIET_ROLES } = require('../contracts/rubric.cjs');
const { refIs, refValue, plannedPath } = require('../contracts/shapes.cjs');
const { ASKED, questionState, isTheirs, isSettled, isLive, sameSlot, decisionRef } = require('../contracts/line.cjs');
const { mentions, placesCited, numbersIn } = require('../base/words.cjs');
const { anyOverlap } = require('../base/glob.cjs');
const { isAfter } = require('../base/time.cjs');
const { BROWSER_KEY } = require('./check.cjs');
const { isTermCounted, isTermNamed } = require('./pins.cjs');
const { decisionPlace } = require('./fold.cjs');

/** THE choices plan `v` holds that no person made: each assumption but one a question of it asks (it goes by where that question stands),
 * and each decision of the AI's that stands, no person having decided its key. */
const ownChoices = (v) => [...v.assumptions.filter((a) => !v.questions.some((q) => q.q === a.q)),
  ...v.decisions.filter((d, i) => !isSettled(d) && !d.proposed
    && !v.decisions.some((o, k) => sameSlot(o, d) && (isTheirs(o) || (k > i && !o.proposed))))];
/** Those written after `at`, which a yes typed or recorded then does not cover: whatever its sender calls one, code cannot tell what it
 * changes. A record that names a contract's term says what the contract settles; the browser proof's says how the work was looked at. */
const lateChoices = (v, at) => ownChoices(v).filter((one) => isAfter(one.at, at) && one.key !== BROWSER_KEY && !isTermNamed(v, one));
/** What the AI chose in an earlier plan `v` that no person settled since: an assumption (one that stands in for a question until that is
 * answered), or a live decision of the AI's. */
const unsettledChoices = (v) => [...v.assumptions.filter((a) => !v.questions.some((q) => q.q === a.q && questionState(v, q).state
  === ASKED.answered)), ...v.decisions.filter((d) => isLive(d) && !isSettled(d))];
/** A choice as a text says it. */
const choiceText = (one) => one.text ?? `${one.key} = ${one.value}`;

/** What only the why of a planned file sets: each such text with a number no question or assumption of the plan holds and no decision of a
 * person says, where none of theirs is on that file either. A test's or a doc's why says what follows from a rule, so it sets none; a rule
 * in words alone is not told from a description of the work. */
function setInWhys(v) {
  const theirs = v.decisions.filter(isTheirs);
  const said = [...theirs.flatMap((d) => [d.value, d.said]), ...v.questions.flatMap((q) => [q.text, q.proposal]),
    ...v.assumptions.map((a) => a.text)];
  const isSaid = (number) => said.some((text) => text && mentions(text, number));
  return v.links.filter((l) => l.rel === 'plans' && !QUIET_ROLES.includes(fileRole(plannedPath(l)).role))
    .filter((l) => !anyOverlap([plannedPath(l)], theirs.flatMap(decisionPlace)))
    .filter((l) => !numbersIn(l.why ?? '').every(isSaid)).map((l) => ({ text: l.why, why: '' }));
}
/** The choices of a draft nothing was seen for: each assumption of the AI, and each value only a planned file's why sets, that names no
 * line it read (`<file>:<line>` of a file read in the plan's sessions), no source it looked in, no person's answer or decision it follows
 * from, no earlier plan and no contract's term, and that no question of the plan asks (`q`). Each is a gap: shown by a line, or asked
 * before the yes, never taken in silence. */
function unseenChoices(v) {
  if (v.ready) return []; // frozen: the person's yes covers what the plan took
  const answered = v.questions.filter((q) => questionState(v, q).state === ASKED.answered).map((q) => q.q);
  const decided = v.decisions.filter(isTheirs).flatMap((d) => [d.key, decisionRef(d)]);
  const plans = v.links.filter((l) => refIs('plan', l.to)).map((l) => refValue(l.to));
  const names = [...v.looks.flatMap((look) => [look.source, look.ref]), ...answered, ...decided, ...plans].filter(Boolean);
  const isRead = ({ file }) => v.receipts.read.some((read) => read === file || read.endsWith(`/${file}`));
  const isSeen = (a, said = `${a.text}\n${a.why}`) => placesCited(said).some(isRead) || names.some((name) => mentions(said, name))
    || isTermCounted(v, a);
  return [...ownChoices(v).filter((one) => one.text !== undefined), ...setInWhys(v)].filter((one) => !isSeen(one));
}

module.exports = { ownChoices, lateChoices, unsettledChoices, unseenChoices, choiceText };
