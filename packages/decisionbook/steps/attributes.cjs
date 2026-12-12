// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The line a treaty file's bytes depend on: .gitattributes keeps every file under .treaty/ exact, so git turns no line end of one on a
// checkout (core.autocrlf, Git for Windows'); a treaty file is written only once that line is there. keepLine keeps any line of ours.
const { errors: { fail } } = require('@atlasbound/kit');
const { orRefused } = require('../base/refusal.cjs');
const { AS_DATA } = require('./relied.cjs');

const EXACT = '.treaty/** -text';

/** .gitattributes holds `line`, added once in its own line ends; a link or a folder there is refused by name and nothing is written. */
function keepLine(io, line) {
  const held = orRefused(() => io.fs.readText('.gitattributes', AS_DATA) ?? '', () => null);
  if (held === null) throw fail('contract-attributes-invalid', '.gitattributes');
  const end = held.includes('\r\n') ? '\r\n' : '\n';
  if (!held.split(/\r?\n/).includes(line)) io.fs.writeAtomic('.gitattributes', `${held}${held && !held.endsWith('\n') ? end : ''}${line}${end}`);
}
const keepExact = (io) => keepLine(io, EXACT);
/** A treaty `file` written whole, once .gitattributes keeps it exact. */
function treatyWrite(io, file, text) {
  keepExact(io);
  io.fs.writeAtomic(file, text);
}

module.exports = { keepLine, keepExact, treatyWrite };
