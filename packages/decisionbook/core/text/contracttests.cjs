// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What `contract test`, `unbind`, `confirm` and `check` say of bound tests: a binding, what it owes and does not prove; the calls the
// person types and what they are asked; a check's pins as read (core/text/contract), what the tests are judged on, a line a term, what only
// the person clears. EVERY value goes through the ONE scrub of contract texts (contracts/reading SAID): a row a hand or a merge wrote, a
// file's name, a refusal's detail print no line of their own.
const { text: { lines: { filled } }, person: { shortCall } } = require('@atlasbound/kit');
const { WORDS: { contractTests: SAYS, contract: { levels: LEVELS } }, shortDigest } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');
const { cardName } = require('../../contracts/contracttests.cjs');
const { STATE } = require('../contracttests.cjs');
const { readingsText, droppedSaid } = require('./contract.cjs');

// whose term a row binds, in words
const boundWhoseSaid = (row) => (row.card ? filled(SAYS.card, { card: shown.says(row.card) })
  : filled(SAYS.pin, { pin: shown.name(row.pin) }));
/** The call that confirms a term's bindings, as the person types it (`whose`: the card's file or the pin's name; `types`: kit person
 * typedFor). */
const confirmCall = (whose, term, types = shortCall) => types(filled(SAYS.confirmCall, { whose: shown.text(whose), term: shown.id(term) }));
/** The call that takes a term's bindings out, as the person types it. */
const unbindCall = (whose, term, types = shortCall) => types(filled(SAYS.unbindCall, { whose: shown.text(whose), term: shown.id(term) }));
/** The bindings a question asks about (`asked`: [{ row, files, warn }]), each with its command and the files it covers. */
const confirmAsked = (asked) => [...asked.flatMap(({ row, files, warn }) => [filled(SAYS.confirmAsk, { whose: boundWhoseSaid(row),
  term: shown.id(row.term), command: shown.text(row.command), files: files.map((one) => shown.text(one.path)).join(', ') }),
...(warn ? [SAYS.confirmWarn] : [])]), SAYS.confirmSigns].join('\n');
/** Who signed a term's confirmation, after its state: the seat and the head of the key (none confirmed: nothing). */
const signerSaid = (term) => (term.signer ? filled(SAYS.signedBy, { seat: shown.name(term.signer.seat), key: shortDigest(term.signer.key) })
  : '');
/** What the trust anchor gained since the check's base, said where it changed: the keys added, and that they sign nothing; one that does
 * not read: why, and the way out. */
const trustSaid = ({ torn, changed, base, added } = {}) => (torn && [torn]) || (changed ? [filled(SAYS.trustChanged, {
  base: shown.text(base), added: added.map((one) => `${shown.name(one.seat)} ${shortDigest(one.key)}`).join(', ') || SAYS.trustNoKey })] : []);
/** What `contract confirm` says: whose bindings the person confirmed and signed, each term with its command and test file, or none. */
const confirmedText = (answer) => (answer.code === 'contract-confirm-none' ? SAYS.confirmedNone : filled(SAYS.confirmed, {
  whose: boundWhoseSaid(answer), store: answer.store, seat: shown.name(answer.seat), terms: answer.terms.map((one) => filled(
    SAYS.confirmedTerm, { term: shown.id(one.term), command: shown.text(one.command), file: shown.text(one.file) })).join('; ') })
  + droppedSaid(answer));

/** What `contract test` says: whose term is bound to which command and test file, where that is kept, what a work owes from now and
 * what the binding does not prove; a term bound to this very command and file already: that nothing was written. */
const testBoundText = (answer, types) => filled(answer.code === 'contract-test-held' ? SAYS.held : SAYS.bound, { whose: boundWhoseSaid(answer),
  term: shown.id(answer.term), command: shown.text(answer.command), file: shown.text(answer.file), store: answer.store,
  confirm: confirmCall(answer.whose, answer.term, types) }) + droppedSaid(answer);
/** What `contract unbind` says: how many bindings of the term went, and that a session may bind it again. */
const unboundText = (answer) => filled(SAYS.unbound, { removed: answer.removed, term: shown.id(answer.term), store: answer.store })
  + droppedSaid(answer);

