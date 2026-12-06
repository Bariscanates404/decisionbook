// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract ...`, the person's verbs at their own terminal: this device's key, this repository's trust anchor, a revision of
// a contract a module here provides, a consumer's pin. Each writes its file whole (and .gitattributes' line once) and commits nothing; the
// private key is never said, traced or copied; a pin is written only for the bytes and revision named, read and verified here.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, source: { FORMS, originOwner }, sign, hash, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { bound: { jsonOrNull } } = require('../contracts/shapes.cjs');
const { VERIFIED, readingOf } = require('../contracts/reading.cjs');
const { isPlainName, secondOf, unreadFail, anchorOf, trustAsked, anchorWith, signerPolicy, headRecord, revisionSigned, grownText,
  acceptTyped, pinAsked, acceptedAs } = require('../contracts/signing.cjs');
const { personOf } = require('./here.cjs');
const { pinsHere, placeAsked, createReader, treatyWrite, AS_DATA } = require('./relied.cjs');

const { LAYOUT } = treaty;
const KEY = { pem: '.atlasbound/treaty/key.pem', said: '.atlasbound/treaty/key.json' }; // in the person's home, never in a repository
const NO_ANCHOR = { seats: {}, administrators: [], policies: [] };

async function contractKey({ flags }, io) {
  if (!isPlainName(flags.seat)) throw fail('plan-args', WORDS.usage.contractKey);
  const made = !io.home.exists(KEY.pem) && io.home.createExclusive(KEY.pem, sign.keyPair().privateKey) !== false; // never overwritten
  const held = jsonOrNull(io.home.readText(KEY.said, { noLink: true }) ?? '');
  const said = held ?? { seat: flags.seat, publicKey: sign.publicKeyOf(io.home.readText(KEY.pem, { noLink: true })) };
  if (!held) io.home.writeAtomic(KEY.said, `${JSON.stringify(said)}\n`);
  const code = made ? 'contract-key-made' : 'contract-key-held';
  return { out: { code, seat: said.seat, publicKey: said.publicKey }, code, n: {} };
}

async function contractTrust({ flags }, io) {
  const asked = trustAsked(flags);
  if (!asked) throw fail('plan-args', WORDS.usage.contractTrust);
  const trust = anchorWith(anchorOf(io.fs.readText(LAYOUT.trust, AS_DATA), NO_ANCHOR), asked);
  treatyWrite(io, LAYOUT.trust, `${JSON.stringify(trust, null, 2)}\n`);
  return { out: { code: 'trust-kept', seats: Object.keys(trust.seats).length, policies: trust.policies.length }, code: 'trust-kept', n: {} };
}

/** What a publish was asked: the module, the contract, its file, and the terms in the person's own file that `--terms` names. */
function publishAsked({ rest: [module, contract], flags }, io) {
  const file = String(flags.path ?? `${LAYOUT.provided}/${module}/${contract}.jsonl`);
  const terms = jsonOrNull(io.typed(String(flags.terms)) ?? '');
  if (![module, contract].every(isPlainName) || !FORMS.recordsPath.test(file) || !Array.isArray(terms)) throw fail('plan-args', WORDS.usage.contractPublish);
  return { module, contract, file, terms, name: String(flags.name ?? contract) };
}
/** This device's key with its seat, read to sign; none made yet is the refusal that says so. */
function signerHere(io) {
  const said = io.home.exists(KEY.pem) ? jsonOrNull(io.home.readText(KEY.said, { noLink: true }) ?? '') : null;
  if (!said) throw fail('contract-key-missing', WORDS.contract.keyFirst);
  return { ...said, privateKey: io.home.readText(KEY.pem, { noLink: true }) };
}
/** This repository's trust anchor, which must vouch for the policy the signer's records carry: { trust, policy: its address }. */
function vouchedHere(io, seat, module) {
  const trust = anchorOf(io.fs.readText(LAYOUT.trust, AS_DATA), NO_ANCHOR);
  const policy = hash.address(signerPolicy(seat, module));
  const vouch = `${WORDS.call} contract trust --policy ${policy}`;
  if (!trust.policies.includes(policy)) throw Object.assign(fail('contract-policy-untrusted', WORDS.contract.unvouched), { routes: [vouch] });
  return { trust, policy };
}
/** The contract file as it stands, which must read as verified to be appended to: its text, the address of the revision a publish
 * replaces and that revision's record (both null for a new file). */
