// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whose key counts, and until where, pure. The trust anchor says which keys speak for which seat BEFORE the first record. From then on
// membership is records in the same history: a seat gains a key, a seat retires a key, said by an administrator the anchor names. The walk
// of the history carries the membership from place to place, so every record is judged against the keys that count WHERE IT STANDS: a key
// signs what stands before its retirement, for ever, and nothing after it.
// Nothing here reads a time, and no earlier record is ever judged again.
const { own, refusalOn, recordBody } = require('../contracts/helpers.cjs');

/** The membership before the first record: each seat of the anchor with its keys, none retired yet. */
const seatsAtStart = (trust) => Object.fromEntries(Object.entries(trust.seats)
  .map(([id, { kind, keys }]) => [id, { kind, keys: [...keys], retired: [] }]));

/** Was this key ever a seat's, held or retired? A key is one seat's, once: it never moves to another seat and never comes back. */
const everHeld = (seats, key) => Object.values(seats).some((seat) => seat.keys.includes(key) || seat.retired.includes(key));

/** A membership record at its place: null, or why it does not follow from the membership before it. */
function membershipRefusal(record, seats) {
  const { change, seat: id, kind, key } = recordBody(record);
  const seat = own(seats, id);
  if (seat && seat.kind !== kind) return refusalOn('membership-unfounded', 'body.kind');
  const founded = change === 'gains' ? !everHeld(seats, key) : Boolean(seat?.keys.includes(key));
  return founded ? null : refusalOn('membership-unfounded', 'body.key');
}

/** The membership after a membership record that stands: its seat with the key gained, or moved from held to retired. Every other seat is
 * untouched. */
function seatsAfter(seats, record) {
  const { change, seat: id, kind, key } = recordBody(record);
  const { keys, retired } = own(seats, id) || { keys: [], retired: [] };
  const seat = change === 'gains' ? { kind, keys: [...keys, key], retired } : { kind, keys: keys.filter((held) => held !== key), retired: [...retired, key] };
  return { ...seats, [id]: seat };
}

module.exports = { seatsAtStart, membershipRefusal, seatsAfter };
