// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Where a file typed at a contract verb and a card lie in a repository, and a card read from its file's text. No file is read here.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, canonical: { strictRead }, paths: { resolveFrom, repoRel } } = require('@atlasbound/kit');
const { cardName } = require('../contracts/contracttests.cjs');
const { ruleOf } = require('../contracts/codes.cjs');
const { bound, CARDS } = require('../contracts/shapes.cjs');
const { orRefused } = require('../base/refusal.cjs');

const BOM = '\u{feff}';
/** A path typed at a verb, as its path in the repository (typed from the folder the verb runs in); one outside it: null. */
const typedFile = (io, word) => repoRel(io.root, resolveFrom(io.start ?? io.root, word));
/** Where the card named <module>/<contract> lies in a repository. */
const cardFileOf = (name) => `${CARDS.folder}/${name}${CARDS.suffix}`;

/** cardFrom(text, file) -> the card a file's text holds, or a coded refusal with its code's own next step: no file (card-missing), text
 * that is no JSON, that writes a key twice or is no card (card-malformed or a term's own refusal, the field named), a file under
 * contracts/ that lies elsewhere than its module and contract put it (card-misplaced, the path it belongs at). `file`: its path in the
 * repository, null for one outside. */
function cardFrom(text, file = null) {
  return orRefused(() => {
    if (text === null) throw fail('card-missing');
    const card = treaty.contractCard(bound.json(text, 'card-malformed'));
    // a key written twice reads as its last value: a person shown the first would sign another card
    orRefused(() => strictRead(text.startsWith(BOM) ? text.slice(BOM.length) : text), (refusal) => {
      throw fail('card-malformed', refusal.code);
    });
    const home = cardFileOf(cardName(card));
    if (file?.startsWith(`${CARDS.folder}/`) && file !== home) throw fail('card-misplaced', home);
    return card;
  }, (refusal) => {
    throw Object.assign(refusal, { routes: [ruleOf(refusal.code)] });
  });
}

module.exports = { typedFile, cardFileOf, cardFrom };
