---
description: Say whether analytics is on in this repository and what it measured from DecisionBook's plans, on this machine only.
---
# /analytics

The person asked about analytics: $ARGUMENTS

Analytics is one switch per clone. While it is on, DecisionBook measures each plan opened since then from the plan's own records: the time to its first READY, the grounding gaps found in it, the time to its close. Nothing of it leaves this machine, and while it is off nothing is measured.

Run each command exactly as written, one per shell call.

1. `atlasbound analytics` says whether it is on here, since when, and what it measured. Show the person its lines as printed: what it says it could not measure stays unmeasured, never a zero.
2. Only the person turns it on, at their own terminal; it is refused for you. When they ask for it, tell them the command the reply names.
3. When the person asks to turn it off, run the off command the reply names.
