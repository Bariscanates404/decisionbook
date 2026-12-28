// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The verbs over the sources a team names (`sources list | add | remove | none | bind`): each reads the one committed file through
// steps/store, hands it to the judgement (core/sources) and writes it whole. In a session a card, taking one out, and that there is none
// stand on the person's own words. How this machine reaches each card is steps/bindings'.
const { errors: { fail }, host: { draftsOf }, person: { typedFor }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { CONFIG, argOf, refuseSecrets } = require('../contracts/shapes.cjs');
const { FILE } = require('../contracts/sources.cjs');
const { WORDS, shortOf } = require('../contracts/codes.cjs');
const { cardsTaken, sourceNamed, withVia, wordsKept, viaTaken, viaRefused } = require('../core/sources.cjs');
const { unsaid } = require('../core/typed.cjs');
const { recordPlace, batchRefusal } = require('../core/text/refused.cjs');
const { trackedNow } = require('./changed.cjs');
const { boundHere, keepBound } = require('./bindings.cjs');
const { sessionEvidence, actedBy } = require('./heard.cjs');
const store = require('./store.cjs');

/** `list`: the cards, or the person's word that there is none (`none`), or that nobody answered: `unanswered`, where files are protected. A
 * policy that does not read holds no word of theirs and asks nothing. */
async function listSources(_args, io) {
  const { none, unanswered } = store.sourcesKnown(io, store.readPolicy(io).config);
  return { out: { cards: withVia(store.teamSources(io), boundHere(io)), none, unanswered }, code: 'sources-shown' };
}

/** `add`: every card judged, all or none written, with this machine's way to each; a card of an id already here takes its place; the
 * first card ends a person's word that there is none. */
async function addSources({ rest }, io) {
  const usage = filled(WORDS.usage.sourcesAdd, { drafts: draftsOf(io.session) });
  const sent = [].concat(argOf(rest[0], usage));
  if (!sent.length) throw fail('plan-args', usage);
  refuseSecrets(sent, (i) => filled(WORDS.recordOf, { n: i + 1, count: sent.length }));
  const here = store.teamSources(io);
  const asked = { ...actedBy(await sessionEvidence(io)), tracked: await trackedNow(io), at: io.clock.now(), types: typedFor(io) };
  const taken = cardsTaken(sent, asked);
  const refused = taken.flatMap(({ problems }, i) => (problems ? [{ place: recordPlace(i, sent.length, false), problems }] : []));
  if (refused.length) {
    const { code, detail } = batchRefusal(refused);
    throw fail(code, detail);
  }
  const cards = taken.map(({ card }) => card);
  store.writeSources(io, [...here.filter((card) => !cards.some((one) => one.id === card.id)), ...cards]);
  const { config } = store.readPolicy(io); // one that does not read holds no word of theirs to end
  if (store.sourcesKnown(io, config).none) store.writeNoSource(io, config, null);
  keepBound(io, Object.fromEntries(taken.filter(({ via }) => via).map(({ card, via }) => [card.id, via])));
  return { out: { cards: withVia(cards, boundHere(io)), file: FILE }, code: 'sources-added' };
}

/** `remove <id>`: at their own terminal the person's act; in a session on the words that say so (`--said`), typed there. */
async function removeSource({ rest: [id], flags }, io) {
  if (!id) throw fail('plan-args', WORDS.usage.sourcesRemove);
  const cards = store.teamSources(io);
  const card = sourceNamed(cards, id);
  const evidence = actedBy(await sessionEvidence(io));
  if (wordsKept(String(flags.said ?? ''), evidence) === null) throw fail(...unsaid('source-not-said', evidence.heard));
  store.writeSources(io, cards.filter((one) => one !== card));
  keepBound(io, { [id]: null });
  return { out: { id, file: FILE }, code: 'sources-removed' };
}

/** `none`: the person's word that this repository has no outside source, kept beside their protect answer with who said it: at their own
 * terminal the act itself (`door`: setup's question too), in a session on the words that say so (`--said`), typed there. */
async function noSources({ flags, door = 'sources-command' }, io) {
  const config = store.bookConfig(io);
  const cards = store.teamSources(io);
  if (cards.length) throw fail('sources-named', filled(WORDS.sources.namedHere, { ids: cards.map((card) => card.id).join(', '), why: shortOf('sources-named') }));
  const evidence = actedBy(await sessionEvidence(io));
  const said = wordsKept(String(flags.said ?? ''), evidence);
  if (said === null) throw fail(...unsaid('source-not-said', evidence.heard));
  refuseSecrets([{ said }], () => 'sources none');
  if (!evidence.person) throw fail('person-unnamed', shortOf('person-unnamed', typedFor(io)));
  const none = { answer: 'none', by: evidence.person, door, ...(said && { said }) }; // no time: two teammates write the same bytes
  store.writeNoSource(io, config, none);
  return { out: { none, file: CONFIG }, code: 'sources-none' };
}

/** `bind <id> <via>`: how this machine reaches a card the team named; the card stays as it is, so whoever works here may say it. */
async function bindSource({ rest: [id, ...words] }, io) {
  if (!words.length) throw fail('plan-args', WORDS.usage.sourcesBind);
  const card = sourceNamed(store.teamSources(io), id);
  const asked = words.join(' ');
  refuseSecrets([{ via: asked }], () => id);
  const via = viaTaken(asked, await trackedNow(io));
  if (!via) throw fail(...viaRefused(id, asked));
  keepBound(io, { [id]: via });
  return { out: { cards: withVia([card], boundHere(io)) }, code: 'source-bound' };
}

module.exports = { listSources, addSources, removeSource, noSources, bindSource };
