// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The seams of a plan's work as they are said (core/seam): by `seams <id>`, and in the bug hunt's pack, each seam that fired with
// where (the first few) and the lenses it makes mandatory, then the files a person sees, or none.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../../contracts/codes.cjs');

const hitsOf = (hits, shown) => `${hits.slice(0, shown).join(', ')}${hits.length > shown ? filled(WORDS.seamMore, { n: hits.length - shown }) : ''}`;

/** The lines of the seams that fired (none: one line saying so), then the user-visible files. */
const seamLines = (o) => [...o.seams.filter((one) => one.hits.length)
  .map((one) => filled(WORDS.reviewSeam, { seam: one.seam, hits: hitsOf(one.hits, o.shown), lenses: one.lenses.join(', ') })),
...(o.seams.some((one) => one.hits.length) ? [] : [WORDS.reviewSeamNone]),
o.ui.length ? filled(WORDS.reviewUi, { files: o.ui.join(', ') }) : WORDS.reviewUiNone];

/** `seams <id>`: what was read, the lenses every hunt runs, then the seam lines. */
const seamsText = (o) => [filled(WORDS.seamsHead, { id: o.id, from: WORDS.seamsFrom[o.from] }), filled(WORDS.seamsBase, { lenses: o.base.join(', ') }),
  ...seamLines(o)].join('\n');

module.exports = { seamLines, seamsText };
