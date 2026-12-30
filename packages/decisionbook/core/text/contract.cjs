// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the contract verbs say. A pin's relied terms are printed in ONE frame per contract and nowhere else, saying whose they are
// and that they are data, one term a line, every value through ONE scrub (contracts/reading SAID); a failed reading is one line (ADR I-34).
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS: { contract: W, contractTests: TESTS_SAID, call: CALL, termWay: TERM_WAY }, shortOf, shortCommit } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');
const { termRef, sharedTerms } = require('../pinterms.cjs');
const { termLine, levelSaid } = require('./contractcard.cjs');

/** `<provider repository>/<provider module> <contract id> @<first 12 of the commit> `; a pin file that is no pin names none. */
const whichOf = ({ provider, contract, source }) => (source ? `${shown.repository(provider.repository ?? W.here)}/${
  shown.name(provider.module ?? W.anyModule)} ${shown.name(contract)} @${shortCommit(source.commit)} ` : '');

const TERM_UNREAD = 'contract-term-unread'; // a record names a term of a pin not verified here for its plan
/** One reading in one line (a session's start, the plan pack): which contract at which commit, and whether it is read here. */
const readingLine = (reading) => filled(W.pin, { name: shown.name(reading.pin ?? W.unpinned),
  held: `${whichOf(reading)}${reading.state === 'verified' ? W.read : W.notRead}` });
/** One reading as a verb says it: verified with terms, their data frame; verified with none (a check), one line: read and what handed the
 * bytes over; else one line with the code and what to do. */
function readingLines(reading) {
  const name = shown.name(reading.pin ?? W.unpinned);
  const which = whichOf(reading);
  if (reading.state !== 'verified') return [filled(W.pin, { name, held: `${which}${W.notRead} (${reading.code}): ${reading.next}` })];
  if (!reading.terms) return [filled(W.pin, { name, held: `${which}${W.read} (${W.via[reading.via]})` })];
  return [filled(W.frameHead, { which, pin: name }), ...reading.terms.map(termLine), W.frameEnd];
}
/** What `contract check` says: each reading in one line, and how many are verified. */
const readingsText = ({ readings }) => [...(readings.length ? readings.flatMap((one) => readingLines(one)) : [W.noneApply]),
  filled(W.checked, { verified: readings.filter((one) => one.state === 'verified').length, pins: readings.length })].join('\n');
/** What `contract diff` says: the ids that moved, each added or changed term in the other version's data frame, how to accept that. */
function diffText(o, types) {
  const [added, changed, removed, relied, after] = [o.added, o.changed, o.removed, o.relied.changed, o.relied.after]
    .map((ids) => ids.join(', ') || W.noTerms);
  const head = filled(W.diffHead, { pin: o.pin, from: shortCommit(o.from.commit), to: shortCommit(o.to.commit) });
  const moved = o.terms.to.filter((term) => [...o.added, ...o.changed].includes(term.id));
  const frame = moved.length ? readingLines({ ...o, source: o.to, state: 'verified', terms: moved }) : [];
  return [head, filled(W.diffMoved, { added, changed, removed }), ...frame, filled(W.diffRelied, { changed: relied }),
    filled(W.diffAccept, { after,
      typed: types(`decisionbook contract accept ${o.pin} --digest ${o.to.digest} --revision ${o.to.revision}`) })].join('\n');
}
const offlineText = ({ offline }) => (offline ? W.offlineOn : W.offlineOff);
/** What a session's start and the plan pack say of the pins that apply (`known`: [{ reading }]), each as `told` says a reading (its
 * one line; a draft's write: readingLines, the pins it first stands on), then the call that reads them for `plan` where there is one. */
const pinnedLines = (known, plan, told = readingLine) => (known.length ? [...known.flatMap((one) => told(one.reading)),
  ...(plan ? [`${CALL} ${filled(W.showPlan, { id: plan })}`] : [])] : []);
// after the frames a not-READY answer shows (`read`: the pins it read), the line READY's contracts row explains (with the <pin>#<term> of
// an id pins of two revisions share); for each pin whose file this machine could not get (a code with its fix), the sentence to pass on
function respectLines(read) {
  const terms = (read ?? []).flatMap((one) => (one.terms ?? [])
    .map(({ id }) => ({ id, revision: one.revision, ref: termRef(one.pin, id) })));
  const shared = sharedTerms(terms).map((term) => term.ref);
  return terms.length ? [shared.length ? `${W.respect} ${filled(W.respectShared, { refs: shared.join(', ') })}` : W.respect] : [];
}
const relayLines = (readings) => readings.filter((one) => W.fix[one.code] && one.source?.host)
  .map((one) => filled(W.relay, { ...one.source, contract: shown.name(one.contract), fix: filled(W.fix[one.code], one.source) }));
/** A record refused for the terms it names (`named`, each <pin>#<term id>) of pins not verified here for its plan (`unread`, their
 * readings): the code's sentence, the way on for this write (`makesPlan`: a `new`, whose plan has no reading to wait for), then the
 * sentence to pass on of each whose file this machine could not get. -> [code, detail] */
const termsRefused = (named, unread, makesPlan) => [TERM_UNREAD,
  [`${named.join(', ')}: ${shortOf(TERM_UNREAD)}; ${TERM_WAY[makesPlan ? 'new' : 'add']}`, ...relayLines(unread)].join(' ')];
/** Why its pins hold a READY plan, in the gate's brackets: each pin not verified in this clone (`unread`, their readings) and the
 * sentence to pass on of each whose file this machine could not get, then the pins other than its READY read (`moved`, by name). */
const pinsHeldWhy = (unread, moved) => [...(unread.length ? [unread.map((one) => one.pin).join(', ')] : []), ...relayLines(unread),
  ...(moved.length ? [filled(W.pinsOther, { pins: moved.join(', ') })] : [])].join('; ');
/** The lines of the file of bound tests that were no rows and went with a write: said, never silent. */
const droppedSaid = ({ dropped, store }) => (dropped ? filled(TESTS_SAID.dropped, { dropped, store }) : '');
/** What the person's own verbs say: the key's public half and the line a consumer trusts it with, the anchor's counts, the revision
 * published, the version a pin is on now and the ids of the terms it relies on there. Never the private key, never a term's words. */
const keyText = (o, types) => `${filled(W.keySaid, { ...o, state: W.keyStates[o.code],
  typed: types(`decisionbook contract trust --seat ${o.seat} --key ${o.publicKey}`) })}${o.rekey ? `\n${o.rekey}` : ''}`;
const trustText = (o) => [...o.added.map((one) => filled(W.trustAdded, one)), filled(W.trustSaid, o)].join('\n');
const publishedText = (o) => [filled(W.publishedSaid, { ...o, level: levelSaid(o.level), replaces: o.replaces ?? W.noTerms }),
  filled(W.publishedTrust, o), ...(o.onDisk ? [filled(W.organisationOnDisk, { organisation: o.onDisk })] : [])].join('\n');
const acceptedText = (o) => filled(W.acceptedSaid, { ...o, ...o.to, commit: shortCommit(o.to.commit),
  terms: o.terms.join(', ') || W.noTerms, how: W.acceptedHow[(o.unchanged && 'unchanged') || (o.moved && 'moved') || 'new'] });

module.exports = { readingsText, droppedSaid, diffText, offlineText, readingLines, pinnedLines, respectLines, relayLines, termsRefused,
  pinsHeldWhy, keyText, trustText, publishedText, acceptedText, whichOf };
