// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The small pieces the pin rules (core/pins) are built from, and the texts that show a term read them too: the one spelling of a
// term of a pin, the pins one list holds and another does not, the terms whose id another revision shares, a record's agent text, a
// receipt row.
const { rows: { receipt: RECEIPT } } = require('../contracts/home.json');

const RECORD_FIELDS = ['key', 'value', 'text', 'why', 'change', 'verify', 'run', 'scope']; // every agent text field; never `said`

/** The one spelling of a pin's term: <pin>#<term>. */
const termRef = (pin, id) => `${pin}#${id}`;
/** Whether `ref` names a term of `pin`. */
const refOfPin = (ref, pin) => ref.startsWith(termRef(pin, ''));
/** The rows of `rows` whose pin key no row of `others` has. */
const keysBesides = (rows, others) => rows.filter((row) => !others.some((other) => other.key === row.key));
/** The terms ([{ id, revision }]) whose id a term on another revision has too: each is named only as its <pin>#<term>. */
const sharedTerms = (terms) => terms.filter((term) => terms.some((other) => other.id === term.id && other.revision !== term.revision));
/** A row of this clone's receipts (steps/relied relied.jsonl): any other row there is no receipt. */
const isReceipt = (row) => row.t === RECEIPT && Boolean(row.key);
/** Every agent text of `records`, case aside. */
const recordTexts = (records) => records.flatMap((record) => RECORD_FIELDS.map((field) => record[field]))
  .filter(Boolean).map((text) => String(text).toLowerCase());

module.exports = { termRef, refOfPin, keysBesides, sharedTerms, recordTexts, isReceipt };
