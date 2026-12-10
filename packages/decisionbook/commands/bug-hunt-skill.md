---
name: decisionbook-hunt
description: DecisionBook's bug hunt for a READY plan. Before writing, map the seams the planned change touches (who calls it, what crosses a process, a store, a queue, a dispatch key or a contract) and hold the plan against them; after the build, run the bug-hunt agent and put each finding to the person. Load it when DecisionBook says a plan's bug hunt runs (the first edit inside that plan waits until it is loaded), or when the person asks for a bug hunt.
---
# The bug hunt

DecisionBook runs a bug hunt on a plan where the repository's switch or the plan's method says so (`atlasbound decisionbook bug-hunt`
shows the setting). It has two parts. The first runs now, before you write; the second after the build, by its own agent.

If you are that agent (`decisionbook-bug-hunt`): your own instructions run the hunt and your answer stays as they say. This skill adds
nothing to do: loading it is what shows your run used it.

## Part 1: before you write, the seams

A seam is where the change meets something it does not own: a contract term the plan rests on, a module's exports, a value stored or
serialised and read back, work handed to a queue, a worker or a later time, a dispatch key, stored user data evaluated later. Most
expensive bugs sit there. Seams are computed, never guessed.

1. Run `atlasbound decisionbook seams <id>`. Before any code is written it reads the plan's files whole; once there is work it reads the
   changed lines. Each seam it names comes with the lenses it makes mandatory in the hunt.
2. For each seam it names, do that lens's research on the planned change, reading and running, never writing:
   - contract: each term the plan rests on, and how the planned code will keep it;
   - exports: every caller of each symbol you will change, production and tests (grep its name and its re-exports), and what each needs;
   - stored: for each value you will store or serialise, its writer and its reader, and a round trip of a real value through both;
   - queue: who produces, who consumes, in what order, how many copies can run at once;
   - dispatch: every key of the table, its producers and its consumers; what a consumer does with a key it does not know;
   - evaluated: every place that evaluates the stored data, and the names and types each one gives it.
3. Write a short SEAM MAP in your reply: `seam | what the change touches | what must stay true | how it will be proven`.
4. Something that contradicts a decision of the person: tell them now, quoted, with the run that shows it, and ask. Do not change the
   plan yourself.
5. Build. Where you can, each "what must stay true" becomes a test that crosses that seam.

## Part 2: after the build, the hunt

1. Run the plan's checks until they are green.
2. Start the hunt: the Agent tool, subagent_type `decisionbook-bug-hunt`, on the model and effort the step names
   (`atlasbound decisionbook review <id>` shows them). Its prompt is only `hunt plan <id>`: DecisionBook hands it the plan's pack
   itself, so nothing you say can trim it.
3. Its answer ends with FINDING and DROPPED lines. Show the person each FINDING as it stands (its class, the input and where it comes
   from, the wrong output or crash, the command that showed it, the file and line, its kind) and ask which to fix. Fix the ones they
   choose, run the checks, and run the hunt again. Where they decide to leave the rest, their own words settle the step (their
   decision of key `review.person`).
4. Never argue a finding away without a run, and never edit while the hunt runs.

## What is gated and what is told

- The first edit inside a plan whose bug hunt runs waits until this skill was loaded in the session: through the Skill tool, or by the
  person typing this skill's name after a slash. Naming it in text loads nothing.
- Close waits until the hunt passed on the work it ships, run by an agent on the step's model and effort that loaded this skill (or
  the team's own skill the step names) in its own transcript.
- The seam map and the questions to the person are told, not gated.
