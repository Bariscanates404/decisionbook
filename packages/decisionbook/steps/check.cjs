// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE keeper of a plan's proof (core/check): PostToolUse and PostToolUseFailure of a shell command whose text, as one spelling, is a
// command the READY plan of the branch must see green keep a row in the person's home for that plan: the command, green (it exited 0)
// or red, and the tree it ran on (each file the plan's work changed since its head, with its bytes). The product runs nothing; a command
// left running in the background has no exit here and counts nothing; any edit after a run changes the tree, so the run proves no more.
const { commandSpelled, proofCommands, notGreen, browserNamed, browserNeed, browserCodes, BROWSER } = require('../core/check.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { seamsOf } = require('../core/seam.cjs');
const { fileFor } = require('./here.helpers.cjs');
const { hereRows } = require('./here.cjs');
const { proofTree, keepRun, movedSince } = require('./tree.cjs');
const store = require('./store.cjs');

// whether a shell command ended here: one started in the background, moved there before its end (the host's own time limit, the
// person's key: the result then names its background task) or stopped by the person (interrupted) has no exit
const exited = ({ tool_input: input, tool_response: result }) => !input?.run_in_background && !result?.backgroundTaskId
  && result?.interrupted !== true;

/** A shell command's end (PostToolUse: it exited 0; PostToolUseFailure: it did not): kept where it is a command the branch's READY plan
 * must see green. */
async function commandEnded(event, io) {
  const command = commandSpelled(event.tool_input?.command);
  const view = command && exited(event) && await store.branchReady(io);
  if (!view || !proofCommands(view).includes(command)) return { out: { code: 'check-other' }, code: 'check-other' };
  const green = event.hook_event_name === 'PostToolUse';
  keepRun(io, view.id, { command, green }, await proofTree(io, view));
  const code = green ? 'check-green' : 'check-red';
  return { out: { code, plan: view.id }, code };
}

// a browser tool's call that leaves a screenshot: its own name says so, or the action it was asked
const SHOT = /screenshot/iu;

/** PostToolUse of a browser tool (a browser MCP): a screenshot it took is kept as the branch's READY plan's browser proof on the tree it
 * saw; any other call counts nothing. The product reads that the tool ran; what the screenshot shows the person judges. */
async function browserUsed(event, io) {
  const name = String(event.tool_name ?? '');
  const shot = SHOT.test(name) || SHOT.test(String(event.tool_input?.action ?? ''));
  const view = shot && await store.branchReady(io);
  const tool = { [`browser-${['playwright', 'chrome'].find((word) => name.toLowerCase().includes(word)) ?? 'other'}`]: 1 };
  if (!view) return { out: { code: 'browser-call' }, code: 'browser-call', codes: tool };
  keepRun(io, view.id, { command: BROWSER, green: true }, await proofTree(io, view));
  return { out: { code: 'browser-shot', plan: view.id }, code: 'browser-shot', codes: tool };
}

/** What plan `view` must still see green on the tree its work stands on now: { owed: [command], said, codes, tree, files, moved }; owed
 * is none where it is proven or its method asks no proof; a browser proof its method asks of this work is owed as BROWSER, said in
 * words; `moved`: the files that changed the tree since the newest run kept, in words (a refusal says them). */
async function proofOwed(io, view) {
  if (!proofCommands(view).length && !browserNamed(view)) return { owed: [], named: [], said: '', codes: {}, tree: null, files: 0, moved: '' };
  const proof = await proofTree(io, view);
  const { tree, files, names } = proof;
  const need = browserNeed(view, seamsOf({ names, rows: [] }).ui);
  const owed = notGreen([...proofCommands(view), ...(need === BROWSER ? [BROWSER] : [])], hereRows(io, fileFor.proof(view.id)), tree);
  const named = owed.map((one) => (one === BROWSER ? WORDS.browserOwed : one));
  return { owed, named, said: named.join(' ; '), codes: browserCodes(need, owed), tree, files, moved: movedSince(io, view.id, proof) };
}

module.exports = { commandEnded, browserUsed, proofOwed };
