// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE signature of a person's confirmation of a bound test, made with this device's key the trust anchor holds as a person's seat, over
// what core/contractconfirm says it covers; read back only where it verifies against such a seat over the row's own command and term.
const { errors: { fail }, person: { shortCall, personTypes }, sign } = require('@atlasbound/kit');
const { orRefused } = require('../base/refusal.cjs');
const { SIGNED_AS } = require('../core/contractconfirm.cjs');
const { signedBodyOf } = require('./contractconfirm.helpers.cjs');
const { signerHere } = require('./owner.helpers.cjs');

/** The key of a person's seat `anchor` trusts that signed `row`'s confirmation over its own command and term, or null: none did. */
function signedHere(row, anchor) {
  const held = row.confirmed;
  const seat = held && anchor.seats[held.seat];
  if (seat?.kind !== 'person') return null;
  const verifies = (publicKey) => orRefused(() => {
    sign.verify(SIGNED_AS, signedBodyOf(row, held), { signature: held.signature, publicKey }); // its refusal: this key did not make it
    return true;
  }, () => false);
  return seat.keys.find(verifies) ?? null;
}

/** This device's signer, which `anchor` must trust as a person's seat with this very key, else the refusal names the trust line. */
function signerTrusted(io, anchor) {
  const signer = signerHere(io);
  const seat = anchor.seats[signer.seat];
  if (seat?.kind === 'person' && seat.keys.includes(signer.publicKey)) return signer;
  const trusts = `decisionbook contract trust --seat ${signer.seat} --key ${signer.publicKey}`;
  throw Object.assign(fail('contract-seat-untrusted', shortCall(trusts)), { routes: [personTypes(io, trusts)] });
}
/** `row` with its confirmation signed by `signer` over the files it covers now (`now`: { contract, files }, digests read now). */
const rowSigned = (row, now, signer) => ({ ...row, confirmed: { seat: signer.seat, contract: now.contract, files: now.files,
  signature: sign.sign(SIGNED_AS, signedBodyOf(row, now), signer.privateKey) } });

module.exports = { signedHere, signerTrusted, rowSigned };
