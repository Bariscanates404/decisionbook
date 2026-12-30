// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the sources verbs answer: each card whole, a line per field it holds, and what was recorded or taken out. A card's words are a
// teammate's text, so each goes through kit's safe.line: no line end or control character of it reaches a line.
const { text: { lines: { filled }, safe }, person: { OWN_TERMINAL } } = require('@atlasbound/kit');
const { WORDS: { sources: W } } = require('../../contracts/codes.cjs');
const { viaRead } = require('../../contracts/sources.cjs');
const { dayHere } = require('../../base/time.cjs');

// how a person says that there is no source, where the word counts: the one sentence of it, in the list and in doctor's line
const SAY_NONE = filled(W.sayNone, { ownTerminal: OWN_TERMINAL });

/** When a card is a duty, in words; the catalogue's words where it never is. */
function dutySaid({ when, always }) {
  const said = [when?.paths?.length && filled(W.dutyPaths, { paths: when.paths.map(safe.line).join(', ') }),
    when?.prefixes?.length && filled(W.dutyIds, { prefixes: when.prefixes.map(safe.line).join(', ') }), always && W.dutyAlways].filter(Boolean);
  return said.length ? said.join('; ') : W.catalogue;
}

/** How this machine reaches a card, in words; where nothing here says how, that and the card's own line for one who has no access. */
function reachSaid({ via, setup }) {
  if (!via) return filled(W.notHere, { setup: setup ? `: ${safe.line(setup)}` : '' });
  const { door, name } = viaRead(via);
  return filled(W.reached[door], { name: safe.line(name ?? '') });
}

/** A card whole: its head, then a line for each thing it says, last how this machine reaches it, or the one step that is left here. */
function cardLines(card) {
  const fields = ['where', 'holds', 'search', 'trust', 'setup'].filter((field) => card[field]).map((field) => [field, safe.line(card[field])]);
  const said = card.said ? `: "${safe.line(card.said)}"` : '';
  const by = filled(W.namedBy, { by: safe.line(card.by), day: dayHere(card.at), said });
  return [filled(W.head, { id: card.id, name: safe.line(card.name), product: card.product }),
    ...[...fields, ['when', dutySaid(card)], ['by', by], ['here', reachSaid(card)], ...(card.via ? [] : [['next', filled(W.bindNext, { id: card.id })]])].map(([field, text]) => filled(W.field, { field: W.fields[field], text }))];
}

/** The cards whole; with none, the person's word that there is none, or that nobody answered. */
function sourcesListText({ cards, none }) {
  if (cards.length) return cards.flatMap(cardLines).join('\n');
  return none ? filled(W.noneSaid, { by: safe.line(none.by), said: none.said ? ` ("${safe.line(none.said)}")` : '' }) : filled(W.none, { sayNone: SAY_NONE });
}
/** What is known of the sources in one line, as doctor, setup and the protect verb say it: each source with how this machine reaches it,
 * whose word it is that there is none, or that nobody answered yet. */
const stateLine = ({ cards, none }) => filled(W.stateIs, { state: cards.map((card) => filled(W.stateCard, { id: card.id, here: reachSaid(card) })).join(', ')
  || (none ? filled(W.state.none, { by: safe.line(none.by) }) : filled(W.state.unanswered, { sayNone: SAY_NONE })) });
const sourcesNoneText = ({ none, file }) => filled(W.noneKept, { by: safe.line(none.by), file });
const sourcesAddedText = ({ cards, file }) => [filled(W.added, { ids: cards.map((card) => card.id).join(', '), file }),
  sourcesListText({ cards })].join('\n');
const sourcesRemovedText = ({ id, file }) => filled(W.removed, { id, file });

/** One server the scan found: its name, how it is reached, and whose files name it. */
function serverLine({ name, transport, address, hosts }) {
  const how = [transport, address].filter(Boolean).map(safe.line).join(', ');
  return filled(W.scan.server, { name: safe.line(name), how: how ? ` (${how})` : '', hosts: hosts.join(', ') });
}
/** What is connected here, by name; last what no file can say: the connectors of an account. */
function sourcesScanText({ servers, unread, commands, remote, folders }) {
  const line = (words, names) => (names.length ? [filled(words, { names: names.map(safe.line).join(', ') })] : []);
  return [W.scan.servers, ...(servers.length ? servers.map(serverLine) : [W.scan.none]),
    ...unread.map((file) => filled(W.scan.unread, { file: safe.line(file) })), ...line(W.scan.commands, commands),
    ...line(W.scan.remote, remote ? [remote] : []), ...line(W.scan.folders, folders), W.scan.account].join('\n');
}

module.exports = { dutySaid, reachSaid, stateLine, sourcesScanText, sourcesListText, sourcesAddedText, sourcesRemovedText,
  sourcesNoneText };
