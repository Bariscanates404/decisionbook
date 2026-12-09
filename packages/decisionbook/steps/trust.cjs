// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What this person said on this machine (contracts/home.json): the yeses and READY plans they opened, the gate's open asks, the last
// policy seen.
const { readyKey, confirmKey } = require('../core/policy.cjs');
const { hereRows, hereHas, hereAdd, hereValue, hereKeep } = require('./here.cjs');

const { files: { yes: YES, asked: ASKED, seen: SEEN }, rows: { yes: KIND } } = require('../contracts/home.json');

const isTrusted = (io, view) => hereHas(io, YES, (row) => row.kind === KIND.ready && row.key === readyKey(view));
const keepConfirm = (io, view) => hereAdd(io, YES, { kind: KIND.confirm, id: view.id, key: confirmKey(view) });
const confirmedHere = (io, view) => Boolean(view.confirm)
  && hereHas(io, YES, (row) => row.kind === KIND.confirm && row.key === confirmKey(view));
const keepReady = (io, view, how) => hereAdd(io, YES, { kind: KIND.ready, id: view.id, key: readyKey(view), how });

const noteAsked = (io, event, { view, file, code }) => hereAdd(io, ASKED, // the gate asked the person about this plan
  { session: event.session_id ?? null, use: event.tool_use_id ?? null, file, id: view.id, key: readyKey(view), code }); // for this write

// the gate's ask about this write, or null: the write ran, so the person said yes to it (what that yes does: steps/gate)
function answered(io, event, file) {
  const sameUse = (row) => row.use === null || event.tool_use_id == null || row.use === event.tool_use_id;
  const same = (row) => row.session === (event.session_id ?? null) && row.file === file && sameUse(row);
  return hereRows(io, ASKED).filter(same).at(-1) || null;
}
const keepAsked = (io, ask) => hereAdd(io, YES, { kind: KIND.ready, id: ask.id, key: ask.key, how: 'yes-to-ask' });

const policySeen = (io) => (hereValue(io, SEEN) || { policy: null }).policy;
const see = (io, policy) => hereKeep(io, SEEN, { policy });

module.exports = { isTrusted, keepConfirm, confirmedHere, keepReady, noteAsked, answered, keepAsked, policySeen, see };
