// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/text/gate's helper module: the sentence a refusal of what only the person may allow ends with where no one is asked.
const { text: { lines: { filled } }, person: { shortCall } } = require('@atlasbound/kit');
const { WORDS } = require('../../contracts/codes.cjs');
const { refOf } = require('../../contracts/shapes.cjs');

const YES = JSON.stringify({ t: 'confirm', by: '', said: WORDS.yesSaid });
/** The end of a refusal of `code` where the host asks nobody here (`noOne`): what lifts it in this very mode, for this `file` and `plan`;
 * else nothing. `types`: how it says a command it hands the person (kit person typedFor). */
function instead(code, { noOne, file, plan, types = shortCall }) {
  if (!noOne) return '';
  const link = JSON.stringify({ t: 'link', rel: 'plans', to: refOf('file', file), why: WORDS.linkWhy });
  const way = filled(WORDS.noOne[code], { plan, link, confirm: YES, typed: types(WORDS.theirs[code]) });
  return `. ${filled(WORDS.noOne.lead, { way })}`;
}

module.exports = { instead };
