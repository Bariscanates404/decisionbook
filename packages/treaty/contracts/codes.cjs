// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Every word treaty answers with: why a record is refused, how a reliance disagrees, a proposal's state, a pin's state, what reading a
// contract file ends as. On top of kit's
// table, so a refusal kit raised inside treaty (a bad signature, text that is not canonical JSON) is a code here too. A refusal names a
// record and a field, never the content of a term.
const { codes: { createCodes } } = require('@atlasbound/kit');
const { READ } = require('./layout.cjs');

// why a record is no part of the history
const REFUSALS = [
  ['record-envelope-malformed', 'the record is not the envelope every record has'],
  ['record-body-malformed', 'the body is not the shape of its type'],
  ['record-not-canonical', 'the record text is not its own canonical JSON'],
  ['term-malformed', 'a term does not say what its kind says'],
  ['term-id-repeated', 'one record names an id twice'],
  ['term-kind-reused', 'a term id comes back with another kind'],
  ['signer-unknown', 'the key was never the author seat\'s: not by the trust anchor, not by a membership record that stands before this one'],
  ['key-retired', 'the key was the author seat\'s and a membership record that stands before this one retired it'],
  ['membership-unfounded', 'a seat gains a key no seat ever held and keeps its kind; a seat retires a key it holds'],
  ['policy-unvouched', 'the policy the record carries is not one the trust anchor vouches for'],
  ['role-missing', 'the author seat does not hold the role this record needs under the policy it carries'],
  ['person-needed', 'only a person answers a proposal or hands ownership over'],
  ['approval-ambiguous', 'an approval speaks for one party or is one override, never both, never neither'],
  ['delegation-open-ended', 'a delegation carries the time it ends'],
  ['proposal-understates', 'the provider owner is not among the approvers of a change that is more than additions'],
  ['provider-not-transferred', 'a revision names another provider than its place has: the provider changes only by a transfer its receiver took'],
  ['transfer-unfounded', 'a transfer hands the provider role from the party that holds it to another; a receipt names one open transfer to its own party'],
  ['predecessor-missing', 'a predecessor does not stand before this record in the history'],
  ['reference-missing', 'a record this one refers to does not stand before it in the history, or is of another type or contract'],
  ['acceptance-unfounded', 'an acceptance names a proposal that is approved at its place and replaces the accepted revision, the address of what it proposes, and exactly the approvals it rests on'],
  ['expiry-nothing-to-end', 'an expiry names a proposal, an override or a delegation that stands before it: a record that states an end'],
  ['verification-unfounded', 'a verification names a revision before it by address, a term of it, the check that term names, and a consumer exactly when that check runs at the consumer'],
  ['withdrawal-unanchored', 'a withdrawal names the revision it withdraws as its predecessor'],
  ['trust-malformed', 'the trust anchor is not seats with keys, the seats that administer membership and the policies it vouches for'],
  ['card-malformed', 'the card is not exactly the keys of contract-card/1, each in its form, with a scope and a term at least'],
];

// what reading a contract file at a pinned commit ends as once its bytes are in hand, the first that applies; and why a file is none,
// beside a record's own refusal
const READINGS = [
  ['contract-pin-invalid', 'the pin is not exactly the keys of its schema, each in its form'],
  ['contract-content-changed', 'the bytes read are not the bytes the pin names'],
  ['contract-file-invalid', 'the file is not the records of one contract, a line each, in UTF-8'],
  ['contract-record-refused', 'a record of the file does not stand under this repository\'s trust anchor'],
  ['contract-revision-absent', 'the pinned revision is not the accepted revision of the file at that commit'],
  ['contract-withdrawn', 'the accepted revision is withdrawn'],
  ['contract-term-missing', 'a relied term is not in the accepted revision'],
  ['contract-verified', 'the bytes are the pinned ones, every record stands, the pinned revision is the accepted one'],
  ['too-large', 'the file is over 1 MB'],
  ['record-of-another-contract', 'a line holds a record of another contract'],
];

// how a reliance disagrees with a revision, term by term
const DISAGREEMENTS = [
  ['relied-term-missing', 'the revision has no term with the id the consumer relies on'],
  ['relied-kind-differs', 'the consumer assumes another kind of term'],
  ['relied-meaning-differs', 'the consumer assumes another meaning for the term'],
];

// what is not known, said
const UNKNOWNS = [
  ['history-missing', 'no accepted revision of this contract is in the history'],
  ['pin-not-in-history', 'the pinned revision is not among the accepted ones in the history'],
  ['proposal-not-in-history', 'no proposal with this id is in the history'],
];

// `exception-ended`: accepted on an override that a record has ended since; the approval it stood in for is needed. Said of a proposal, and
// of a pin on its line.
const STATE = Object.freeze({ pending: 'pending', approved: 'approved', rejected: 'rejected', expired: 'expired', superseded: 'superseded', accepted: 'accepted', exceptionEnded: 'exception-ended' });
const PIN = Object.freeze({ current: 'current', drifted: 'drifted', withdrawn: 'withdrawn', unknown: 'unknown', exceptionEnded: STATE.exceptionEnded });
// what the checks said about one relied term of a pin
const CHECKED = Object.freeze({ verified: 'verified', failed: 'failed', neverRun: 'never-run', stale: 'stale' });

module.exports = { ...createCodes([...REFUSALS, ...DISAGREEMENTS, ...UNKNOWNS, ...READINGS]), STATE, PIN, CHECKED, READ };
