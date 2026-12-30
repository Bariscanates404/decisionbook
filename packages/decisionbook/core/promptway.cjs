// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a message of the person is told of planning, and what the prompt's answer gives after it.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { isDraft } = require('../contracts/planstate.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { UNANSWERED, questionsIn } = require('../contracts/line.cjs');
const { scopeLine } = require('./text/start.cjs');
const { isGuarded } = require('./gate.cjs');
const { requestAgreement } = require('./agreement.cjs');

// what follows what a task is told: the plan pack, where it is told to plan; nothing, where the branch's open plan was said (no card or
// pack sends the session to a new one); else the cards of the plans its files met
const NEXT = Object.freeze({ pack: 'pack', cards: 'cards', nothing: 'nothing' });

/** Whether the files a request names all need no plan (none named: it cannot tell). */
const namesOnlyFree = (config, named) => named.length > 0 && !named.some((file) => isGuarded(config, file));
/** Why the approval in a message is no yes, where it holds one. */
const notCounted = (missed) => (missed ? [filled(WORDS.requestYes.notCounted, { why: missed })] : []);
const withContext = (code, context) => ({ code, ...(context && { context }) });
/** What a task prompt is told of planning (`open`: the branch's draft; `none`: what a branch with none is told; `named`: the files the
 * message names; `heard`: the session's messages): with every such message what needs a plan here, before any way to one, so no other file
 * is planned or waits for a yes; then that way. -> { code, context?, draft?, next } */
function promptWay({ config, named, open, none = WORDS.unplanned, whose, heard }) {
  const told = (code, ...way) => withContext(code, [...(config ? [scopeLine(config)] : []), ...way].join('\n'));
  // the draft is said as the start says it (once per context by its key): never a pack towards a new plan
  if (open && whose === 'mine') return { ...told('prompt-earlier'), draft: true, next: NEXT.nothing };
  if (config && namesOnlyFree(config, named)) return { ...told('prompt-passed', WORDS.scopeOnly), next: NEXT.cards };
  // what the message agrees to may open one small fix by itself (core/agreement): that way stands in place of the one below
  const { opens, missed } = requestAgreement(heard);
  const yes = opens && !open && { record: JSON.stringify({ t: 'confirm', by: '', said: opens.said }) };
  if (yes) return { ...told('prompt-nudge', filled(WORDS.requestYes.told[opens.kind], yes)), next: NEXT.pack };
  // with no plan at all the one way to it is said each time too: the pack is said once, the person's later message may be the one
  // that parks a question or leaves the work to a teammate
  return { ...told('prompt-nudge', ...(open ? [] : [none, ...notCounted(missed)])), next: NEXT.pack };
}

/** The one rule of whose words a decision holds, said with every message of the person that may carry one: a task message told to plan
 * (`planned`: a plan opens from it), any message while the branch's plan is a draft, and the answers (one of the `open` plans of the branch
 * holds a question no human answered yet); said by its key once per context before the answers and once with them. -> [say item] | [] */
function whoseRule(open, planned) {
  const isAwaited = open.some((v) => questionsIn(v, UNANSWERED).length);
  const may = isAwaited || planned || open.some(isDraft);
  return may ? [{ key: isAwaited ? 'decisionbook.answers' : 'decisionbook.whose', text: WORDS.whoseGuide, short: WORDS.whoseShort }] : [];
}

module.exports = { NEXT, promptWay, whoseRule };
