// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract check --run`: the one place the product runs a bound test itself, for CI and the person's own terminal, where
// no run kept in a home can be there. It runs only the bindings the person confirmed, each distinct command once, from the repository's
// root through `sh -c`, with an allowlist of the environment and a time limit that kills the command's whole process group; a red exit
// or the limit is broken. It is refused inside an AI session (a session's marks, or an AI host above it): the session runs the bound
// command itself and the host reports its end. Named limit: a session that hides its marks runs the same commands, and gets their
// real exits. Nothing is kept: the runs answer this check alone.
const { paths: { childEnv }, person: { typedFor } } = require('@atlasbound/kit');
const { run: { seconds: RUN_SECONDS, env: RUN_ENV } } = require('../contracts/bounds.json');
const { shortOf } = require('../contracts/codes.cjs');
const { unreadFail } = require('../contracts/signing.cjs');
const treaty = require('@atlasbound/treaty');
const { STATE } = require('../core/contracttests.cjs');

/** Whether a term of `owners` (cards with their level and pins, terms judged on this check's runs) is one `--run` fails on: a bound one
 * that is not verified, or a wire term (treaty's seven typed kinds) of a level-1 card with no test, a promise to the outside nobody
 * tests; any other term with no test is said and fails nothing. */
const runTermsFail = (owners) => owners.some((one) => one.terms.some((term) => term.state !== STATE.verified
  && (term.state !== STATE.noTest || (one.level === 1 && treaty.ENUMS.wireKind.includes(term.kind)))));

const IN_SESSION = ['ai-session-mark', 'ai-host-above']; // kit's words (run/person seatOf) for a process inside an AI session
const RUN_TREE = 'run'; // the tree every run of this check is judged on: the work tree as it is while the check runs

/** The confirmed bindings of `rows` (each with its `confirm`, steps/contractconfirm) run now -> what contract check judges by: every row
 * on the one tree of this check, one run { command, green, tree } a distinct confirmed command, what --run fails on. `env`: the names
 * of more variables the person hands the commands (--env, comma-separated). Refused in an AI session. */
async function boundRunsNow(io, { env: named = '' }, rows) {
  const extra = String(named).split(',').filter(Boolean);
  const { why } = io.actor();
  if (IN_SESSION.includes(why)) throw unreadFail({ code: 'contract-run-session', why: shortOf('contract-run-session') }, typedFor(io));
  const commands = [...new Set(rows.filter((row) => row.confirm === null).map((row) => row.command))];
  const env = childEnv(io.env, [...RUN_ENV, ...extra], io.root); // PATH without the repository's own folders, as every child gets it
  const runs = [];
  for (const command of commands) { // one at a time: two test runs of one repository may share its files and ports
    const ended = await io.proc.run({ cmd: 'sh', args: ['-c', command], cwd: io.root, env, timeoutMs: RUN_SECONDS * 1000 });
    runs.push({ command, green: ended.code === 0 && !ended.killedBy, tree: RUN_TREE });
  }
  return { tests: rows.map((row) => ({ ...row, tree: RUN_TREE })), runs, unproven: null, keys: null,
    said: { plan: null, ran: commands.length }, failsOn: runTermsFail };
}

module.exports = { boundRunsNow };
