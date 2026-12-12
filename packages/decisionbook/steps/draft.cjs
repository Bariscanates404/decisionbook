// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract draft <card file>`: one card judged and shown as a person reads it, before anyone signs. It reads the file
// typed, wherever it lies (a session drafts outside contracts/ first), and judges it as a publish does (steps/contractcards), then says
// how many tracked files each scope glob matches and where the card or its module outgrew what a person reads at a glance. It writes
// nothing and signs nothing, so a session may run it; every value it shows goes through the one scrub of contract texts.
const treaty = require('@atlasbound/treaty');
const { errors: { fail } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { globCovers, tooBroad } = require('../base/glob.cjs');
const { trackedNow } = require('./changed.cjs');
const { cardTyped, cardsHere } = require('./contractcards.cjs');

async function contractDraft({ rest: [word] }, io) {
  if (typeof word !== 'string') throw fail('plan-args', WORDS.usage.contractDraft);
  const { file, text, card, schemas } = cardTyped(io, word);
  const cards = cardsHere(io).filter((one) => one.module === card.module && one.file !== file).length + 1;
  const tracked = await trackedNow(io);
  // a glob that matches nothing today is most often a wrong case or a folder that moved; a broad one owes its tests to every plan under it
  const scope = card.scope.map((glob) => ({ glob, files: tracked.filter((key) => globCovers(glob, key)).length, broad: tooBroad(glob) }));
  const out = { code: 'contract-drafted', file, card, cards, ...treaty.cardSize(text, cards), schemas, scope };
  return { out, code: out.code, n: { terms: card.terms.length, lines: out.lines } };
}

module.exports = { contractDraft };
