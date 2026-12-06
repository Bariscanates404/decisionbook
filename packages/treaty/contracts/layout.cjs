// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Data a caller needs before it reads any contract, and nothing else, so a process that finds no pin loads no rule of treaty: where a
// repository keeps its pins (one file a pin), its owner's trust anchor and the contract files it provides, and what a reading ends as.
const LAYOUT = Object.freeze({ pins: '.treaty/pins', trust: '.treaty/trust.json', provided: '.treaty/provided' });
const READ = Object.freeze({ pinInvalid: 'contract-pin-invalid', changed: 'contract-content-changed', invalid: 'contract-file-invalid',
  refused: 'contract-record-refused', absent: 'contract-revision-absent', withdrawn: 'contract-withdrawn',
  termMissing: 'contract-term-missing', verified: 'contract-verified' });
module.exports = { LAYOUT, READ };
