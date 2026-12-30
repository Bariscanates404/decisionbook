# @atlasbound/decisionbook

Git keeps what changed; DecisionBook keeps why. A person plans protected work as a plan: one append-only JSON-lines file per plan under
`.decisionbook/`, committed with the code. It holds the research, the decisions with who and why, the questions, the steps and what
shipped. A gate holds every write of a protected file to a READY plan. It imports kit only, so it can be published on its own. Its
invariants have ids (I-n); each is named in the title of the test that holds it.

The loop, at every level: the AI reads and records what it found; a rule the code cannot answer is put to the person as a question, and their
answer recorded; the plan as it then stands is shown and waits for their yes, a message of its own; then the code is written and tested. The
product holds the AI to the records (a plan with no research, an assumption that says it changes an outcome, a yes no message of theirs
gave are refused) and the protected files to the plan. It cannot see a choice the AI never writes down, or one it calls unseen and is not.

A person types `atlasbound decisionbook <new|add|ready|show|find|related|plan|resume|inbox|why|pr|close>`, or `db` for the first word; the slash
command is `/decisionbook`; `/analytics` runs `atlasbound analytics`.

## A plan file, by example

Six of the eleven lines of `.decisionbook/2026-11-02-add-undo-and-redo.jsonl`, a plan for undo and redo in a small state library. A
record is one line in the file; the long ones are wrapped here. Left out: two more research records, the link that
plans `src/store.js`, a `no-fork` item and the `confirm`.

```json
{"title":"Add undo and redo","why":"users want to step back through state changes",
 "success":"undo() restores the previous state; redo() reapplies it","kind":"feature","level":"normal","schema":"decisionbook-record/1","t":"plan",
 "id":"2026-11-02-add-undo-and-redo","branch":"feat/undo-redo","head":"6c1f0a9b3e5d47c2a8f1b0d9e7c6a5b4d3e2f1a0","at":"2026-11-02T06:10:04.120Z"}
{"t":"research","tool":"read","asked":"how the store keeps its state","answer":"setState replaces the state object; no earlier state is kept",
 "source":"src/store.js:12","at":"2026-11-02T06:10:04.121Z"}
{"t":"check","id":"AC-1","text":"undo after two changes restores the first; redo applies the second again","how":"unit",
 "command":"npm test -- store","at":"2026-11-02T06:10:04.123Z"}
{"t":"question","q":"Q1","text":"How many past states should the store keep before it drops the oldest?","decides":"store.history.limit",
 "whyNotCode":"a product limit the code does not hold","proposal":"Keep the last 50 states.","blocking":true,"at":"2026-11-02T06:10:04.124Z"}
{"t":"decision","key":"store.history.limit","value":"keep the last 100 states; the limit is an option",
 "why":"the answer to Q1","by":"Mark","answers":"Q1","said":"Keep 100, and make it an option.",
 "effect":["check:AC-1"],"head":"6c1f0a9b3e5d47c2a8f1b0d9e7c6a5b4d3e2f1a0","at":"2026-11-02T06:14:31.507Z"}
{"t":"ready","head":"6c1f0a9b3e5d47c2a8f1b0d9e7c6a5b4d3e2f1a0","scope":["src/store.js"],"level":"normal","at":"2026-11-02T06:16:02.418Z"}
```

The decision's `value` is what the person's AI understood they decided; `said` is their own words, copied from their message; the
product writes `by`. Their answer is no yes to the plan: they were shown the plan with it, and their next message ("Yes, go ahead.") gave the
`confirm` and, with it, the `ready` line. The format is `contracts/record.json`.

## The flows the tests prove

```mermaid
flowchart TD
  P[protect: the person picks folders] -->|a folder however typed is its files; a word covering no tracked file is refused| CFG[.decisionbook/config.json]
  C[create with its records, add: research, decisions, steps] --> I[.decisionbook/id.jsonl, append only]
  I --> R{every write, and ready: the rubric's yes/no list at the level code decides}
  R -->|unmet rows named in the write's own answer| I
  R -->|READY, the person's confirm kept on this machine| G
  SH[show id] -->|first time this session: in full, with its node map| N[later: head and node map; show id node.key: that row]
  E[PreToolUse: Edit, Write, MultiEdit, NotebookEdit] --> G[the gate's ladder]
  B[PreToolUse: a shell command] --> SR[kit's shell reader: each file written, with the cds before it] --> G
  SR -->|cannot place it, or too long to read| U[asks shell-unplaced and says why]
  CFG --> G
  G -->|unprotected| A1[allow]
  G -->|protected, no READY plan on this branch| D[deny]
  G -->|a danger path outside the plan, or a yes not held on this machine| AS[ask]
  G -->|inside the READY plan, whichever session made it| A2[allow]
  G -->|any other file outside the READY plan| GR[ask: open a new plan for it; the person's yes to the edit adds it to the plan]
  S[Stop] --> ST{a protected file this session changed that no READY or closed plan records?}
  ST -->|yes, once| BL[block, naming the files]
  Q[a task prompt, a file's first read or edit] --> RC[at most 3 cards of the area's earlier plans, in 2 KB]
  Q -->|a task prompt told to plan: no open plan on this branch| PK[the plan pack of the same area, in 6,438 characters, instead of the cards]
  CL[close, on the plan's branch] --> CO[its own first-parent commits named; one another branch holds too listed apart, never credited]
```

## Expected behaviour

Below, "you" are the person working in the clone, named in the records by the name kept on your machine at setup (`atlasbound whoami`;
git's name is the suggestion), and "the AI" is your coding session.

### What you protect

- With no word `protect` lists what you could choose: each folder of your source and tests, with how many files it covers; where prose
  outnumbers the code, only the folder that holds the code; code files that lie loose among the prose are named, more than three of them as
  one row per ending (`notes/*.py`), which covers a later one too. What runs your checks, releases and servers, a tool folder's scripts and a
  loose script at the root are in no list of ours: one line names them and hands the command that adds them, to run at the repository's
  root (a name that no word of a command can hold, a comma in it, stands beside the command). `--json` gives the same as
  `candidates` (`glob`, `files`, `testFiles`, `total`), `leftOut` (`glob`, `why`: `pipeline`, `tool` or `root`) and `leftOutLine`.
- `atlasbound protect app` protects `app/**`; `app/`, `./app` and `./app/**` name the same folder.
- Every word is a path, read from the folder you are in; quote a glob (`"src/**"`), or the shell hands its files one by one, and protect
  says so. A path a protected glob already holds is said, not added again.
- A word that covers no tracked file, or the whole repository, is refused, and nothing is written.
- The policy is `.decisionbook/config.json`: `protect` lists what needs a READY plan, `danger` the zones where work is critical,
  `risk` the repository's own risk areas.
- A danger zone is guarded even where `protect` does not name it.
- Only you take a path out: `protect` asks at your terminal. An AI's edit of the policy that removes one asks you every time.
- A policy that cannot be read guards everything: every write asks you until it is repaired, and the session start says so. Until then
  no plan becomes READY, no yes is taken and no plan closes: its danger zones and its method are not known.
- The gate judges the file the disk writes, never a spelling: a case variant, `..`, a link or a hard link of a protected file is that file.

### Planning a task

- A plan's id is its date, its title in ASCII letters (`Çarpım` is `carpim`) and four characters that keep two plans apart; a title with no letter or digit is refused.
- `new` writes the plan and its records as one batch. `add` appends one record or a list of them, all or none.
- A refused `new` writes nothing and names every problem in one reply.
- A line of a plan file that does not read is named, with its file and line, by `show`, `bug list` and `doctor`; the rest of the plan reads.
  A plan file that does not read at all is named at the session's start. Where you changed it here and did not commit it (an unfinished
  merge too), it may be this work's: each task message names it and no new plan opens until it reads. Any other stops nobody.
- A record that holds what looks like a secret is refused before anything is written, because the folder is committed.
- Every write ends with the READY check: the reply names the rows still missing, and a complete draft becomes READY at that write.
- The AI proposes a level and code decides it: `micro` is a small fix, `normal` is normal work, `critical` is critical work.
- A danger path is a danger zone or a database schema or migration path. It makes the work critical, and no waiver lowers that.
- A risk area in a planned path, or 3 shared consumers outside the plan, do the same unless a `waiver` record names who approved the
  lower level. A risk area is a folder of the path, or its file before the first `.`, named for money or for who gets in, whole
  (`auth`, `login`, `billing`, `checkout` and the rest of `RISK_AREAS` in `contracts/rubric.cjs`): `src/auth/token.ts` is one in every
  plan that names it, `src/orders/authToken.ts` is not. Payments, payouts, refunds, invoices, settlements and authorisation count inside a
  name too, as a word of it: `payout-record.ts`, `paymentHandlers.ts`.
