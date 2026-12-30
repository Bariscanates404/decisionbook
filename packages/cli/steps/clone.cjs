// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What git holds of this clone, asked before a verb writes in it and when one is looked at: another machine's install record, the files of
// ours that stand as they were committed, and the ignore file the clone's checkouts share.
const { errors: { fail } } = require('@atlasbound/kit');

/** The refusal of an install record git holds (`tracked`: what git says it holds), or null: it is only ever this machine's, so one git
 * holds is another machine's, committed. */
const recordRefusal = (io, tracked) => (tracked.includes(io.host.stateFile) ? fail('state-tracked', io.host.stateFile) : null);

/** What git says of this clone before a verb writes: `tracked`, of the install record and the files it lists, those git holds (none is
 * ever taken back; the record is only ever this machine's, so one git holds is another machine's, committed: nothing it lists is
 * trusted, and the verb stops before it asks, records or writes); `exclude`, where git keeps this checkout's own ignore file, and
 * `shares`, that file with the clone's other checkouts that are set up, for it is theirs too: [{ key, dirs }], none where there is none. */
async function cloneOf(io) {
  const tracked = await io.git.tracked(io.host.stateFiles());
  const refused = recordRefusal(io, tracked);
  if (refused) throw refused;
  const exclude = await io.git.gitPath(io.host.excludeFile);
  const dirs = io.host.setUpBeside();
  return { tracked, exclude, shares: dirs.length ? [{ key: exclude, dirs: dirs.join(', ') }] : [] };
}

/** Of `keys`, those git holds exactly as they were committed. */
async function asCommitted(io, keys) {
  const [tracked, status] = await Promise.all([io.git.tracked(keys), io.git.statusZ()]);
  return tracked.filter((key) => !status.some((row) => row.key === key));
}

module.exports = { cloneOf, recordRefusal, asCommitted };
