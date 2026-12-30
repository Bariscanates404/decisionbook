// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a judgement of a shell command (steps/shell) keeps in the person's home. A call about to run: that the session made it, the files it
// reads, and what the Edit gate keeps of a write (`writes`). A reading of the same verdict keeps nothing.
const { sawCall } = require('./phase.cjs');
const { keepReads } = require('./here.cjs');

const SHELL_CALL = Object.freeze({ call: sawCall, reads: keepReads, writes: true });
const SHELL_READING = Object.freeze({ call: () => {}, reads: () => {}, writes: false });

module.exports = { SHELL_CALL, SHELL_READING };