function fileStanding(io, { file, contract }, trust) {
  const text = io.fs.readText(file, AS_DATA) ?? '';
  const before = text ? treaty.fileReading(Buffer.from(text, 'utf8'), trust, { contract }) : null;
  if (text.includes('\r\n')) treatyWrite(io); // git's checkout turned its line ends: the fix the refusal names needs the line
  if (before && before.code !== VERIFIED) throw unreadFail(text.includes('\r\n') ? { ...before, next: filled(WORDS.contract.lineEnds, { file }) } : before);
  return { text, replaces: before ? before.revision : null, head: before ? headRecord(text, before.revision) : null };
}

async function contractPublish(args, io) {
  const asked = publishAsked(args, io);
  const keys = signerHere(io);
  const { trust, policy } = vouchedHere(io, keys.seat, asked.module);
  const { text, replaces, head } = fileStanding(io, asked, trust);
  const organisation = head ? head.signed.organisation : originOwner(await io.git.origin());
  if (!organisation) throw unreadFail({ code: 'contract-origin-missing' });
  const made = revisionSigned({ ...asked, organisation, time: secondOf(io.clock.now()), head }, keys);
  const grown = grownText(text, made.records);
  const judged = treaty.fileReading(Buffer.from(grown, 'utf8'), trust, { contract: asked.contract }); // the WHOLE file, as a consumer reads it
  if (judged.code !== VERIFIED) throw unreadFail(judged);
  if (judged.revision !== made.address || made.address === replaces) throw unreadFail({ code: 'contract-revision-same' });
  treatyWrite(io, asked.file, grown);
  const out = { code: 'contract-published', module: asked.module, contract: asked.contract, file: asked.file, revision: made.address, replaces, records: 4,
    digest: judged.digest, policy, next: filled(WORDS.contract.publishedNext, asked) };
  return { out, code: out.code, n: { terms: asked.terms.length } };
}

/** The terms a pin relies on at the version it is asked to hold, read and verified here as exactly the bytes and revision named: those
 * typed, else the ones it relied on that the version holds and every term added since its revision, which the accepted line must hold. */
async function termsRelied(io, asked, was) {
  const judged = await createReader(io).file(asked.source, { pin: treaty.pinOf({ ...asked, terms: asked.terms ?? [] }) });
  if (judged.code !== VERIFIED) throw unreadFail({ ...judged, next: readingOf(asked, judged).next });
  const stood = was ? judged.line.find((one) => one.revision === was.revision) : { terms: [] }; // a new pin stood on none: every term
  if (!stood) throw unreadFail({ code: 'contract-line-broken' });
  return asked.terms ?? treaty.termsMoved(stood.terms, judged.terms, was?.terms).relied.after;
}

async function contractAccept({ rest: [name], flags }, io) {
  if (!acceptTyped(name, flags)) throw fail('plan-args', WORDS.usage.contractAccept);
  const held = pinsHere(io).find((one) => one.name === name) ?? { pin: null, key: null };
  const accepted = { by: (await personOf(io)) ?? WORDS.unnamedPerson, at: secondOf(io.clock.now()) };
  const asked = { ...pinAsked(name, held.pin, flags, placeAsked(flags, held.pin?.source.path)), accepted };
  const pin = treaty.pinOf({ ...asked, terms: await termsRelied(io, asked, held.pin) });
  const out = acceptedAs(name, held, pin);
  if (!out.unchanged) treatyWrite(io, out.file, `${JSON.stringify(pin, null, 2)}\n`); // whole, or not at all: a killed run leaves the pin that was
  return { out, code: out.code, n: { terms: pin.terms.length } };
}

module.exports = { contractKey, contractTrust, contractPublish, contractAccept };
