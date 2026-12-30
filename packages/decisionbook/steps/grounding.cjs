// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The block a task is given of the sources its team named (core/text/grounding), over the work as far as it is known: the files and the
// words of the message that asks for it, the branch, the level those files give. READY works the duties out again from the plan.
const { WORDS } = require('../contracts/codes.cjs');
const { groundingOf } = require('../core/grounding.cjs');
const { groundingText, unreachedText } = require('../core/text/grounding.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { firstTime } = require('./here.cjs');
const store = require('./store.cjs');

/** -> the text | null: the team named no source. A sources file that does not read is said to the person, never passed over. */
async function groundingFor(io, { text, files, level }) {
  const { cards, unreadable } = store.readSources(io);
  return groundingText({ ...groundingOf(cards, { files, level, texts: [text, await io.git.branch()] }), unreadable });
}

/** What a plan of this work was not researched in: where nobody said where the team's rules live outside the code (`config`: the policy as
 * it reads), the line that has the AI say it to the person, once a session, its start or its first plan; else null. */
const gapFor = (io, config, session) => (store.sourcesKnown(io, config).unanswered && firstTime(io, session, ROW.unsourced)
  ? WORDS.sources.gap : null);

/** What a session's start says of the sources, as its say items: while nobody answered, that the research reads the code only; else the
 * named ones this machine does not reach yet. `config`: the policy as it reads. */
function sourcesAtStart(io, config, session) {
  const { cards, unanswered } = store.sourcesKnown(io, config);
  if (unanswered) return firstTime(io, session, ROW.unsourced) ? [{ key: 'decisionbook.unnamed', text: WORDS.sources.remind }] : [];
  const text = unreachedText(cards);
  return text ? [{ key: 'decisionbook.unreached', text }] : [];
}

module.exports = { groundingFor, gapFor, sourcesAtStart };
