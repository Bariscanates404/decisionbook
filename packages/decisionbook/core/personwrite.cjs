// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The writes only the person may make: a policy change that takes a glob or a risk area out or leaves none readable, a file of a
// declared guarded folder, a repository's development methods.
const { canonical: { canonical }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { CONFIG, METHODS_DIR, bound } = require('../contracts/shapes.cjs');
const { policyShape, heldInPolicy, policyHeld } = require('../contracts/policy.cjs');
const { areasInForce } = require('../contracts/rubric.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { globCovers } = require('../base/glob.cjs');
const { removed } = require('./policy.cjs');

// what the policy file holds that an edit takes out only with the person's yes; the method section changes by the person alone, in any way
const GUARDS = ['protect', 'danger', 'risk', 'method'];

/** What a policy guards, as `read` reads it (contracts/policy), each row said as one: its globs, the risk areas in force under it, its
 * method section, any change of which is a section taken out; null: it does not read, so it guards nothing. */
function guardedBy(read) {
  const { held } = orRefused(() => ({ held: read() }), ({ code }) => ({ code }));
  return held ? { ...held, risk: areasInForce(held.risk).names.map((area) => filled(WORDS.riskArea, { area })),
    method: [filled(WORDS.methodPolicy, { section: canonical(held.method) })] } : null;
}
/** What an edit of the policy file takes out. A text one of whose words no reader takes still says what it was meant to guard; one that
 * the edit leaves so guards nothing from then on, so all of it is taken out. */
const takenOut = (before, after) => removed(...[() => heldInPolicy(policyShape(before)), () => policyHeld(after)].map(guardedBy), GUARDS);

const applies = (text, from, to) => text !== null && typeof from === 'string' && typeof to === 'string' && text.includes(from);
const applied = (text, { old_string: from, new_string: to, replace_all: all }) => (!applies(text, from, to) ? null
  : (all ? text.split(from).join(to) : text.replace(from, () => to)));

function afterEdit(text, tool, input) {
  if (tool === 'Write') return typeof input.content === 'string' ? input.content : null;
  const edits = { Edit: [input], MultiEdit: Array.isArray(input.edits) ? input.edits : null }[tool];
  return edits ? edits.reduce(applied, text) : null;
}

const addsOnly = (text, lowering, value = bound.jsonOrNull(text)) => value !== null && typeof value === 'object'
  && !lowering.some((word) => Object.hasOwn(value, word));

/** Why only the person may make the write of `file` (`tool`, `input`: the host's call; `text`: the policy file now), else null: a
 * repository's methods are written by their own verb alone; a policy write that takes a glob, a risk area or the method section out
 * (`gone`); in a declared guarded folder (`guard`) any write of a file that is there, and a new one that does more than add. */
function personOnly({ file, tool, input, text, guard, isThere }) {
  if (file.startsWith(`${METHODS_DIR}/`)) return { code: 'method-sealed' };
  const left = (before) => afterEdit(before, tool, input);
  if (file === CONFIG) {
    const gone = takenOut(text, left(text));
    return gone.length ? { code: 'policy-narrowed', gone } : null;
  }
  const isHeld = guard?.dir && globCovers(`${guard.dir}/**`, file) && (isThere || !addsOnly(left(null), guard.lowering));
  return isHeld ? { code: 'guarded-person' } : null;
}

module.exports = { personOnly, afterEdit };
