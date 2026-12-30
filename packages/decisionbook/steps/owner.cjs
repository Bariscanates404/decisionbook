// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract ...`, the person's verbs at their own terminal: this device's key, this repository's trust anchor, a revision of
// a contract a module here provides, a consumer's pin. Each writes its file whole (and .gitattributes' line once) and commits nothing; the
// private key is never said, traced or copied; a pin is written only for the bytes and revision named, read and verified here.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, person: { typedFor }, source: { FORMS, ON_DISK, originOwner }, hash, text: { lines: { filled } },
 canonical: { canonical } } = require('@atlasbound/kit');
const { WORDS, shortOf } = require('../contracts/codes.cjs');
const { VERIFIED, readingOf } = require('../contracts/reading.cjs');
const { isPlainName, secondOf, unreadFail, trustAsked, anchorWith, anchorWithAll, trustNeeded, signerPolicy, headRecord,
  revisionSigned, grownText, revisionSame, saysAlready, publishedAs, providedFile, acceptAsked, pinAsked,
  acceptedAs } = require('../contracts/signing.cjs');
const { personOf, hereAdd } = require('./here.cjs');
const { files: { yes: YES }, rows: { yes: KIND } } = require('../contracts/home.json');
const { pinsHere, placeAsked, createReader, AS_DATA } = require('./relied.cjs');
const { keepExact, treatyWrite } = require('./attributes.cjs');
const { signerHere } = require('./devicekey.cjs');
const { anchorHere, EMPTY } = require('./trustlist.cjs');
const { openedSigner } = require('./keyopen.cjs');
const { cardToSign } = require('./contractcards.cjs');
const { relayedAt, relayedRead } = require('./relayed.cjs');

const { LAYOUT } = treaty;

/** The organisation a contract's first revision signs -> { organisation (null: none to sign), onDisk }: the account the origin's address
 * names. A path on disk names none (its parent folder is no organisation): the repository's own name stands for it (`onDisk`), said so. */
function organisationOf(origin) {
  const [name] = ON_DISK.test(String(origin)) ? String(origin).replaceAll('\\', '/').split('/').filter(Boolean).slice(-1) : [];
  const onDisk = name !== undefined && (name.endsWith('.git') ? name.slice(0, -'.git'.length) : name);
  return { organisation: originOwner(origin) || onDisk || null, onDisk };
}

/** The anchor `held` with what `asked` adds -> { trust, keys: the seats' keys added }: a key or a policy as typed, or each signer and
 * policy of the copy Team relayed here of the file at the link `asked.source`, only where its keys are exactly the ones the person typed
 * from their provider (contract-key-other), none joins a seat the anchor holds with other keys (contract-seat-held), the file verifies
 * under them alone and they are exactly what its records need (else the reading's refusal, or contract-record-refused, signers-other).
 * The keys come from the provider, never from the courier; nothing is written on a refusal. */
function anchorAsked(io, held, asked) {
  if (!asked.source) return { trust: anchorWith(held, asked), keys: asked.key && !asked.remove ? [asked] : [] };
  const copy = relayedAt(io.home, placeAsked({ source: asked.source })) ?? { code: 'contract-copy-missing' };
  if (!copy.bytes) throw unreadFail(copy, typedFor(io));
  if (canonical(copy.signers.map((one) => one.key).sort()) !== canonical([...new Set(asked.keys)].sort())) {
    throw unreadFail({ code: 'contract-key-other', why: copy.signers.map((one) => one.seat).join(',') });
  }
  const joins = copy.signers.find(({ seat, key }) => held.seats[seat] && !held.seats[seat].keys.includes(key));
  if (joins) throw unreadFail({ code: 'contract-seat-held', why: joins.seat }, typedFor(io));
  const read = relayedRead(copy);
  if (read.code !== VERIFIED) throw unreadFail(read, typedFor(io));
  const needed = trustNeeded(String(copy.bytes), anchorWithAll(EMPTY, copy));
  if (canonical(needed) !== canonical({ signers: copy.signers, policies: copy.policies })) {
    throw unreadFail({ code: treaty.READ.refused, why: 'signers-other' });
  }
  return { trust: anchorWithAll(held, copy), keys: copy.signers };
}

async function contractTrust({ flags }, io) {
  const asked = trustAsked(flags);
  if (!asked) throw fail('plan-args', WORDS.usage.contractTrust);
  const { trust, keys } = anchorAsked(io, anchorHere(io), asked);
  treatyWrite(io, LAYOUT.trust, `${JSON.stringify(trust, null, 2)}\n`);
  for (const { seat, key } of keys) hereAdd(io, YES, { kind: KIND.trust, seat, key }); // trusted here (contracttrust)
  const out = { code: 'contract-trust-kept', seats: Object.keys(trust.seats).length, policies: trust.policies.length,
    added: keys.map(({ seat, kind, key }) => ({ seat, kind, key })) };
  return { out, code: out.code, n: {} };
}

/** What a publish was asked: the module, the contract, its file, and of the card in the person's own file that `--terms` names (one
 * this module provides, steps/contractcards) the terms and the level. */
