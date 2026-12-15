// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. planIdOf(title, now: ISO time, taken: (id) -> bool, branch) -> `2026-11-04-login-times-out-3f9a` (`Çarpım` is `carpim`), `-2`
// when taken; a title with no ASCII word (Japanese: kanji have no reading without a dictionary) gives the branch's, the title stays in
// the plan. The last part comes from the start moment, so one task started the same day in two clones is two files and a clean merge.
const { text: { lines: { dayOf } }, hash: { sha256 } } = require('@atlasbound/kit');
const { asciiFolded } = require('../base/words.cjs');
function planIdOf(title, now, taken, branch) {
  const words = [title, branch ?? ''].map((text) => asciiFolded(text).replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, ''));
  return freeId(`${dayOf(now)}-${words.find(Boolean) || 'plan'}-${sha256(now).slice(0, 4)}`, taken);
}
/** `base`, or with `-2`, `-3` and on where it is `taken`. */
function freeId(base, taken) {
  let id = base;
  for (let n = 2; taken(id); n += 1) id = `${base}-${n}`;
  return id;
}
module.exports = { planIdOf, freeId };
