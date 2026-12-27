// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// This device's key under the person's passphrase: `contract key` makes it locked (the passphrase, at least MIN_PASSPHRASE characters,
// typed twice at their own terminal, kept nowhere), and a signing opens it in memory with the passphrase typed again, so a program that
// reads the key file holds ciphertext only. A key with no passphrase (made before keys took one) signs nothing here; `contract key`
// moves it aside to KEY.before and makes a locked one, and says the steps that end the old key: trust the new public key, take the old
// one out of the trust list (until then any program that reads the old file still signs as the person), delete the old file, confirm
// again. `secret`: the cli's hidden question (none: no one at a terminal to ask, refused).
const { errors: { fail }, person: { personLine }, keylock, sign, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { isPlainName } = require('../contracts/signing.cjs');
const { KEY, keySaid } = require('./owner.helpers.cjs');

const MIN_PASSPHRASE = 12; // characters, as typed: the key file's cost per guess is fixed, so the passphrase's length is the strength
const ASIDE = `~/${KEY.before}`; // where an old key with no passphrase waits for the person to delete it

/** A new key's passphrase: typed twice the same, MIN_PASSPHRASE characters or more. */
async function newPassphrase(secret) {
  if (!secret) throw fail('contract-passphrase', WORDS.contract.passphraseUnasked);
  const first = await secret(WORDS.contract.passphraseNew);
  if (String(first ?? '').length < MIN_PASSPHRASE) throw fail('contract-passphrase', filled(WORDS.contract.passphraseShort, { min: MIN_PASSPHRASE }));
  if ((await secret(WORDS.contract.passphraseAgain)) !== first) throw fail('contract-passphrase', WORDS.contract.passphraseTwice);
  return first;
}

/** `signer` ({ seat, publicKey, privateKey: the file's text }) opened to sign; a key with no passphrase is refused with the steps. */
async function openedSigner(io, signer, secret) {
  if (!keylock.isLocked(signer.privateKey)) {
    const seat = signer.seat ?? '<seat>';
    throw fail('contract-key-plain', personLine(io, WORDS.contract.rekey, `decisionbook contract key --seat ${seat}`,
      { seat, old: signer.publicKey, aside: ASIDE, call: WORDS.call }));
  }
  if (!secret) throw fail('contract-passphrase', WORDS.contract.passphraseUnasked);
  return { ...signer, privateKey: keylock.unlocked(signer.privateKey, await secret(WORDS.contract.passphraseAsk)) };
}

/** A key file with no passphrase (`text`) moved to KEY.before for the person to delete, its said file gone -> { seat, publicKey }. */
function plainKeyAside(io, text, seat) {
  const old = { seat: keySaid(io)?.seat ?? seat, publicKey: sign.publicKeyOf(text) };
  io.home.rename(KEY.pem, KEY.before);
  io.home.remove(KEY.said);
  return old;
}
/** The key said here ({ seat, publicKey }), written where none is. */
function keySaidOrNew(io, fresh) {
  const held = keySaid(io);
  if (!held) io.home.writeAtomic(KEY.said, `${JSON.stringify(fresh)}\n`);
  return held ?? fresh;
}

/** A locked key made where none is or the one here (`text`) has no passphrase, that one moved aside -> { pair, made, old }. */
async function keyMade(io, text, seat, secret) {
  if (text !== null && keylock.isLocked(text)) return { pair: null, made: false, old: null };
  const pair = sign.keyPair();
  const locked = keylock.lockedWith(pair.privateKey, await newPassphrase(secret));
  const old = text === null ? null : plainKeyAside(io, text, seat);
  return { pair, old, made: io.home.createExclusive(KEY.pem, locked) !== false }; // never overwritten
}
const rekeyed = (io, said, old) => personLine(io, WORDS.contract.rekeyed, `decisionbook contract trust --seat ${said.seat} --key ${said.publicKey}`,
  { seat: said.seat, old: old.publicKey, aside: ASIDE, call: WORDS.call });

/** `contract key`: a locked key made once, or the one here said; a key with no passphrase moved aside first, its end said in steps. */
async function contractKey({ flags, secret }, io) {
  if (!isPlainName(flags.seat)) throw fail('plan-args', WORDS.usage.contractKey);
  const text = io.home.readText(KEY.pem, { noLink: true });
  const { pair, made, old } = await keyMade(io, text, flags.seat, secret);
  const publicKey = made ? pair.publicKey : await publicKeyHere(io, text, secret);
  const said = keySaidOrNew(io, { seat: old?.seat ?? flags.seat, publicKey });
  const code = made ? 'contract-key-made' : 'contract-key-held';
  return { out: { code, seat: said.seat, publicKey: said.publicKey, ...(old && { rekey: rekeyed(io, said, old) }) }, code, n: {} };
}

/** The public half of the key file's text (`text`), opened first: for a key whose said file is gone. */
const publicKeyHere = async (io, text, secret) => sign.publicKeyOf((await openedSigner(io, { privateKey: text }, secret)).privateKey);

module.exports = { openedSigner, contractKey };
