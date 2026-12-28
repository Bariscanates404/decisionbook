// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// How this machine reaches each source the team named: one row in the person's home for this clone, { bound: { <card id>: <via> } }, never
// in the repository: a teammate reaches the same source another way. No home: nothing is kept, so each source is not set up here.
const { files: { bindings: BINDINGS } } = require('../contracts/home.json');
const { hereValue, hereKeep } = require('./here.cjs');

const boundHere = (io) => hereValue(io, BINDINGS)?.bound ?? {};
/** `ways` ({ <card id>: <via>, or null: none }) kept over what is kept already. */
const keepBound = (io, ways) => hereKeep(io, BINDINGS,
  { bound: Object.fromEntries(Object.entries({ ...boundHere(io), ...ways }).filter(([, via]) => via !== null)) });

module.exports = { boundHere, keepBound };
