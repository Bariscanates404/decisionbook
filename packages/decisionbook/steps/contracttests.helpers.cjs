// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/contracttests' helper module: a path typed at a verb as a file of the repository, the card a path under contracts/ names (also
// one that is gone), the key of the card or pin a word names, a refusal with its code's next step, why a file is no test file, and
// the one write of the binding file.
const treaty = require('@atlasbound/treaty');
const { paths: { resolveFrom, repoRel, inStore }, person: { typedFor } } = require('@atlasbound/kit');
const { ruleOf } = require('../contracts/codes.cjs');
const { TESTS, MERGED, isPlainWord, testsText } = require('../contracts/contracttests.cjs');
const { isBookFile, CARDS } = require('../contracts/shapes.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { boundOwnerKey, testsOrdered } = require('../core/contracttests.cjs');
const { keepLine } = require('./attributes.cjs');
const { cardFileOf } = require('./contractcards.helpers.cjs');
const { AS_DATA } = require('./relied.cjs');

const TREATY = `${treaty.LAYOUT.pins.split('/')[0]}/`;

/** A path typed at a verb, as its path in the repository (typed from the folder the verb runs in); one outside it: null. */
const typedFile = (io, word) => repoRel(io.root, resolveFrom(io.start ?? io.root, word));
/** The card a path names by where it lies, contracts/<module>/<contract>.card.json -> <module>/<contract>, whether or not a file is
 * there; any other path: null. */
const cardNameAt = (file) => (file?.startsWith(`${CARDS.folder}/`) && file.endsWith(CARDS.suffix)
  ? file.slice(CARDS.folder.length + 1, -CARDS.suffix.length) : null);
/** Where the pin of a name lies, and the pin a path names by where it lies (whether or not a file is there; any other path: null). */
const pinFileOf = (name) => `${treaty.LAYOUT.pins}/${name}.json`;
const pinNameAt = (file) => (file.startsWith(`${treaty.LAYOUT.pins}/`) && file.endsWith('.json')
  ? file.slice(treaty.LAYOUT.pins.length + 1, -'.json'.length) : null);
/** The key of the card or pin a typed word names: a card by its file's place, else a pin by the word. */
const ownerKeyTyped = (io, word, card = cardNameAt(typedFile(io, word))) => boundOwnerKey(card ? { card } : { pin: word });
/** What a person types for the card or pin a row binds a term of: the card's file, the pin's name. */
const ownerWordOf = (row) => (row.card ? cardFileOf(row.card) : row.pin);
/** What `judged` makes, or its coded refusal with what to do about it, as its code's rule says it. */
const orTaught = (io, judged) => orRefused(judged, (refusal) => {
  throw Object.assign(refusal, { routes: refusal.routes ?? [ruleOf(refusal.code, typedFor(io))].filter(Boolean) });
});
/** Why `file` (a typed path as typedFile reads it) is no test file, as a word, with the text of one that is: outside the repository,
 * the product's or a contract's own file, an odd name, no file there, or one the disk does not hand over as a regular file's text. */
function testFileRead(io, file) {
  if (file === null) return { why: 'outside' };
  if (cardNameAt(file) || isBookFile(file) || inStore(file) || file.startsWith(TREATY)) return { why: 'own' };
  if (!isPlainWord(file)) return { why: 'name' };
  if (!io.fs.exists(file)) return { why: 'missing' };
  const text = orRefused(() => io.fs.readText(file, AS_DATA), () => null);
  return typeof text === 'string' ? { text } : { why: 'unread' };
}

/** The file of bound tests written whole, in its one order, once .gitattributes says git joins its lines (two branches that bind
 * different terms then merge with no conflict). */
function testsKept(io, rows) {
  keepLine(io, MERGED);
  io.fs.writeAtomic(TESTS, testsText(testsOrdered(rows)));
}

module.exports = { testsKept, typedFile, cardNameAt, pinFileOf, pinNameAt, ownerKeyTyped, ownerWordOf, orTaught, testFileRead };
