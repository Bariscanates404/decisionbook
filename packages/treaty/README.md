# @atlasbound/treaty

Cross-repository contracts as signed records, and the pure rules of how a change to one is accepted. Data in, data out: this package reads no
file, clock or network and runs nothing.

## The model

A **contract** is what one repository PROVIDES to others: a set of **terms**. A term says one thing about meaning, in a small closed vocabulary
plus one bounded line of text: who owns a thing's identity, who may write it, what a value means (unit, scale, rounding), what an omitted field
does, what deletion means, or a reference to a binding decision; and seven typed kinds that describe the wire between two modules and never
where the code is: `http-route` { method, path, request, response, errors (status codes) }, `http-call` { service, operation, version?, request, response, headers?, idempotency? }, `webhook`
{ direction, path?, events, signature?, idempotency?, fields }, `event` { name, publisher, fields }, `data` { store, name, fields },
`export` { module, name, signature } and `cli` { command, args, format, output, exits }. A field on the wire is { name (a dot path), type, required }; a term may name a `schema` file by
{ path, digest } in place of its lists of fields (a path of the repository: from its root, with `/`, no dot step, nothing under `.git`
or `.treaty`), and the file is never copied. A term that leaves a list of fields out names a schema, and names no field twice: a
card's term and a signed one owe the same. What a term says is exactly the keys of its kind (one marked `?`
may be left out): a record whose term holds any other key is refused (`term-malformed`). A term has its own id for life. A contract and every party have opaque ids;
a name, a repository and a path are attributes that may change.

A **card** (`contract-card/1`) is one contract of one module as a person reads and signs it, before any record exists: { card, module,
contract, level, side, with, scope, terms }, exactly these keys. `level` is 1 (a promise to the outside), 2 (what the module depends on)
or 3 (inside one repository); `side` is `provides` or `expects`; `scope` is the globs of the module's code, each a path of the
repository whose first step is a name (`**` alone crosses every plan, `./x` and `/x` cross none: refused). `contractCard(card)` hands a
card back or refuses it naming the field (`card-malformed`, or a term's own refusal with the term's id); `cardSize` says its lines and bytes against
what a person reads at a glance (40 lines or their bytes at 140 a line, 15 cards a module) and `cardsByLevel` groups by level. A revision carries its card's `level`
outside its address, and a reading says it (null where a revision says none).

A **consumer** registers a **reliance**: what it assumes, term by term. It keeps a **pin**: the contract id, the address of the revision it
accepted, the ids of the terms it relies on. Never "latest", never a range.

