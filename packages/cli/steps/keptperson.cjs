// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The one reader and writer of the file in the person's home that keeps their name for a repository (what it holds: core/whoami).
const { errors: { fail } } = require('@atlasbound/kit');
const { shortOf } = require('../contracts/codes.cjs');
const { cleaned, nameRefused, personKey, keptIn } = require('../core/whoami.cjs');

/** The name kept for `root` in the person's `home` (core keptIn), or null where none is kept, or no home or repository is there. */
function keptPerson(home, root) {
  const text = home && root ? home.readText(personKey(root)) : null;
  return text === null ? null : keptIn(text, root);
}
/** Keeps `name` as the person's here (`from`: git or person) -> the kept row; a name that is none is refused. */
function keepPerson(io, name, from) {
  const code = nameRefused(name) ?? (io.home ? null : 'person-no-home') ?? (io.root ? null : 'not-a-repo');
  if (code) throw fail(code, shortOf(code));
  const row = { name: cleaned(name), from, at: io.clock.now() };
  io.home.writeAtomic(personKey(io.root), `${JSON.stringify(row)}\n`);
  return row;
}

module.exports = { keptPerson, keepPerson };
