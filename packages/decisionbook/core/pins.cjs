// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE rules of the pinned contracts a plan stands on: which pins apply and how this clone read each for the plan (its latest
// receipt, dated here), which of them are not the ones its READY read, which terms they rely on that the plan's records name, and which
// failed readings a last message still owes the person. The reader and the receipts' file are steps/relied's.
const treaty = require('@atlasbound/treaty');
const { anyOverlap } = require('../base/glob.cjs');
const { mentions } = require('../base/words.cjs');
const { isAfter } = require('../base/time.cjs');
const { pinReading, UNREAD } = require('../contracts/reading.cjs');
const { isDraft } = require('../contracts/planstate.cjs');
const { termRef, refOfPin, keysBesides, sharedTerms, recordTexts, isReceipt } = require('./pinterms.cjs');

/** The pins a planned path overlaps by consumer path; one that is no pin applies where it cannot be shown not to (paths null). */
const pinsFor = (pins, planned) => pins.filter((one) => {
  const paths = one.pin ? one.pin.consumer.paths : one.paths;
  return paths === null || anyOverlap(planned, paths);
});
/** Each pin applying to `planned` as READY reads it (its key's latest receipt for the plan, `got`) -> [{ key, terms, seen, reading }];
 * a file that is no pin reads as such whatever a receipt says. */
function pinStanding(pins, planned, got) {
  return pinsFor(pins, planned).map((one) => {
    const ended = one.pin ? got[one.key] || { code: UNREAD } : { code: treaty.READ.pinInvalid };
    return { key: one.key, terms: one.pin?.terms ?? [], seen: got[one.key]?.terms, reading: pinReading(one, ended) };
  });
}

/** Each relied term id: the revisions of the file's accepted line where it says what it says at the head (`judged`: a verified file). */
const steadyRevisions = ({ line, terms }, ids) => Object.fromEntries(ids.map((id) => [id, line.filter((row) => {
  const { added, changed } = treaty.termsMoved(row.terms, terms);
  return ![...added, ...changed].includes(id);
}).map((row) => row.revision)]));
/** This clone's receipt rows (`rows`, as read) once a judgement's `fresh` ones for `plan` join them: the LATEST per plan and pin key. A
 * fresh verified receipt dates each relied term by the first reading here of a revision where it says what it says now, among the
 * receipts that rely on it (none: its own time); a `whole` reading leaves the plan's other keys as history only (`gone`). */
function receiptsAfter(rows, fresh, { plan, whole }) {
  const firstRead = (id, revisions) => rows.filter((row) => row.terms?.[id] && revisions.includes(row.revision))
    .map((row) => row.terms[id].since).sort()[0];
  const dated = (row) => (row.terms ? { ...row, terms: Object.fromEntries(Object.entries(row.terms)
    .map(([id, revisions]) => [id, { revisions, since: firstRead(id, revisions) ?? row.at }])) } : row);
  const older = rows.filter(isReceipt).map((row) => (whole && row.plan === plan ? { ...row, gone: true } : row));
  return [...new Map([...older, ...fresh.map(dated)].map((row) => [`${row.plan} ${row.key}`, row])).values()];
}

/** The readings of the pins that apply (`receipts.pins`, steps/store) not verified here: a contract is read by this machine, never by a
 * record. */
const pinsUnread = (v) => v.receipts.pins.map((one) => one.reading).filter((reading) => reading.state !== 'verified');
/** The pins by which those that apply are not the ones its READY read, whatever was read since, by name (none: it read exactly these):
 * each that applies under a key its READY did not read (it moved, or newly applies), each its READY read whose key applies no more. */
function pinsMoved(v) {
  const applying = v.receipts.pins.map((one) => ({ key: one.key, pin: one.reading.pin }));
  const relied = v.ready?.relied ?? [];
  return [...new Set([...keysBesides(applying, relied), ...keysBesides(relied, applying)].map((row) => row.pin))];
}
/** The terms a READY plan rests on, each as <pin>#<term>: those its applying pins rely on (a draft rests on none yet); of a pin its READY
 * read that none here tells of (a plan closed for good is read with none), the pin's own name. */
