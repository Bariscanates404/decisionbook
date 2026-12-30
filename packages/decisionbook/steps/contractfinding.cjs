// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A contract finding reads code and writes only cards, so nothing of the person's has to be put back. It runs from the session's load
// of the contracts skill until the session opens a plan (the contract tests start with one); steps/gate and steps/shell ask here.
const { host: { DRAFTS } } = require('@atlasbound/kit');
const { isMade } = require('../core/prompts.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { CARDS } = require('../contracts/shapes.cjs');
const { sessionRows } = require('./here.cjs');

const SKILL = 'decisionbook-contracts'; // the contracts skill's name, as setup installs it (package.json `commands`)
const WRITABLE = [`${CARDS.folder}/`, DRAFTS];

// rows the disk refuses to read (a coded fs error) name no finding: the gate then answers as it does outside one
function rowsRead(io, session) {
  try {
    return sessionRows(io, session);
  } catch (err) {
    if (!err?.code) throw err;
    return [];
  }
}

/** Whether `session` is finding contracts and `key` (a file, or a folder ending in `/`) lies outside what a finding writes. */
function findingForbids(io, session, key) {
  if (WRITABLE.some((folder) => key.startsWith(folder))) return false;
  const rows = rowsRead(io, session);
  const loaded = rows.findLastIndex((row) => row.t === ROW.skill && row.name === SKILL);
  return loaded >= 0 && !rows.slice(loaded).some(isMade);
}

module.exports = { findingForbids };
