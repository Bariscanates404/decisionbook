// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A contract FILE, pure: the records of one contract as its provider's repository holds them at one commit, judged from the file's
// bytes against the consumer's trust anchor and, where there is one, the consumer's pin. Whatever handed the bytes over (a git object,
// the host) proves nothing here: the address of the bytes, each line's canonical form, every record's place in the review and the
// accepted revision do. An answer is a code and, for a file or a record refused, the code of why: never what a term says.
const { hash: { sha256 }, errors: { fail } } = require('@atlasbound/kit');
const { READ, PIN } = require('../contracts/codes.cjs');
const { recordBody, orWhy, termDelta, reliedMoved, reliedAfter } = require('../contracts/helpers.cjs');
const { acceptedRevisions } = require('../contracts/reading.cjs');
const { recordFromText } = require('../contracts/record.cjs');
const { revisionMeaning } = require('./payload.cjs');
const { reviewRecords } = require('./history.cjs');
const { pinState } = require('./consumer.cjs');

const MAX_BYTES = 1024 * 1024;

/** The records the bytes hold, in the file's order, or why they are no contract file: over 1 MB, not UTF-8, a line that is not one
 * canonical record, a record of another contract. An empty line is none. */
function fileRecords(bytes, contract) {
  if (bytes.length > MAX_BYTES) return { why: 'too-large' };
  const text = Buffer.from(bytes).toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) return { why: 'io-read-not-utf8' };
  const rows = text.split('\n').filter(Boolean).map((line) => orWhy(() => ({ record: recordFromText(line) })));
  const other = rows.some((row) => row.record && row.record.signed.contract !== contract) ? { why: 'record-of-another-contract' } : null;
  return rows.find((row) => row.why) ?? other ?? { records: rows.map((row) => row.record) };
}

/** The records as the review leaves them when every one stands, or the code of why one does not (a trust anchor that is none too). */
function everyStands(records, trust) {
  const history = orWhy(() => reviewRecords(records, trust));
  return history.why || !history.refused.length ? history : { why: history.refused[0].code };
}

/** Where the accepted line of a reviewed file ends for a reader: the line, each revision as its address, terms and status, with the
 * last one's own, or the code it ends as. A `pin` must name that revision, and nothing an ended exception left open may lie on it. */
function acceptedHead(history, contract, pin) {
  const accepted = acceptedRevisions(history, contract).map((id) => history.records[id]);
  const line = accepted
    .map((one) => ({ revision: revisionMeaning(one).address, terms: recordBody(one).terms, status: recordBody(one).status }));
  const head = line.at(-1);
  const held = !pin || (head?.revision === pin.revision && [PIN.current, PIN.withdrawn].includes(pinState(history, pin).state));
  if (!head || !held) return { code: READ.absent };
  if (head.status === 'withdrawn') return { code: READ.withdrawn };
  const whole = !pin || pin.terms.every((id) => head.terms.some((term) => term.id === id));
  return whole ? { ...head, level: recordBody(accepted.at(-1)).level ?? null, line } : { code: READ.termMissing };
}

/** fileReading(bytes, trust, { pin, contract }) -> { code, why } and, verified, { digest, revision, level, line, terms }: the address of
 * the bytes, the ADDRESS of the accepted revision, its level (null: it says none) and its terms, and every revision accepted in the file
 * as { revision, terms, status } (oldest first, that one last). With a `pin` (a checked one, contracts/record pinOf): the bytes are the
 * pinned ones, the pinned revision is the accepted one of this file and holds every relied term. With none: the file of `contract` is
 * judged alone and says what it holds; neither: args-invalid. The first code that applies, in the order of contracts/codes READINGS. */
function fileReading(bytes, trust, { pin, contract = pin?.contract } = {}) {
  if (!contract) throw fail('args-invalid', 'a pin, or the contract the file is read for');
  const digest = `sha256:${sha256(bytes)}`;
  if (pin && digest !== pin.source.digest) return { code: READ.changed, why: null };
  const file = fileRecords(bytes, contract);
  if (file.why) return { code: READ.invalid, why: file.why };
  const history = everyStands(file.records, trust);
  if (history.why) return { code: READ.refused, why: history.why };
  const { code, revision, level, terms, line } = acceptedHead(history, contract, pin);
  if (code) return { code, why: null };
  return { code: READ.verified, why: null, digest, revision, level, line, terms };
}

/** termsMoved(before, after, relied) -> { added, changed, removed, relied: { changed, after } }: what differs between the terms of
 * two accepted revisions, by term id; which of the `relied` ids it changed or removed; and what a pin that relied on them relies on
 * once it moves there with no terms named: those the later revision still holds, then every term it added. */
function termsMoved(before, after, relied = []) {
  const moved = termDelta(before, after);
  return { ...moved, relied: { changed: reliedMoved(relied, moved), after: reliedAfter(relied, after, moved) } };
}

module.exports = { fileReading, termsMoved };
