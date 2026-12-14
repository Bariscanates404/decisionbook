---
name: decisionbook-contracts
description: Every question or task about the contracts of a module. A contract is a structure an outside party expects from a module, or the module expects from an outside party, at its edge (HTTP API, webhook, event, a stored file or table another party reads, an exported function). Load it BEFORE you read a card or answer, when the person asks "what contracts does <module> have", "are they protected", "are they tested", "which are confirmed or signed", says "create the contracts for <module>", "add a contract: ...", "what does <module> promise", "test the contracts", or when the decisionbook command hands over `contracts <module>` or `add contract <words>`.
---
# The contracts of a module

A contract is a structure at a module's edge that another party relies on. AIs break things there most, so a contract is a short
card, shown before it is added and caught by a test that runs. You read the code, draft and propose tests. The person decides,
confirms each test and signs.

**Three levels** (what comes to mind when you say contract):
1. A promise to the outside (customers, partners): a public API, an outgoing webhook, a CLI, a stored file format.
2. We depend on a service another company runs: calls to Stripe, an incoming Stripe webhook, an e-mail provider.
3. An inside boundary between modules or teams of the same company: an internal event, a call to a sibling service (through its
   client library or plain HTTP, it is level 3, never 2), a table another service reads, an exported function another package
   imports.

**Not contracts:** functions inside one module, private tables, log text, styles, single-user UI components. Leave them out and say so.
A module has 3 to 15 contracts, never one per route. Read no file under `.treaty/`: the guard refuses it.

## The card

One contract is one file, `contracts/<module>/<contract>.card.json`, 20 to 40 lines. Where `contracts/` already holds a folder for
this module, reuse its name exactly; never start a second name for the same module. Ids are lower case, words joined by dashes or dots.
```json
{ "card": "contract-card/1", "module": "payments", "contract": "payment-completed",
  "level": 3, "side": "provides", "with": "warehouse, notifications",
  "scope": ["src/payments/**"],
  "terms": [
    { "id": "event.payment-completed", "kind": "event",
      "says": { "name": "payment.completed", "publisher": "payments",
        "fields": [ { "name": "orderId", "type": "string", "required": true },
                    { "name": "amount", "type": "integer", "required": true } ] },
      "text": "Warehouse reserves stock and notifications sends the receipt from this event." },
    { "id": "repeats", "kind": "decision", "says": { "key": "payments.event.repeats" },
      "text": "Delivered at least once; a consumer must accept a repeat." } ] }
```
- `level` is 1, 2 or 3. `side` is `provides` (others expect it of us) or `expects` (we expect it of an outside party).
- `with` names the other side in words. `scope` lists the globs of the module's code, written from the repository's root with `/`
  (`src/payments/**`): a plan that touches them touches the contract. `contract draft` says how many files each glob matches: fix
  one that matches none, and narrow one it calls broad unless the module is the whole folder.
- A term describes the wire and never where the code is: no file, function or handler names in a term. `text` is one sentence: who
  relies on it and for what.
- A field is `{ "name", "type", "required" }`. `name` is a dot path in the payload. `type` is one of `string`, `integer`, `number`,
  `boolean`, `timestamp`, `object`, `array`.
