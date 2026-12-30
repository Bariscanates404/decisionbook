// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Where a repository's usage goes can change between two processes that write into one trace: a machine's mark is an environment variable
// one of them has, a repository's mark a file another branch lacks. Each process of a company's repository says where it stands before its
// first row, so telemetry never sends what it counted anywhere else (its answer `placed`).
const { home: { isCompanys }, paths: { OWN_STORE } } = require('@atlasbound/kit');

const isSetUp = (io) => io.fs.list(OWN_STORE.slice(0, -1)) !== null; // no other repository is given a file
const placeTold = async (io) => (io.root && isCompanys(io.fs, io.env) && isSetUp(io) ? io.answer('placed', {}) : null);

module.exports = { placeTold };