function publishAsked({ rest: [module, contract], flags }, io) {
  const file = String(flags.path ?? providedFile({ module, contract }));
  const typed = [module, contract].every(isPlainName) && FORMS.recordsPath.test(file) && typeof flags.terms === 'string';
  if (!typed) throw fail('plan-args', WORDS.usage.contractPublish);
  const { terms, level } = cardToSign(io, flags.terms, { module, contract });
  return { module, contract, file, terms, level, name: String(flags.name ?? contract) };
}
/** This repository's trust anchor, which must vouch for the policy the signer's records carry: { trust, policy: its address }. */
function vouchedHere(io, seat, module) {
  const trust = anchorHere(io);
  const policy = hash.address(signerPolicy(seat, module));
  const vouch = `decisionbook contract trust --policy ${policy}`;
  if (!trust.policies.includes(policy)) throw Object.assign(fail('contract-policy-untrusted', WORDS.contract.unvouched), { routes: [typedFor(io)(vouch)] });
  return { trust, policy };
}
/** The contract file as it stands, which must read as verified to be appended to: its text, the accepted revision a publish replaces
 * (`stood`: its address and level, both null for a new file) and that revision's record. */
function fileStanding(io, { file, contract }, trust) {
  const text = io.fs.readText(file, AS_DATA) ?? '';
  const before = text ? treaty.fileReading(Buffer.from(text, 'utf8'), trust, { contract }) : null;
  if (text.includes('\r\n')) keepExact(io); // git's checkout turned its line ends: the fix the refusal names needs the line
  if (before && before.code !== VERIFIED) {
    throw unreadFail(text.includes('\r\n') ? { ...before, next: filled(WORDS.contract.lineEnds, { file }) } : before, typedFor(io));
  }
  return { text, stood: before ?? { revision: null, level: null }, head: before ? headRecord(text, before.revision) : null };
}

async function contractPublish(args, io) {
  const asked = publishAsked(args, io);
  const keys = signerHere(io);
  const { trust, policy } = vouchedHere(io, keys.seat, asked.module);
  const { text, stood, head } = fileStanding(io, asked, trust);
  const { organisation, onDisk } = head ? { organisation: head.signed.organisation } : organisationOf(await io.git.origin());
  if (!organisation) throw unreadFail({ code: 'contract-origin-missing', why: shortOf('contract-origin-missing') });
  const opened = await openedSigner(io, keys, args.secret); // asked last: a publish that cannot be asks no passphrase
  const made = revisionSigned({ ...asked, organisation, time: secondOf(io.clock.now()), head }, opened);
  const grown = grownText(text, made.records);
  const judged = treaty.fileReading(Buffer.from(grown, 'utf8'), trust, { contract: asked.contract }); // the WHOLE file, as read
  if (judged.code !== VERIFIED) throw unreadFail(judged, typedFor(io));
  if (judged.revision !== made.address || saysAlready(stood, made.address, asked.level)) throw revisionSame(asked.file, judged.revision);
  treatyWrite(io, asked.file, grown);
  const signed = { revision: made.address, replaces: stood.revision, digest: judged.digest, policy, seat: keys.seat, key: keys.publicKey };
  const out = { ...publishedAs(asked, onDisk ? { ...signed, onDisk } : signed) }; // onDisk: the name signed, and said
  return { out, code: out.code, n: { terms: asked.terms.length } };
}

/** The terms a pin relies on at the version it is asked to hold, read and verified here as exactly the bytes and revision named: those
 * typed, else the ones it relied on that the version holds and every term added since its revision, which the accepted line must hold. */
async function termsRelied(io, asked, was) {
  const judged = await createReader(io).file(asked.source, { pin: treaty.pinOf({ ...asked, terms: asked.terms ?? [] }) });
  if (judged.code !== VERIFIED) throw unreadFail({ ...judged, next: readingOf(asked, judged, typedFor(io)).next });
  const stood = was ? judged.line.find((one) => one.revision === was.revision) : { terms: [] }; // a new pin stood on none: every term
  if (!stood) throw unreadFail({ code: 'contract-line-broken' });
  return asked.terms ?? treaty.termsMoved(stood.terms, judged.terms, was?.terms).relied.after;
}

async function contractAccept({ rest: [name], flags }, io) {
  const typed = acceptAsked(name, flags);
  const held = pinsHere(io).find((one) => one.name === name) ?? { pin: null, key: null };
  const accepted = { by: (await personOf(io)) ?? WORDS.unnamedPerson, at: secondOf(io.clock.now()) };
  const asked = { ...pinAsked(typed, held.pin, placeAsked(typed, held.pin?.source.path)), accepted };
  const pin = treaty.pinOf({ ...asked, terms: await termsRelied(io, asked, held.pin) });
  const out = acceptedAs(name, held, pin);
  // whole, or not at all: a killed run leaves the pin that was
  if (!out.unchanged) treatyWrite(io, out.file, `${JSON.stringify(pin, null, 2)}\n`);
  return { out, code: out.code, n: { terms: pin.terms.length } };
}

module.exports = { contractTrust, contractPublish, contractAccept };
