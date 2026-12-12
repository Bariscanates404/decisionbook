// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reader of contract cards: one card a file, contracts/<module>/<contract>.card.json in the work tree, each judged by treaty's
// card rules. A card is the repository's own text (a draft, or what a revision was signed from): reading one runs nothing and writes
// nothing, and a file that is no card is said with its refusal, never left out.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, hash: { sha256 }, paths: { resolveFrom, repoRel }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, ruleOf } = require('../contracts/codes.cjs');
const { SAID: shown } = require('../contracts/reading.cjs');
const { bound } = require('../contracts/shapes.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { anyOverlap } = require('../base/glob.cjs');
const { AS_DATA } = require('./relied.cjs');
const { CARDS, cardFrom } = require('./contractcards.helpers.cjs');

/** Each schema file the terms in a card's text name by a path of the repository, read -> [{ at, term, path, said, digest, unread }]:
 * the term's place in the card (from 1) and id, the digest it says (null: none), the address of the file's bytes in the work tree
 * (null: `unread` says why, no file there or the disk's own code). A path that is no path of the repository is never read. */
function schemasRead(io, text) {
  const terms = Object(bound.jsonOrNull(text ?? '')).terms;
  const named = (Array.isArray(terms) ? terms : [])
    .map((term, index) => ({ at: index + 1, term: Object(term).id, ...Object(Object(term).schema) }));
  return named.filter(({ path }) => treaty.isRepositoryPath(path)).map(({ at, term, path, digest: said = null }) => {
    const read = orRefused(() => io.fs.readBytes(path, AS_DATA), (refusal) => ({ unread: refusal.code }));
    const bytes = Buffer.isBuffer(read) ? { digest: `sha256:${sha256(read)}` } : { digest: null, unread: read?.unread ?? 'no-file' };
    return { at, term, path, said, ...bytes };
  });
}

/** Whether a schema file as schemasRead read it is not what its term says (no file there, or other bytes): THE one judge of a schema
 * that moved, for the verbs that read a card typed and for `contract check`. */
const schemaUnmet = (one) => one.digest !== one.said;

/** cardTyped(io, word) -> { file, text, card, schemas }: the card in the file typed (read from the folder the verb was typed in), judged
 * as every verb that reads one judges it, its path included: a card, and each schema file a term names there with exactly the bytes
 * the card says (card-schema-unread, card-schema-moved). A refusal says the digest of each schema file the card does not say, by the
 * term's place in the card: no word of a card that is not one is said back. */
function cardTyped(io, word) {
  const file = repoRel(io.root, resolveFrom(io.start ?? io.root, word));
  const text = io.typed(word, AS_DATA);
  const schemas = schemasRead(io, text);
  const toWrite = schemas.filter((one) => one.digest && one.digest !== one.said)
    .map((one) => filled(WORDS.contract.schema.write, { at: one.at, path: shown.says(one.path), digest: one.digest }));
  const card = orRefused(() => cardFrom(text, file), (refusal) => {
    throw Object.assign(refusal, { routes: [...toWrite, ...refusal.routes] });
  });
  const unmet = schemas.find(schemaUnmet);
  const code = unmet && (unmet.digest ? 'card-schema-moved' : 'card-schema-unread');
  if (unmet) throw Object.assign(fail(code, unmet.digest ? unmet.term : `${unmet.term}: ${unmet.unread}`), { routes: [...toWrite, ruleOf(code)] });
  return { file, text, card, schemas };
}

/** cardToSign(io, word, { module, contract }) -> the card a publish signs, judged as cardTyped judges it: one that names the module
 * and the contract typed (card-other, the ones it names) and that this module provides. A card of what the module expects of another
 * party is committed and tested, never published (card-expects): nobody on the other side reads this repository's signature. */
function cardToSign(io, word, { module, contract }) {
  const { card } = cardTyped(io, word);
  const unfit = (card.module !== module || card.contract !== contract ? 'card-other' : null) ?? (card.side === 'provides' ? null : 'card-expects');
  if (unfit) throw Object.assign(fail(unfit, `${card.module}/${card.contract}`), { routes: [ruleOf(unfit)] });
  return card;
}

/** One card file as data -> { file, module, text, card }; one that is no card: { file, module, card: null, refusal: { code, detail } }. */
function cardNamed(io, file) {
  const module = file.split('/')[1];
  return orRefused(() => {
    const text = io.fs.readText(file, AS_DATA);
    return { file, module, text, card: cardFrom(text, file) };
  }, (refusal) => ({ file, module, card: null, refusal: { code: refusal.code, detail: refusal.detail ?? null } }));
}

/** cardsHere(io) -> every card file of this repository, by path, each as cardNamed says it. A folder the disk refuses to list is said
 * as one entry that is no card, with the disk's code: never as a folder that holds none. */
function cardsHere(io) {
  const unlisted = (folder) => (refusal) => [{ file: folder, module: null, card: null, refusal: { code: refusal.code, detail: null } }];
  const filesOf = (folder) => orRefused(() => (io.fs.list(folder) || []).filter((name) => name.endsWith(CARDS.suffix))
    .map((name) => cardNamed(io, `${folder}/${name}`)), unlisted(folder));
  return orRefused(() => (io.fs.list(CARDS.folder) || []).flatMap((module) => filesOf(`${CARDS.folder}/${module}`)), unlisted(CARDS.folder));
}

/** cardsCrossed(io, planned) -> the cards here whose scope a planned path or glob overlaps. A file that is no card has no scope to
 * cross: cardsHere says it, with its refusal. */
const cardsCrossed = (io, planned) => cardsHere(io).filter((one) => one.card && anyOverlap(planned, one.card.scope));

module.exports = { schemasRead, schemaUnmet, cardTyped, cardToSign, cardsHere, cardsCrossed };
