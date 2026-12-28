// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/shell's helper module: the verdict of a write the shell gate cannot place, in the session's permission mode.
const { person: { typedFor } } = require('@atlasbound/kit');
const { verdictBy } = require('../contracts/verdicts.cjs');

/** shell-unplaced in `mode` with what it names: only the person may allow it, so where no one is asked it is refused, and its reason
 * (`reasonOf(noOne, types)`) says what to do instead. */
function unplacedOut(io, mode, file, reasonOf) {
  const out = verdictBy('write', 'shell-unplaced', file, mode);
  return { ...out, reason: reasonOf(out.verdict === 'deny', typedFor(io)) };
}

module.exports = { unplacedOut };
