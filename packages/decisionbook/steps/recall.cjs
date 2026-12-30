// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { awaitedOrRefused } = require('../base/refusal.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { sessionAdd, saidByPack, keepReads, ruleGiven } = require('./here.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { eventFile } = require('./host.cjs');
const { says: { recall: { bytes: RECALL_BYTES } }, walk: { seeds: SEEDS } } = require('../contracts/bounds.json');
const { openLines } = require('../core/text/open.cjs');
const { namedFiles, workFiles, cardsFor } = require('./area.cjs');
const { untouchedOf } = require('../core/recall.cjs');
const { packFor } = require('./pack.cjs');
const { planPrompt } = require('./prompt.cjs');
const { NEXT } = require('../core/promptway.cjs');
const { placedWork, branchWork, closeStanding } = require('./closing.cjs');
const { turnJudged } = require('./stop.cjs');
const { turnUnjudged } = require('./heard.cjs');
const { promiseSay, promptPromise } = require('./promise.cjs');
const store = require('./store.cjs');
const { openItems } = require('./touch.cjs');
const trust = require('./trust.cjs');

// a coded failure of the walk keeps today's answer, counted in n (recallUnread), so the nudge and the pack never go; a statement the
// prompt holds is kept and its promise said in this same answer; the rule of whose words a decision holds comes last, after the
// cards or the pack, and takes none of their room
async function recallPrompt(event, io) {
  const { rule = [], next, ...said } = await promptSaid(event, io);
  const told = await recalled(said, next, event, io);
  if (rule.length) ruleGiven(io, event.session_id);
  return rule.length ? { ...told, out: { ...told.out, say: [...(told.out.say || []), ...rule] } } : told;
}
async function recalled(said, next, event, io) {
  if (next === NEXT.nothing) return said;
  const text = String(event.prompt || '').trim();
  const session = event.session_id ?? null;
  if (next === NEXT.pack) return promptPack(said, text, session, io);
  return awaitedOrRefused(() => promptCards(said, text, session, io), () => ({ ...said, n: { ...said.n, recallUnread: 1 } }));
}
/** What the last turn's end held, where its check never came to an answer (its deadline, a read that failed) and so held nothing: judged
 * now, for the person's next message to say. -> the text | null */
async function heldUnsaid(event, io) {
  if (!turnUnjudged(io, event.session_id)) return null;
  const { out } = await turnJudged({ ...event, stop_hook_active: false }, io);
  return out.verdict === 'deny' ? filled(WORDS.turnLost, { reason: out.reason }) : null;
}
/** What every prompt is told before any card or pack: a promise its statement made, the plan's line, and as its context (said each
 * time: the person's own ask) the close the session's plan waits for, or the commit its close left. */
async function promptSaid(event, io) {
  const promise = await promptPromise(event, io);
  const asked = await planPrompt(event, io);
  const say = [...promise.say, ...(asked.out.say || [])];
  const closes = await closeStanding(io, event.session_id, await branchWork(io));
  const unsaid = await heldUnsaid(event, io); // what the last turn's end could not say in time
  const context = [asked.out.context, unsaid, closes.told].filter(Boolean).join('\n');
  return { ...asked, out: { ...asked.out, ...(say.length && { say }), ...(context && { context }) }, n: { ...asked.n, ...promise.n } };
}

async function promptCards(said, text, session, io) {
  const { branch, web } = await placedWork(io);
  const files = await workFiles(io, web, { text, session, branch });
  const nudge = said.out.say || [];
  const room = RECALL_BYTES - Buffer.byteLength(nudge.map((s) => s.text).join(''));
  const { say, n } = await cardsFor(io, web, { files, text, branch, session, said: saidByPack(io, session) }, room);
  if (!n.cards) return { ...said, n: { ...said.n, ...n } };
  const out = { code: 'prompt-recall', say: [...say, ...nudge], ...(said.out.context && { context: said.out.context }) };
  return { out, code: 'prompt-recall', n: { ...said.n, ...n, nudged: nudge.length } };
}

// the pack is said once per context by the cli's one rule, a later different one as its short line; a record that uses one of its plans
// is linked
async function promptPack(said, text, session, io) {
  const { pack, grounding, gap, n } = await packFor(io, { text, session, door: 'card', unreadSaid: true });
  const say = [...(said.out.say ?? []), { key: 'decisionbook.pack', text: pack.text, short: WORDS.packShort },
    ...(grounding ? [{ key: 'decisionbook.sources', text: grounding }] : [])]; // no short form: another task's duties are said whole
  const context = [said.out.context, gap].filter(Boolean).join('\n'); // the gap with every such prompt: the pack is said once a context
  return { ...said, out: { ...said.out, say, ...(context && { context }) }, n: { ...said.n, ...n } };
}

// an event with no session is no one's: nothing is given
async function recallFile(event, io) {
  const file = await eventFile(event, io);
  if (!file) return { out: { code: 'recall-none' }, code: 'recall-none' };
  if (!event.session_id) return { out: { code: 'recall-unkept' }, code: 'recall-unkept' };
  const promise = await promiseSay(io, { file });
  const room = RECALL_BYTES - Buffer.byteLength(promise.say.map((s) => s.text).join(''));
  const { branch, web } = await placedWork(io);
  const { say, n } = await cardsFor(io, web, { files: [file], branch,
    session: event.session_id, said: saidByPack(io, event.session_id) }, room);
  sessionAdd(io, event.session_id, { t: ROW.file, file });
  if (event.tool_name === 'Read') keepReads(io, event.session_id, [file], 'Read');
  const given = [...promise.say, ...(n.cards ? say : [])];
  const code = (n.cards && 'recall-given') || (promise.say.length && 'recall-promise') || 'recall-none';
  return { out: { code, file, ...(given.length ? { say: given } : {}) }, code, n: { ...n, ...promise.n } };
}

/** The earlier plans of the area a path or words name, the plans unread and the files no plan touched; with none it is typed wrong (exit 2
 * with its usage), never a guess. */
async function related({ rest }, io) {
  if (!rest.length) throw fail('args-invalid', WORDS.usage.related);
  const { branch, web } = await placedWork(io);
  const files = namedFiles(io, rest.join(' ')).slice(0, SEEDS);
  const { cards, n } = await cardsFor(io, web, { files, text: rest.join(' '), branch, session: io.session });
  const unverified = (card, view = web.views.find((v) => v.id === card.id)) => Boolean(view?.confirm && !trust.confirmedHere(io, view));
  const open = openLines(await openItems(io, web), cards.map((card) => card.id));
  return { out: { cards: cards.map((card) => ({ ...card, unverified: unverified(card) })), unread: store.unreadPlans(web),
    untouched: untouchedOf(web, files), open }, code: cards.length ? 'plan-shown' : 'recall-none',
    n: { ...n, cards: cards.length } };
}

module.exports = { recallPrompt, recallFile, related };
