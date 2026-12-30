// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What steps/recordrules' table names: a rule judged on what this step reads for it, and what a line holds that the sender did not write.
// `ask`: one record of a write (steps/recordrules).
const { shapeOf, nodeOf, isPlanLink, isLook, refOf } = require('../contracts/shapes.cjs');
const { wordGlob } = require('../base/glob.cjs');
const { ownRefused, comparedUnsaid, saidKept } = require('../core/heard.cjs');
const { isPointerTool } = require('../contracts/rubric.cjs');
const { noSuchLine, teammates } = require('../core/text/refused.cjs');
const { shapeQuoted } = require('../core/carry.cjs');
const { SHOWN } = require('../contracts/codes.cjs');
const { actedBy } = require('./heard.cjs');
const { teammateOf, standingLinesOf } = require('./teammate.cjs');
const { sourceRead, citedLine } = require('./source.cjs');

/** A record whose `<file>:<line>` names no line here (a last newline starts none). */
function uncited({ io, value: record }) {
  const code = (record.t === 'research' && record.settles && !isLook(record) && 'research-uncited')
    || (shapeOf(record) === 'Gap' && record.source && 'gap-uncited');
  if (!code) return null;
  return citedLine(io, record.source).text !== undefined ? null : [code, noSuchLine(record.source)];
}
/** A `compared` link is the person's answer to the lost item it names (core/lost), on a plan of this clone's own (a teammate clears
 * theirs), in their words (core/heard). */
async function comparedRefused({ io, write, value, evidence }) {
  if (value.rel !== 'compared') return null;
  const teammate = await teammateOf(io, write.id);
  return teammate ? teammates('compared-theirs', write.id, teammate) : comparedUnsaid(value, actedBy(evidence));
}
/** A shape stands word for word in a message the person typed in this session, or in what the product itself read at its source. */
const shapeRefused = async ({ io, value, evidence }) => (shapeQuoted(value.text, evidence.heard,
  value.source ? await sourceRead(io, value.source) : null) ? null : ['shape-unquoted', SHOWN.refused.text(value.text)]);
/** An act only the person gives (an aside, a question put off, a source left out) that is not theirs: who acts is asked for it alone. */
const ownActRefused = ({ view, value, evidence }) => ownRefused(view, value, actedBy(evidence));

/** A tool's answer sent as research is stored as a pointer to what it pointed at (contracts/rubric isPointerTool). */
const pointerOf = ({ tool, asked, answer, source }) => ({ t: 'pointer', tool, asked, answer, ...(source !== undefined && { source }) });
/** The person's words a record stands on are stored as their whole sentences. */
const withWords = ({ value, evidence }) => ({ ...value, said: saidKept(value, evidence.heard) });
/** A tool's answer as its pointer, a look with the passage the person pasted, any other as sent. */
function researchStored(ask) {
  if (isPointerTool(ask.value.tool)) return pointerOf(ask.value);
  return isLook(ask.value) && ask.value.said ? withWords(ask) : ask.value;
}
/** The `at` of each standing person line of `d`'s key in `view` (standingLinesOf), the product's stamp, never the sender's, so lines
 * written apart meet in a conflict (core/validity). -> [at] | undefined */
const revisedAt = (view, d, standing = standingLinesOf(view, d)) => (standing.length ? standing.map((o) => o.at) : undefined);
/** A plan link in the protect verb's reading (`src` is `src/**`), its `by` the gate's alone; a compared one with their words and name. */
function linkStored(ask) {
  const { value, tracked, evidence } = ask;
  if (value.rel === 'compared') return { ...withWords(ask), by: evidence.person };
  return isPlanLink(value) ? { ...value, to: refOf('file', wordGlob(nodeOf(value.to).value, tracked)), by: undefined } : value;
}

module.exports = { uncited, comparedRefused, shapeRefused, ownActRefused, withWords, revisedAt, linkStored, researchStored };
