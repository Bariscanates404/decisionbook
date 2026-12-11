// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What `method` answers: the ladder (what each level runs here, and who picked it), each method here, built-in or the repository's
// own, by id, source and title; every file refused with its code and what it names; one method whole, as it runs here, with the model
// of each phase and where it comes from (`method show <id>`); and READY's lines of the method a plan runs and why it runs that one.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortOf } = require('../../contracts/codes.cjs');
const METHOD = require('../../contracts/method.json');
const { skillLines, byWords, modelsLine } = require('./method.helpers.cjs');

/** The methods here, what each level runs and the files refused; or one method as it runs here, a line per block, then its models. */
function methodText(out) {
  const listed = (out.method ? [out.method] : out.methods).map(({ id, source, method }) => filled(WORDS.methodLine, { id,
    source: WORDS.methodSources[source], title: method.title, about: method.about ? `: ${method.about}` : '' }));
  if (out.method) {
    return [...(out.file ? [`${out.file}: ${shortOf('method-added')}`] : []), ...listed, ...METHOD.blocks.filter((block) => out.method.method[block] !== undefined)
      .map((block) => `  ${block}: ${JSON.stringify(out.method.method[block])}`), modelsLine(out.method)].join('\n');
  }
  const ladder = out.ladder.map((one) => filled(WORDS.methodLadderLine, { level: WORDS.levels[one.level], by: WORDS.methodLadderBy[one.by],
    method: one.method ?? WORDS.methodLadderNone }));
  const refused = out.refused.length ? [WORDS.methodRefused, ...out.refused.map((one) => filled(WORDS.methodRefusedLine, one))] : [];
  return [WORDS.methodLadder, ...ladder, WORDS.methodList, ...listed, filled(WORDS.methodModelHere, { model: out.model ?? METHOD.models[0],
    from: WORDS.methodModelsFrom[out.model ? 'policy' : 'default'] }), ...refused, WORDS.methodShow].join('\n');
}

/** `method check <file>`: each refusal with its code; or that the one validator takes it, the method as it resolves with its models, its
 * skills and its browser proof before close. */
function methodCheckText({ checked, refused, method }) {
  if (!method) return [filled(WORDS.methodCheckRefused, { file: checked }), ...refused.map((one) => `  ${one.code}: ${one.what}`)].join('\n');
  return [filled(WORDS.methodChecked, { file: checked, id: method.id }), methodText({ method }), ...skillLines(method),
    filled(WORDS.methodBrowser, { word: WORDS.methodBrowserWords[method.method.done.browser ?? 'off'] })].join('\n');
}

/** Why a READY plan's method moved: the one it was made READY on, and the one it runs now with who picked it; one that does not
 * resolve here with why it does not (its refusal's code and what it names). */
const methodMovedWhy = (v) => filled(v.method.refusal ? WORDS.methodUnresolvedWhy : WORDS.methodMovedWhy, {
  now: v.method.id ?? WORDS.methodNone, was: v.ready.method ?? WORDS.methodNone,
  by: byWords(v.method.by, { glob: v.method.glob, level: v.level.level }), why: (v.method.refusal ?? []).join(': ') });

// which method a plan runs and who picked it, then the models it runs on
const pickedLines = (method, level) => [filled(WORDS.readyMethod, { id: method.id, by: byWords(method.by, { glob: method.glob, level }),
  about: method.method.about ?? method.method.title }), modelsLine(method)];
/** The READY answer's lines of the method the plan (at `level`) runs: which, and who picked it (its level, the policy, the person's
 * words), the models it runs on and where they come from, then its review steps that run on some plans only (`whens`, core/review
 * whenLines). A plan whose level picks none is told so in plain words; a plan read alone (no method resolved here) says nothing. */
function readyMethodLines(method, whens, level) {
  if (!method?.method) return method?.id === null ? [filled(WORDS.readyNoMethod, { by: byWords(method.by, { level }) })] : [];
  const { build, session, carry } = method.method;
  return [...pickedLines(method, level), filled(WORDS.readyNext[session.clear], { model: build.model,
    effort: build.effort ?? '', floor: build.floor, carry: carry.length ? WORDS.readyCarries : '' }), ...skillLines(method),
    ...(method.method.tests.mode === 'written' ? [filled(WORDS.readyTestsFirst, { scope: JSON.stringify(method.method.tests.scope ?? 'all') })] : []),
    ...(whens ?? [])];
}
/** Why an edit waits for the build skill: which skill, and how the session loads it. */
const skillUnloadedWhy = (v) => filled(WORDS.skillUnloadedWhy, { id: v.method.id, name: v.method.method.build.skill.name });
/** Why an edit waits for the bug hunt's skill: the plan, the skill, and how the session loads it before writing. */
const huntUnloadedWhy = (v, skill) => filled(WORDS.bugHuntSkillUnloaded, { id: v.id, skill });
/** Why an edit under a READY plan is refused on this session's model: what it runs, what the method builds on. */
const modelBelowWhy = (v, model) => filled(WORDS.modelBelowWhy, { family: model.family, id: v.method.id,
  floor: v.method.method.build.floor, model: v.method.method.build.model });

/** The plan's first answer: the model and effort its method plans on, and the skill it plans with; none where it runs none here. */
const planStartLines = (method) => (method?.method ? [filled(WORDS.planOn, { id: method.id, model: method.method.plan.model,
  effort: method.method.plan.effort ?? '', skill: method.method.plan.skill ? filled(WORDS.planSkill, method.method.plan.skill) : '' })] : []);

module.exports = { planStartLines, methodText, methodCheckText, methodMovedWhy, readyMethodLines, modelBelowWhy, skillUnloadedWhy,
  huntUnloadedWhy };
