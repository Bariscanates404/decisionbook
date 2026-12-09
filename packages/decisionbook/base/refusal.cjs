// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reading of a coded refusal (kit's `fail`) as a value: what a call makes, or what its caller makes of the refusal it stopped
// with (it may throw another). Anything else thrown is a fault and passes: a refusal is an answer, a fault never is.
const { errors: { isFail } } = require('@atlasbound/kit');

/** What `made` makes; where it stops with a coded refusal, what `refused` makes of that refusal. */
function orRefused(made, refused) {
  try {
    return made();
  } catch (thrown) {
    if (!isFail(thrown)) throw thrown;
    return refused(thrown);
  }
}
/** orRefused for a call that is awaited: what `made` comes to, or what `refused` makes of the coded refusal it ended with. */
async function awaitedOrRefused(made, refused) {
  try {
    return await made();
  } catch (thrown) {
    if (!isFail(thrown)) throw thrown;
    return refused(thrown);
  }
}

/** A coded refusal as a problem of what was judged. -> [code, detail] */
const asProblem = (refusal) => [refusal.code, refusal.detail];
/** What `judged` refuses, as a problem [code, detail], or null; a coded refusal it throws is that problem. */
const problemOf = (judged) => orRefused(() => judged() || null, asProblem);

module.exports = { orRefused, awaitedOrRefused, asProblem, problemOf };
