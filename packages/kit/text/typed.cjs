// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one way a text hands a person a command of the product to type at their own terminal: by its short name, and for a terminal that
// does not find that name (its Node is not the one the product was installed with) by absolute paths. Every package's text takes it here.
const { PRODUCT, notFound: NOT_FOUND } = require('./typed.json');
const { filled } = require('../base/text.cjs');

/** Node and a file as absolute paths: no PATH, the repository's or anyone's, chooses either. */
const runs = (node, abs) => `"${node}" "${abs}"`;

/** `command` (the words after the product's name) as the person types it, in both its forms: by the name (`io.self.name` where the bin is
 * another than the product's), and by this install's own paths (`io.self`); that one stands beside the first, or on the line under it
 * (`under`). PowerShell starts a quoted program only behind `&`: said so where a person's terminal is known to be one (asked on Windows
 * alone: it costs a listing of the processes); what an AI session or a pipe reads cannot tell which shell the person will type it in, so
 * it gets the plain form. */
function personTypes({ self, actor }, command, { under = false } = {}) {
  const calls = self.platform === 'win32' && actor().shell === 'powershell' ? '& ' : '';
  const full = filled(NOT_FOUND, { full: `${calls}${runs(self.node, self.bin)} ${command}` });
  return `${shortCall(command, self.name)}${under ? `\n    ${full}` : ` (${full})`}`;
}
/** personTypes bound to `io`, for a pure text that is handed no io. */
const typedFor = (io) => (command, how) => personTypes(io, command, how);
/** `command` by its short name alone: a line of a list whose last line hands both forms, or a text read where no install is known. */
const shortCall = (command, name = PRODUCT) => `${name} ${command}`;

/** A line of the words that hands the person a command: `words` with {typed}, `command` in both its forms, and its other slots. */
const personLine = (io, words, command, { under = false, ...slots } = {}) => filled(words, { ...slots,
  typed: personTypes(io, command, { under }) });

module.exports = { PRODUCT, runs, personTypes, typedFor, shortCall, personLine };
