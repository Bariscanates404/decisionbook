// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a policy guards and what it lost since it was last seen; and the keys by which this machine holds a person's yes: a READY
// plan opens the gate only when its key is held here, so a commit that changes or re-readies the plan is asked again.
const { hash: { sha256 } } = require('@atlasbound/kit');

const FIELDS = ['protect', 'danger', 'guarded']; // guarded: a declared folder's files that hold a protection; the config holds none
/** How many globs a policy guards with: none means the gate is off. */
const guardCount = (config) => config.protect.length + config.danger.length;

const removed = (before, after, fields = FIELDS) => (before
  ? fields.flatMap((field) => (before[field] || []).filter((row) => !(after ? after[field] || [] : []).includes(row))) : []);

const readyKey = (view) => sha256(JSON.stringify({ id: view.id, branch: view.openedOn, ready: view.ready }));
const confirmKey = (view) => sha256(JSON.stringify({ id: view.id, confirm: view.confirm }));

/** What the policy lost and gained since `seen` (the last one a session start saw), or null when nothing moved or none was seen; `now`
 * null: it no longer reads. */
function policyChange(seen, now) {
  if (!seen) return null;
  const gone = removed(seen, now);
  const added = now ? removed(now, seen) : []; // what the old policy lacks is what the new one adds
  return gone.length || added.length || !now ? { gone, added, unreadable: !now } : null;
}

module.exports = { guardCount, removed, readyKey, confirmKey, policyChange };
