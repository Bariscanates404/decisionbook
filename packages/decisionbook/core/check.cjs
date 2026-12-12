// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. Verified done, where a plan's method asks for it (done.proof: checks): the commands the plan must see green on the tree it ships
// (each check's command, then the method's done.also; only where the plan has a check command), a command as one spelling (white space
// aside), and what is still unproven: a command whose newest run on that tree is not green (its newest runs, as many as the method's
// done.runs asks), and one that went red and green on one tree (a flake, never a pass).

const { isLive, isTheirs } = require('../contracts/line.cjs');

/** A shell command as one spelling: its white space runs read as one space, its ends trimmed. */
const commandSpelled = (text) => String(text ?? '').split(/\s+/u).filter(Boolean).join(' ');

/** The commands a plan's method asks to see green before it is done; none where it asks no proof or the plan has no check command. */
function proofCommands(v) {
  const checks = v.checks.map((c) => c.command).filter(Boolean);
  if (v.method?.method?.done.proof !== 'checks' || !checks.length) return [];
  return [...new Set([...checks, ...(v.method.method.done.also ?? [])].map(commandSpelled))];
}

/** The newest `times` runs kept for `command` on `tree`, oldest first: THE reading of what a run proves (one on another tree: nothing). */
const newestRuns = (runs, command, tree, times = 1) => runs.filter((run) => run.command === command && run.tree === tree).slice(-times);
/** The commands of `needed` whose newest `times` runs on `tree` (`runs`: { command, green, tree } in the order kept) are not all green
 * (`times`: the method's done.runs, else one). */
const notGreen = (needed, runs, tree, times = 1) => needed.filter((command) => {
  const newest = newestRuns(runs, command, tree, times);
  return newest.length < times || newest.some((run) => run.green !== true);
});
/** The commands of `needed` that went red and green on `tree`: a flake, never a pass. */
const flaky = (needed, runs, tree) => needed.filter((command) => [true, false].every((green) => runs
  .some((run) => run.command === command && run.tree === tree && (run.green === true) === green)));
/** How many (command, tree) pairs of `needed` flaked over every tree `runs` saw. */
const flakesOf = (needed, runs) => [...new Set(runs.map((run) => run.tree))].reduce((n, tree) => n + flaky(needed, runs, tree).length, 0);
/** How many runs in a row plan `v`'s method asks green of each check command (done.runs, else one). */
const runsAsked = (v) => v.method?.method?.done.runs ?? 1;

// the proof the screen runner's screenshot leaves at its stop (steps/screen): one row of this command, green, on the tree it saw
const BROWSER = 'browser';
/** Whether plan `v`'s method asks a browser proof of its work now (`ui`: the files of its work a person sees): required, or when-ui and
 * the work touches one. */
const browserAsked = (v, ui) => [v.method?.method?.done.browser].some((word) => word === 'required' || (word === 'when-ui' && ui.length > 0));
/** Whether a live decision keyed done.browser says no browser tool is in the session: anyone's under when-ui, the person's own where
 * the method requires the proof. */
const browserWaived = (v) => v.decisions.some((d) => d.key === `done.${BROWSER}` && d.value === 'none' && isLive(d)
  && (isTheirs(d) || v.method.method.done.browser !== 'required'));

/** Whether plan `v`'s method names a browser proof at all (done.browser other than off). */
const browserNamed = (v) => !['off', undefined].includes(v.method?.method?.done.browser);
/** The browser proof plan `v`'s work owes now (`ui`: its files a person sees): none asked (null), said none, or owed (BROWSER). */
const browserNeed = (v, ui) => (!browserAsked(v, ui) ? null : (browserWaived(v) && 'none') || BROWSER);
/** How a close's browser proof stood, for its trace: proven, said none, or still owed; none asked: no code. */
const browserCodes = (need, owed) => (need ? { [`browser-${need === 'none' ? 'none' : (owed.includes(BROWSER) && 'owed') || 'proven'}`]: 1 } : {});

module.exports = { commandSpelled, proofCommands, newestRuns, notGreen, flaky, flakesOf, runsAsked, browserAsked, browserNamed, browserNeed,
  browserCodes, BROWSER };
