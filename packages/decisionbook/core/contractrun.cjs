// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What `contract check --run` fails on, where every bound test ran now (steps/contractrun): a bound term that is not verified
// (broken, not run because the person never confirmed it, changed, stale, bound twice), and a wire term (treaty's seven typed kinds) of
// a level-1 card with no test: a promise to the outside nobody tests. Any other term with no test is said and fails nothing.
const treaty = require('@atlasbound/treaty'); // its kinds read when a check runs: loading DecisionBook loads no vocabulary
const { STATE } = require('./contracttests.cjs');

/** Whether a term of `owners` (cards with their level and pins, terms judged on this check's runs) is one `--run` fails on. */
const runTermsFail = (owners) => owners.some((one) => one.terms.some((term) => term.state !== STATE.verified
  && (term.state !== STATE.noTest || (one.level === 1 && treaty.ENUMS.wireKind.includes(term.kind)))));

module.exports = { runTermsFail };
