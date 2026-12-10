// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. Verified done, where a plan's method asks for it (done.proof: checks): the commands the plan must see green on the tree it ships
// (each check's command, then the method's done.also; only where the plan has a check command), a command as one spelling (white space
// aside), and what is still unproven: a command whose newest run on that tree is not green.

const { isLive, isTheirs } = require('../contracts/line.cjs');

/** A shell command as one spelling: its white space runs read as one space, its ends trimmed. */
const commandSpelled = (text) => String(text ?? '').split(/\s+/u).filter(Boolean).join(' ');

/** The commands a plan's method asks to see green before it is done; none where it asks no proof or the plan has no check command. */
function proofCommands(v) {
  const checks = v.checks.map((c) => c.command).filter(Boolean);
  if (v.method?.method?.done.proof !== 'checks' || !checks.length) return [];
  return [...new Set([...checks, ...(v.method.method.done.also ?? [])].map(commandSpelled))];
}

/** The commands of `needed` whose newest run on `tree` (`runs`: { command, green, tree } in the order kept) is not green. */
const notGreen = (needed, runs, tree) => needed.filter((command) => runs.filter((run) => run.command === command && run.tree === tree)
  .at(-1)?.green !== true);

// the proof a browser tool's screenshot leaves (steps/check): one row of this command, green, on the tree it saw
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

module.exports = { commandSpelled, proofCommands, notGreen, browserAsked, browserNamed, browserNeed, browserCodes, BROWSER };
