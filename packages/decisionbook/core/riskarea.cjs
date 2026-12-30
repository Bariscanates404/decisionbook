// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A risk area a person names on the spot: where their word raises a plan to critical work, which areas of it they are asked about
// once; their answer is their decision of key `risk-area.<name>`, `risky` or `ordinary`, kept with who and when, and a risky one joins the
// repository's own `risk` list (steps/written). An AI's own such decision makes nothing risky.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { areasInForce } = require('../contracts/rubric.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { isTheirs } = require('../contracts/line.cjs');
const { scopeOf } = require('./fold.cjs');
const { LEVEL_KEY } = require('./level.cjs');
const { namesOfPath, areasPlanned } = require('./patharea.cjs');

const KEY = 'risk-area.';
const ANSWERS = ['risky', 'ordinary'];
/** The areas to ask the person about once, where the `records` just written hold their word that raises plan `view`: those of its files
 * that are no risk area under the policy's `risk`, and that no answer of theirs (`decisions`: the web's) names yet. */
function areasAsked(view, records, { risk, decisions }) {
  const isRaised = records.some((one) => one.t === 'decision' && one.key === LEVEL_KEY && one.value === 'critical' && isTheirs(one));
  const { names } = areasInForce(risk);
  const answered = decisions.filter(isTheirs).map((d) => d.key);
  return isRaised ? areasPlanned(view).filter((name) => !names.includes(name) && !answered.includes(`${KEY}${name}`)) : [];
}
/** An answer about a risk area names one folder or file of the planned paths, and says one of ANSWERS. -> [code, detail] | null */
function areaRefused(view, value) {
  if (!value.key.startsWith(KEY)) return null;
  const names = scopeOf(view).flatMap(namesOfPath).map((name) => `${KEY}${name.toLowerCase()}`);
  return names.includes(value.key) && ANSWERS.includes(value.value) ? null
    : ['record-invalid', filled(WORDS.riskAreaWords, { key: value.key, names: areasPlanned(view).join(', ') })];
}
/** The areas the person's own `records` make risky from now on. */
const areasNamed = (records) => records.filter((one) => one.t === 'decision' && one.key.startsWith(KEY) && one.value === ANSWERS[0]
  && isTheirs(one)).map((one) => one.key.slice(KEY.length));

module.exports = { KEY, areasAsked, areaRefused, areasNamed };
