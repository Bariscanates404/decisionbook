// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A private key under the person's passphrase, through node:crypto only: its PKCS#8 PEM sealed with AES-256-GCM under a key scrypt
// stretches from the passphrase (N 2^15, r 8, p 1, a fresh salt and nonce each time). The key file is one line of dot-separated fields:
// the format, the cost N r p, then salt, nonce, tag and ciphertext in base64url (which holds no dot). A program that reads it holds
// ciphertext; the key is opened in memory to sign and never written open. No key text, passphrase or engine message enters a refusal.
const crypto = require('node:crypto');
const { fail } = require('./errors.cjs');

const FORMAT = 'atlasbound-locked-key-1';
const COST = Object.freeze({ N: 2 ** 15, r: 8, p: 1 });
const MAXMEM = 64 * 1024 * 1024; // scrypt needs 128 N r bytes: 32 MiB at this cost
const SIZE = Object.freeze({ salt: 16, nonce: 12, key: 32 });

const stretched = (passphrase, salt, cost) => crypto.scryptSync(String(passphrase ?? ''), salt, SIZE.key, { ...cost, maxmem: MAXMEM });

/** Whether a key file's text is a locked key. */
const isLocked = (text) => typeof text === 'string' && text.startsWith(`${FORMAT}.`);

/** lockedWith(pem, passphrase) -> the plain private key `pem` sealed under `passphrase`, as the key file's text; or key-invalid. */
function lockedWith(pem, passphrase) {
  try {
    crypto.createPrivateKey({ key: pem, format: 'pem' });
  } catch (err) {
    throw fail('key-invalid', `private key: ${err.name}`); // the name only: the engine's message may quote what it read
  }
  const salt = crypto.randomBytes(SIZE.salt);
  const nonce = crypto.randomBytes(SIZE.nonce);
  const cipher = crypto.createCipheriv('aes-256-gcm', stretched(passphrase, salt, COST), nonce);
  const sealed = Buffer.concat([cipher.update(pem, 'utf8'), cipher.final()]);
  const fields = [FORMAT, COST.N, COST.r, COST.p, ...[salt, nonce, cipher.getAuthTag(), sealed].map((bytes) => bytes.toString('base64url'))];
  return `${fields.join('.')}\n`;
}

/** unlocked(text, passphrase) -> the private key as plain PEM, held in memory only; key-passphrase where the passphrase does not open
 * it, key-invalid where the text is no locked key. */
function unlocked(text, passphrase) {
  if (!isLocked(text)) throw fail('key-invalid', 'not a locked key');
  const [, N, r, p, salt, nonce, tag, sealed] = text.trim().split('.');
  const bytes = (field) => Buffer.from(String(field), 'base64url');
  try {
    const key = stretched(passphrase, bytes(salt), { N: Number(N), r: Number(r), p: Number(p) });
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, bytes(nonce)).setAuthTag(bytes(tag));
    return Buffer.concat([decipher.update(bytes(sealed)), decipher.final()]).toString('utf8');
  } catch (err) {
    throw fail('key-passphrase', err.name);
  }
}

module.exports = Object.freeze({ isLocked, lockedWith, unlocked });
