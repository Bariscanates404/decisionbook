// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/text/method's helper module: the lines of the skills a method names, which READY and `method check` both say.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../../contracts/codes.cjs');

/** The skills a method names (as the reader found them), each at its phase, where it was found, and whether a gate waits for it. */
const skillLines = (method) => (method.skills ?? []).map((one) => filled(WORDS.skillLine, { phase: one.phase, name: one.name,
  found: WORDS.skillFound[one.found], required: one.required ? WORDS.skillRequired[one.phase.split(' ')[0]] : '' }));

module.exports = { skillLines };
