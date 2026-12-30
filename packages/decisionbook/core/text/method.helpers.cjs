// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/text/method's helper module: the lines of the skills a method names, who picked a method and the models it runs on, which
// READY and the method verbs both say.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../../contracts/codes.cjs');
const { phaseSaid } = require('../method.cjs');

/** The skills a method names (as the reader found them), each at its phase, where it was found, and whether a gate waits for it. */
const skillLines = (method) => (method.skills ?? []).map((one) => filled(WORDS.skillLine, { phase: phaseSaid(one), name: one.name,
  found: WORDS.skillFound[one.found], required: one.required ? WORDS.skillRequired[one.phase] : '' }));

/** Who picked a method, in words: the person, a path rule (its glob), the policy's levels or its default, the ladder (the plan's level). */
const byWords = (by, { glob = '', level = '' } = {}) => filled(WORDS.methodBy[by], { glob, level: WORDS.levels[level] ?? '' });
/** The model each phase of a method runs on (plan, build, each agent's review step) and where they come from: the built-in's own, the
 * policy's method.model, or the repository's own method file. */
const modelsLine = ({ method, models }) => filled(WORDS.methodModels, { from: WORDS.methodModelsFrom[models],
  phases: [`plan ${method.plan.model}`, `build ${method.build.model}`, ...method.review.map((step, i) => [i + 1, step])
    .filter(([, step]) => step.model).map(([place, step]) => `review ${place} ${step.model}`)].join(', ') });

module.exports = { skillLines, byWords, modelsLine };
