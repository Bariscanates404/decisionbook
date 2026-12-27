// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE reader of this repository's trust list: the anchor as treaty shapes it, or why it does not read (the file, the line it breaks at, the
// way out), in the one sentence every reader says.
const treaty = require('@atlasbound/treaty');
const { text: { lines: { filled } }, person: { typedFor } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { bound } = require('../contracts/shapes.cjs');
const { unreadFail } = require('../contracts/signing.cjs');
const { orRefused } = require('../base/refusal.cjs');

const FILE = treaty.LAYOUT.trust;
const EMPTY = Object.freeze({ seats: {}, administrators: [], policies: [] });
/** The trust list `read` hands as text -> { anchor, failed }: as treaty shapes it; where there is none (null), or it does not read, an
 * empty one and how every reading that rests on it ends (`next`: the file, the line, the way out). */
const trustIn = (read) => orRefused(() => {
  const text = read();
  return text === null ? { anchor: EMPTY, failed: { code: 'trust-missing' } } : { anchor: treaty.trustOf(bound.json(text)), failed: null };
}, ({ broken }) => {
  const at = `${FILE}${broken?.line ? ` (line ${broken.line})` : ''}`;
  return { anchor: EMPTY, failed: { code: treaty.READ.refused, why: 'trust-malformed', next: filled(WORDS.contract.trustTorn, { at, file: FILE }) } };
});
/** This repository's (a committed link never carries an outside file into it). */
const trustHere = (io) => trustIn(() => io.fs.readText(FILE, { noLink: 'symbolic' }));
/** Its anchor for a verb that stands on it: one that does not read is refused; none there is an empty one. */
function anchorHere(io) {
  const { anchor, failed } = trustHere(io);
  if (failed?.next) throw unreadFail(failed, typedFor(io));
  return anchor;
}

module.exports = { trustIn, trustHere, anchorHere, EMPTY };
