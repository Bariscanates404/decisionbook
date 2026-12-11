---
name: decisionbook-browser-proof
description: Proves a user-visible path in a real browser the way a person would use it, with a screenshot as proof, through the one agent that drives a screen (decisionbook-screen-runner). Use when DecisionBook says a plan's close waits for a browser proof, and when a bug hunt reproduces a finding a person would see.
---
# Browser proof

You never drive the browser yourself. One small agent does, `decisionbook-screen-runner`: it runs on Haiku, writes one script, saves the
screenshot and answers a few lines, so the screen costs little and your context stays free of browser output. A screenshot you take
yourself counts for nothing: a browser proof, and the screenshot of a bug a person sees, count only from that agent's own run.

1. **Find the tool.** Look at this session's tools: `mcp__playwright__*`, `mcp__claude-in-chrome__*`, another `mcp__*browser*` tool, or
   a browser library the repository already has (the runner scripts it). None: say "no browser tool in this session", record the
   decision DecisionBook names (key `done.browser`, value `none`), and prove the path by its other live form (a request, the command
   line, the plan's checks). Never describe a browser run that did not happen. Nothing is installed for this.
2. **Start what the person would open.** The repository's own start command, on a port of its own; the address it prints.
3. **Write ONE precise brief** before you start the agent; a small model follows a precise brief well and a vague one badly: the
   address, the path as steps (`1 open <address>`, `2 <act on what the person sees>`, `3 expect <what they see>`), what to measure,
   what to mark and shoot, the pass condition, and the repository's own test hooks (test ids, roles, labels) and browser library. One
   path per proof; the expected result from the plan's decisions, never from what the page happens to show.
4. **Start the agent** `decisionbook-screen-runner` after your last edit, with no model override, its prompt's first line
   `PROOF: <plan id>` (a finding: `BUG: <finding id>`), then your brief. One capture per launch.
5. **Read its answer**, one small JSON object: `pass`, `checks` (each with what the page showed), `console_errors`, `http_errors`,
   `shots` (paths: do not open the image; show the path to the person), `script_path`, `notes`, `end`. The verdict is yours: `pass`
   false, or an error listed, is a result to act on. To check again after a fix, start the agent again; running the script at `script_path`
   with node repeats the same check at no model cost, though only the agent's own run is kept as the proof.
6. **Proof:** at the agent's end DecisionBook keeps the proof for the branch's READY plan on the work as it stands now, so an edit after
   it leaves the proof owed again. The screenshot is read from the one path DecisionBook handed that run at its start, and from nowhere
   else: a file you saved yourself counts for nothing, whatever the agent's answer names. The script is saved outside the files the plan
   plans: a new file there is part of the work. Write no record for it: the plan takes none.
   Where the agent's own run cannot be read on this machine, DecisionBook cannot tell which model ran and keeps no proof: tell the
   person; their own decision of key `done.browser` with the value `none` lets the close go on without it.
7. **It ends blocked or uncertain** (`"end": "blocked"`: it could not do the steps; `"end": "uncertain"`: the screen needs a judgment
   it cannot make): no proof is kept. Stop and tell the person in plain words what you asked and what the runner could not do. Nothing
   runs again on a stronger model by itself: the person decides. A company's own method file may name a model for the runner
   (`done.screenModel`); only then, and on the person's word, start the agent with that model. A run on any other model is refused.
8. **Clean up:** stop what you started; leave no data of yours in a shared place.
