// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a judgement of a shell command (steps/shell) keeps in the person's home. A call about to run: that the session made it, the files it
// reads, a listing it put to the person, and what the Edit gate keeps of a write (`writes`). A reading of the same verdict keeps nothing:
// a listing kept as shown is one their next call allows.
const { sawCall } = require('./phase.cjs');
const { keepReads } = require('./here.cjs');
const { keepShown } = require('./heard.cjs');

const SHELL_CALL = Object.freeze({ call: sawCall, reads: keepReads, shown: keepShown, writes: true });
const SHELL_READING = Object.freeze({ call: () => {}, reads: () => {}, shown: () => {}, writes: false });

module.exports = { SHELL_CALL, SHELL_READING };
