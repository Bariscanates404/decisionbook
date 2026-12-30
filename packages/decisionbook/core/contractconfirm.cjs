// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE rule of the person's confirmation of a test bound to a contract's term: a binding counts only once the person confirmed it
// in their own terminal (steps/contractconfirm), SIGNED with their contract key over everything it stands on: whose term, the term,
// the exact command, the card or pin file and every file the run reads (the test file, the files the binding names, the runner's
// manifests) with each one's digest. A signature that does not verify against a person's seat the repository trusts, or that does not
// cover this very command and these files, is no confirmation; a later change of a covered file is a change of the contract, theirs
// to confirm again. Digests are of the text with its line ends made `\n`, so a Windows checkout reads the same.
const { manifests: MANIFESTS, upward: UPWARD, cannotFail: CANNOT_FAIL } = require('../contracts/runners.json');
const { boundOwnerKey } = require('../contracts/contracttests.cjs');
const { runnerLine } = require('./contractconfirm.helpers.cjs');

const CONFIRM = Object.freeze({ unconfirmed: 'unconfirmed', keyAdded: 'key-added', testChanged: 'test-changed',
  contractChanged: 'contract-changed', anchorUnread: 'anchor-unread' });
const SIGNED_AS = 'contract-test-confirm'; // the signed type of a confirmation (kit sign)

// each folder from the test file's up to the repository's root, as a prefix ('' the root)
const foldersUp = (file) => file.split('/').slice(0, -1).map((_, at, steps) => `${steps.slice(0, at + 1).join('/')}/`).reverse().concat('');
/** The files a binding's run reads, as its confirmation covers them: its test file, the files it names (`uses`), and every file the
 * runner's table row lists at the root and up the test's path (contracts/runners.json), there or not: one absent when the person
 * confirmed is signed as absent, so one that appears later is a change. In this order, each once. */
function boundFilesOf(row) {
  const runner = runnerLine(row.command).split(' ')[0];
  const up = (UPWARD[runner] ?? []).flatMap((name) => foldersUp(row.file).map((folder) => `${folder}${name}`));
  return [...new Set([row.file, ...(row.uses ?? []), ...(MANIFESTS[runner] ?? []), ...up])];
}
/** Every file a binding's run is known to read: its test file, the files it names, and those its confirmation covers. */
const filesRead = (row) => [...new Set([row.file, ...(row.uses ?? []), ...(row.confirmed?.files ?? []).map((one) => one.path)])];
/** What the confirmation of binding `row` signs: whose term, the term, the exact command, the contract file and each covered file with its
 * digest, the files in path order. */
const confirmBody = (row, { contract, files }) => ({ owner: boundOwnerKey(row), term: row.term, command: row.command, contract,
  files: [...files].sort((one, other) => (one.path < other.path ? -1 : Number(one.path > other.path))) });

/** How the person's confirmation of binding `row` stands -> null: confirmed; else unconfirmed, key-added, contract-changed,
 * test-changed (anchor-unread: steps/contractconfirm, which reads the anchor). `key`: the key of a person's seat trusted here that signed
 * it over this row's command and term (null: none); `added`: the keys the trust anchor gained in this work (a key the work added proves
 * nothing); `now(path)`: a file's digest now. */
function confirmOf(row, { key, added, now }) {
  const held = row.confirmed;
  const covers = held && [row.file, ...(row.uses ?? [])].every((path) => held.files.some((one) => one.path === path));
  if (!key || !covers) return CONFIRM.unconfirmed;
  if (added.includes(key)) return CONFIRM.keyAdded;
  if (now(held.contract.path) !== held.contract.digest) return CONFIRM.contractChanged;
  return held.files.every((one) => now(one.path) === one.digest) ? null : CONFIRM.testChanged;
}

/** How the person's confirmation of a term's binding stands over its rows (each with its `confirm`; a merge may join a row and its
 * confirmed copy): one row confirmed now confirms it (null); else a moved file is said before an unconfirmed binding. */
const confirmedOf = (rows) => (rows.some((row) => row.confirm === null) ? null
  : rows.map((row) => row.confirm).find((state) => state && state !== CONFIRM.unconfirmed) ?? CONFIRM.unconfirmed);

/** Whether `command` exits 0 whatever its test does, by how it starts or ends: said to the person before they confirm it. */
const cannotFail = (command, line = runnerLine(command)) => CANNOT_FAIL.lead.some((lead) => line === lead || line.startsWith(`${lead} `))
  || CANNOT_FAIL.last.some((ending) => command.endsWith(ending));

module.exports = { CONFIRM, SIGNED_AS, boundFilesOf, filesRead, confirmBody, confirmOf, confirmedOf, cannotFail };