// a term's state in words; a decision with no test says that it is one (no command can prove a decision)
const termStateSaid = (term, whose) => filled(term.state === STATE.noTest && term.kind === 'decision' ? SAYS.untestedDecision
  : SAYS.states[term.state], { command: shown.text(term.command ?? ''), schema: shown.says(term.schema ?? ''),
  bound: shown.says(term.bound ?? ''), file: shown.text(term.file ?? ''), unbind: unbindCall(whose, term.id), confirm: confirmCall(whose, term.id) });
// a card's heading: whose contract and its level, or for a file that is no card how its reading was refused
const cardStateHead = (card) => (card.refusal ? filled(SAYS.cardUnread, { file: shown.text(card.file), code: shown.id(card.refusal.code),
  detail: shown.text(card.refusal.detail ?? '') })
  : filled(SAYS.cardHead, { card: shown.says(cardName(card)), level: card.level, says: LEVELS[card.level] }));

/** Last, the terms the person has still to confirm; under a trust list that does not read no confirming is offered: it is refused. */
const unsignedSaid = ({ counted: { unconfirmed = 0 } = {}, trust }, types) => (unconfirmed && !trust?.torn
  ? [filled(SAYS.unsigned[+(unconfirmed > 1)], { unconfirmed, typed: types(SAYS.confirmAll) })] : []);
/** After the lines that name a call of the person's by its short name (a state's words with its slot, a row with no term): that call in
 * both its forms, once; the confirming one where the last line does not say it already. */
function callsSaid(answer, terms, types) {
  const names = (slot) => terms.some((term) => SAYS.states[term.state]?.includes(slot));
  const unsigned = unsignedSaid(answer, types);
  return [...(answer.orphans.length || names('{unbind}') ? [filled(SAYS.unbinds, { typed: types(SAYS.unbindAny) })] : []),
    ...(names('{confirm}') && !unsigned.length && !answer.trust?.torn ? [filled(SAYS.confirms, { typed: types(SAYS.confirmAll) })] : []), ...unsigned];
}
/** What `contract check` says: each pin's reading and how many are verified; what the bound tests are judged on (a plan's work as its
 * close judges it, else the contract's own files); each card and each pin that relies on a term with every term's state; the rows
 * whose card, pin or term is gone and the lines of the binding file that are no rows; the terms counted, and what verified says. */
function checkedText(answer, types) {
  const pins = answer.pins.filter((one) => one.terms.length); // a pin that relies on no term has no line to say
  const owners = [...answer.cards.map((card) => ({ head: cardStateHead(card), terms: card.terms, whose: card.file })),
    ...pins.map((one) => ({ head: filled(SAYS.pinHead, { pin: shown.name(one.pin) }), terms: one.terms, whose: one.pin }))];
  const termSaid = (whose) => (term) => filled(SAYS.term, { id: shown.id(term.id), state: termStateSaid(term, whose) }) + signerSaid(term);
  const orphans = answer.orphans.map((row) => filled(SAYS.orphan, { whose: boundWhoseSaid(row), term: shown.id(row.term),
    unbind: unbindCall(row.whose, row.term) }));
  const torn = answer.torn.lines.length ? [filled(SAYS.heldFile, { file: answer.torn.file, lines: answer.torn.lines.join(', ') })] : [];
  const judgedOn = (answer.ran !== null && filled(SAYS.judgedOnRun, answer)) || (answer.plan
    ? filled(SAYS.judgedOnPlan, { plan: shown.id(answer.plan) }) : SAYS.judgedOnFiles);
  const said = owners.flatMap((one) => [one.head, ...one.terms.map(termSaid(one.whose))]);
  return [readingsText(answer), ...trustSaid(answer.trust), ...(owners.length ? [judgedOn] : []), ...said, ...orphans, ...torn,
    ...(owners.length ? [filled(SAYS.counted, answer.counted), SAYS.proves] : []), ...callsSaid(answer, owners.flatMap((one) => one.terms), types)].join('\n');
}

module.exports = { testBoundText, unboundText, checkedText, boundWhoseSaid, confirmCall, unbindCall, confirmAsked, confirmedText };