function termsRestedOn(v) {
  const here = v.ready ? v.receipts.pins : [];
  const untold = (v.ready?.relied ?? []).map((one) => one.pin).filter((pin) => !here.some((one) => one.reading.pin === pin));
  return [...here.flatMap((one) => one.terms.map((id) => termRef(one.reading.pin, id))), ...new Set(untold)];
}

/** A record counts for a term read here (`seen`: its revisions as now, first read verified here when) after that reading, or before a
 * READY on one of those revisions. */
function termCounts(seen, record, ready) {
  if (!seen) return false;
  const readyOnIt = isAfter(ready?.at, record.at) && (ready.relied ?? []).some((one) => seen.revisions.includes(one.revision));
  return isAfter(record.at, seen.since) || readyOnIt;
}

/** The terms the applying pins rely on, of the pins read here (`verified`) or of the others, each with whether `records` name it
 * -> [{ ref, named }]. Case aside, a record names a term by its <pin>#<term>, or by the bare id outside every applying pin's ref unless
 * pins read here on different revisions share the id; a term of a pin read here is named only by the records that count for it. */
function termsNamed(v, records, verified) {
  const terms = v.receipts.pins.filter((one) => (one.reading.state === 'verified') === verified).flatMap((one) => one.terms
    .map((id) => ({ id, revision: one.reading.revision, ref: termRef(one.reading.pin, id), seen: one.seen?.[id] })));
  const shared = verified ? sharedTerms(terms) : [];
  const refsAside = (text, id) => v.receipts.pins
    .reduce((left, one) => left.split(termRef(one.reading.pin, id).toLowerCase()).join(' '), text);
  const says = (term, text) => mentions(text, term.ref.toLowerCase())
    || (!shared.includes(term) && mentions(refsAside(text, term.id), term.id.toLowerCase()));
  const texts = (term) => recordTexts(records.filter((record) => !verified || termCounts(term.seen, record, v.ready)));
  return terms.map((term) => ({ ref: term.ref, named: texts(term).some((text) => says(term, text)) }));
}
/** Whether `record` counts for a term of a contract the plan stands on, read here or not. */
const isTermCounted = (v, record) => [true, false].some((verified) => termsNamed(v, [record], verified).some((term) => term.named));
/** Whether `record` says a term of such a contract, by its <pin>#<term> or its bare id, also where it counts for none now (moved since, an
 * id two pins share): the contracts row asks it anew, and it is no choice of the AI's. */
const isTermNamed = (v, record) => recordTexts([record]).some((text) => v.receipts.pins.some((one) => one.terms
  .some((id) => mentions(text, termRef(one.reading.pin, id).toLowerCase()) || mentions(text, id.toLowerCase()))));
/** The terms of the pins read here that no record of the plan names yet, as <pin>#<term>: READY waits for each. */
const termsUnnamed = (v) => termsNamed(v, [...v.assumptions, ...v.items, ...v.steps, ...v.gaps, ...v.decisions], true)
  .filter((term) => !term.named).map((term) => term.ref);

/** The pins a draft newly stands on: applying, never read here for it. */
const pinsNew = (v) => (isDraft(v)
  ? v.receipts.pins.filter((one) => one.reading.code === UNREAD).map((one) => one.reading.pin) : []);
/** The readings (`relied`) whose data frames an answer shows: a pin the draft newly stands on (`fresh`), or one with a term no record of
 * the plan names yet. */
function pinsFramed(v, relied, fresh) {
  const unnamed = termsUnnamed(v);
  return relied.filter((one) => fresh.includes(one.pin) || unnamed.some((ref) => refOfPin(ref, one.pin)));
}
/** The failed readings (`failed`) a last message (`said`) does not relay: it does not name both their contract and their source's
 * repository, each as a whole word. */
const relayOwed = (failed, said) => failed.filter((one) => ![one.contract, `${one.source.owner}/${one.source.repo}`]
  .every((name) => mentions(said, name)));

module.exports = { pinsFor, pinStanding, steadyRevisions, receiptsAfter, pinsUnread, pinsMoved, termsRestedOn, termsNamed, isTermCounted,
  isTermNamed, termsUnnamed, pinsNew, pinsFramed, relayOwed };
