// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The organisation a contract's first revision signs, from the repository's origin: the account a host's address names. A path on disk
// names none (its parent folder is no organisation): the repository's own name stands for it, and the publish line says so.
const { source: { ON_DISK, originOwner } } = require('@atlasbound/kit');

/** organisationOf(origin) -> { organisation (null: none to sign), onDisk: the repository's name where origin is a path, else false }. */
function organisationOf(origin) {
  const onDisk = ON_DISK.test(String(origin)) && String(origin).split(/[\\/]/u).filter(Boolean).at(-1).replace(/\.git$/u, '');
  return { organisation: originOwner(origin) || onDisk || null, onDisk };
}

module.exports = { organisationOf };
