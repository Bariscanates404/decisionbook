// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// @atlasbound/treaty, the public entry: cross-repository contracts as signed records, and the pure rules of how one is accepted. Data in,
// data out: nothing here reads a file, a clock, a network or a process. What tells a caller that a repository holds no contract comes
// with the entry (contracts/layout); each shape, code and rule is a property that loads its file at its first use.
const { LAYOUT, READ } = require('./contracts/layout.cjs');
const later = (load, names) => Object.fromEntries(names.map((name) => [name, { enumerable: true, get: () => load()[name] }]));
module.exports = Object.defineProperties({ LAYOUT, READ }, {
  ...later(() => require('./contracts/shapes.cjs'), ['SCHEMA', 'ENUMS', 'SHAPES']), codes: { enumerable: true, get: () => require('./contracts/codes.cjs') },
  ...later(() => require('./contracts/record.cjs'), ['seal', 'recordFromText', 'recordId', 'trustOf', 'pinOf', 'pinKey']), ...later(() => require('./core/file.cjs'), ['fileReading', 'termsMoved']),
  ...later(() => require('./core/payload.cjs'), ['revisionMeaning']), ...later(() => require('./core/history.cjs'), ['reviewRecords']), ...later(() => require('./core/state.cjs'), ['proposalState']),
  ...later(() => require('./core/card.cjs'), ['contractCard', 'cardSize', 'cardsByLevel']), ...later(() => require('./contracts/terms.cjs'), ['isRepositoryPath']), ...later(() => require('./core/summons.cjs'), ['summons']), ...later(() => require('./core/consumer.cjs'), ['disagreements', 'pinState']), ...later(() => require('./core/verification.cjs'), ['verificationState']),
});
