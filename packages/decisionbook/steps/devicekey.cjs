// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// This device's key (in the person's home) as each verb that signs reads it: where it lies, whose seat it is, the key to sign with.
const { errors: { fail }, paths: { OWN_STORE }, person: { typedFor } } = require('@atlasbound/kit');
const { WORDS, ruleOf } = require('../contracts/codes.cjs');
const { device: DEVICE } = require('../contracts/home.json');
const { bound: { jsonOrNull } } = require('../contracts/shapes.cjs');

// kit's own store in the person's home; `before`: where `contract key` moves a key with no passphrase for the person to delete
const KEY = { pem: `${OWN_STORE}${DEVICE.key}`, said: `${OWN_STORE}${DEVICE.said}`, before: `${OWN_STORE}${DEVICE.before}` };

/** This device's key as said ({ seat, publicKey }), or null where none is. */
function keySaid(io) {
  const said = io.home.readText(KEY.said, { noLink: true });
  return said === null ? null : jsonOrNull(said);
}
/** This device's key with its seat, read to sign; none made yet is the refusal that says so. */
function signerHere(io) {
  const said = io.home.exists(KEY.pem) ? keySaid(io) : null;
  if (!said) throw Object.assign(fail('contract-key-missing', WORDS.contract.keyFirst), { routes: [ruleOf('contract-key-missing', typedFor(io))] });
  return { ...said, privateKey: io.home.readText(KEY.pem, { noLink: true }) };
}

module.exports = { KEY, keySaid, signerHere };
