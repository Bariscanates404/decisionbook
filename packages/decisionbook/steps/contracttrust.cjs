// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What the trust anchor gained in a work: .treaty/trust.json at a base against the work tree, each person's key new since then that the
// person did not trust here (`contract trust`, a home row no session writes): it signs nothing until committed under the base.
const treaty = require('@atlasbound/treaty');
const { anchorOf } = require('../contracts/signing.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { anchorHere } = require('./owner.helpers.cjs');
const { hereRows } = require('./here.cjs');
const { files: { yes: YES }, rows: { yes: KIND } } = require('../contracts/home.json');

const EMPTY = Object.freeze({ seats: {}, administrators: [], policies: [] });
/** The trust anchor since `base` (a commit; none: HEAD) -> { base, changed: the work tree's file differs, added: [{ seat, key }] each
 * person's key new since, less those trusted here unless `here` is false (a base named on the command line decides alone) }. */
async function trustSince(io, base = 'HEAD', { here = true } = {}) {
  const at = await io.git.fileAt(base, treaty.LAYOUT.trust);
  const then = at.bytes ? orRefused(() => anchorOf(String(at.bytes), EMPTY), () => EMPTY) : EMPTY;
  const now = orRefused(() => anchorHere(io), () => EMPTY);
  const personKeys = (anchor) => Object.entries(anchor.seats).filter(([, seat]) => seat.kind === 'person') // each person's key
    .flatMap(([name, seat]) => seat.keys.map((key) => ({ seat: name, key })));
  const own = here ? hereRows(io, YES).filter((row) => row.kind === KIND.trust) : []; // the keys the person trusted here
  const added = personKeys(now).filter((one) => ![...personKeys(then), ...own].some((was) => was.seat === one.seat && was.key === one.key));
  return { base, changed: JSON.stringify(then) !== JSON.stringify(now), added };
}

module.exports = { trustSince };
