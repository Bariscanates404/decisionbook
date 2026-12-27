// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the person's confirmation of a bound test says: the calls they type (its taking out too), each binding as asked
// (command, files, a warning where it cannot fail), and what `contract confirm` answers. Every value goes through the ONE scrub
// (contracts/reading SAID).
const { text: { lines: { filled } }, person: { shortCall } } = require('@atlasbound/kit');
const { WORDS: { contractTests: SAYS } } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');
const { boundWhoseSaid, droppedSaid } = require('./contracttests.helpers.cjs');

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
const signerSaid = (term) => (term.signer ? filled(SAYS.signedBy, { seat: shown.name(term.signer.seat), key: term.signer.key.slice(0, 12) })
  : '');
/** What the trust anchor gained since the check's base, said where it changed: the keys added, and that they sign nothing; one that does
 * not read: why, and the way out. */
const trustSaid = ({ torn, changed, base, added } = {}) => (torn && [torn]) || (changed ? [filled(SAYS.trustChanged, {
  base: shown.text(base), added: added.map((one) => `${shown.name(one.seat)} ${one.key.slice(0, 12)}`).join(', ') || SAYS.trustNoKey })] : []);
/** What `contract confirm` says: whose bindings the person confirmed and signed, each term with its command and test file, or none. */
const confirmedText = (answer) => (answer.code === 'contract-confirm-none' ? `${SAYS.confirmedNone}\n` : filled(SAYS.confirmed, {
  whose: boundWhoseSaid(answer), store: answer.store, seat: shown.name(answer.seat), terms: answer.terms.map((one) => filled(
    SAYS.confirmedTerm, { term: shown.id(one.term), command: shown.text(one.command), file: shown.text(one.file) })).join('; ') })
  + droppedSaid(answer));

module.exports = { confirmCall, unbindCall, confirmAsked, confirmedText, signerSaid, trustSaid };
