---
name: decisionbook-hunt
description: DecisionBook's bug hunt, the last step of a plan that writes end-to-end tests. Load it before the first edit of such a plan (the edit waits until it is loaded): it says how the hunt runs once the tests are written, what each finding needs to count, and that the person decides each one.
---
# The bug hunt

DecisionBook runs a bug hunt on a plan that writes end-to-end tests (the `e2e` method, or your team's own method that writes them).
No other plan runs one. The session loads this skill before its first edit; the hunt itself runs once the work is written, by its own
agent.

If you are that agent (`decisionbook-bug-hunt`): your own instructions run the hunt and your answer stays as they say. This skill adds
nothing to do: loading it is what shows your run used it.

## While you write

- A seam is where the work meets something it does not own: a contract term the plan rests on, a module's exports, a value stored or
  serialised and read back, work handed to a queue, a worker or a later time, a dispatch key, stored user data evaluated later.
  `atlasbound decisionbook seams <id>` computes the seams of the work from its changed lines; each one it names makes its lenses
  mandatory in the hunt. Seams are computed, never guessed.
- Something that contradicts a decision of the person: tell them now, quoted, with the run that shows it, and ask. Do not change the
  plan yourself.

## Once the work is written, the hunt

1. Run the plan's checks until they are green.
2. Start the hunt: the Agent tool, subagent_type `decisionbook-bug-hunt`, on the model and effort the step names
   (`atlasbound decisionbook review <id>` shows them). Its prompt has one form, and this is where it is said: `hunt plan <id>`,
   then, as data, your list of findings (each with its `bug:<id>`) and one line per new assertion:
   `ASSERT: <file:line> | <oracle> | <file:line> <the mutant's change> | killed|survived|equivalent`. DecisionBook hands the agent
   the plan's pack itself, so nothing you say can trim it. The pack names the model the hunt's own agents run on: the step's.
3. Its answer ends with FINDING and DROPPED lines. Show the person each FINDING as it stands (its class, the input and where it comes
   from, the wrong output or crash, the command that showed it, the file and line, its kind) and ask which to fix. Fix the ones they
   choose, run the checks, and run the hunt again. Where they decide to leave the rest, their own words settle the step (their
   decision of key `review.person`). A hunt whose answer covers no oracle with an assertion is no pass either: the new tests
   assert nothing, so the person decides that too, in the same way.
4. Never argue a finding away without a run, and never edit while the hunt runs.

## What is gated and what is told

- The first edit inside a plan that runs the bug hunt waits until this skill was loaded in the session: through the Skill tool, or by
  the person typing this skill's name after a slash. Naming it in text loads nothing.
- Close waits until the hunt passed on the work it ships, run by an agent on the step's model and effort that loaded this skill (or
  the team's own skill the step names) in its own transcript.
- The questions to the person are told, not gated.