Everything is a **record**, and a record is never changed or deleted. The records of an organisation's contracts form a **history**: an
ordered list. The transport gives the order (on git: the order of the accepted branch). That order is the only "before" and "after" any rule
knows. A time inside a record (its own, a deadline, an override's end) is what people were told: no rule compares one, and the package takes
no clock, not even as an argument. Eleven types, one envelope:

```
{ "signed": { schema, type, organisation, contract, author, time, predecessors, policy, body },   <- what is signed; its address is the record's id
  "key": "<the signer's raw Ed25519 public key, base64url>",  "signature": "<Ed25519, base64url>" }

contract-revision   the terms (and the attributes)            proposal     "replace revision A by revision B": deadline, affected, approvers
reliance            a consumer's assumptions                  approval | rejection | abstention     an answer to ONE proposal, for ONE party
ownership           a transfer, its receipt, or a delegation  verification   which check ran on which revisions: pass or fail, never output
expiry              "the end that record states is reached": a proposal's deadline, the end of an override, a delegation or an offered transfer
acceptance          "this proposal is accepted": the proposal, the address of the revision it proposes, the approvals it rests on
membership          "this seat gains this key" | "this seat retires this key": from its place on, for every contract of the history
```

An **acceptance** makes a proposal final. It is signed by an owner of the provider (or by the escalation role when it rests on an override),
and it stands only where, AT ITS PLACE in the history, the proposal is approved, replaces the revision accepted before it, and the record
names exactly the approvals it rests on. From that record on the proposal is `accepted`: a later "no" is returned as dissent after acceptance
and changes nothing; a competitor approved later stays superseded; changing the contract again is a new proposal that replaces the accepted
revision. Only an acceptance record accepts: an approval alone moves no pin.

An **expiry** is how anything ends. The seat that has a clock (a CI, a person) reads the stated time and adds the record; the rules read the
record. The escalation role may end anything that states an end; a proposer may say a proposal's deadline is reached; an owner of a party
may end what that party lent or offered (its delegation, its open transfer). Until such a record stands, a deadline a year gone still waits
and an override still covers: late is visible to whoever has a clock, and never decided here.

## What is hashed and what is signed

```
revision address = sha256( canonical JSON of { contract, decisions (sorted), terms (sorted by id: id, kind, says, text, check, and schema where a term names one; in `says` a list is a set and a null key is no key) } )
                   -> what was MEANT. A name, an owner, a status, a time, a signature can change without changing it. This is what a pin holds.
record id        = sha256( canonical JSON of `signed` )
                   -> what was SAID, by whom, standing on what. This is what `predecessors` and an answer's `proposal` hold.
signature        = Ed25519( "atlasbound-signed/1" 0x00 type 0x00 canonical JSON of `signed` )
                   -> a signature made for one type never verifies as another.
```
Canonical JSON is RFC 8785, in kit. A record's text must be its own canonical JSON, so one record is one byte string.

## The loop, as pure functions

```
texts ──recordFromText──> records, in the history's order
        ──reviewRecords(records, trust)──> history { order: [id], records: { id: record }, refused: [{ index, record, code, field }],
                                   │                seats:       { id: { kind, keys, retired } },             <- what the walk carried to
                                   │                providers:   { contract: [{ party, since }] },            <- the end: the membership, each
                                   │                delegations: { contract: [{ record, party, to, scope }] } }  <- provider line, the live delegations
                                   │  each record is judged ONCE, AT ITS PLACE, against the records that stand before it:
                                   │  alone:   canonical, shaped, signed by a key that is its author's THERE (held, not retired before it),
                                   │           the author holds the role its type needs under the policy the record carries,
                                   │           as an owner or as a delegate whose delegation is live THERE
                                   │  at its place: predecessors and references stand BEFORE it; a term id keeps its kind;
                                   │           a revision names the provider the contract has THERE; a withdrawal names what it withdraws;
                                   │           an expiry names a record that states an end; an acceptance names a proposal that is approved THERE;
                                   │           a membership record follows from the membership before it; a transfer is the provider's to give,
                                   │           a receipt names one open transfer to its own party; a verification names a revision
                                   │           before it, a term of it and the check that term names
                                   ▼
        summons(history, proposal)        the change by term id, the consumers relying on what moves, the approvers that asks for
        proposalState(history, id)        pending | approved | rejected | expired | superseded | accepted | exception-ended, with who said what
        disagreements(reliance, revision) onboarding: a code, the two ids, the names of what differs
        pinState(history, pin)            current | drifted (which relied terms) | withdrawn | exception-ended (and what it is otherwise)
                                          | unknown (with a code)
        verificationState(history, pin, consumer)   per relied term: verified | failed | never-run | stale, with the result it rests on
```

The rules `proposalState` holds, each with a test in `contract/proposal.test.cjs` or `contract/exception.test.cjs`:

- **Silence never approves.** Every party the proposal names must have said yes. When a record says the deadline is reached the state is
  `expired` and the answer names the escalation role; it is never `approved`. An answer that comes after still counts.
- **An approval binds to one proposal.** An answer carries the proposal's id. A changed proposal has another id; no old answer counts for it.
- **Dissent and abstention are kept.** A needed party that said no has said no, whatever else it said and wherever. Both are returned.
- **An override is an exception.** An approval by the escalation role covers the parties it names until a record of the escalation role ends
  it, with who and why, and is reported as `exception`, never as an ordinary approval. Ended, it covers nobody.
- **A timestamp never picks a winner.** Proposals that replace the same revision all stay visible and may all be approved. The one a person
  accepts supersedes the others, from its acceptance record on. First proposals (`replaces` null or left out) compete with each other.
- **Acceptance is final.** Whatever is appended after an acceptance record, the accepted line keeps the revision and the proposal is never
  pending, rejected or superseded again (a property test). One thing a later record can still say about it is the next rule.
- **An ended exception is said, not kept and not undone.** When a record ends an override an acceptance rests on, the proposal is
  `exception-ended` and `approvalNeeded` names the parties that override covered who have not approved (a no keeps a party on the list).
  Nothing is taken back: the revision stays the accepted one, the next change replaces it, a rival stays superseded. A pin on the line from
  its revision to the accepted one answers `exception-ended`, with `otherwise` (current or drifted), `changed`, and each such proposal with
  whose approval is needed. Their approval, or a new override by the escalation role, makes it `accepted` again. An acceptance that rests on
  no override is simply final: a later no is dissent after acceptance.
- **What is unknown is said unknown.** A pin whose history is missing is `unknown` with a code. A consumer that relies on what a proposal
  moves and was not named is `unconsulted`: said, never silently bound.

## Roles

A policy snapshot rides in every record: `proposers`, `owners` (per party: the provider and each consumer), `escalation`, `lightAdditions`.
The customer's **trust anchor** vouches for the policy snapshots that were ever in force. So a reorganisation (a new snapshot) erases
nothing of who had authority yesterday. A service seat (a CI, an AI) may propose and verify; only a person answers a proposal or hands
ownership over. Under `lightAdditions`, a proposal that only adds terms summons nobody.

**What a reorganisation does NOT do yet: take authority away.** A record may carry ANY snapshot the anchor vouches for, and the anchor has
to keep the old ones (or the records made under them fall). So a seat that owned a party under an old snapshot can still write, approve and
accept under it after the reorganisation. Nothing in the history says which snapshot is in force at a place. Until that is decided and
built ("Open" below), take a role away by retiring the seat's keys (a membership record), which does hold from its place on.

## Who provides a contract

The provider of a contract is read from the history, never from what a writer put into a revision:

- A contract has a provider from its **first acceptance** on: the party the accepted first revision names (that party's owner had to accept it).
- From then on the role moves ONLY by an **ownership transfer in two records**: a `transfer` ("the provider role goes from party A to
  party B"), signed by an owner of A or by the escalation role, and a `receipt` that names it, signed by an owner of B. Nobody takes for B:
  not A, not the escalation role. An offer is open until the provider changes or a record ends it, so it is taken at most once.
- A change holds for the records AFTER it. A revision that names another provider than its place has is refused with
  `provider-not-transferred`; a proposal must name the provider of its place among its approvers; an acceptance is signed for the provider of
  its place. Everything that stood before the change stands as it was.
- A revision's `provider` is therefore an attribute, held true where the revision was written once the contract has a provider. Who
  provides NOW is `providers` in the history, each entry with the record that made it so: read that, never the head revision. (One label
  can be wrong and moves nothing: a revision written BEFORE the contract's first acceptance, replacing nothing, may name any party; if it is
  later accepted as a replacement, the provider is still the one the line says.)

A **delegation** lends a party's voice: "seat S may write these record types for party P" (`scope`: of reliance, approval, rejection,
abstention, acceptance; never ownership, so a delegate lends nothing on and hands nothing over). An owner of P or the escalation role signs
it; it must state an end; it holds in its own contract from its place until an expiry record names it. What the delegate wrote before
that end stays. A delegation does not make a service seat a person.

## Whose key counts

The trust anchor is held OUTSIDE the history, by the customer, and handed in with it:

```
{ "seats":          { "<seat id>": { "kind": "person" | "service", "keys": ["<raw Ed25519 public key, base64url>"] } },   <- BEFORE the first record
  "administrators": ["<seat id>"],            <- who may change membership from then on: persons, named here and by no policy
  "policies":       ["sha256:<address of a policy snapshot>"] }
```

From the first record on, membership is records in the same history. A `membership` record says "this seat gains this key" or "this seat
retires this key"; an administrator signs it with a key that counts at that place. The rules:

- **A key signs what stands before its retirement, for ever, and nothing after it.** A record signed by a retired key and placed after the
  retirement is refused with `key-retired`, whatever time it carries. Nothing is re-signed and no earlier record is judged again.
- **A key is one seat's, once.** A seat gains only a key no seat ever held; a retired key never comes back, to any seat. A seat keeps its kind.
- **A key never bound is `signer-unknown`**: a record placed before its key was gained does not stand either.
- **An administrator is stopped by a record, never by editing the anchor.** Retire its keys (it may do so itself, with the key it retires).
  Deleting a seat or a key from the anchor's `seats` changes the state before the first record, so it refuses everything that key ever
  signed: do that only for a key that should never have counted.

A membership record holds for every contract of the history; the `contract` of its envelope is only where it was filed.

## What a transport must hand in

This package and a transport (git first, a relay later) meet at two inputs of `reviewRecords`:

1. **The records as ONE ordered list.** The order is the transport's and is the only "before" and "after": on git, the first-parent order
   of the accepted branch. Two orders of the same records are two histories. Membership records need a place among the records of every
   contract they are to hold for, so one list carries them all.
2. **The trust anchor**, from where the customer keeps it (never from the list it judges).

What it gets back and may store or show: the history, with the membership (`seats`), each contract's provider line (`providers`) and the
live delegations (`delegations`) as they are where the list ends.

## What the checks said

An executable check is a **name** and the side that runs it. The repository that runs it resolves the name in its own reviewed list. No field
of a record can hold a command, so no contract can make another repository run one.

A `verification` record is result metadata only: the check, the term it is for, the ADDRESS of the contract revision it ran against (that
revision is one of its predecessors), the consumer whose side ran it (none for a provider-side check), two words naming what ran, and pass
or fail. Review lets it stand only when the revision has that term and the term names that check. A service seat may write one.

`verificationState(history, pin, consumer)` reads them for a consumer's pin, one row per relied term:

- `verified` / `failed`: the last result on the PINNED revision, while that revision is the accepted one.
- `never-run`: no result for the term at all (also a term that names no check).
- `stale`: there are results, but none speaks for what is pinned and accepted now: the pin moved to a revision no result ran against, or
  the provider's accepted revision moved away from the pin. The row shows the last result; nothing is carried over to another revision.

A result on a revision that is only proposed (a CI checking it before anybody accepts) touches no pin on the accepted one. A check that
runs at the consumer counts only for the consumer whose side ran it. Each row names the result record and the revisions it named.

## Expected behaviour

- A refusal is a code of `contracts/codes.cjs`, the record's id and the name of a field: never the content of a term.
- `reviewRecords` reads the list in order, once. A record placed before what it stands on is refused; given twice, it is one record at its
  first place. Appending records never changes whether an earlier record stands: the history of a list is a prefix of the history of every
  longer one (a property test, with keys gained and retired on the way).
- Stamping the same records with other times, in the same order, changes no answer of any function (a property test).
- On a repository in any language the package behaves the same: it knows no language, framework or tool; a unit is a word the parties chose.
- A history is `{ order, records, refused, seats, providers, delegations }` and nothing else. It answers the same when it comes back from
  text. A history only grows: `reviewRecords` is its only writer.

## How it scales

`reviewRecords` is one pass, and a record costs the same wherever it stands: its canonical form, its address, one signature check, and rules
that look nothing up by scanning the list (an index beside each history is extended as the walk appends; it is never part of an answer).
Measured on one machine (node v24.16.0) while other work ran on it (load 7 to 12), before and after run in turn, on generated
histories of whole changes (a revision, its proposal, two approvals, the acceptance):

| History | Before (each question scanned the list) | Now |
|---|---|---|
| 1,000 records, one contract | 127 ms | 92 ms |
| 10,000 records, one contract (one line of 2,000 accepted revisions), median of 3 | 4,997 ms | 1,060 ms |
| 10,000 records, 50 contracts | 3,572 ms | 780 ms |
| 50,000 records, one contract | not run | 5,295 ms |

At a quieter moment (load 6.5) the 10,000 took 659 ms and 640 ms. A record costs 65 to 130 µs whatever the length of the history, most of it
the signature check and the canonical form. `proposalState` costs what was said to that proposal (0.1 to 0.2 ms); `pinState` hashes each
accepted revision of the contract once (5 to 13 ms on the line of 2,000).

## Not in here yet

Reading or writing files, the git transport (which gives the history its order and writes the acceptance record at the merge), `contracts check`, the three rollout modes, the plan pack lines, id and key
generation at a command, key storage, splits with term mappings, voting, encryption and the relay.

Decided, and the work of the layer that has a clock (a later lane's sync / check step, run by a seat), not of this package:

- **Saying "overdue".** Nothing here guesses a time. The step that has a clock reads a stated deadline or end and adds the `expiry` record;
  until it does, a proposal waits and an override covers.

Open, NOT decided (each changes who has authority, so each is somebody's decision before it is code):

- **Which policy snapshot is in force at a place.** Today any vouched snapshot grants its roles for ever (see Roles). The form that fits
  this package: a record at a place says "from here the policy is X", signed by an administrator, and a record must carry the snapshot
  in force where it stands.
- **The escalation role can still make a party the provider of a NEW contract**: an override may cover the named provider at the first
  acceptance. It is reported as an exception and becomes `exception-ended` when a record ends it; it cannot move an existing contract's
  provider (a receipt is the receiving owner's only).
- **A seat that owns two parties answers for both**, and a proposal's `affected` list is carried and not checked against the reliances.
