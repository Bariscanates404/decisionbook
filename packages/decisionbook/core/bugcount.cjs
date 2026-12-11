// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A finding's numbers as its verbs trace them, on this machine only (the step decisionbook.bug is local-only: nothing is sent):
// when kept, its class, what found it and its surface; at its first evidence file, the minutes from the finding to it (the "at once"
// number), and each file's kind and size; at its result, the minutes from the finding, its files and their bytes. Counts and codes only,
// never a title, a path or a word of the record.
const { minutesBetween } = require('../base/time.cjs');

/** The codes of finding `bug` when it is kept. */
const keptCodes = (bug) => ({ [`bug-class-${bug.class}`]: 1, [`bug-found-${bug.found_by}`]: 1, [`bug-surface-${bug.surface}`]: 1 });

/** The numbers of evidence `row` kept for `bug` (its files before it) at `now`: its size, its kind and, for its first file, the minutes
 * from the finding. */
function evidenceNumbers(bug, row, now) {
  const minutes = bug.evidence.length ? null : minutesBetween(bug.found, now);
  return { n: { bytes: row.bytes, ...(minutes !== null && { minutes_to_evidence: minutes }) }, codes: { [`evidence-kind-${row.kind}`]: 1 } };
}

/** The numbers of `bug`'s result at `now`: the minutes from the finding, its files and their bytes. */
function triedNumbers(bug, now) {
  const minutes = minutesBetween(bug.found, now);
  return { evidence_files: bug.evidence.length, evidence_bytes: bug.evidence.reduce((sum, one) => sum + one.bytes, 0),
    ...(minutes !== null && { minutes_to_result: minutes }) };
}

module.exports = { keptCodes, evidenceNumbers, triedNumbers };
