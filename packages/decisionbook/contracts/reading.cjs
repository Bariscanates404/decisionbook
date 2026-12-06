// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A reading as every verb, the READY row and a session's start say it: which pin (or which file that is not pinned) and how the
// attempt to read it on this machine ended. The reader (steps/relied) makes one from a judgement, the plan store from the receipt a
// judgement left; neither holds a word of the file.
const { READ } = require('@atlasbound/treaty');
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { anyOverlap } = require('../base/glob.cjs');
const { ruleOf, SHOWN } = require('./codes.cjs');

const UNREAD = 'ready-contract-unread'; // a pin that applies to a plan and has no receipt for it in this clone: never tried here
const NO_PIN = { consumer: null, provider: null, contract: null, source: null, revision: null };
const EDGE = /(^|\s)-{3,}(?=\s|$)/g; // hyphens that stand alone read as the edge of a data frame (words.json contract.frameHead, frameEnd)
/** THE scrub of every value a contract text shows, by field (contracts/bounds.json): one line cut to its bound, no frame's edge in it. */
const SAID = Object.fromEntries(Object.entries(SHOWN.contract)
  .map(([field, cut]) => [field, (value) => cut(String(value)).replace(EDGE, '$1-')]));

/** `of`: a pin's name and fields, or a file not pinned; `next`: what to do where it is not verified, naming its source's repository. */
function readingOf(of, { code, why = null, via = null }) {
  const verified = code === READ.verified;
  return { ...of, state: verified ? 'verified' : 'unverified', code, why, via, access: { host: 'checked', git: 'not-checked' }[via] ?? null,
    next: verified ? null : filled(ruleOf(code) ?? '', of.source ?? {}) || null }; // a code with no rule (a receipt's stray word) says none
}
/** The reading of one pin file (steps/relied pinsHere) as `ended` says it; a file that is no pin names nothing it could hold. */
const pinReading = ({ name, pin }, ended) => readingOf(pin ? { pin: name, consumer: { module: pin.consumer.module }, provider: pin.provider,
  contract: pin.contract, source: pin.source, revision: pin.revision } : { pin: name, ...NO_PIN }, ended);

/** The pins a planned path overlaps by consumer path; one that is no pin applies where it cannot be shown not to (paths null). */
const pinsFor = (pins, planned) => pins.filter((one) => {
  const paths = one.pin ? one.pin.consumer.paths : one.paths;
  return paths === null || anyOverlap(planned, paths);
});
/** Each pin applying to `planned` as READY reads it (its key's latest receipt for the plan, `got`) -> [{ key, terms, seen, reading }] */
const pinsKnown = (pins, planned, got) => pinsFor(pins, planned).map((one) => ({ key: one.key, terms: one.pin?.terms ?? [],
  seen: got[one.key]?.terms, reading: pinReading(one, (!one.pin && { code: READ.pinInvalid }) || got[one.key] || { code: UNREAD }) }));

// a record counts for a term (`seen`: its revisions as now, first read verified here when) after that reading, or before a READY on one
const seenBefore = (seen, r, ready) => Boolean(seen) && (Date.parse(r.at) > Date.parse(seen.since)
  || (Date.parse(ready?.at) > Date.parse(r.at) && (ready.relied ?? []).some((one) => seen.revisions.includes(one.revision))));
module.exports = { readingOf, pinReading, pinsFor, pinsKnown, seenBefore, SAID, UNREAD, VERIFIED: READ.verified };
