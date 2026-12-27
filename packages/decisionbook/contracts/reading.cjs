// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A reading as every verb, the READY row and a session's start say it: which pin (or file not pinned) and how reading it here ended, from
// a judgement (steps/relied) or the receipt one left (the plan store); neither holds a word of the file.
const { READ } = require('@atlasbound/treaty');
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { ruleOf, SHOWN } = require('./codes.cjs');

const UNREAD = 'ready-contract-unread'; // a pin that applies to a plan and has no receipt for it in this clone: never tried here
const NO_PIN = { consumer: null, provider: null, contract: null, source: null, revision: null };
const EDGE = /(^|\s)-{3,}(?=\s|$)/g; // hyphens that stand alone read as the edge of a data frame (words.json contract.frameHead, frameEnd)
/** THE scrub of every value a contract text shows, by field (contracts/bounds.json): one line cut to its bound, no frame's edge in it. */
const SAID = Object.fromEntries(Object.entries(SHOWN.contract)
  .map(([field, cut]) => [field, (value) => cut(String(value)).replace(EDGE, '$1-')]));

// whether a reading asked the host with the person's own login: bytes from git objects or a relayed copy say nothing of it
const ACCESS = { host: 'checked', git: 'not-checked', team: 'not-checked' };
const fetchedFrom = (source) => (source?.host ? `https://${source.host}/${source.owner}/${source.repo}.git` : 'origin'); // no host: this repository
/** `of`: a pin's name and fields, or a file not pinned; `next`: what to do where it is not verified, naming its source's repository;
 * `types`: how it says a command it hands the person (codes ruleOf). */
function readingOf(of, { code, why = null, via = null, next }, types) {
  const verified = code === READ.verified;
  return { ...of, state: verified ? 'verified' : 'unverified', code, why, via, access: ACCESS[via] ?? null,
    next: verified ? null : filled(next ?? ruleOf(code, types) ?? '', { ...of.source, repository: fetchedFrom(of.source) }) || null }; // no rule: none
}
/** The terms of a verified judgement as data, `relied` ones only where a pin names them. */
const termsSaid = (judged, relied = null) => judged.terms.filter((term) => !relied || relied.includes(term.id))
  .map(({ id, kind, says, text, schema }) => ({ id, kind, says, text, ...(schema && { schema }) }));
/** The reading of one pin file (steps/relied pinsHere) as `ended` says it; a file that is no pin names nothing it could hold. */
const pinReading = ({ name, pin }, ended, types) => readingOf(pin ? { pin: name, consumer: { module: pin.consumer.module },
  provider: pin.provider, contract: pin.contract, source: pin.source, revision: pin.revision } : { pin: name, ...NO_PIN }, ended, types);

module.exports = { readingOf, pinReading, termsSaid, SAID, UNREAD, VERIFIED: READ.verified };
