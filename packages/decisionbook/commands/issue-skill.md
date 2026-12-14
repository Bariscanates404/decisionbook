---
name: decisionbook-issue
description: The issue format for a bug DecisionBook recorded: how its issue is built from the finding's record, opened only on the person's word, read back and checked, and what a person's hand edit means. Use before any issue for a bug is opened, and when the person says to open the issue of a finding.
---
# The issue of a finding

A bug's issue is built from its finding's record, never written by hand. The record is the one truth: the plan's own file holds the
finding and its evidence, and the evidence files sit beside the plan, committed with the work.

## Before it opens
1. Only a reproduced product finding gets an issue (product-bug or product-question). Its evidence must hold: a bug a person sees
   has a screenshot and an item from inside the app (a response, the console, a log line); a bug with no screen has a log, trace,
   REPL transcript or response and says why no one sees it.
2. Run `atlasbound decisionbook bug issue <id>`. It builds the title and body, judges them by the format below, and prints the
   commands that would open the issue. It opens nothing.
3. The evidence must be committed with the plan, and the commit pushed, so every link opens for the readers of the repository. Commit
   and push only on the person's word.
4. Open the issue with the printed `gh issue create` command, on the person's word. Never write the body yourself, never add to it.

## The format
- **Title:** one plain sentence of what goes wrong, as a person sees it.
- **Summary:** one or two sentences.
- **Environment:** the commit and branch (linked), the app's address, the browser and its version, the OS, the user or role, the
  test data used.
- **Steps to reproduce:** numbered; the screenshot of a step right under it.
- **Expected** and **Actual**.
- **Control:** works on X, fails on Y; the range where it started, if known.
- **Evidence:** the in-app evidence in a collapsed details block.
- **Links:** the plan that holds the finding, the e2e spec at its line, the code under the assertion.
- **Meta:** the bug id, its class, what found it, its severity (the person sets it).
- About 120 to 300 words besides the images and the collapsed block. Say what happens, never why: no root-cause claim.

## After it opens
1. Read it back: `gh issue view <n> --json number,title,body,labels`, and hand that JSON to
   `atlasbound decisionbook bug check <id>` on standard input.
2. The check judges only the issue that opened from this finding's built body (any other number is refused), of a finding that is
   reproduced with its evidence as kept. It judges the format, the label, each evidence link (git is asked whether the linked commit
   holds that file as kept, and whether a remote branch holds the commit), each step's screenshot under its step. What it names is fixed with `gh issue edit`, then the check runs again, until it holds. A pass marks the finding issued.
   Until then the turn may not end and the plan may not close; a raw `gh issue create` for a bug is refused before this skill is loaded
   or with a body no finding built.
3. When the person changed the issue by hand, only their own statement waives its check: one sentence they typed in this chat after
   the issue opened that says one of "I changed #<n>", "I edited #<n>", "I accept #<n> as it is", "#<n> ben değiştirdim", "#<n>は私が変更しました", "私が#<n>を変更しました", "#<n>は私が編集しました", "#<n>はこのままで構いません", with the issue's own number. Those words are kept with the finding. A complaint, a question or a request about the issue waives nothing; neither does a number in words typed before it opened. Only the person can waive it: never your own text, never inside a subagent.

## Screenshots that stay small
Capture at 1x scale (css pixels), the visible viewport and not the full page, clipped to the marks and the card where the tool takes a
clip, as JPEG or WebP at about 70 where the tool allows it. One shot for each step that proves something, not one for every step.
About 100 to 150 KB a shot; a file past 400 KB is refused, and is captured again smaller.
