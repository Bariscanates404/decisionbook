// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The person's contract seat through the real bin: what a signed confirmation of a bound test needs first.
const { run, git } = require('./support.cjs');

/** The person's contract key made on this machine (`env`'s home), trusted as their seat in `repo` and that trust list committed, as
 * they do it (a key added in the work being checked signs nothing). -> the key. */
function personSeat(bin, repo, env, seat = 'lee') {
  const key = JSON.parse(run(bin, ['decisionbook', 'contract', 'key', '--seat', seat, '--json'], { env, cwd: repo }).out).publicKey;
  run(bin, ['decisionbook', 'contract', 'trust', '--seat', seat, '--key', key], { env, cwd: repo });
  git(repo, 'add', '-A', '.treaty');
  git(repo, 'commit', '-qm', `trust ${seat}`);
  return key;
}

module.exports = { personSeat };