- A term says exactly the keys of its kind, nothing else. The kinds:
  - `http-route`: `{ "method": "POST", "path": "/checkout", "request": [Field], "response": [Field], "errors": [402, 409] }`
  - `http-call`: `{ "service": "stripe", "operation": "POST /v1/refunds", "version": "2024-06-20", "request": [Field],
    "response": [Field], "headers": ["Idempotency-Key"], "idempotency": "one key per refund attempt" }` (`operation` is the SDK's or
    the API's own name; `request` is what this side sends, `response` the fields it reads back; `version`, `headers` and
    `idempotency` are optional)
  - `webhook`: `{ "direction": "in", "path": "/webhooks/shipping", "events": ["shipped", "delivered"], "signature": "HMAC header",
    "idempotency": "event id", "fields": [Field] }` (`direction` is `in` or `out`; `path`, `signature` and `idempotency` are optional)
  - `event`: `{ "name": "payment.completed", "publisher": "payments", "fields": [Field] }`
  - `data`: `{ "store": "table", "name": "orders", "fields": [Field] }` (`store` is `table` or `file`)
  - `export`: `{ "module": "billing", "name": "createInvoice", "signature": "(orderId: string) => Invoice" }`
  - `cli`: `{ "command": "ship-order", "args": ["<orderId>", "--tracking <number>"], "format": "json", "output": [Field],
    "exits": [0, 2] }` (`args` as a person types them; `format` is `json`, `text`, `csv` or `none`; `output` is `[]` for text)
  - `decision`: `{ "key": "payments.event.repeats" }`: free text for behaviour no typed kind holds (repeats, retries, who may
    call). No check compares it, so use it last.
- An existing schema file (OpenAPI, JSON Schema, protobuf, a database schema file) is referenced and never copied: the term carries
  `"schema": { "path": "openapi/payments.yaml", "digest": "sha256:..." }` beside `says`, in place of its lists of fields (the path is
  from the repository root). Never make up a digest: write the term with the path alone and run `contract draft`; it refuses and
  prints the digest of the file's bytes; write that into the card and run it again. `contract check` says `schema moved` when the
  file changes.
- Write the card as above: one field on one line. A card with one key per line passes 40 lines at three terms.
- Every name, method, path, status and field comes from code you read or a schema file. What you could not confirm is a question to the
  person, never a guess in a term.

## A question about the contracts
Words: "What contracts does this module have?", "Are they protected?", "Which are tested?", "Is the payments contract signed?"

1. Run `atlasbound decisionbook contract check` first and answer from what it prints, not from the cards or the binding file alone:
   a card with a test is not yet a protection.
2. List each card with its level, side and terms, and each term's state as the check says it.
3. Say in plain words how many bound terms are confirmed and how many are not confirmed. A bound term not confirmed protects nothing:
   CI and every check count it only once the person reads its test and signs it with their contract key. Call it "bound, not
   confirmed", never "tested" or "protected".
4. For the terms not confirmed, print one line per card or pin for the person's own terminal, with the card file or pin filled in:
   `atlasbound decisionbook contract confirm <card file | pin> --all`; a person with no key yet makes one first (signing, below).
5. End with the three numbers of the last message (below). Change nothing: a question opens no plan.

## Find the contracts of a module
Words: "Create the contracts for the payments module.", or `contracts payments` handed over by the decisionbook command.

1. **Scope: one question, then stop.** Propose the module's globs from the folder names that match the word and ask one question:
   "Is this the module: <globs>?" A module spread over layers is a list of globs the person names. Read no source file before the
   answer; skip the question only when the person's message already names the paths.
2. **Read the edges both ways** with a text search that works in any language, then open each hit and read around it. What enters:
   routes, webhook receivers, consumed events, exports other folders import, tables others read, files others read. What leaves: SDK
   and HTTP calls, emitted events, outgoing webhooks, files written for others.
3. **Drop what is no contract** and say it in one line ("Left out: 14 in-module helpers, the audit table, log text").
4. **Group into 3 to 15 contracts**, one per counterparty and thing exchanged (the route another module calls, one event, what the
   module expects from one outside provider: its calls and its webhook together). List them by level 1, 2, 3, each with its side and
   its `file:line` evidence, then one short "not sure" list for what the code did not settle.
5. **Draft without touching the repository.** Write each card with your Write tool to `.atlasbound/drafts/<module>-<contract>.card.json`
   and run `atlasbound decisionbook contract draft .atlasbound/drafts/<module>-<contract>.card.json`. It changes no file:
   it refuses with the field named, prints the card as a person reads it with its line count, and warns over 40 lines and
   over 15 cards. Fix every refusal and say what you fixed. A refusal is never worked around with a looser kind.
