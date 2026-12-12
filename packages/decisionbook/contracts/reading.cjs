// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A reading as every verb, the READY row and a session's start say it: which pin (or which file that is not pinned) and how the
// attempt to read it on this machine ended. The reader (steps/relied) makes one from a judgement, the plan store from the receipt a
// judgement left; neither holds a word of the file.
const { READ } = require('@atlasbound/treaty');
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { ruleOf, SHOWN } = require('./codes.cjs');

const UNREAD = 'ready-contract-unread'; // a pin that applies to a plan and has no receipt for it in this clone: never tried here
const NO_PIN = { consumer: null, provider: null, contract: null, source: null, revision: null };
const EDGE = /(^|\s)-{3,}(?=\s|$)/g; // hyphens that stand alone read as the edge of a data frame (words.json contract.frameHead, frameEnd)
/** THE scrub of every value a contract text shows, by field (contracts/bounds.json): one line cut to its bound, no frame's edge in it. */
const SAID = Object.fromEntries(Object.entries(SHOWN.contract)
  .map(([field, cut]) => [field, (value) => cut(String(value)).replace(EDGE, '$1-')]));

const fetchedFrom = (source) => (source?.host ? `https://${source.host}/${source.owner}/${source.repo}.git` : 'origin'); // no host: this repository
/** `of`: a pin's name and fields, or a file not pinned; `next`: what to do where it is not verified, naming its source's repository. */
function readingOf(of, { code, why = null, via = null }) {
  const verified = code === READ.verified;
  return { ...of, state: verified ? 'verified' : 'unverified', code, why, via, access: { host: 'checked', git: 'not-checked' }[via] ?? null,
    next: verified ? null : filled(ruleOf(code) ?? '', { ...of.source, repository: fetchedFrom(of.source) }) || null }; // no rule: none
}
/** The reading of one pin file (steps/relied pinsHere) as `ended` says it; a file that is no pin names nothing it could hold. */
const pinReading = ({ name, pin }, ended) => readingOf(pin ? { pin: name, consumer: { module: pin.consumer.module }, provider: pin.provider,
  contract: pin.contract, source: pin.source, revision: pin.revision } : { pin: name, ...NO_PIN }, ended);

module.exports = { readingOf, pinReading, SAID, UNREAD, VERIFIED: READ.verified };
