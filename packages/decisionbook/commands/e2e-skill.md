---
name: decisionbook-e2e
description: DecisionBook's way of writing end-to-end tests for a feature that already exists. Read the feature and its decisions, learn the repository's own way of writing tests first, derive what each test asserts from the decisions, ask for the test users at once, then write one test at a time while reading the code under each assertion (that is where the bugs show), prove each test can fail, and run the bug hunt once at the end. Load it when a plan runs the e2e method (the first edit inside that plan waits until it is loaded), or when the person asks for end-to-end tests of a feature.
---
# End-to-end tests of a feature that exists

A feature was built. Your work is its end-to-end tests: tests that hold what was decided for it, written the way this repository already
writes tests, and every disagreement between the feature and what was decided reported as a finding, never hidden by the test.

When the person asks for end-to-end tests of a feature, propose the `e2e` method for the plan. They pick it in their own words (their
decision of key `plan.method`, value `e2e`); your own pick counts for nothing.

## The order

1. **The feature's issue**: read it whole, with its comments and its pull requests (the change range of each).
2. **Open the plan** of this test work and propose the method (above).
3. **The feature's own plan, always searched for first.** Search with `atlasbound decisionbook find` (the issue number, the branch
   name, the title words) and `atlasbound decisionbook show file:<path>` for the files the feature changed (the plans that touched them,
   the pull request's or branch's link). Found: read it whole with `atlasbound decisionbook show <id>` before you write any oracle (its
   decisions with the person's words, the questions they answered, its close: the files and commits that shipped); the oracles cite its
   decisions; record the feature under test as the decision of key `e2e.feature`, `plan:<id>`. Not found (common in a repository that
   only began to use DecisionBook): record the search you ran and its empty result (`{"t":"research","tool":"run","command":"<the
   search>","observed":"<what it printed>"}`), record the feature as `issue:<ref> <base>..<head>`, and work from the issue, the diff and
   the code. READY waits for one of the two.
4. **The house rules**, before any test is written (minutes, not a survey). Where the repository has its own patterns and conventions
   (AtlasBound's, or its own written ones), they are the source. Else read them from the runner and its config and from the 2-3 existing
   specs nearest to the feature: file naming and folders, the locator strategy (test ids, roles, labels, data attributes), page objects
   and helpers, fixtures and how a test user signs in, how test data is made and cleaned, how the house waits (on a state, never a fixed
   sleep where it waits on one), tags and how CI runs them, and how the house marks a known failure (the runner's own skip, fixme,
   todo or expected failure). Record each as a research record citing the `file:line` it was read from, settling
   `house.<runner|naming|locator|helpers|login|data|waiting|tags|known-failure>` (runner and locator at least; `known-failure` with
   the mark as the runner spells it between backticks, before any test is kept red). A new pattern or helper is
   the person's decision, never yours.
5. **The changed code**: read the feature's diff and the code behind it (each gate condition, formatter, error branch); where it can run
   without editing, probe it.
6. **The oracles**: what the tests will assert, each a check of how `e2e` with `from` (the decision key or the issue line it comes
   from), `rests` (the `file:line` of the code it rests on), `user` (the role it needs) and the command that runs the tests. An oracle no
   decision or issue line backs is a question to the person, not an oracle.
7. **Users and roles, asked at once**: one question in your one message of questions: which test users and roles exist for the roles
   the oracles need. Record their answer as theirs (`e2e.users`: each role that has a user). An oracle needing a role no user has is
   marked `blocked` now, with why; it is never found blocked in the middle of the hunt.
8. **READY** freezes the oracles. Then `/clear` and build as READY says.

## Writing is the hunt

- One test at a time. For each assertion, read the app code that produces what you assert, and state exactly what the screen will
  show. When the code, the live run or the oracle disagree, that is a finding, at once: its class (`product-bug`, `product-question`,
  `test-note`, `infra`, `code-hygiene`, `retraction`), where its input comes from (the code that passes it, or the entry that takes it),
  the command and what it printed, and what found it: `research`, `code-reading`, `live-run`, `mutant`, `lens`, `refuter`,
  `final-pass` or `control-run`. Keep each one at once as a bug record of this plan (`atlasbound decisionbook bug add <plan> --file
  <draft>`) and prove it before the turn ends (`atlasbound decisionbook bug shot <id>`, then `bug verify <id>`): a screen bug with a
  HUD-marked screenshot and an item from inside the app, a bug with no screen with a log, trace, REPL transcript or response. A
  screen is captured by the screen runner alone, never by you: one `decisionbook-screen-runner` agent per finding (`BUG: <id>` on its
  first line, then a precise brief), on Haiku. The turn may not end while a finding is open with no try; name `bug:<id>` in its
  FINDING line.
- **Never heal a test over a product that disagrees with an oracle.** Changing the assertion, the wait or the data until the test is
  green while the product does something else is the one thing this method forbids: that disagreement is the finding.
- **A test that is red because the product is wrong stays red, as a known failure.** Prove its finding, then issue it (`atlasbound
  decisionbook bug issue <id>`, opened on the person's word, then its check). Then mark the test the house's own way, on one line
  that names the finding (`bug-<id>`), so the runner counts it as a known failure and the command is green. Close refuses a mark that
  names no finding, a mark for a finding that is not reproduced with its evidence and issued, and a finding named on a line with no
  mark of the house. A red test with no mark fails its command. Do this before the hunt: a finding that stands issued asks no fix of
  this plan (the product's fix is another plan's work); one not issued does.
- Follow the house rules: the house locator strategy, its page objects and helpers, its fixtures and its users. One behaviour per test.
  Each test makes the data it needs and cleans it after. Users come from the intake, never invented. No fixed sleeps where the house waits
  on a state.
- Run each new test once; when green, run it 3 times in a row on the same code. A test that goes red and green on the same code is a
  flake: a finding (kind `flake`), never a pass. Close waits for 3 green runs in a row on the work it ships.
- After the first green, one mutant per new assertion: change the app code that assertion rests on (outside the repository's tree, or
  restored at once) and run the test; it must go red. A mutant that survives is a vacuous assertion: a test note to fix before close.
- Every product finding is reproduced live before it counts: a browser screenshot where the session has a browser tool (load the skill
  `decisionbook-browser-proof`), else `browser-none`; not reproduced, it is dropped; not runnable, blocked with what is missing.

## Once, at the end

The bug hunt runs once per piece of work, on the final code, never after each commit: the Agent tool, subagent_type
`decisionbook-bug-hunt`, on the model and effort its step names. Its prompt carries the plan, your list of findings and one line per
new assertion, in the form the skill `decisionbook-hunt` says (its step "Start the hunt"). Its lenses,
its refuter and its final pass (a second turn re-tests every claimed and every dismissed item on the final code) are the precision step.
Its answer covers every oracle (or says why not), judges the new tests against each house rule, and is checked before it may stop.
An answer in which no oracle is covered by an assertion is no pass: the tests assert nothing, and the person decides (their own
words, a decision of key `review.person`).
Show the person each finding with its proof; they decide what is fixed.

## What is gated and what is told

- READY waits for the feature under test, a non-goal, the person's own users and roles, the house rules (runner and locator at least)
  and grounded oracles; an oracle needing a role no user has is blocked up front.
- The first edit waits until this skill and the bug hunt's skill (`decisionbook-hunt`) are loaded (the Skill tool, or the person typing
  each name after a slash).
- Close waits for 3 green runs in a row (a flake is never a pass) and for the hunt's pass on the work it ships: every oracle covered or
  said not covered, every mutant killed, every house rule kept, every product finding proven live.
- Close waits for every test kept red to be a known failure: marked the house's way on a line naming a finding of this plan that is
  reproduced with its evidence and issued.
- The order above, one test at a time and the questions to the person are told, not gated.