6. **Show every card whole, then ask, then stop.** Paste each card's full JSON into your message, one fenced block per card, every
   key and every term as the file holds it: a table, a summary, "the cards are in the drafts folder" or "they are small" is not
   showing it, and a yes to a summary is no yes to the cards. Then at most five questions, and end with: "I will add them in this
   form, OK?" Nothing is written outside `.atlasbound/drafts/` before the person says yes.
7. **After the yes**, write each card to `contracts/<module>/<contract>.card.json` and run `contract draft` on it again. If the
   write is refused because it needs a plan, follow the refusal and say so.
8. **Offer the tests** (below), then **print the signing commands** (below). The last message counts (below).

## Add one contract
Words: "Add a contract: shipping posts /webhooks/shipping with orderId, status shipped or delivered, an ISO time", or
`add contract <words>` handed over by the decisionbook command.

1. Turn the loose words into ONE card: pick the level and side, the kind that fits, the id. Read the code the words point to.
2. Ask only what a typed kind needs and the words lack (a field's name or type, which statuses, repeats, reply codes), all in one
   message, with your proposed answers.
3. Draft it in `.atlasbound/drafts/` and run `atlasbound decisionbook contract draft <card file>` as in step 5 above, then paste the
   card's full JSON in a fenced block (as in step 6 above) and ask: "I will add it in this form, OK?" Write it to `contracts/<module>/<contract>.card.json` only after the yes
   and run `contract draft` on it again. Then offer its tests.

## Tests: the catch
A card on paper catches nothing. The test is what runs. After the cards exist, offer one test for every typed term, then write it.
0. **Open one plan for the tests first, before any write.** Writing tests and breaking the code once for the red proof are edits: in
   a protected repository each needs a plan. Plan them all at once with the decisionbook command's own steps (its `plan` and `new`
   calls): the plan names every test file you will write and every code file you will break and restore for the red proof, its
   title says "contract tests for <module>". Ask the person's yes for that plan once; then every step below happens inside it.
