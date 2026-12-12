// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/contractconfirm's helper module: the digest of a file as the work tree holds it (line ends made `\n`, so a Windows checkout
// reads as the one it was confirmed on), what a confirmation signs over a row, and the card or pin file a binding stands on.
const { hash: { sha256 }, paths: { dirOf, nameOf } } = require('@atlasbound/kit');
const { orRefused } = require('../base/refusal.cjs');
const { boundOwnerKey } = require('../core/contracttests.cjs');
const { confirmBody } = require('../core/contractconfirm.cjs');
const { cardFileOf } = require('./contractcards.helpers.cjs');
const { pinFileOf } = require('./contracttests.helpers.cjs');
const { AS_DATA } = require('./relied.cjs');

/** The digest of a file's text with its line ends made `\n`; null where its folder's listing holds no file of that exact name (a disk
 * that folds case opens `makefile` as `Makefile`: a listing does not) or none is read. */
const fingerprintAt = (io, file) => orRefused(() => {
  if (!(io.fs.list(dirOf(file)) ?? []).includes(nameOf(file))) return null;
  const text = io.fs.readText(file, AS_DATA);
  return typeof text === 'string' ? `sha256:${sha256(text.split('\r\n').join('\n'))}` : null;
}, () => null);
/** What a row's confirmation signs (core/contractconfirm confirmBody), over the row's own whose, term and command. */
const signedBodyOf = (row, { contract, files }) => confirmBody({ owner: boundOwnerKey(row), term: row.term, command: row.command },
  { contract, files });
/** The card or pin file a binding stands on. */
const contractFileOf = (row) => (row.card ? cardFileOf(row.card) : pinFileOf(row.pin));

module.exports = { fingerprintAt, signedBodyOf, contractFileOf };
