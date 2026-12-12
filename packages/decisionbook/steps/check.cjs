// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE keeper of a plan's proof (core/check): the end of a shell command the branch's READY plan must see green keeps a row in the
// person's home: the command, green or red, and the tree it ran on (the files the work changed, with their bytes). The product runs
// nothing; a command left in the background counts nothing; an edit after a run changes the tree, so the run proves no more.
// A `gh issue create` from a finding's built body that printed its issue's address keeps that issue for its check (core/issuegate).
const { rows: { session: ROW } } = require('../contracts/home.json');
const { commandSpelled, proofCommands, newestRuns, notGreen, flaky, flakesOf, runsAsked, browserNamed, browserNeed, browserCodes,
  BROWSER } = require('../core/check.cjs');
const { SHOT } = require('../core/screen.cjs');
const { RUNNER } = require('./screen.cjs');
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { seamsOf } = require('../core/seam.cjs');
const { fileFor } = require('./here.helpers.cjs');
const { hereRows, sessionAdd } = require('./here.cjs');
const { issueOpenedBy } = require('../core/issuegate.cjs');
const { shellRead } = require('./shell.helpers.cjs');
const { proofTree, keepRun, movedSince } = require('./tree.cjs');
const { contractsOwed, contractsBound, testRunKept } = require('./contractowed.cjs');
const { trustSince } = require('./contracttrust.cjs');
const { sinceHead } = require('../core/close.cjs');
const store = require('./store.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { findingOf, findingAgain } = require('./bug.cjs');

// whether a shell command ended here: one started in the background, moved there before its end (the host's own time limit, the
// person's key: the result then names its background task) or stopped by the person (interrupted) has no exit
const exited = ({ tool_input: input, tool_response: result }) => !input?.run_in_background && !result?.backgroundTaskId
  && result?.interrupted !== true;

// the issue a finding's built body opened, kept: the turn's end waits for its check (steps/finding); any other command: null
function issueKept(event, io) {
  const printed = event.tool_response?.stdout ?? JSON.stringify(event.tool_response ?? '');
  const opened = event.hook_event_name === 'PostToolUse' && issueOpenedBy(shellRead(io, event, io.deadline.past).commands, printed);
  if (!opened) return null;
  sessionAdd(io, event.session_id, { t: ROW.issue, ...opened });
  // named on the finding's record too (still open): its check finds it in a later session, and no other number is ever checked. The
  // hook answers either way (this session's row above holds its ends); a write the record refused is said by the row's own code
  const code = orRefused(() => {
    const { plan, bug } = findingOf(io, opened.bug);
    if (bug.outcome.state === 'open') findingAgain(io, plan, { ...bug, outcome: { state: 'open', issue: `#${opened.number}` } });
    return 'issue-opened';
  }, (refusal) => ({ code: 'issue-unnamed', why: refusal.code }));
  return code.why ? { out: { ...code, issue: opened.number }, code: code.code, codes: { [code.why]: 1 } }
    : { out: { code, issue: opened.number }, code };
}

/** A shell command's end (PostToolUse: it exited 0; PostToolUseFailure: it did not): kept where it is a command the branch's READY plan
 * must see green, or (steps/contractowed, which keeps such a run by itself too) the command of a test bound to a contract's term. */
async function commandEnded(event, io) {
  const opened = issueKept(event, io);
  if (opened) return opened;
  const command = commandSpelled(event.tool_input?.command);
  const ran = command && exited(event) ? { command, green: event.hook_event_name === 'PostToolUse' } : null;
  const kept = ran ? await runKept(io, ran, event.cwd) : null;
  if (!kept) return { out: { code: 'check-other' }, code: 'check-other' };
  const code = ran.green ? 'check-green' : 'check-red';
  return { out: { code, plan: kept.plan }, code, n: { tests: kept.tests } }; // n.tests: the bound tests it ran for (the trace's own count)
}
// a run kept: for the bound tests it is the command of (run from the root, plan or no plan), and for the branch's READY plan where it is
// a command of its method or of a bound test (its work may come to owe that one) -> { plan, tests }; nothing kept: null
async function runKept(io, ran, cwd) {
  const tests = await testRunKept(io, ran, cwd);
  const view = await store.branchReady(io);
  const plan = view && (tests || proofCommands(view).includes(ran.command)) ? view.id : null;
  if (plan) keepRun(io, plan, ran, await proofTree(io, view));
  return plan || tests ? { plan, tests } : null;
}

/** PostToolUse of a browser tool (a browser MCP): which tool ran, traced. It keeps no proof: a plan's browser proof is kept at the screen
 * runner's own stop alone (steps/capture). A screenshot taken outside that agent's run hears that it is none, and who makes one. */
function browserUsed(event) {
  const name = String(event.tool_name ?? '');
  const own = event.agent_type !== RUNNER && (SHOT.test(name) || SHOT.test(String(event.tool_input?.action ?? '')));
  const tool = { [`browser-${['playwright', 'chrome'].find((word) => name.toLowerCase().includes(word)) ?? 'other'}`]: 1 };
  return { out: { code: 'browser-call', ...(own && { context: WORDS.browserSelf }) }, code: 'browser-call', codes: tool };
}

/** What plan `view` must still see green on the tree its work stands on now: { owed, named, said, codes, tree, files, moved }. Owed:
 * its method's commands, the bound tests of the contracts the files its work changed cross (steps/contractowed) and `also` (commands a
 * caller wants judged the same way), each not proven on this tree; a browser proof its method asks, as BROWSER; and what holds it in
 * words (a card that is none, a binding file that does not read). `moved`: the files that moved the tree since the newest run kept. */
async function proofOwed(io, view, also = []) {
  const asked = proofCommands(view).length || browserNamed(view) || also.length || contractsBound(io);
  if (!asked) return { owed: [], named: [], said: '', codes: {}, tree: null, files: 0, names: [], moved: '' };
  const proof = await proofTree(io, view);
  const { tree, files, names } = proof;
  const contracts = contractsOwed(io, names, (await trustSince(io, sinceHead(view))).added); // a key the work added signs nothing
  const needed = [...new Set([...proofCommands(view), ...contracts.commands, ...also])];
  const need = browserNeed(view, seamsOf({ names, rows: [] }).ui);
  const rows = hereRows(io, fileFor.proof(view.id));
  const runs = runsAsked(view);
  // a method that asks repeated runs holds a flake on this tree as unproven, whatever its newest runs say
  const flakes = runs > 1 ? flaky(needed, rows, tree) : [];
  const owed = [...new Set([...flakes, ...notGreen(needed, rows, tree, runs),
    ...notGreen(need === BROWSER ? [BROWSER] : [], rows, tree), ...contracts.held])];
  const said = (one) => (contracts.held.includes(one) ? one : ownedSaid(one, { runs, flakes, rows, tree, tests: contracts.commands }));
  const named = owed.map((one) => (one === BROWSER ? WORDS.browserOwed : said(one)));
  return { owed, named, said: named.join(' ; '), codes: browserCodes(need, owed), tree, files, names, moved: movedSince(io, view.id, proof) };
}
// how an owed command is said: a flake, or the green runs in a row the method asks and how many it has (its newest runs on the tree
// up to a red); one run asked: the command as it is; a contract's bound test (`tests`) is said as one, so a session and the trace tell
// a close a contract holds from one its method holds
const ownedSaid = (command, { runs, flakes, rows, tree, tests }) => {
  if (flakes.includes(command)) return filled(WORDS.proofFlaky, { command, runs });
  const newest = newestRuns(rows, command, tree, rows.length).reverse();
  const red = newest.findIndex((run) => run.green !== true);
  const told = runs > 1 ? filled(WORDS.proofRuns, { command, runs, seen: red < 0 ? newest.length : red }) : command;
  return tests.includes(command) ? filled(WORDS.contractTests.owed, { command: told }) : told;
};

/** How many times a check command of plan `view` went red and green on one tree over its work (its proof rows): the flakes its close
 * counts. */
const flakesSeen = (io, view) => flakesOf(proofCommands(view), hereRows(io, fileFor.proof(view.id)));

module.exports = { commandEnded, browserUsed, proofOwed, flakesSeen };
