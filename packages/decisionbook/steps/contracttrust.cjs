// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What the trust anchor gained in a work: .treaty/trust.json at a base against the work tree, each person's key new since then that the
// person did not trust here (`contract trust`, a home row no session writes): it signs nothing until committed under the base.
const treaty = require('@atlasbound/treaty');
const { trustIn, trustHere } = require('./trustlist.cjs');
const { hereRows } = require('./here.cjs');
const { files: { yes: YES }, rows: { yes: KIND } } = require('../contracts/home.json');

/** The trust anchor since `base` (a commit; none: HEAD) -> { base, torn: why the list here does not read, changed: the work
 * tree's file differs, added: [{ seat, key }] each person's key new since, less those trusted here unless `here` is false (a base named on
 * the command line decides alone) }. */
async function trustSince(io, base = 'HEAD', { here = true } = {}) {
  const at = await io.git.fileAt(base, treaty.LAYOUT.trust);
  const { anchor: then } = trustIn(() => (at.bytes ? String(at.bytes) : null));
  const { anchor: now, failed } = trustHere(io);
  const personKeys = (anchor) => Object.entries(anchor.seats).filter(([, seat]) => seat.kind === 'person') // each person's key
    .flatMap(([name, seat]) => seat.keys.map((key) => ({ seat: name, key })));
  const own = here ? hereRows(io, YES).filter((row) => row.kind === KIND.trust) : []; // the keys the person trusted here
  const added = personKeys(now).filter((one) => ![...personKeys(then), ...own].some((was) => was.seat === one.seat && was.key === one.key));
  return { base, torn: failed?.next ?? null, changed: JSON.stringify(then) !== JSON.stringify(now), added };
}

module.exports = { trustSince };