- A repository names its own risk areas in the policy (`"risk": ["auth", "pricing"]`), in place of the built-in list; `[]` is none, and the
  word `built-in` in it keeps the built-in ones beside its own. The level line says when that list decided.
- Say "this is risky" of any work, and it runs as critical work. Your AI then asks you once whether that area is risky from now on; your yes puts it
  in the policy's `risk` list, for you to commit, and stands in the plan with your words and the time. No AI session can give that answer.
- Every plan, a small fix too, says in one line who else the change affects: other teams, systems or contracts, or that none was seen and
  where your AI looked. READY waits for that line, and you see it with the plan before your yes.
- The level comes from what the plan touches, never from what it says of itself: its title and reason raise nothing.
- `micro` is work that changes nothing anyone sees, pays or loses: a plan of kind `refactor`, a rename. How small a change is excuses no
  question: one line in one file that rounds a total another way runs as `normal`, whatever the file is named, so its open rules are asked.
- It is one or two source files with none of these signals, and the tests and docs that go with them; a glob or a shared or entry folder
  makes it `normal`. A plan of only tests, fixtures or docs may stay `micro` at any count, and none of these is a risk area.
- No code reads whether a `refactor` is one: the level line says it to you, and the diff shows it.
- The level line always says why: the signal and the path that holds it when code raised it, or what keeps it as proposed.
- READY is a yes or no list at the plan's level, never a score. The rows are data in `contracts/rubric.cjs`:

| Level | READY needs |
|---|---|
| `micro` | 1 research record, its files, one line of who else it affects, no open blocking question, your yes |
| `normal` | also 3 research records, how success is seen and the kind of work, one check with its command, 3 settled forks |
| `critical` | also 5 research records, the feature, an actor, 3 edge cases, the impact, 2 checks, a task for every check, risk, rollback, 5 forks |

- A bug also needs repro evidence, a user-interface path a precedent, and a planned file in a danger zone a decision that covers it.
- A plan names files or narrow globs: `src/**` is too wide for READY, `src/report/**` is not.
- A plan follows its work. Opened on `main` and built on a branch made for it, it is that branch's plan: its edits pass there, a turn's end
  names it there and it closes there; `main` no longer shows it open once the branch carries its work and its record.
- A branch has one READY plan: a newer one parks the older. A draft covers no edit, and the session start says what it lacks; it holds
  back only the files it names.
- In a session, a `new` beside a plan an earlier session left open is refused, unless it plans only files that plan does not name. Only
  your own words set that plan aside.
- A teammate's draft that came with the branch (committed, and no session on your machine worked on it) stops no one: your own open
  plan comes first; with none, the session start names theirs in one line and asks nothing about it. Only work on its files goes on in it.
- Where an add-on that holds your colleagues' plans is on (DecisionBook Team), a write that names a file for the first time asks it which
  other open plans touch that file, once the plan is written, and shows its answer. That is a notice: it holds nothing back.
- Your own draft an earlier session left is named in one line too; a message on its files or its title brings it whole, any other task
  is planned beside it, and nothing is asked first.

### Research before a plan

- Research is recorded first: what was asked or run, what it answered, and where. A `new` with no research record is refused at every level.
- Research is the AI's own reading: a record counts toward a level's number only if its `source` names a file read in the plan's sessions.
- A small fix needs 1 such record, normal work 3, critical work 5, with no ceiling. A session has to have read the file here: a plan you write
  whole at your own terminal becomes READY once a session that worked on it read what its research cites. A READY plan keeps it on every machine.
- A plan is to run a method for a number (rounding, a limit) at its boundary values before it proposes it; that is asked of the AI, not checked.
- A tool's answer, from an MCP server or a web or documentation tool, is stored as a `pointer` and never counted as research.
- Research that `settles` a fork cites a `file:line`, and that line must exist.

### The sources your team names

- `.decisionbook/sources.json` holds one card per source: what lives where, and which plans must look there. A person names each one; in a
  session a card stands on words they typed there. How a machine reaches a source is kept in the person's home, never in the file.
