// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a plan's looks say of the sources its work must look in (core/grounding): whether a look was really made (a receipt of the
// tool, command or file it went through; of a page only the person opens, their own pasted words), what the person left out, and which
// duties are still owed. A receipt shows that a call answered, never that its answer was understood.
const { host: { mcpTool }, said: { isAbout }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { ANSWERED, viaRead } = require('../contracts/sources.cjs');
const { WORDS: { sources: W }, shortOf } = require('../contracts/codes.cjs');
const { saidOf } = require('../contracts/line.cjs');
const { LEVELS } = require('../contracts/rubric.cjs');
const { theirWords } = require('./typed.cjs');
const { scopeOf } = require('./fold.cjs');
const { groundingOf } = require('./grounding.cjs');
const { raiseOf } = require('./method.cjs');

const TOOL_CHARACTERS = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-'];
/** A server's name as the host writes it in its tools' names: any other character is a `_`. */
const inToolName = (server) => [...server].map((char) => (TOOL_CHARACTERS.includes(char) ? char : '_')).join('');
// whether a look through each door was made, over what this plan's sessions called and read (`called`: the tools and commands that
// answered) and what the person typed
const MADE = {
  mcp: ({ name, called }) => called.some((tool) => tool.startsWith(mcpTool(inToolName(name), ''))),
  cli: ({ via, called }) => called.includes(via),
  url: ({ called }) => called.includes('WebFetch'),
  folder: ({ name, read }) => read.some((file) => file.startsWith(`${name}/`)),
  person: ({ record, heard }) => theirWords(heard, saidOf(record)) !== null,
};
/** A look that says it answered through a way (`via`: this machine's to the card, null: none) nothing here shows was used. One that could
 * not be used needs no receipt: the person's word is asked for that. -> [code, detail] | null */
function lookUnmade(record, via, seen) {
  if (!ANSWERED.includes(record.state)) return null;
  const { door, name } = via ? viaRead(via) : { door: 'none', name: null };
  if (via && MADE[door]({ record, via, name, ...seen })) return null;
  return ['source-not-looked', `${record.source}: ${filled(W.unmade[door], { name, id: record.source })}: ${shortOf('source-not-looked')}`];
}

/** The last record that source `id` could not be used; null: none. */
const unusedLook = (view, id) => view.looks.findLast((look) => look.source === id && !ANSWERED.includes(look.state)) ?? null;
/** Whether the person said this work goes on without source `card` (their words were judged as they were recorded, core/heard ownRefused):
 * not in the very words of their yes to the plan, unless those name the source. Said once it holds, however often it is tried again. */
const isLeftOut = (view, card) => view.skips.some((skip) => skip.source === card.id
  && (skip.said !== view.confirm?.said || isAbout(skip.said, `${card.id} ${card.name} ${card.product}`)));
/** The sources a plan's work must look in, worked out from the plan as it now stands (its files, the messages that asked for it, its
 * branch, its level) -> { duties, owed: [{ card, look }], those with no look that answered and no word of the person's to go on without
 * it; look: the last that could not be used, null where there is none }. */
function sourcesStanding(view) {
  const { receipts: { sources, asked }, branch, level } = view;
  const { duties } = groundingOf(sources.cards, { files: scopeOf(view), texts: [branch, ...asked], level: level?.level ?? level });
  const isSettled = (card) => view.looks.some((look) => look.source === card.id && ANSWERED.includes(look.state)) || isLeftOut(view, card);
  return { duties, owed: duties.filter((card) => !isSettled(card)).map((card) => ({ card, look: unusedLook(view, card.id) })) };
}
/** What a plan is asked beyond its level's rows: its method's, and the sources' where its work must look in one or their file does not
 * read: a plan with neither is asked nothing more. */
const raisesOf = (view) => ({ ...raiseOf(view), ...((view.receipts.sources.unreadable || sourcesStanding(view).duties.length)
  && { sources: Object.fromEntries(LEVELS.map((level) => [level, 1])) }) });

module.exports = { lookUnmade, unusedLook, sourcesStanding, raisesOf };
