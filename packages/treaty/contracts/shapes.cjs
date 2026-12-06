// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// treaty-record/1: ONE envelope, eleven record types, in kit's validator language. A shape is { field: type }; unknown fields are ignored
// by a reader and stay inside the signed bytes; changing a field needs a major bump. Identifiers are opaque (`id`): a name, a repository
// and a path are attributes, never identity.
// Everything a term can say is a small closed vocabulary below plus one bounded line of text (`msg`): no stack, tool or company word is a
// value here.
// A time (`utc`: a record's own, a deadline, an override's or a delegation's end) is data for people: no rule compares it. What ends, ends
// by an `expiry` record.
const SCHEMA = { record: 'treaty-record/1', pin: 'treaty-pin/1' };

const ENUMS = {
  recordSchema: [SCHEMA.record],
  pinSchema: [SCHEMA.pin],
  recordType: ['contract-revision', 'reliance', 'proposal', 'approval', 'rejection', 'abstention', 'ownership', 'verification', 'expiry', 'acceptance', 'membership'],
  termKind: ['identity', 'writers', 'value', 'update', 'lifecycle', 'decision'],
  side: ['provider', 'consumer'],
  identityOwner: ['provider', 'consumer', 'shared'],
  writer: ['provider', 'consumer', 'both', 'nobody'],
  rounding: ['none', 'half-up', 'half-even', 'down', 'up'],
  omitted: ['keeps', 'clears', 'refused'],
  deletion: ['hard', 'soft', 'never'],
  retention: ['none', 'bounded', 'forever'],
  revisionStatus: ['active', 'withdrawn'],
  ownershipKind: ['transfer', 'receipt', 'delegation'],
  delegable: ['reliance', 'approval', 'rejection', 'abstention', 'acceptance'], // what a delegation's scope may name: never `ownership`, so a delegate lends nothing on
  verdict: ['pass', 'fail'],
  seatKind: ['person', 'service'],
  membershipChange: ['gains', 'retires'],
};

