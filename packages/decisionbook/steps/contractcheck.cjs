// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract check`: every pin read and verified (steps/contract), then each term of each card and pin with its one state
// (core/contracttests), judged on the contract's own files by the runs kept here, with --plan on that plan's tree as its close judges it
// (steps/check proofOwed), with --run on runs made now (steps/contractrun). It says what only the person clears (a row whose term is
// gone, a term bound twice or not confirmed, a line that is no row); it writes nothing, and runs nothing without --run.
const { boundCardName, boundOwnerKey, boundTestsOf, boundOrphans, boundTermsJudged, boundTermsFail,
  boundTermsCounted } = require('../core/contracttests.cjs');
const { scopeOf } = require('../core/fold.cjs');
const { TESTS } = require('../contracts/contracttests.cjs');
const { proofOwed } = require('./check.cjs');
const { contractCheck } = require('./contract.cjs');
const { cardsHere, schemasRead, schemaUnmet } = require('./contractcards.cjs');
const { contractsCrossed, boundTrees, testRunsHere } = require('./contractowed.cjs');
const { testsHere } = require('./contracttests.cjs');
const { boundConfirmed } = require('./contractconfirm.cjs');
const { boundRunsNow } = require('./contractrun.cjs');
const { trustSince } = require('./contracttrust.cjs');
const { sinceHead } = require('../core/close.cjs');
const { ownerWordOf } = require('./contracttests.helpers.cjs');
const { fileFor } = require('./here.helpers.cjs');
const { hereRows } = require('./here.cjs');
const { pinsHere } = require('./relied.cjs');
const store = require('./store.cjs');

/** What a check judges bound tests by, from the runs kept -> { tests, runs, unproven, keys, said, failsOn }: for a plan (`id`) its tree
 * and runs, the commands its close waits for, the keys of the cards and pins it names or crosses; with none, each binding's own tree,
 * the runs kept for bound commands, and every card and pin (keys null). */
// the flags with the plan --plan names, read once
const withView = (io, flags) => ({ ...flags, view: flags.plan ? store.readWeb(io).views.find((one) => one.id === flags.plan)
  ?? store.readPlan(io, flags.plan) : null });
// what the anchor is judged against: --base, else the plan's start with --plan, else HEAD
const trustBase = ({ base, view }) => base ?? (view ? sinceHead(view) : 'HEAD');
async function judgedBy(io, { plan: id = null, view }, rows) {
  const by = { said: { plan: id, ran: null }, failsOn: boundTermsFail };
  if (!id) return { ...by, tests: await boundTrees(io, rows), runs: testRunsHere(io), unproven: null, keys: null };
  const named = contractsCrossed(io, { planned: scopeOf(view) });
  const proof = await proofOwed(io, view, boundTestsOf(rows, named).map((row) => row.command));
  const keys = [...new Set([...named, ...contractsCrossed(io, { names: proof.names })])];
  return { ...by, tests: rows.map((row) => ({ ...row, tree: proof.tree })), runs: hereRows(io, fileFor.proof(id)), unproven: proof.owed,
    keys };
}
/** One card file with each term's state; a file that is no card: its refusal in place of terms. */
function cardJudged(io, { file, card, text, refusal }, judged) {
  if (!card) return { file, refusal, terms: [] };
  const moved = schemasRead(io, text).filter(schemaUnmet).map((one) => ({ term: one.term, path: one.path }));
  const tests = judged.tests.filter((row) => row.card === boundCardName(card));
  const terms = boundTermsJudged(card.terms, { ...judged, tests, moved });
  return { file, module: card.module, contract: card.contract, level: card.level, terms };
}

async function contractChecked(args, io) {
  const pinned = await contractCheck(args, io);
  const { rows, refused } = testsHere(io);
  const flags = withView(io, args.flags);
  const trust = await trustSince(io, trustBase(flags), { here: !flags.base }); // a key the work added to the anchor signs nothing
  const judged = await (flags.run ? boundRunsNow : judgedBy)(io, flags, boundConfirmed(io, rows, trust.added));
  const asked = (key) => !judged.keys || judged.keys.includes(key);
  const read = pinned.out.readings.map((reading) => reading.pin);
  const held = { cards: args.rest.length ? [] : cardsHere(io), pins: pinsHere(io).filter((one) => one.pin) };
  const cards = held.cards.filter((one) => !one.card || asked(boundOwnerKey({ card: boundCardName(one.card) })))
    .map((one) => cardJudged(io, one, judged));
  const pins = held.pins.filter((one) => read.includes(one.name) || (judged.keys && asked(boundOwnerKey({ pin: one.name }))))
    .map(({ name, pin }) => ({ pin: name, terms: boundTermsJudged(pin.terms.map((id) => ({ id, kind: null })),
      { ...judged, tests: judged.tests.filter((row) => row.pin === name), revision: pin.revision }) }));
  const termsOf = new Map([...held.cards.filter((one) => one.card).map((one) => [boundOwnerKey({ card: boundCardName(one.card) }),
    one.card.terms.map((term) => term.id)]), ...held.pins.map((one) => [boundOwnerKey({ pin: one.name }), one.pin.terms])]);
  const orphans = args.rest.length ? [] : boundOrphans(rows, termsOf).map((row) => ({ ...row, whose: ownerWordOf(row) }));
  const counted = boundTermsCounted([...cards, ...pins]);
  const fails = judged.failsOn([...cards, ...pins]) || cards.some((one) => one.refusal) || refused.length > 0;
  const code = (pinned.code === 'contracts-checked' && fails && 'contracts-broken') || pinned.code;
  const out = { ...pinned.out, code, ...judged.said, trust, cards, pins, orphans, torn: { file: TESTS, lines: refused }, counted };
  const n = { ...pinned.n, cards: cards.length, ...counted, orphans: orphans.length, torn: refused.length };
  return { out, code, n, codes: pinned.codes };
}

module.exports = { contractChecked };
