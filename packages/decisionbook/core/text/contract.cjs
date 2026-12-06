// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the contract verbs say. A pin's relied terms are printed in ONE frame per contract and nowhere else, saying whose they are
// and that they are data, one term a line, every value through ONE scrub (contracts/reading SAID); a failed reading is one line (ADR I-34).
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS: { contract: W, call: CALL } } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');

const termLine = ({ id, kind, says, text }) => `term ${shown.id(id)} [${shown.id(kind)}: ${Object.entries(says)
  .map(([key, value]) => `${shown.says(key)}=${shown.says(value)}`).join(' ')}]: ${shown.text(text)}`;
/** `<provider repository>/<provider module> <contract id> @<first 12 of the commit> `; a pin file that is no pin names none. */
const whichOf = ({ provider, contract, source }) => (source ? `${shown.repository(provider.repository ?? W.here)}/${
  shown.name(provider.module ?? W.anyModule)} ${shown.name(contract)} @${source.commit.slice(0, 12)} ` : '');
/** What `contract` says: each pin with whose contract it holds at which commit and the terms relied on, or that it is no pin. */
function listText({ pins, offline }) {
  const held = ({ provider, contract, source, terms }) => `${shown.repository(provider.repository ?? W.here)}/${shown.name(provider.module)
  } ${shown.name(contract)} @${source.commit.slice(0, 12)} ${filled(W.relies, { terms: terms.join(', ') || W.noTerms })}`;
  const lines = pins.map((pin) => `contract ${shown.name(pin.name)}: ${pin.source ? held(pin) : `NOT READ (${pin.code})`}`);
  return [...(lines.length ? lines : [W.none]), W.direct, ...(offline ? [W.offlineOn] : [])].join('\n');
}
/** One reading as a text says it: verified with terms, their data frame; verified with none (a check), one line: read and what handed the
 * bytes over; else one line with the code and what to do. `brief`: which contract at which commit and whether read (start, plan pack). */
function readingLines(reading, brief = false) {
  const name = shown.name(reading.pin ?? W.unpinned);
  const which = whichOf(reading);
  if (brief) return [`contract ${name}: ${which}${reading.state === 'verified' ? W.read : W.notRead}`];
  if (reading.state !== 'verified') return [`contract ${name}: ${which}NOT READ (${reading.code}): ${reading.next}`];
  if (!reading.terms) return [`contract ${name}: ${which}${W.read} (${W.via[reading.via]})`];
  return [filled(W.frameHead, { which, pin: name }), ...reading.terms.map(termLine), W.frameEnd];
}
/** What `contract show` and `contract check` say: each reading, and for a check how many are verified. */
function readingsText({ code, readings }) {
  const counted = code === 'contract-shown' ? []
    : [filled(W.checked, { verified: readings.filter((one) => one.state === 'verified').length, pins: readings.length })];
  return [...(readings.length ? readings.flatMap((one) => readingLines(one)) : [W.noneApply]), ...counted].join('\n');
}
/** What `contract diff` says: the ids that moved, each added or changed term in the other version's data frame, how to accept that. */
function diffText(o) {
  const [added, changed, removed, relied, after] = [o.added, o.changed, o.removed, o.relied.changed, o.relied.after].map((ids) => ids.join(', ') || W.noTerms);
  const head = filled(W.diffHead, { pin: o.pin, from: o.from.commit.slice(0, 12), to: o.to.commit.slice(0, 12) });
  const moved = o.terms.to.filter((term) => [...o.added, ...o.changed].includes(term.id));
  const frame = moved.length ? readingLines({ ...o, source: o.to, state: 'verified', terms: moved }) : [];
  return [head, filled(W.diffMoved, { added, changed, removed }), ...frame, filled(W.diffRelied, { changed: relied }),
    filled(W.diffAccept, { pin: o.pin, digest: o.to.digest, revision: o.to.revision, after })].join('\n');
}
const offlineText = ({ offline }) => (offline ? W.offlineOn : W.offlineOff);
/** What a session's start and the plan pack say of the pins that apply (`known`: [{ reading }]), each in its one line (`brief`; else
 * as a reading, a draft's write showing the pins it first stands on), then the call that reads them for `plan` where there is one. */
const pinnedLines = (known, plan, brief = true) => (known.length ? [...known.flatMap((one) => readingLines(one.reading, brief)),
  ...(plan ? [`${CALL} ${filled(W.showPlan, { id: plan })}`] : [])] : []);
// after the frames a not-READY answer shows (`read`: the pins it read), the line READY's contracts row explains (with the <pin>#<term> of
// an id pins of two revisions share); for each pin whose file this machine could not get (a code with its fix), the sentence to pass on
const respectLines = (read, refs = (read ?? []).flatMap((one) => (one.terms ?? []).map((term) => ({ ref: `${one.pin}#${term.id}`, id: term.id, at: one.revision }))),
  shared = refs.filter((a) => new Set(refs.filter((b) => b.id === a.id).map((b) => b.at)).size > 1).map((a) => a.ref)) => (refs.length
  ? [shared.length ? `${W.respect} ${filled(W.respectShared, { refs: shared.join(', ') })}` : W.respect] : []);
const relayLines = (readings) => readings.filter((one) => W.fix[one.code] && one.source?.host)
  .map((one) => filled(W.relay, { ...one.source, contract: shown.name(one.contract), fix: filled(W.fix[one.code], one.source) }));
/** What the person's own verbs say: the key's public half and the line a consumer trusts it with, the anchor's counts, the revision
 * published, the version a pin is on now and the ids of the terms it relies on there. Never the private key, never a term's words. */
const keyText = (o) => filled(W.keySaid, { ...o, state: W.keyStates[o.code], call: CALL });
const trustText = (o) => filled(W.trustSaid, o);
const publishedText = (o) => filled(W.publishedSaid, { ...o, replaces: o.replaces ?? W.noTerms });
const acceptedText = (o) => filled(W.acceptedSaid, { ...o, ...o.to, commit: o.to.commit.slice(0, 12), terms: o.terms.join(', ') || W.noTerms,
  how: W.acceptedHow[(o.unchanged && 'unchanged') || (o.moved && 'moved') || 'new'] });

module.exports = { listText, readingsText, diffText, offlineText, readingLines, pinnedLines, respectLines, relayLines, keyText, trustText,
  publishedText, acceptedText };