const SHAPES = {
  // the envelope: `signed` is what the signature and the record's id cover; `key` is the signer's raw public key, `signature` its Ed25519
  // signature
  Record: { signed: 'Signed', key: 'str', signature: 'str' },
  Signed: { schema: 'recordSchema', type: 'recordType', organisation: 'id', contract: 'id', author: 'id', time: 'utc', predecessors: 'address[]', policy: 'Policy', body: 'obj' },
  // the policy in force when the record was written, carried whole: who may propose, who owns each party (the provider and every consumer),
  // who escalates
  Policy: { proposers: 'id[]', owners: 'id[]{}', escalation: 'id[]', lightAdditions: 'bool' },
  // the trust anchor the customer holds OUTSIDE the history: which keys speak for which seat before the first record, which seats may
  // administer membership from then on (persons), and which policy snapshots were ever in force (by address)
  Trust: { seats: 'Seat{}', administrators: 'id[]', policies: 'address[]' },
  Seat: { kind: 'seatKind', keys: 'str[]' },
  // what a consumer module keeps beside its code, exactly these keys: who provides the contract, the ONE version of its file the module
  // accepted (where it lies, the address of its bytes, the ADDRESS of the revision payload accepted in it), the ids of the terms it
  // relies on, and who accepted it. A provider in the same repository names no host: its file is read from the clone alone.
  Pin: { schema: 'pinSchema', consumer: 'Consumer', provider: 'Provider', contract: 'name', source: 'Source', revision: 'address',
    terms: 'id[]', accepted: 'Accepted' },
  Consumer: { module: 'name', paths: 'str[]' },
  Provider: { repository: 'hostRepository?', module: 'name' },
  Source: { host: 'gitHost?', owner: 'hostName?', repo: 'hostName?', commit: 'commit', path: 'recordsPath', digest: 'address' },
  Accepted: { by: 'str', at: 'utc' },

  // a term: one statement of meaning, with its own stable id; `check` names an executable check, it never carries a command
  Term: { id: 'id', kind: 'termKind', says: 'obj', text: 'msg', check: 'Check?' },
  Check: { name: 'id', runsAt: 'side' },
  // what each kind says (`says`), exactly these keys (contracts/record refuses any other), by the name `<kind>-term`
  'identity-term': { owner: 'identityOwner' },
  'writers-term': { writer: 'writer' },
  'value-term': { unit: 'word', scale: 'int', rounding: 'rounding' }, // scale 2: the integer 1234 means 12.34
  'update-term': { omitted: 'omitted' },
  'lifecycle-term': { deletion: 'deletion', retention: 'retention' },
  'decision-term': { key: 'word' },

  // the bodies, by record type
  'contract-revision': { name: 'msg', provider: 'id', repository: 'msg?', path: 'msg?', status: 'revisionStatus', terms: 'Term[]', decisions: 'word[]' },
  reliance: { consumer: 'id', assumptions: 'Assumption[]' },
  Assumption: { id: 'id', term: 'id', kind: 'termKind', says: 'obj' },
  proposal: { revision: 'address', replaces: 'address?', deadline: 'utc', affected: 'id[]', approvers: 'id[]' },
  approval: { proposal: 'address', party: 'id?', override: 'Override?' },
  Override: { why: 'msg', covers: 'id[]', expires: 'utc' },
  rejection: { proposal: 'address', party: 'id', why: 'msg' },
  abstention: { proposal: 'address', party: 'id', why: 'msg' },
  // `party` is always the party whose owner speaks. transfer: "the provider role of this contract goes from party `from` (= `party`) to
  // party `to`"; receipt: "party `to` (= `party`) takes it", naming the transfer as its predecessor; delegation: "seat `to` may write the
  // record types in `scope` for `party` until an expiry record names this one" (`from`, the seat that lends, and `authorisedBy` are for
  // people). `scope` is read for a delegation only.
  ownership: { kind: 'ownershipKind', party: 'id', from: 'id', to: 'id', scope: 'delegable[]', expires: 'utc?', authorisedBy: 'id' },
  // result metadata only: the check a term names ran against the contract revision with this ADDRESS (that revision is a predecessor): pass
  // or fail.
  // `consumer` is the party whose side ran a consumer-side check (null for a provider-side one); the two `…Revision` words name what ran,
  // for people.
  verification: { check: 'Check', term: 'id', revision: 'address', consumer: 'id?', providerRevision: 'word', consumerRevision: 'word?', verdict: 'verdict' },
  // "the end this record states is reached": `ends` is the id of a proposal (its deadline), an override (its `expires`) or a delegation
  // (its `expires`)
  expiry: { ends: 'address' },
  // "this proposal is accepted": the proposal's id, the ADDRESS of the revision it proposes (what a pin holds), the ids of the approvals
  // and overrides it rests on
  acceptance: { proposal: 'address', revision: 'address', approvals: 'address[]' },
  // "this seat gains | retires this key": it holds from the record's place on, for every contract of the history (the envelope's contract
  // is where it was filed)
  membership: { change: 'membershipChange', seat: 'id', kind: 'seatKind', key: 'str' },
};

const REFUSE = { Record: 'record-envelope-malformed', Trust: 'trust-malformed', Pin: 'contract-pin-invalid' };

// Who may write each type: the role its author holds under the policy the record carries. `owner` is an owner of the party the body names
// in `of`; `person`: a service seat (a CI, an AI) may propose and verify, only a person answers or hands over (design section 6).
// `placed`: who may write it depends on the record it names, so it is judged at its place in the history (core/history), not here.
// `administrator`: a seat the trust anchor names; no policy gives or takes that role.
const WRITERS = {
  membership: { role: 'administrator', person: true },
  expiry: { role: 'placed' },
  acceptance: { role: 'placed', person: true },
  'contract-revision': { role: 'proposer' },
  proposal: { role: 'proposer' },
  verification: { role: 'proposer' },
  reliance: { role: 'owner', of: 'consumer' },
  approval: { role: 'owner', of: 'party', person: true },
  rejection: { role: 'owner', of: 'party', person: true },
  abstention: { role: 'owner', of: 'party', person: true },
  ownership: { role: 'owner', of: 'party', person: true },
};

module.exports = { SCHEMA, ENUMS, SHAPES, REFUSE, WRITERS };
