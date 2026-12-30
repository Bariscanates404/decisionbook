// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The grounding sources a team names (contracts/sources.json): the text of the sources file read as its cards and written from them,
// and a card as sent judged and signed as the product keeps it. A card is the person's: in a session it stands on words they typed.
const { errors: { fail }, text: { lines: { filled } }, person: { noPersonWhy, OWN_TERMINAL } } = require('@atlasbound/kit');
const { SCHEMA, sourceProblems, viaRead } = require('../contracts/sources.cjs');
const { SHAPES, bound } = require('../contracts/shapes.cjs');
const { said: SAID_MAX } = require('../contracts/bounds.json');
const { WORDS: { sources: W, nothing: NOTHING }, shortOf, SHOWN: { sources: shown } } = require('../contracts/codes.cjs');
const { saidOf } = require('../contracts/line.cjs');
const { bareWord, globCovers, wordGlob } = require('../base/glob.cjs');
const { wordCut } = require('../base/words.cjs');
const { theirWords, unsaid } = require('./typed.cjs');

const UNREAD = 'sources-unreadable';
const INVALID = 'source-invalid';
const NO_WAY = 'source-via';
const NOT_SAID = 'source-not-said';

/** The cards a sources file's text holds, none where there is no file; one that does not read whole is refused, never read as fewer. */
function cardsIn(text) {
  if (text === null) return [];
  const value = bound.json(text, UNREAD);
  const { schema } = Object(value);
  if (schema !== SCHEMA) throw fail(UNREAD, filled(W.schema, { schema: shown.stray(String(schema)), known: SCHEMA }));
  const problems = sourceProblems('Sources', value);
  if (problems.length) throw fail(UNREAD, problems.join(', '));
  const twice = value.sources.find((card, i) => value.sources.findIndex((other) => other.id === card.id) !== i);
  if (twice) throw fail(UNREAD, filled(W.twice, { id: twice.id }));
  return value.sources;
}
/** The sources file's text of `cards`, by their ids, each card's words in the shape's order: the same cards are the same bytes. */
function sourcesText(cards) {
  const inOrder = (card) => Object.fromEntries(Object.keys(SHAPES.Source).map((field) => [field, card[field]]));
  return `${JSON.stringify({ schema: SCHEMA, sources: cards.map(inOrder).sort((a, b) => (a.id < b.id ? -1 : 1)) }, null, 2)}\n`;
}
/** The card of `id` among `cards`; none: refused with the ids there are. */
function sourceNamed(cards, id) {
  const card = cards.find((one) => one.id === id);
  if (!card) throw fail('source-unknown', filled(W.known, { id, ids: cards.map((one) => one.id).join(', ') || NOTHING }));
  return card;
}
/** `cards`, each with how this machine reaches it (`bound`: { <card id>: <via> }); `via` null: not set up here. */
const withVia = (cards, bound) => cards.map((card) => ({ ...card, via: bound[card.id] ?? null }));

/** The words that name a card, as the record keeps them: the whole sentences of a message the person typed in this session; at their own
 * terminal as typed. null: no message of theirs holds them. */
const wordsKept = (said, { actor, heard }) => (actor.who === 'terminal' ? wordCut(said, SAID_MAX) : theirWords(heard, said));
/** The refusal of an act on the sources that no person's word stands behind: in a session, that the words are none of theirs; outside one,
 * why nobody is taken to have typed it, and where it counts. -> [code, detail] */
const notSaidHere = ({ actor, heard }) => (heard ? unsaid(NOT_SAID, heard)
  : [NOT_SAID, filled(W.noPerson, { why: noPersonWhy(actor), ownTerminal: OWN_TERMINAL })]);

/** How this machine reaches a source, as it is kept: a folder by its path from the root. null: no way there is, a command that is more
 * than its name, or a folder git tracks no file of (what is read outside this repository leaves no receipt here). */
function viaTaken(via, tracked) {
  const read = viaRead(via);
  if (read?.door === 'cli' && read.name.split(' ').length > 1) return null;
  if (read?.door !== 'folder') return read && via;
  const folder = bareWord(read.name).split('/').filter(Boolean).join('/');
  return tracked.some((file) => file.startsWith(`${folder}/`)) ? `folder:${folder}` : null;
}
const viaRefused = (id, via) => [NO_WAY, `${id}: ${shown.stray(via)}: ${shortOf(NO_WAY)}`];

/** Every reason a card whose fields hold is refused: a path no file is under, no way to reach it, no name or no words of the person's
 * behind it. `paths`: its paths as the globs they mean. -> [[code, detail]] */
function cardRefused({ id, via }, { paths, said }, { tracked, person, types, ...evidence }) {
  const none = paths?.find((glob) => !tracked.some((file) => globCovers(glob, file)));
  return [via && !viaTaken(via, tracked) && viaRefused(id, via), none && [INVALID, filled(W.noFile, { id, glob: shown.stray(none) })],
    !person && ['person-unnamed', shortOf('person-unnamed', types)], said === null && notSaidHere(evidence)].filter(Boolean);
}
/** A card as sent, judged on the files git tracks and on who acts -> { card: as the file keeps it, via: its binding, null where it names
 * none } | { problems: [[code, detail]] }. A folder typed in its `when` is the folder's files, as the protect verb reads it. */
function cardTaken(sent, asked) {
  const wrong = sourceProblems('SourceSent', sent);
  if (wrong.length) return { problems: [[INVALID, wrong.join(', ')]] };
  const paths = sent.when?.paths?.map((word) => wordGlob(word, asked.tracked));
  const said = wordsKept(saidOf(sent), asked);
  const problems = cardRefused(sent, { paths, said }, asked);
  if (problems.length) return { problems };
  const { via, ...card } = sent;
  return { card: { ...card, ...(paths && { when: { ...sent.when, paths } }), by: asked.person, at: asked.at, said: said || undefined },
    via: via ? viaTaken(via, asked.tracked) : null };
}
/** The cards of one call, each judged; a second card of an id in the same call is refused: the file holds one card of an id, and one
 * that held two would not read again. */
const cardsTaken = (sent, asked) => sent.map((card, i) => (sent.findIndex((other) => other.id === card.id) === i ? cardTaken(card, asked)
  : { problems: [[INVALID, filled(W.twice, { id: shown.stray(String(card.id)) })]] }));

module.exports = { cardsIn, sourcesText, sourceNamed, withVia, wordsKept, notSaidHere, viaTaken, viaRefused, cardsTaken };