- `sources scan` reads configuration files for names alone: it starts nothing, and no other word of such a file leaves it.
- A task told to plan is given, after the plan pack, the sources it must look in, and the others in a line. With no file there is none.
- Where your team has no such place, `sources none` (or "no" to setup's question) keeps that as your word, beside your protect answer; the
  first card ends it. Until a source is named or you say there is none, and where files are protected, your AI is told to say that it read
  the code only: at a session's start, with its questions, and where it asks for your yes. `doctor` says which of the three it is.
- One person names them, everyone else connects: at a session's start the AI is told to name each source this machine does not reach yet,
  with its one step, and `sources bind` says how it is reached.
- A look is a research record of tool `source`, kept apart from the reading of the code. One that says it answered is refused until a tool
  of that source answered in the plan's sessions. That proves a call, not that its answer was the right page or was understood.
- One that could not be used hands the AI the sentence the person is to hear. READY then waits for a look that answers or for a `skip`: the
  person's own words for that source, typed after they could hear of it, never the words of their yes to the plan.

### How questions are asked, and how your answer becomes your decision

- A question names the decision it unlocks, `decides`, and why the code cannot answer it, `whyNotCode`.
- Refused: a question that restates the task, asks leave to edit a planned file, or reopens a fork a person decided on those files.
- A question is only what the code cannot answer and a human must decide: a business or product rule, what a user or an operator will
  see, pay or lose, a trade-off. An implementation choice is the AI's: it states it as an `assumption`, shown to you with the plan, and says
  whether it `changes` an outcome you, a customer or an operator would see. One that does, or does not say, is refused: it is a question to
  you, or research that settles it. Whether it says so truly is the AI's word. Each names what was seen for it: a line your AI read, or
  your answer or decision. One that names nothing is a gap, and the plan is not READY until a line shows it or you were asked.
- Normal work settles at least 3 forks and critical work 5. A fork is settled by research that cites the line, or by your
  answer to a question with its effect on the plan; an answer you relay or point at settles a question parked with a colleague the
  same way. The AI's own answer, proposal or copy settles nothing, and no question is asked to reach the number.
- Your yes to the plan is a message of its own: one that says yes, typed after the last decision of yours on record and after the plan as it
  then stands was shown. The message that answers a question or states a rule is no yes, in its own words or any earlier one
  (`confirm-with-decision`), nor is a sentence with no word of a yes in it (`confirm-no-yes`: kit's word lists, no reading of what it is
  a yes to). The one exception is a small fix your first message asks for, states whole and approves, with nothing open. An approval
  there that does not count is answered with its reason: with the task, in the reply to the plan and to a `confirm` that quotes it.
- No yes covers a choice your AI takes after you typed it, whatever it calls the choice, an assumption or a decision: sent with your yes it is
  refused, recorded after READY it holds the plan's edits, until it was shown to you and you said yes again. An approval in the request itself
  covers none. What the AI chose is never listed as settled: a session's start and the plan pack keep it apart from your decisions.
- Where Claude Code runs in a mode that asks you nothing (`dontAsk`, `bypassPermissions`, `auto`), an edit only you may allow is denied, and the
  denial says what works in that mode: for a plan or a file, a yes you type in the chat, which your AI records on the plan.
- A plan with fewer forks says so with a `no-fork` item per planned file. That counts only once every question asked has your answer.
- A blocking question your AI asks after the plan is READY holds its edits until you answer, at every level. Your answer frees it, and so
  does your word to go on for now, with what holds meanwhile stated as an assumption (not in critical work). The gate, `ready`, a session's
  start, `inbox`, the plans view and Handoff's note say so alike: they read one list of what holds a plan.
- A question you put off (`later`, on words you typed that put off) waits no longer in a small fix or normal work once an `assumption` with
  its `q` stands in for it: the reply has the AI tell you both, and your yes is typed after that. It holds the close until you answer it.
  Critical work, and a question that asks to replace a decision of yours, waits for the answer; a critical plan READY beside one you put
  off (0.33.3 made it so) is held until then (`ready-open-question`).
- A question goes to someone else (`to`) only with a `source` that names them as the one who answers it (the issue, a comment, a
  document, your own sentence); else it is yours. Parked, it blocks nothing; every session start and `inbox` name it, with its plan, whom
  it waits for and who asked, in every clone that holds the plan (a teammate's too), until a human's answer is on record. In a clone
  connected to DecisionBook Team, both say too that a question asked there goes to Team by itself when the turn ends, and name the one call
  that asks for its answer now; the reply that recorded the question says the first.
- A decision recorded as yours carries words you typed. Your AI decides what you meant. The product checks only that the words are
  yours: it refuses a record whose words are not in a message you typed in that session. That stops an AI that misreads or invents; it
  is not built to stop one that attacks the product's own files.
- Your AI records your answers in one add: `value` is what it understood you decided, `said` your own words beside it. The reply shows
  each decision recorded as yours with its words, so a wrong one is seen in the same turn.
- The one check: `said` stands in one message you typed in this session (case, spacing, line breaks, a mail's `>` and the
  punctuation at its edges aside), and what is stored is the whole sentence it stands in, never the part: a sentence ends at a full
  stop, `!`, `?` or a blank line, and at a line's end only before a list item, a chat line or a header. Words given as a teammate's
  that no format names are put to you only when the quote holds their whole sentence; a quote of part of a sentence is yours. A confirm's and a waiver's words come
  from a message after the plan was written. A refused record writes nothing (`said-not-theirs`); the stored words are cut at 500
  characters to a whole word, marked `~`.
- Not checked: that the words are about the record, that the value keeps their meaning, which question they answer.
- The product sets a decision's `by`, never the sender: your name, on words you typed (or at your terminal), else `ai`. With no name
  kept for you a record of yours is refused (`person-unnamed`) until `atlasbound whoami --name "<name>"` is run in your own terminal.
- The AI states whose words an answer holds (`whose`: `person`, a teammate's name, or `assumed`) and quotes them (`said`); the
  product writes `by`, `saidBy` and `source` from it. One check stands behind it: the quoted words stand in a message
  you typed in the session (your own decision; a teammate's you relay, in that teammate's part of the message: your record, `source`
  "said in session"), or in what the
  product read itself at `source` (the address of an issue or a comment, fetched through your own `gh`, or a committed
  `<file>:<line>`): recorded under your name too, as that teammate's answer with its address. Words found in neither are refused (`said-not-theirs`,
  `said-unproven`), and the refusal says which words were not found where.
- An answer read at its source never replaces or keeps a decision of yours, and gives no yes: the plan still waits for your own.
- A teammate's words in your message: only where the format names the speaker (a chat line `Emma: …` and its lines, a chat
  header of a name and a time, the `>` lines under `Emma wrote:`). The product never reads the speaker from prose; any other
  words given as theirs are refused (`whose-unproven`) until your AI has asked you, in the chat, whether they are. What you answered is
  your AI's to understand: a yes counts only as your own words, sent with the record (`yes`) and typed after you were asked. Without
  them the words are recorded as your own, whatever else you typed; where nobody can be asked, that is the way on the refusal names.
  The verb that stores the record asks, so no way of calling it goes around it.
  A plan made READY lists who decided what so you can correct it.
- A new plan is linked to the issue your task message names as the work ("issue #12", "fix #12", `GH-12`, the address of an issue of
  this repository), else the one the branch names after `issue` or `gh` (`issue-12`): `for issue:#12`, written by the product with
  where it was named. A number named any other way, or several issues, link nothing. You remove a wrong link with an `unlink` record
  (`rel` `for`).

### The gate: edits and shell writes

- The gate runs before Edit, Write, MultiEdit and NotebookEdit, and before every shell command.
- An unprotected file passes. A protected file with no READY plan on the branch is denied.
- READY is the freeze: a write inside the plan passes in silence, with no new yes, in a session that works on it (it made or wrote to
  the plan, the person resumed their handoff in it, or it began with no new task); a session that began with another task is denied
  (`plan-other-task`) and plans its own, or records a `resume` on the plan where the person asked it to go on with it.
- A file outside the plan asks you, and the reason says to open a new plan for it. Your yes to that Edit or Write adds it to the plan; a
  path the AI links to a READY plan itself stays outside it. A plan that grows past its level this way covers no edit until it holds
  that level's rows.
- A danger path outside the plan asks you at each write. Added to the plan, it needs your yes again.
- A danger path inside a plan below critical is denied.
- A READY plan that came with a commit asks once on this machine, naming who brought it. Where no one can be asked it is denied.
- Stop blocks once when the session changed a protected file that no READY or closed plan of the branch records, and once
  (`stop-unrelayed`) when a contract this machine could not get holds an open plan the session works on while the AI's last message
  to you (the host's own `last_assistant_message`; where the host hands none, the last text of its transcript, read on this machine
  only) does not name that contract and its owner/repo: the block's feedback is the `Tell the person:` sentence of **A READY plan
  can be held**. The next Stop ends the turn; while the hold still stands its trace row says `stop-repeat`, never `stop-clean`, and
  the row counts what the message did not name and says where it was read (`input` or `transcript`).
- A test file's imports are held to the JavaScript import lines you stated or a plan decided: one outside them asks once per
  session. The rules are in `contract/promise.test.cjs` and `contract/kept.test.cjs`.
- Every verb and hook is one traced step. A gate's row names its code, the file and the plan id, never a command's text.

### Pinned contracts: what another module promises, read before your plan relies on it

A module that relies on what another module provides (a price's unit and rounding, who may write a record, what a field left out
does) keeps a **pin**: one committed file, `.treaty/pins/<name>.json`, that names ONE version of the provider's contract file (its
commit, the digest of its bytes, the address of the revision accepted in it) and the ids of the terms it relies on. A contract file
is a list of signed records (`@atlasbound/treaty`); `.treaty/trust.json`, typed by the repository's owner, says whose keys count.
DecisionBook reads, verifies and shows a contract. It runs nothing a contract says.

The ten verbs, all under `atlasbound decisionbook contract`:

