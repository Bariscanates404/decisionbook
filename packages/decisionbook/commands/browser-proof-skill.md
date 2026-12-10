---
name: decisionbook-browser-proof
description: Proves a user-visible path in a real browser the way a person would use it, through whichever browser tool this session has (a Playwright MCP, Claude in Chrome, another browser MCP), with a screenshot as proof. Use when DecisionBook says a plan's close waits for a browser proof, and when a bug hunt reproduces a finding a person would see.
---
# Browser proof

One way to drive a browser, for proving the work before close and for reproducing a bug a person would see.

1. **Find the tool.** Look at this session's tools: `mcp__playwright__*`, `mcp__claude-in-chrome__*`, or another `mcp__*browser*`
   tool. A deferred tool is loaded by its name first. None: say "no browser tool in this session", and prove the path by its other live
   form (a request, the command line, the plan's checks). Never describe a browser run that did not happen.
2. **Start what the person would open.** The repository's own start command, on a port of its own; the address it prints.
3. **Write the path as steps** before you run them: `1 open <address>`, `2 <act on what the person sees>`, `3 expect <what they see>`.
   One path per proof; the expected result from the plan's decisions, never from what the page happens to show.
4. **Find elements as a person does:** by role and accessible name, label, visible text, or a test id the code carries. Never by
   layout CSS, position or xpath: they break on the next restyle and prove nothing a person sees.
5. **Budget:** at most 40 browser calls for one proof, and 2 retries of a failing step (find the element again; reload once). Still
   failing: stop, and say which step failed and what the page showed. That is a result, not a reason to try forever.
6. **Proof:** a screenshot when the expected result shows (for a bug: when the wrong result shows), taken through the tool after your
   last edit. That call is the proof: DecisionBook sees the tool take it and keeps it for the branch's READY plan on the work as it
   stands now, so an edit after it leaves the proof owed again. Save it outside the files the plan plans: a new file there is part of
   the work. Write no record for it: the plan takes none. In your answer give the steps, what you expected, what you saw and the
   screenshot's path.
7. **Clean up:** stop what you started; leave no data of yours in a shared place.
