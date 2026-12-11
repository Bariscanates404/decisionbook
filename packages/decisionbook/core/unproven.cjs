// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. G2, prove at once: a turn (Stop) or an agent (SubagentStop) may not end while a finding of its plan is open with no try in the
// running app ('finding-unproven'). It is no single nudge: the same findings hold every end. The ways on are the record's own: reproduced
// with its evidence, not reproduced (dropped), not run (blocked with why). After ASKS refusals of the same findings the end is held with
// 'finding-ask-person' until the message asks the person about each of them by its id and ends on the question; then it goes on,
// traced 'finding-asked'. It never passes silently.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');

const W = WORDS.bug.gate;
const ASKS = 3;

/** The findings of `found` (each { plan, bug }) open with no try in the running app. */
const untried = (found) => found.filter(({ bug }) => bug.outcome.state === 'open' && !bug.verified);

/** Each of `held` (each { plan, bug }) in words with what to do next, and the ids the ask names -> { said, ids }; none held: both
 * empty. */
const untriedSaid = (held) => ({ ids: held.map(({ bug }) => bug.id),
  said: [...held.map(({ bug }) => filled(W.unproven, { bug: bug.id, title: bug.title })), ...(held.length ? [W.unprovenNext] : [])] });

/** Whether `message` asks the person about each finding of `ids`: it names every id and ends on a question. */
function askedAbout(message, ids) {
  const text = String(message ?? '').trim();
  return ids.length > 0 && ids.every((id) => new RegExp(`(?<![\\w-])${id}(?![\\w-])`, 'u').test(text)) && /\?\s*\S{0,3}$/u.test(text);
}

/** The end of a turn held by `ids` (the findings and unreadable plans its gate named, as data) for the `times`-th time before this
 * one (0: the first): its code, and the words of the ask once the refusals reached ASKS; asked: the message asks the person about
 * each, so the end goes on. */
function heldAgain(times, ids, message) {
  if (times < ASKS) return { code: null };
  if (askedAbout(message, ids)) return { code: 'finding-asked' };
  return { code: 'finding-ask-person', said: filled(W.askPerson, { times, ids: ids.join(', ') }) };
}

module.exports = { ASKS, untried, untriedSaid, heldAgain };
