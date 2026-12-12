// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// core/text/contracttests' helper module: the small sayings its texts share, every value through the ONE scrub of contract texts.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS: { contractTests: SAYS } } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');

// the call that takes a term's bindings out, as the person types it (`whose`: the card's file or the pin's name)
const unbindCall = (whose, term) => filled(SAYS.unbindCall, { whose: shown.text(whose), term: shown.id(term) });
// whose term a row binds, in words
const boundWhoseSaid = (row) => (row.card ? filled(SAYS.card, { card: shown.says(row.card) })
  : filled(SAYS.pin, { pin: shown.name(row.pin) }));
// lines of the binding file that were no rows and went with a write: said, never silent
const droppedSaid = (answer) => (answer.dropped ? filled(SAYS.dropped, { dropped: answer.dropped, store: answer.store }) : '');

module.exports = { unbindCall, boundWhoseSaid, droppedSaid };
