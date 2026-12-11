// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. G1, a finding kept the moment it is found: every FINDING of a hunt's or an end-to-end agent's answer names the bug record its
// plan keeps for it (`bug:<id>` in its proof), so no finding lives only in an answer's text; the close of a plan asks the same of each
// finding its hunt's passes kept. Refused with 'finding-unrecorded'.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { bugIdsIn } = require('../contracts/bug.cjs');

const W = WORDS.bug.gate;
const NAMES = 'bug:'; // how a proof names its record: this word, then the finding's id

/** The bug id a finding's proof names (a word that starts `bug:<id>`); none: null. */
const bugNamed = (text) => String(text ?? '').split(/\s+/u).filter((word) => word.startsWith(NAMES))
  .map((word) => bugIdsIn(word).find((id) => word.startsWith(`${NAMES}${id}`))).find(Boolean) ?? null;

/** Every finding of `findings` (each { at, bug? }) that names no bug record `known` holds (the ids of plan `plan`'s findings), in words;
 * [] when each is kept. */
const findingsUnkept = (findings, known, plan) => findings.filter((one) => !one.bug || !known.has(one.bug))
  .map((one) => (one.bug ? filled(W.unknownBug, { at: one.at, bug: one.bug, plan }) : filled(W.unrecorded, { at: one.at, plan })));

/** The findings the hunt's passes of `view` kept that name no bug record (`known`: its findings' ids), each as the close says it. */
const unrecordedAtClose = (view, known) => view.reviews.flatMap((one) => one.hunt?.findings ?? [])
  .filter((one) => !one.bug || !known.has(one.bug)).map((one) => filled(W.closeUnrecorded, { at: one.at }));

module.exports = { bugNamed, findingsUnkept, unrecordedAtClose };