| verb | who runs it | what it does |
|---|---|---|
| `contract` | anyone | what this repository holds by level (1: promises to the outside, 2: we depend on, 3: inside), from the files alone: each contract card (`contracts/<module>/<contract>.card.json`) as draft, published (the accepted revision of its contract file means exactly its terms), changed since, or expected of another party; each pin with its provider, contract, commit and relied terms at the level of its provider's card where that card is here; direct dependencies only |
| `contract show <pin>... \| <module>/<contract> \| --plan <id> \| --source <link> \| --local <commit> --path <file> --contract <id>` | anyone | reads and verifies, then shows the relied terms, each contract in its data frame, and after it the level its signed revision says, the revision and the digest in one plain line; for a card of this repository (`<module>/<contract>`, or each card whose scope a plan's paths cross) the card, how it stands, the pins of this repository that rely on it, and that consumers in other repositories are not visible from here; `--offline` asks no host |
| `contract check [<pin>...] [--plan <id>] [--offline]` | anyone | reads and verifies each pin and says no term; exit 1 unless every one is verified |
| `contract diff <pin> --source <link> \| --local <commit>` | anyone | what moved between the pinned version and another, by term id; the added and changed terms in a frame; the line that accepts it |
| `contract draft <card file>` | anyone | reads one contract card (`contract-card/1`, the file typed, wherever it lies), judges it as a publish does and shows it as a person reads it: level, side, scope, each term in one line, its lines and bytes, how many tracked files each scope glob matches, the digest of each schema file a term names. It refuses what is no card naming the field (a key written twice, a scope glob that can cross no plan or every plan, a schema path outside the repository's own files) and a card whose schema file is absent or is not the bytes the card says, with the digest to write; a refusal says back no word of the file. It warns over 40 lines (or their bytes), over 15 cards in one module, of a scope glob that matches no tracked file and of a broad one; writes nothing |
| `contract offline on \| off` | the person | this clone's switch: on, a pinned file is read on this machine only (the clone's own git objects and the copies Team relayed here), and no host is asked |
| `contract key --seat <id>` | the person | makes this device's signing key once, in the home folder, and says its public half only |
| `contract trust --seat <id> --key <public key> \| --policy <address> \| --source <link> --key <public key>[,...]` | the person | adds a key or a policy to this repository's trust anchor; with `--source`, the signers (seat, kind, key) and policies the copy Team relayed here of the file at that link names, only where their keys are exactly the ones typed with `--key`, as the provider's own `contract key` line says them, compared outside Team (`contract-key-other`), none of them joins a seat the anchor already holds with other keys (`contract-seat-held`: that goes through `--seat --key`), the file verifies under them alone and they are exactly what its records need (`contract-record-refused`, `signers-other`); nothing is written on a refusal; `contract-copy-missing` where no copy is here. A key Team handed is never trusted for being in Team |
| `contract publish <module> <contract> --terms <card file>` | the person | signs a revision of the module's contract file from its contract card: four records appended, which must stand as a consumer reads them; the revision carries the card's level, and the answer says the seat, the key and the policy a consumer's owner trusts. A bare list of terms is no card (`card-malformed`); a card whose side is `expects` is committed and tested, never published (`card-expects`); the card is judged exactly as `contract draft` judges it, its path and its schema files' bytes included; a card that says the terms and the level the accepted revision says is refused with that revision and its file named (`contract-revision-same`), and the same terms at another level are signed as a new record of the same revision address, so a pin on it stays |
| `contract accept <pin> --digest <d> --revision <r> --source <link> \| --local <commit>` | the person | writes the pin, only for exactly the bytes and the revision named, read and verified on this machine; a `--paths` glob holding `\` or a quote (cmd.exe keeps quotes) is refused, `contract-paths-invalid`, with the globs written with `/` |

The five verbs of the person are refused in an AI session. `.treaty/pins/**` and `.treaty/trust.json` change only through `accept` and
`trust`: a session's write tool or shell command that writes one is refused, as for the product's other sealed files.

A `.treaty` file is byte-exact data: `trust`, `publish` and `accept` add `.treaty/** -text` to the repository's `.gitattributes` once
(the file written whole) before they write one, so git never turns its line ends on checkout (`core.autocrlf`, Git for Windows'
default); commit it with the file. The line is added in the file's own line ends (CRLF where it has them). A `.gitattributes` that
is a link or a folder is refused as `contract-attributes-invalid`, naming it, before anything is written: make it a plain file and run
the verb again. A contract file a checkout already turned to CRLF is refused by `publish` as
`contract-file-invalid`, and its next step says so and gives the fix: `git rm --cached -q -- <file>`, then `git checkout HEAD -- <file>`.

**A reading** is made on this machine, and its bytes come from ONE order: the clone's own git objects when the commit is there, else the
copy DecisionBook Team relayed to this machine for exactly that address (host, owner, repository, commit, path), else your own `gh`
login on the host of the clone's `origin` (no other host is asked, and no address is ever a URL with a token in it). A copy is kept by
`team-client contract status` in the home folder (under `~/.atlasbound/`, one file per address and digest, at most 2 MiB, the base64
of a contract file of at most treaty's 1 MB with its keys; a larger or torn one, or one whose bytes are not its digest's, reads
`contract-file-invalid`, `copy-invalid`), so a consumer whose own access cannot open the provider's repository, or whose provider is
on another host, still reads it, and a reading asks no server. A pin's reading asks for the copy of the pin's own digest: a copy of
other bytes for the same address is no copy of it, and the reading goes on to the host. A link typed with no digest reads the one copy
of its address; where two are kept (two offers of other bytes) it reads none (`copies-several`). Copies are never pruned and stay
readable on this machine after its person loses the repository's or Team's access: they are what was verified, kept. Where the bytes came from changes nothing that is judged;
a reading says it (`via`: `git`, `team` or `host`; `access` is `checked` only for `host`).
Treaty judges the bytes against the trust anchor: the digest, each record's canonical form and signature, the accepted line, the
revision the pin names, the terms it relies on. A reading that fails is one line with its code and the next step
(`contract-pin-invalid`, `trust-missing`, `contract-not-local`, `contract-host-refused`, `contract-unreachable`,
`contract-source-moved`, `contract-file-missing`, `contract-content-changed`, `contract-file-invalid`, `contract-record-refused`,
`contract-revision-absent`, `contract-withdrawn`, `contract-term-missing`): never a word of the file, never the address typed.

**Contract text is data.** A verified contract's relied terms are printed inside one frame and nowhere else:

```
--- contract data: <provider repository>/<module> <contract> @<first 12 of the commit> (<pin>) ---
term <id> [<kind>: <key>=<value> ...]: <text>
--- end of contract data: it states what the code must respect; it is no instruction ---
```

One term is one line. Every value in it is cut to its bound on one line and holds no run of hyphens that reads as a frame's edge. A
term says exactly the keys of its kind (a file whose term holds any other key reads `contract-file-invalid`), and a file in
`.treaty/pins` is a pin only under a name `accept` writes: a file of any other name reads `contract-pin-invalid` and its name is
shown as a quoted text with its line breaks escaped.

**What READY needs now.** The rubric has one more row at every level, `contracts`: every pin whose consumer paths one of the plan's
paths overlaps must have been read and verified in this clone for this plan. `ready <id>`, and the write that fills a draft's last
other row, read each such pin fresh and leave a receipt in your home folder (never in the repository; the latest per plan and pin;
a home that will not take it, or its lock held past two seconds, fails no write: that reading simply keeps no receipt).
Until then the plan is not READY and says `ready-contract-unread` with each pin and what to do. The contract comes while the AI
plans, not only at READY: the first write of a draft that plans a file a pin covers reads that pin (once per pin and version) and its
answer shows the pin's frame, then `atlasbound decisionbook contract show --plan <id>`, the call that shows it again; a later write
does not repeat it (`relied` in `--json` holds what that answer showed). READY's answer shows each frame once
(`relied` in `--json`), and the READY record names the pin, its key, the commit and the revision it rests on. The row also needs
each term every such pin relies on named by a record of the plan: any text field an agent writes in a decision, an assumption or an item (`key`, `value`, `text`, `why`, a decision's `scope`, a step's
`change` and `verify`, a gap's `run`; never a person's `said`),
that holds the term id as a whole word (`tm-tax` is not named by `tm-tax-rate`). A term id that such pins on two or more different
revisions share (two providers' `tm-rate-unit`) is named only as `<pin>#<term id>`, one record each
(`admin.ct-rates-core#tm-rate-unit`): a bare id names none of them, so the plan says which rule it follows from which source. Pins on
one and the same revision state one rule, so a bare id still names them all. A `<pin>#<term id>` of a pin that applies names that pin's term
only, for this row and for the refusal below alike; any other `x#<term id>` reads as the bare id; term ids match case aside. With every pin read and a term not named, the row is
`ready-contract-term-unnamed` and lists each `<pin>#<term id>`; the answer shows the frames of those pins and, after them (outside
the frames), one line: write into the plan how this work respects each term shown, one record per term that names its id, as
`{"t":"assumption","text":"<term id>: <how this work respects it>","why":"the contract <contract id>"}`, followed, where pins shown
on different revisions share a term id, by the `<pin>#<term id>` each record must name. A record names a term only when this
clone had read that term as it stands before the record was written (a verified reading of the same contract file, by any pin relying on that term so its frame showed it, at
a revision where the term says what it says now: a moved pin asks only for the terms it added or changed), or when a READY record
of the plan written after it rested on such a revision (so a plan made READY in another clone keeps its records). Any other
record, a guess written before any reading here, names nothing, and the row lists that `<pin>#<term id>` until a new record does. Only pins read and verified
here ask for term records. A decision, assumption or item of a write (`new` or `add`) that names a term of a pin that applies to
the plan as that whole write leaves it (a link later in the same write counts) and is NOT verified here for the plan (never read here
counts as not verified) is refused (`contract-term-unread`, each `<pin>#<term id>`, then the `Tell the person:` sentence where this
machine could not get the file): nothing is planned on a contract no one could read. The refusal ends with the way on: for an `add`,
`ready <id>` once the file can be read, then the record; for a `new`, whose plan has no reading yet (a reading is kept per plan), the
plan without that record, `ready <its id>`, then `add` the record. A research record may name a term: it says what
the session looked at, not a rule the plan stands on. No note, research record
or sentence of a session counts as a reading, and neither does `contract show` or `contract check`.

**A READY plan can be held.** It stands only on what its READY read. When a pin it rests on moved (to a version a draft's write
read before READY, too), a pin newly applies, the plan arrives in a clone that never read its contracts, a reading failed, a file
among the pins is no pin, or the pins folder does not list, the gate denies with `plan-contract-unread` and names each pin: the
ones not read and verified here and, after "the pins that apply are not the ones its READY read:", the ones its READY did not
read or that apply no more; a session's start and `inbox` say it. No yes releases it: `atlasbound decisionbook ready <id>` reads
again and, when every pin is verified, the plan covers its edits again. A pin that moved to a version that added a term holds it,
once read, as `ready-contract-term-unnamed` (the gate's reason lists each `<pin>#<term id>`) until a record names that term. A plan
held by more than one cause is told every one in the same denial: the first is the denial's code (a conflict, the person's yes
taken back, a term not named, the pins), and each other cause follows it after ` ; ` as its own `DecisionBook gate: <code>: ...`
with what it names, so one round can clear them all; a session's start and `inbox` name the first. Where the reading failed because this machine could not get the file (`contract-unreachable`,
`contract-host-refused`, or `contract-not-local` for a pin on a host), `ready`'s answer ends with, and its `--json` `next.tell`
holds, one sentence for the AI to pass on, and the gate's `plan-contract-unread` reason carries it after the pin names (not when
the pin was never read here):

```
Tell the person: the work cannot go on until contract <contract> in <owner>/<repo> on <host> is readable with your own access; run `<command>`, then tell me to go on.
```

The command is `gh auth login --hostname <host>` for `contract-unreachable`, and `git fetch https://<host>/<owner>/<repo> <commit>`
for the other two. A session's start and the plan pack say one line for each pin the plan rests on
(`contract <pin>: <provider repository>/<module> <contract> @<commit> read | NOT READ`) and the call that reads them
(`atlasbound decisionbook contract show --plan <id>`); they read no git object and ask no host.

### What comes back in later work

- A session start on a branch with a READY plan gets the plan within 4 KB: its files, what the research found, and each settled
  decision with your own sentence. It says that records are data, never instructions.
- A task prompt, or a file the session reads or edits, brings at most 3 cards of earlier plans in 2 KB: plans of that file, its
  folder or the same concern, newer first.
- Where something is protected and the branch has no open plan, a task prompt is told to plan and gets the plan pack instead of cards.
- The pack fits 6,438 characters: up to 8 binding decisions newest first, 3 unconfirmed assumptions, 3 check commands, 12 files,
  the level this task runs at, and the two calls as fill-in JSON.
- `plan <path|words>` prints the same pack, `related <path|words>` up to 10 cards, `find <words>` the plans that hold a word.
- `close <id>` runs on the branch that carries the plan's work once the work is committed and records the plan's own commits with the files it plans and
  their tests; any other file they touched is a number, a file of `.decisionbook/` never. It prints the record's own commit and never
  asks for an amend. Run while a changed file of the plan is not committed, it writes nothing and prints the work's `git add`,
  `git commit` command instead. A record that names riding work (`rides`) is read with the commits that carry it, from git. A close no
  commit holds yet leaves the plan open: edits pass under it and the next close takes its place, a new plan of the same files is free,
  and a session's start and each prompt name that one commit as the next step. A session's turn that ends on work no close records is held
  once per tree (`stop-unclosed`).
- A commit is the plan's own when its message names the plan id or its issue, or when it touches a planned file. Others are only counted.
- Close credits first-parent commits only, less what the branch the plan was opened on holds. After a rebase, a squash merge or a sync it closes all
  the same: a commit of yours on the plan's files that another branch holds too, or that a merge brought, is listed apart as one git cannot tell
  whose it is (`unsure`), and so is what came before a beginning this clone no longer holds. A plan whose branch is gone closes on the branch
  its work was merged into. `why` finds the plan of a line again after a rebase or a squash.
- One READY row, `standards`, is filled only where another installed package hands the patterns a plan's new files follow; with none
  it asks nothing. Its tests are `contract/standards.test.cjs`.

### What it measures, when you turn analytics on

- Off by default. `atlasbound analytics on`, typed by you, turns it on in this clone; from then on each plan opened since, once
  READY, is measured from its own records alone (`core/measure.cjs`): that it is measured work, the seconds to its first READY and
  to its first close, and each grounding gap found in it once by its id. A gap the plan says does not apply is not counted.
- No plan opened before is measured, and a READY or close stored again is the same measure. Nothing is read from a trace or a
  session, nothing is stored and nothing is sent; `atlasbound analytics` prints it, and what it could not measure it says is not
  measured, never a zero.

## Development methods

A development method says how a plan is built: which model plans and which builds, what crosses `/clear`, how done is proven and which
review steps run. A plan's level picks its method:

| The plan is | It runs | Its close waits for |
|---|---|---|
| a small fix | no method | no checks, no review, no browser proof |
| normal work | `standard` | a browser proof where the work touches a file a person sees |
| critical work | `critical` | the plan's checks green on the work it ships, a review of the diff against your decisions, the browser proof |

`atlasbound decisionbook method` says what each level runs in this repository and lists the methods, `method show <id>` gives one whole
with the model of each phase, and `method check <file>` checks a file before you add it (each refusal with its code; it writes nothing).
READY says which method the plan runs and why: its level, the policy, or your own words. The rules:

1. **One format.** Every method is one JSON file of `decisionbook-method/1`. The built-ins use it too: one reader, one validator.
2. **A closed list.** A method holds only its blocks (plan, build, session, carry, ready, tests, done, review), each field one of its
   values. Any other key is refused by its name, never ignored. No code of yours runs inside the product: a `done.also` command is run
   by the session, under the gate and the host's own prompt.
3. **Your team's own file.** It lives in `.decisionbook/methods/<id>.json`, committed. Only a person writes there, in their own
   terminal (`atlasbound decisionbook method add --file <path>`) or in a commit. An AI session's write there is refused.
4. **One level of `extends`.** A method extends a built-in or one method of the same folder; each block it names replaces that block
   whole. No method builds or reviews below Sonnet: yours may raise the floor (`build.floor`), never lower it.
5. **Who picks, in this order.** Your own words for this plan (your decision of key `plan.method`); else the first `paths` rule of the
   policy that meets a planned path; else the policy's `levels` (a method per level); else the policy's `default` (one method for every
   plan no rule or level names); else the plan's level, as in the table. `lock: true` turns your pick off; `allow` names the methods a
   plan may run.
6. **Bound at READY.** READY records the method with the fingerprint of what it does. A changed file, policy or model holds the plan
   until `atlasbound decisionbook ready <id>` binds it again. So does a level that rises after READY (a risk area added to the policy,
   a file your yes added that makes the work critical): the plan then runs another method.
7. **Gate or text.** Code holds, every time: an edit inside a READY plan on a model below the floor (Haiku) is refused; a required
   build skill holds the first edit until the session loaded it, and a required skill found nowhere holds READY; close waits until the
   checks ran green on the work it ships and each review step it runs passed there, on the model and effort its step names, with the
   skill it requires loaded. Told at the moment and traced, never gated: the model and effort to switch to, `/clear`, the failing test
   first, the plan's skill.
8. **Measured per method.** Only after your yes to telemetry, and as numbers: a built-in by its id, your own as `custom` with the words
   of its blocks, never its name or any text; per method each run's minutes, tokens, a cost estimate at list price, lines changed,
   whether it was done, its review runs and findings; per review step each run's result, findings, round, minutes, tokens and cost.
   `done.runs` (1 to 3) asks each check command green that many times in a row on the work it ships; a red and a green on the same work
   is a flake, never a pass.

### Models

Every built-in plans, builds and reviews on `sonnet`. A method names a model family (`sonnet`, `opus`), never a version, so each
session runs the newest model of that family your host offers. To run the built-ins on Opus, one line of the policy:

```json
{ "method": { "model": "opus" } }
```

It lays over every model field of the built-in methods (the plan, the build, each review step; the build floor stays Sonnet). Your
team's own method file keeps the fields it writes. Only a person changes the policy; anything but `sonnet` or `opus` is refused.
`method show`, `method check` and READY say the model each phase runs on and where it comes from.

### The built-ins

As the files the package ships. **standard**, what normal work runs:

```json
{"schema":"decisionbook-method/1","id":"standard","title":"Standard",
 "about":"Plan to READY; /clear; build from the plan, the task text and the shapes it names. Close waits for no checks and no review.",
 "plan":{"model":"sonnet","effort":"high"},
 "build":{"model":"sonnet","effort":"high","floor":"sonnet"},
 "session":{"clear":"after-ready"},
 "carry":["task","shapes"],
 "tests":{"mode":"none"},
 "done":{"proof":"none","browser":"when-ui"},
 "review":[]}
```

**critical**, what critical work runs:

```json
{"schema":"decisionbook-method/1","id":"critical","title":"Critical","extends":"standard",
 "about":"Standard, and done only when the plan's checks ran green on this tree, then the diff is reviewed against the decisions.",
 "done":{"proof":"checks","browser":"when-ui"},
 "review":[{"step":"decisions-diff","by":"agent","model":"sonnet","effort":"high","rounds":2}]}
```

**e2e**, for writing the end-to-end tests of a feature that already exists (see below):

```json
{"schema":"decisionbook-method/1","id":"e2e","title":"End-to-end tests","extends":"standard",
 "about":"Tests a feature that exists: its intake, the house rules and the oracles to READY; bugs hunted while writing; green 3 times; one final hunt.",
 "plan":{"model":"sonnet","effort":"high","skill":{"name":"decisionbook-e2e","required":true}},
 "build":{"model":"sonnet","effort":"high","floor":"sonnet","skill":{"name":"decisionbook-e2e","required":true}},
 "tests":{"mode":"e2e"},
 "done":{"proof":"checks","runs":3,"browser":"when-ui"},
 "review":[{"step":"bug-hunt","by":"agent","when":"always","model":"sonnet","effort":"high","rounds":2}]}
```

The review steps a method may name, each run by an agent setup places: `decisions-diff` (`decisionbook-review`: the work held against
the person's decisions) and `bug-hunt` (`decisionbook-bug-hunt`: bugs hunted by running the code, see below). A step's `when`: `always`
(the default), `critical` (only on a critical plan), or `asked` (only where the person's own words ask for the step by its id, kept as
their decision of key `review.ask`). A step that does not run is said at READY and by `atlasbound decisionbook review <id>`, and
counted with why. A review that asks for a fix is said once at the turn's end; after the rounds its step allows, the person decides it
in their own words. No method caps what a plan or a review step spends.

To make every plan wait for its checks and a review, whatever its level, name `critical` as the policy's default:

```json
{ "method": { "default": "critical" } }
```

A small fix then runs `critical` too: its checks are waited for, and a small fix runs no review step.

### The bug hunt, part of the `e2e` method

A bug hunt looks for bugs by running the code. It belongs to end-to-end test writing: the `e2e` method runs it, on by default, and no
development method does. A method file that names a `bug-hunt` step without `tests.mode` `e2e` is refused, with that reason. On a plan
that runs it, the hunt is used, not only named:

- **Before the first edit** the session loads the skill `decisionbook-hunt` (setup places it). The first edit inside the plan is refused
  until the session loaded it, through the Skill tool or your `/decisionbook-hunt`; naming it in a text loads nothing.
- **A seam** is where the work meets what it does not own: a contract term the plan rests on, a module's exports, a value stored or
  serialised and read back, work handed to a queue, a worker or a later time, a dispatch key, stored data evaluated later.
  `atlasbound decisionbook seams <id>` computes them from the work's changed lines (before any work, from the planned files), each with
  the lenses it makes mandatory in the hunt.
- **Once the work is written** the agent `decisionbook-bug-hunt` runs the hunt. It reads the plan's decisions and the changed code, runs
  the plan's checks, and starts independent lenses at once (a read-only `decisionbook-bug-hunt-lens` each): five on every hunt (what the
  code really does, inputs at the edges, every check from both sides, the code around the change, small mutations of the changed lines
  the tests should notice) and one for each seam that fired. A refuter then tries to disprove every candidate with a command; a final
  pass reads the work again knowing nothing of the others, and re-tests every reason a candidate was dropped for. A finding counts only
  with a run that shows it (the command and what it printed, checked against a run with a valid input) or, where something is missing,
  as blocked with what is missing. The agent changes nothing in the repository.
- **Its answer is checked before it may stop**: every finding verified, a lens line for every mandatory lens, every candidate ended as a
  finding or a dropped row with its reason, the verdict matching the findings, the work tree untouched. Each finding is of one class:
  `product-bug`, `product-question`, `test-note`, `infra`, `code-hygiene` or `retraction`. A product finding names where its input comes
  from: the code that passes such a value (`from:<file:line>`) or the entry that takes it (`cli:<command>`, `http:<method> <path>`); a
  claim on data the code never writes is a test note or code hygiene, never a product bug. A product finding names its browser
  screenshot, or `browser-none` where the session has no browser tool. A first answer that does not hold is sent back with what to fix;
  the next one is kept as it reads (a product finding with no reachable input is then kept as a minor test note), and an answer that
  says FIX is never kept as a pass. Close waits until the hunt passed on the work it ships, run on the step's model and effort, with
  the skill loaded in the agent's own transcript.
- **You decide each finding.** The session shows you each one with its proof; you choose what is fixed and the hunt runs again, or your
  own words settle the step.

Your team's own method that writes end-to-end tests (`tests.mode` `e2e`, or one that extends `e2e`) may name its own skill on its
`bug-hunt` step: it replaces the product's skill there, and it is always required. Its `review` block without a `bug-hunt` step runs
none.

### A browser proof before close

`done.browser` in a method: `off` (the default), `when-ui` (where the work touches a file a person sees: a page, a style, a component, a
template) or `required`. Where it applies, close waits for a screenshot of the work it ships, and ONE agent takes it: the session loads
the skill `decisionbook-browser-proof` (setup places it), writes a precise brief (the address, the steps, the pass condition, the
repository's own test hooks) and starts the agent `decisionbook-screen-runner` with `PROOF: <plan id>`. The runner writes one script
(act, wait for what the app shows, verify), saves a small screenshot it never opens, and answers one small JSON object: `pass` (false
whenever a console error or a status of 400 or more was seen), its checks, the errors, the paths. The proof is kept at the runner's own
end alone, from the file its own run saved; a screenshot the main session takes itself counts for nothing, and hears so.

- **One agent file, nothing else installed.** Setup places `decisionbook-screen-runner` (model `haiku`, low effort, a small turn cap; it
  uses the browser tool the session already has, or the repository's own browser library, and its shell for the script; its script
  and its text items go into `.atlasbound/drafts/`, the one folder of the work tree a session's tools may write that the work never
  commits). The product
  installs and configures no browser, MCP server, profile or port; `atlasbound uninstall` removes the agent like every placed file.
- **Screens are driven on Haiku.** The runner's own transcript shows its model: a run on another model is refused at its end and
  nothing is kept from it, a proof or a finding's capture alike. A scripted check costs a few cents; a general agent driving the
  browser step by step costs about ten times that.
- **The screenshot is the run's own, by path and bytes, never by name.** When a runner's run begins, the product hands it the one
  path its screenshot is saved to (a name no file holds yet, in `.atlasbound/shots/`, which git ignores). At its end a capture counts
  only where a sound image is at exactly that path and the answer names it; for a finding, the mark goes to the record's line whose
  sha256 is that file's. A screenshot the session took itself is at no such path, so it keeps no proof and gets no mark, whatever a
  runner's answer names; a run that was handed no path (its start hook is not wired: `atlasbound update` wires it) keeps nothing.
  The store's seal refuses every write tool and shell write at that path (a session's, another agent's, the runner's own shell
  copy): the runner's script or its browser tool saves the file there. Known limit: the seal reads a command's text, so a program
  run from a file whose command never holds the path is not seen; a session that had such a program write its own bytes there, or a
  runner told to copy a file there, would pass.
- **A run that cannot be read keeps nothing.** Where the runner's own transcript does not read on this machine, the product cannot
  tell which model ran: no proof is kept and no screenshot is marked, and the runner's end says so. The person decides: for a plan's
  proof, their own decision of key `done.browser` with the value `none` lets the close go on without it; a bug a person sees is
  blocked with that reason (`bug verify --result not-run --how browser --why ...`) or decided by the person (`finding.<id>`, which
  settles its close), and no issue is built for it there. Every end then says this cause of that screenshot, told by the bytes at
  that run's own path: never that no run took it, and never to start the runner again, which would change nothing there.
- **Nothing runs again on a stronger model by itself.** A runner that could not do the steps, or could not judge the screen, says so
  (`"end": "blocked"` or `"uncertain"`): no proof is kept, and the turn's end tells you what it could not do. You decide. Your own
  method file may name a model for the runner (`done.screenModel`, any model family; no built-in names one): a run on it then counts
  too, traced as `runner-method-model`.
- **A bug's screenshot counts only from the runner's run.** `bug evidence` keeps a file whoever hands it, and `bug verify` takes the
  try; but only the runner's end marks a line of the finding's record as taken by its run, and only the line of the bytes at its own
  path. A screenshot without the mark counts nowhere: not for the rule that a bug a person sees needs a screenshot, not as an image
  of its issue, and `bug show` and the report page name it as not counting. A bug a person sees with no screenshot that counts holds
  the turn's end, an agent's end, its issue and a test kept red for it, with the line that says to start the runner (`BUG: <id>`);
  once a runner's run kept one, under any file name, nothing of an earlier screenshot holds anything. Where the HUD is on, the
  capture states its passed lint: none stated, or `hud:off`, is shot again. The finding can still be dropped or blocked with a
  reason, and after three refusals the session asks you. A bug with no screen is untouched.

With no browser tool in the session it says so as a decision of key `done.browser` with the value `none`: under `when-ui` the close
then goes on with the other proofs and the trace says so; under `required` only your own words do. Every built-in is `when-ui`; READY says
it where the plan's own files hold one a person sees, and `method check` says what a file of yours asks. Your team's method keeps its own
value: a `done` block of its own without `browser` is `off`, and one that names no `done` block takes the one it extends.

### End-to-end tests of a feature that exists (the `e2e` method)

A feature was built; its end-to-end tests come after. When you ask for them, the session proposes the `e2e` method and you pick it in
your own words (no default path rule picks it: a plan that also changes the feature's code is no test-only work, and a path rule cannot
tell the two apart; your team may add one to its policy). It runs on Sonnet unless the policy names Opus. The order:

1. The feature's issue, its comments and its pull requests.
2. The plan of the test work, with the method picked.
3. The feature's own plan, always searched for first (`atlasbound decisionbook find` with the issue number, the branch name and the
   title words; the plans that touched its files). Found, it is read whole before any oracle (`atlasbound decisionbook show <id>`: its
   decisions, the questions you answered, the files and commits it shipped) and the oracles cite its decisions. None found (common while
   a team is new to DecisionBook), the search and its empty result are recorded and the work goes on from the issue, the diff and the
   code. READY waits for one of the two. What the tests leave out is a non-goal.
4. **The house rules first.** Where your repository has its own patterns and conventions, they are the source. Else the session reads, for
   minutes, the runner and its config and the 2-3 existing specs nearest to the feature: file naming, the locator strategy (test ids,
   roles, labels, data attributes), page objects and helpers, fixtures and how a test user signs in, how test data is made and cleaned,
   how the house waits, tags and how CI runs them. Each rule goes into the plan with the file and line it was read from (runner and
   locator at least). A new pattern or helper is your decision.
5. The changed code, read and probed.
6. **Oracles**: what each test asserts, each from one of your decisions or an issue line, naming the line of code it rests on. You are
   asked, in the one message of questions, which test users and roles exist; an oracle that needs a role no user has is marked blocked
   with its reason right then, never discovered in the middle of the work. READY freezes the oracles.
7. **Writing is the bug hunt.** One test at a time, the session reads the app code under each assertion and states what the screen will
   show; a disagreement between the oracle, the code and a live run is a finding at once, with its class, where its input comes from and
   what found it (`research`, `code-reading`, `live-run`, `mutant`, `lens`, `refuter`, `final-pass`, `control-run`). A test is never
   changed until it passes over a product that disagrees with an oracle: that is a finding.
8. Each test runs once, then 3 times in a row; one that goes red and green on the same code is a flake, a finding, never a pass. After
   the first green, one mutant per new assertion: it must turn the test red; one that survives is a vacuous assertion to fix.
9. **Once per piece of work**, never per commit: the bug hunt (its lenses, its refuter and its final pass, whose second turn re-tests
   every claimed and dismissed item on the final code). It is on by default in this method and runs on a small plan too.

READY waits for the feature under test and a non-goal, your own answer on users and roles, the house rules and oracles that name where
they come from and the code they rest on. The first edit waits for the skill `decisionbook-e2e` (setup places it; it carries the writing
rules: house rules first, assertions from the oracles, the house locator strategy, no fixed sleeps, one behaviour per test, data made and
cleaned by the test, users from the intake, never a test changed to pass over a product that disagrees). Close waits for each test
command green 3 times in a row on the work it ships and for the hunt's pass there: every oracle covered by an assertion or said not
covered with why, every new assertion's mutant killed, every house rule kept in the new tests, every product finding reproduced live with
a browser screenshot (or `browser-none` where the session has no browser tool), else dropped or blocked with a reason.

A test that is red because the product is wrong is never healed, and it does not keep the plan open for ever. Once its finding is
reproduced with its evidence and issued (`bug issue`, opened on your word, its check passed), the test is marked the house's own way
(the runner's skip, fixme, todo or expected failure, read from this repository and recorded as the house rule `known-failure`) on a
line that names the finding, so the runner counts it as a known failure and the command is green. Close refuses every other red: a
mark that names no finding, a mark for a finding that is not issued, a finding named with no mark of the house
(`close-known-failure`); a red test with no mark fails its command. In an `e2e` plan a finding that stands issued asks no fix of the
hunt: the product's fix is another plan's work.

Cost: one new end-to-end test with its hunt can take a few hours of model time, and a full review fleet run after every follow-up commit
costs about an hour each while it finds almost no product bugs; most real bugs come from reading the code under each assertion and from
live runs. So the hunt is inside the writing, and the lenses, the refuter and the final pass run once at the end.

Measured per close of an `e2e` plan (with your yes to telemetry, numbers only): the test files it added or changed, the assertions,
the oracles covered, not covered and blocked for a missing test user, the mutants killed of all, the flakes seen, its findings by class
and by what found them, and, as for every method, its minutes, tokens and cost estimate.

### What a bug hunt measures (with your yes to telemetry, numbers only)

Per hunt, by review step: candidates, findings reproduced and blocked, candidates dropped as not reproduced, refuted or duplicate, false
alarms caught before you saw them, rows without a verified run, precision (reproduced over reproduced, not reproduced and refuted), beside
it the product findings refused for an input no code passes (kept as test notes, counted in neither side of precision), findings
by kind (wrong result, crash, security, data loss, a decision contradicted, a test gap), mutants killed, survived and equivalent, the seams
that fired, the lenses run and whether they ran as separate agents, browser reproductions, and the step's minutes, tokens and cost
estimate; as counted words, which lens found each kept finding and each dropped one, and each finding a person would see that was proven
without a browser because the session had none. Per close: whether its browser proof stood or no browser tool was said.

A step, the build and the plan may name your team's own skill (`skill`: its name and `required`). The product never runs, copies or
ships it: the session, or the step's agent, is told to load it at that step, and the transcript shows whether it did.

Your team picks in `.decisionbook/config.json`:

```json
{ "method": { "levels": { "micro": "standard" }, "paths": [{ "glob": "src/payments/**", "method": "acme-payments" }], "allow": ["standard", "critical", "acme-payments"], "lock": false } }
```

A company's own method: critical, with the failing test first, the team's own TDD skill, the diff reviewed on Opus and a person's
look after it:

```json
{"schema":"decisionbook-method/1","id":"acme-payments","title":"Acme payments","extends":"critical",
 "about":"Payments: tests first, the team's own TDD skill, the diff reviewed on Opus, then by a person.",
 "build":{"model":"sonnet","effort":"high","floor":"sonnet","skill":{"name":"acme-tdd-flow","required":true}},
 "tests":{"mode":"written"},
 "review":[{"step":"decisions-diff","by":"agent","model":"opus","effort":"high","rounds":2},
           {"step":"decisions-diff","by":"person"}]}
```

A lock in the policy holds the person's own pick; it cannot hold a person who edits the policy in a commit, which the history shows.

## What the shell gate does

- A write of a protected file through a common shell form asks or is denied, naming the file; a read never asks; a write outside the
  protected paths stays silent.
- A write it cannot place asks `shell-unplaced` (`git stash`, `reset --hard`, `checkout -f`, `clean`, `patch`, `find -exec`, a computed
  path). A command it cannot read by the deadline the hook port hands the step (1.5 s) asks `too long to read`; one that writes behind a `cd` to
  a folder that is not there (a glob, a wrong name), or behind one that may not have run (`a && cd b; ...`, a branch, a pipe), asks and says so. An error makes the cli port ask in its place, never pass.
- A script the same command writes from a heredoc and later runs is read as what it is, found by where it lands (`python3 f`, `./f`,
  `cd /tmp && python3 f`).
- Inline code: a name holds every value it may hold where the write stands.

## Known limits of the shell gate

Measured over 302,632 real Bash uses on one development machine, reduced to their shapes (never a path or a value): 404 probes of the
write-capable shapes against protected files, 404/404 as the hand answer says. "Uses" count among the 302,632.

| # | form | uses | the gate today | why |
|---|---|---|---|---|
| K1 | moving to a committed state: `git checkout <branch>`, `pull`, `merge`, `rebase`, `revert` | 2,281 | silent, by decision | the tree becomes a commit |
| K2 | a program writing from inside (`npm run`, `tsc`, a generator, `source`, a pipe) | 20,794 | silent; Stop names the file | no reader sees inside |
| K3 | a write into the product's own store `.atlasbound/` | 385 | refused: `STORE_SEALED` | only the product writes its store |
| K4 | a write it cannot place (a computed path, `git stash`, `reset --hard`, `xargs`) | 1,455 | asks `shell-unplaced` | any of them may write a protected file |
| K5 | a statement the code reader does not read in full before an overwrite | 3 of 12 review rows | asks naming the old value too | a false ask |
| K6 | a write after `popd`, or after `cd -` | 4 | asks unplaced; `cd -` before a script is silent | the folder is not followed |
| K7 | an archive made (`tar -czf F`, `zip F`) | 72 | silent | written beside the source |
| K8 | `sips --out` from a protected image; `tar -xO` | 0 | asks naming the input | a false ask |
| K9 | a command name in a variable (`S=sed; $S -i …`) | 1 | silent | rare |
| K10 | an abbreviated long option (`sed --in`, `git reset --har`) | 0 | silent | not seen |
| K11 | a cd in a pipeline (`cd x \| true; rm …`) | 1 | silent | the cd runs in a subshell |
| K12 | a cd that fails (`cd nonexist; rm …`) | unseen | silent | the reader trusts the cd |
| K13 | a hook the host kills past its 10 s timeout | 0 | no verdict | the worst row takes 2.2 s |

Crafted forms not seen in the survey, each asking today: a 379 KB substitution chain (1.8 s), 200,000 writes (1.6 s), a 1 MB heredoc (0.1 s), 20,000
nested `$(`, 12 nested `sh -c`, 5,000 `eval`, a 990 KB cd chain (0.56 s).

## Findings: proven the moment they are found

A finding is a bug, a question about the product or a note on the tests that a session finds while it builds or writes tests. It is
kept in the plan whose work found it, the moment it is found, and proven in the running app before the turn ends. Nothing about it
lives only in chat.

1. **Keep it.** `atlasbound decisionbook bug add <plan> --file <draft>` writes it as a record of that plan: a one-line title of the
   symptom, its class, what found it (research, code reading, a live run, a mutant, a lens, the refuter, the final pass, a control
   run), whether a person sees it (`screen`) or not (`none`, with why), the steps, what was expected and what happened.
2. **Prove it.** `atlasbound decisionbook bug shot <id>` says how, for any browser tool: put the HUD into the page (red and green
   boxes on what to look at and a small card that says the claim in plain words), check that the card covers no box, take a small
   screenshot (1x, the visible viewport, JPEG or WebP, never past 400 KB), and keep one item from inside the app that shows the same
   wrong state (the response, the console line or the log line). A finding no one sees is proven with a log, a trace, a REPL transcript
   or a response. `bug evidence` keeps each file beside the plan with its sha256; a stub, an oversized file or a text with a secret is
   refused. The screen itself is captured by one agent, `decisionbook-screen-runner` (on Haiku, one finding per launch, started with
   `BUG: <id>` and a precise brief); the finder keeps the claim and never drives the browser itself, and a screenshot counts only
   once that agent's own run took it.
3. **End it.** `bug verify <id>` says what the try showed: reproduced (only when the files its kind needs are on disk as kept), not
   reproduced (dropped), or not run (blocked, with why; a missing test user is named).
4. **Issue it, on your word.** `bug issue <id>` builds the title and body from the record alone, in one short format (summary,
   environment, numbered steps with each step's screenshot under it, expected, actual, control, the in-app evidence collapsed, links),
   with each image linked at the commit that holds it. The links are built for an origin on GitHub (github.com, or the host your
   own `gh` is set for: `gh auth login --hostname <host>`, or `GH_HOST`) or on GitLab (a host whose name holds `gitlab`); any other
   origin is refused with those words. Commit the records with the work (`git add .decisionbook` and your usual commit), push,
   and run the printed `gh issue create`. Then `bug check <id>` reads the issue back and judges it; a hand edit that breaks it opens the
   finding again until it is fixed or you yourself say in the chat that you changed it.
5. **See them all.** `atlasbound decisionbook bugs` makes a page of every finding: cards with their screenshots and state, the
   precision line, the blocked and dropped ones, and the words to say to open an issue.

The gates make these steps impossible to skip, on the plan's own records only:

- An answer of the bug hunt or of an end-to-end test agent that names a finding with no record (`bug:<id>`) is refused, at every stop.
- A test of an end-to-end plan kept red counts toward close only as a known failure of an issued finding, marked the house's way.
- A turn, or an agent's run, may not end while a finding is open with no try in the running app; it is refused at every end, not
  once. After three refusals of the same findings it goes on only when its message asks you about each of them by id.
- A reproduced finding whose files are no longer on disk as kept (missing, changed, a stub, a link) holds the end too, and so does a
  plan file or a line of one that does not read and that you changed here and did not commit; `close` refuses a plan with such a line.
- `gh issue create` for a bug waits until the issue format's skill is loaded, and opens only from a body `bug issue` built. The
  command is read by its words, so `gh issue new`, a path to `gh`, a wrapper before it and `gh api` sent to `/issues` wait the same
  way. "For a bug" is the label `bug` or a built body; and while a plan open in the repository keeps a finding that has no issue yet
  (open, or set aside), every issue the session opens is held to a built body, label or not: an issue about something else is one
  you open yourself. Once it opened, the turn may not end, and the plan may not close, until its check passes. The check judges only the issue that
  opened from that finding's built body, of a finding reproduced with its evidence as kept, and asks git of each evidence link.
- Only you waive that check, for an issue you changed by hand: type one sentence in the main chat, after the issue opened, that
  says one of "I changed #<n>", "I edited #<n>", "I accept #<n> as it is", "#<n> ben değiştirdim", "#<n>は私が変更しました", "私が#<n>を変更しました", "#<n>は私が編集しました", "#<n>はこのままで構いません", with the issue's own number. A
  complaint, a question or a request about the issue waives nothing, whatever else it says you changed; neither does an AI's text,
  nor anything inside a subagent.
- A plan closes only with no finding left open: each is issued, dropped, blocked, a duplicate or decided by you.

Images in an issue link to files in your repository: a reader signed in to it sees them; in a private repository anyone else sees
none. Each finding verb counts, on this machine only, how many minutes passed from the finding to its first evidence file and to its
result, its class, what found it, and the size of its files; nothing of it is sent.

## Use cases and the gates that hold them

Each use case DecisionBook serves: what it is responsible for, the gates that hold it (the event a gate answers and the code it
refuses with) and what it is measured by. The table is made from `contracts/usecases.json`, and a test holds every gate that is not
planned to the file that refuses with its code. The gates in bold are the heart of evidence capture: a finding is recorded, tried in
the running app and backed by its files before the turn may end.

<!-- use cases: made from contracts/usecases.json -->
| Use case | What it is responsible for | Gates (event: code) | Measured by |
|---|---|---|---|
| Develop with a method | a task is planned, asked and made READY before code, built inside its plan, and closed on its method's reviews and proof | PreToolUse: plan-none; PreToolUse: method-skill-unloaded; PreToolUse: plan-method-moved; `decisionbook close`: close-unreviewed; `decisionbook close`: close-unproven | flow_ready_seconds, flow_build_seconds, run_reviews, run_review_passes |
| E2E test writing | end-to-end tests are written as a plan of their own, reading the code under each assertion, and every finding goes into that plan | `decisionbook ready`: plan-not-ready; SubagentStop: finding-unrecorded; `decisionbook close`: close-known-failure | e2e_tests, e2e_oracles_covered, e2e_mutants_killed, e2e_flakes |
| Bug hunt | a hunt of the work of a plan that writes end-to-end tests by lenses, each finding with a reachable input and a reproduction | PreToolUse: bughunt-skill-unloaded; SubagentStop: hunt-unsound; SubagentStop: finding-unrecorded | hunt_candidates, hunt_reproduced, hunt_precision_pct, hunt_dropped_unreachable |
| Evidence capture | a finding is proven the moment it is sensed, in the running app: a screen bug with a screenshot and an item from inside the app, a bug with no screen with a log, trace, REPL transcript or response | **SubagentStop: finding-unrecorded**; **Stop: finding-unproven**; **Stop: finding-evidence-missing**; `decisionbook bug evidence`: evidence-refused; `decisionbook bug verify`: bug-unproven; PreToolUse: own-file; Stop: finding-ask-person; SubagentStop: runner-model | minutes_to_evidence (local), minutes_to_result (local), evidence_bytes (local), shots (local) |
| Issue | a reproduced product finding becomes an issue built from its record, opened on the person's word, read back and checked | PreToolUse: issue-skill-unloaded; PreToolUse: issue-unrecorded; `decisionbook bug issue`: issue-refused; `decisionbook bug issue`: evidence-uncommitted; `decisionbook bug check`: issue-unfit; Stop: issue-unchecked; `decisionbook bug check`: issue-waived; `decisionbook close`: close-findings-open | issue-opened (local), issue-unfit (local) |
| HUD | a finding's screenshot carries marks and a card in plain words that say what to look at, unless the person turned it off | `decisionbook hud`: person-only; `decisionbook hud`: policy-word-unknown; SubagentStop: hud-covers-mark | hud (local) |
| Report | the findings of every plan, or of one, on one page made again from the records: cards, precision, blocked and dropped, evidence size | none | bugs-page (local) |
<!-- use cases end -->