1. **Use the repository's own test runner, language and folder**, read from two existing tests nearest the code. Name each test by the
   term id and keep the exact term id as text in the test file (in a comment where the runner's names cannot hold dots).
2. **The test drives the code and checks the wire.** Route: send the request, check status, fields, types and each listed error.
   Event or outgoing webhook: run the code that emits it, check the payload. Incoming webhook: post a sample through the receiver.
   An event or webhook the module LISTENS to: prove the subscription too, through the module's own wiring: publish the event by its
   name on the bus or queue the module listens on (or call its registration and read the names it registers) and check the module
   reacted. A test that builds the handler and feeds it a payload catches a payload change, never a stopped subscription.
   `http-call`: stub the outside client, check the operation, the request fields and headers it sends, and that it reads the
   response fields. `cli`: run the command with its arguments, check the output and the exit code. `data`: go through the real store layer. `export`: import
   the name and call it. Expected values come from the card or the outside service's own documentation, never from reading back the
   code under test: a test that copies a literal can pass on a break it never touches.
3. **Prove each test can fail, once.** Run it green. Then break the term in the code (remove or rename the field, change its type or
   the status), run it and see it red, then restore the code exactly and run it green again. Bind only a test seen green, and only
   after you saw it red. A test that stayed green on the break is rewritten; one you cannot make fail is not bound and is said.
   Every such edit is inside the plan of step 0; one that is refused names a file the plan lacks: add it there and ask once.
4. **Propose it:** `atlasbound decisionbook contract test <card file | pin> <term id> --command "<one line>" --file <test file>[,<file>...]`.
   The command is one line, run from the repository's root, that runs only that test with the runner's own name filter; one of its
   words is the test file's path, and it can fail: never `true`, `echo`, `cat` or an ending `|| true`. `--file` names the test file,
   then, comma-separated, every other file of the repository its run reads (a shared helper, a fixture, the runner's config): a file
   left out is not covered by the person's confirmation. The verb refuses a term that does not exist, a test file that does not hold the term id, a card
   not yet under `contracts/`, and a command that does not name the test file: fix what it names. It says which files to commit
   with the card and the test. Then run the bound command once more from the repository's root, word for word: no pipe, no
   redirect, no `cd` before it (a pipe's exit is its last command's, so `... | grep` or `... 2>&1 | tail` counts nothing). Only a
   run after the binding counts, and an edit after a run counts again.
   The binding counts only once the person confirms it, and a run made before that counts no more: run it again after their yes.
   Show them the test file and the command, and print
   `atlasbound decisionbook contract confirm <card file | pin> <term id>` for them to type in their own terminal; it shows them each
   binding and its files and signs their yes with their contract key (a person with no key yet makes it once with
   `atlasbound decisionbook contract key --seat <id>` and trusts it with the trust line it prints). Never confirm it yourself, and never
   read their key file or the folder that holds it: the gate refuses the plain ways, and these checks exist to stop a shortcut past
   the person, not to be worked around. A term is bound once. Changing or removing a binding is the person's: on `contract-test-taken`, print
   `atlasbound decisionbook contract unbind <card file | pin> <term id>` for them and wait; never bind an easier command.
5. A term that cannot be tested (a `decision`, a behaviour only a person can judge) stays "no test", and you say so. Never write a
   test that asserts nothing, and never turn a typed term into a `decision` to look green.
6. Run `atlasbound decisionbook contract check`. Per term it says `verified`, `broken`, `not run`, `bound, not confirmed`, `test
   changed`, `contract changed` (each of these three waits for the person's `contract confirm`), `no test`, `schema moved`, `bound
   twice` (the person unbinds both, then bind one again) or `stale` (a pin moved since its test was bound: the person unbinds it,
   then bind it again). For `broken`, read the code against the term: never edit a test to turn it green, never change code to fit
   a term without the person's word. A plan's work that changes a file in a card's scope or under a pin's paths, the card or pin
   itself, or a bound test file owes each bound command green on the work as it is and the person's confirmation of each binding,
   and its plan cannot close before: `atlasbound decisionbook contract check --plan <id>` lists them.
7. If a test run is red before you changed anything, the repository's tests do not run: say it and bind nothing.
8. `atlasbound decisionbook contract check --run` runs the confirmed bound commands itself, for CI and the person's terminal; it is
   refused in an AI session. Tell the person to add it to CI with `--base origin/main` (the branch it merges into, fetched there first);
   never run it yourself. Until the person signs, a bound test protects nothing: the check's last line counts those terms; say it, never
   call an unsigned binding a protection.
9. Tell the person the order for CI: `contract trust`, commit .treaty/trust.json and merge it to main, then confirmations count in CI
   (`contract check --run --base origin/main`); on their own machine their own trusted key counts at once.

## Signing is the person's
`key`, `trust`, `publish`, `accept`, `confirm` and `unbind` are typed by the person in their own terminal and are refused in an AI session. Never run
them and never work around a refusal, not through a script or a helper. Print the commands for the person, with the module,
contract and card file filled in:
1. Once per device: `atlasbound decisionbook contract key --seat <id>` (it asks the person a passphrase; each signing asks it
   again, so never ask them for it). Then, in the provider's repository:
   `atlasbound decisionbook contract trust --seat <id> --key <public key>` and
   `atlasbound decisionbook contract trust --policy <address>`.
2. `atlasbound decisionbook contract publish <module> <contract> --terms <card file>`, then commit and push the files it wrote.
3. The consumer's owner runs the same two `trust` lines with the seat, public key and policy address the provider hands over, then
   `atlasbound decisionbook contract accept <pin> --source <link> --digest <d> --revision <r>`. For a remote with no host link,
   give `--local <commit> --path <file>` in place of `--source`.

A card with `"side": "expects"` (level 2, an outside service) is committed and tested, not published: nobody on the other side reads
our signature.

## The last message
End every run with three numbers, in this order, from `contract check` and the cards: **typed terms**, **decision terms**, **terms
with no test**. Never write "all hold" without them. A typed term with no test is said by its id and why.
