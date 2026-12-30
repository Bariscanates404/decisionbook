// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What Team does with a question this clone parked with a colleague, read from Team's own note of it (steps/host sentQuestions).
const { hash: { sha256 } } = require('@atlasbound/kit');

const SENT = ['waiting', 'answered']; // what Team notes of a question whose answer its own call brings
const isNoted = (noted, q) => noted.asked === q.to && noted.sha256 === sha256(q.text); // the same words, to the same one
/** What Team does with question `q` of plan `id`, by its own note of this clone's questions (`notes`: steps/host sentQuestions; null: it
 * sends none). `unsent`: why it could not send it as it stands, or null; `goes`: it sends it by itself and has not yet: one it refused in
 * other words goes again, one it sent in other words does not; `sent`: who has it since when, or who answered it, or null. */
function teamsNote(notes, id, q) {
  const noted = notes?.find((one) => one.plan === id && one.q === q.q);
  if (!noted) return { unsent: null, goes: Boolean(notes), sent: null };
  if (!isNoted(noted, q)) return { unsent: null, goes: noted.state === 'refused', sent: null };
  const { state, to, at, by } = noted;
  return { unsent: state === 'refused' ? noted.detail ?? noted.code : null, goes: false,
    sent: SENT.includes(state) && to ? { state, to, at, by } : null }; // Team's client of an earlier release names nobody
}

module.exports = { teamsNote };
