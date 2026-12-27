// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/text/gate's helper module: the sentence a refusal of what only the person may allow ends with where no one is asked.
const { shortOf } = require('../../contracts/codes.cjs');

/** `noOne`: the host asks nobody here, so the refusal says why and what to do instead (the words' ask-no-one); else nothing. `types`:
 * codes shortOf. */
const instead = (noOne, types) => (noOne ? `. ${shortOf('ask-no-one', types)}` : '');

module.exports = { instead };
