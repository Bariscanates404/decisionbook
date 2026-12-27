// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE person's confirmation of bound tests, and what it holds. `contract confirm <card file | pin> [<term id>] [--all]`, the person's
// alone and asked at their terminal, shows each binding (its command, every file its run reads, a warning where the command cannot
// fail), asks for each (once for all with --all) and signs each yes (steps/contractsign). Only a signature that verifies against a
// person's seat trusted here and covers the row's own command and files counts: a rewritten row reads "unconfirmed".
const { errors: { fail }, person: { typedFor }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { TESTS } = require('../contracts/contracttests.cjs');
const { SAID: shown } = require('../contracts/reading.cjs');
const { boundOwnerKey } = require('../core/contracttests.cjs');
const { CONFIRM, boundFilesOf, confirmOf, cannotFail } = require('../core/contractconfirm.cjs');
const { boundWhoseSaid } = require('../core/text/contracttests.helpers.cjs');
const { confirmCall, confirmAsked } = require('../core/text/contractconfirm.cjs');
const { fingerprintAt, contractFileOf } = require('./contractconfirm.helpers.cjs');
const { signedHere, signerTrusted, rowSigned } = require('./contractsign.cjs');
const { openedSigner } = require('./keyopen.cjs');
const { boundOwnerAsked, testsHere } = require('./contracttests.cjs');
const { ownerWordOf, orTaught, testFileRead, testsKept } = require('./contracttests.helpers.cjs');
const { anchorHere, trustHere } = require('./trustlist.cjs');

const SAYS = WORDS.contractTests;

/** `rows`, each with `confirm` (core/contractconfirm); the anchor read only for a confirmation: where it does not read, no signature is
 * judged and each confirmation says so. */
function boundConfirmed(io, rows, added = []) {
  const { anchor, failed } = rows.some((row) => row.confirmed) ? trustHere(io) : { anchor: { seats: {} } };
  const seen = new Map();
  const readNow = (file) => (seen.has(file) ? seen.get(file) : seen.set(file, fingerprintAt(io, file)).get(file));
  const keys = added.map((one) => one.key);
  return rows.map((row) => ({ row, key: signedHere(row, anchor) })).map(({ row, key }) => ({ ...row,
    signer: key && { seat: row.confirmed.seat, key },
    confirm: row.confirmed && failed?.next ? CONFIRM.anchorUnread : confirmOf(row, { key, added: keys, now: readNow }) }));
}
/** What the person's confirmations hold of `rows` (the bindings a work crosses), in words: a line for each binding the person has not
 * confirmed over its files as they are now, with the call they type (the first in both its forms). */
const confirmsHeld = (io, rows, added) => [...new Set(boundConfirmed(io, rows, added).filter((row) => row.confirm !== null)
  .map((row, i) => filled(SAYS.heldConfirm, { whose: boundWhoseSaid(row), term: shown.id(row.term), state: filled(SAYS.states[row.confirm],
    { command: shown.text(row.command), file: shown.text(row.file),
      confirm: confirmCall(ownerWordOf(row), row.term, i ? undefined : typedFor(io)) }) })))];

// one binding as it would be signed now: every file its run reads with its digest; a named file not read is refused by name
function bindingNow(io, row) {
  const unread = [row.file, ...(row.uses ?? [])].map((file) => testFileRead(io, file)).find((read) => read.why);
  const files = boundFilesOf(row).map((path) => ({ path, digest: fingerprintAt(io, path) })); // a table file absent: null
  const contract = { path: contractFileOf(row), digest: fingerprintAt(io, contractFileOf(row)) };
  const named = [contract.path, row.file, ...(row.uses ?? [])];
  if (unread || [contract, ...files].some((one) => one.digest === null && named.includes(one.path))) {
    throw fail('contract-test-file', SAYS.fileWhy[unread?.why ?? 'unread']);
  }
  return { row, files, contract, warn: cannotFail(row.command) };
}
// the bindings the person says yes to: one question each in turn, or with --all one question after all of them are listed
async function saidYesTo(asked, all, ask) {
  if (all) return (await ask(confirmAsked(asked))) ? asked : [];
  const yes = [];
  for (const one of asked) if (await ask(confirmAsked([one]))) yes.push(one);
  return yes;
}

async function contractConfirm({ rest: [word, term], flags, ask = null, secret = null }, io) {
  if (typeof word !== 'string') throw fail('plan-args', SAYS.confirmUsage);
  const { of } = orTaught(io, () => boundOwnerAsked(io, word));
  const { rows, refused } = testsHere(io);
  const named = rows.filter((row) => boundOwnerKey(row) === boundOwnerKey(of) && (term === undefined || row.term === term));
  const asked = orTaught(io, () => {
    if (!named.length) throw fail('contract-test-unbound');
    if (!ask) throw fail('contract-confirm-unasked');
    return named.map((row) => bindingNow(io, row));
  });
  const signer = orTaught(io, () => signerTrusted(io, anchorHere(io)));
  const yes = await saidYesTo(asked, Boolean(flags.all), ask);
  const opened = yes.length ? await openedSigner(io, signer, secret) : signer; // the passphrase only once something is to be signed
  const confirmed = yes.map((one) => rowSigned(one.row, one, opened));
  if (confirmed.length) testsKept(io, [...rows.filter((row) => !yes.some((one) => one.row === row)), ...confirmed]);
  const out = { code: confirmed.length ? 'contract-confirmed' : 'contract-confirm-none', ...of, seat: signer.seat, store: TESTS,
    terms: confirmed.map((row) => ({ term: row.term, command: row.command, file: row.file })),
    dropped: confirmed.length ? refused.length : 0 };
  return { out, code: out.code, n: { tests: confirmed.length } };
}

module.exports = { contractConfirm, boundConfirmed, confirmsHeld };
