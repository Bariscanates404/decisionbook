// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What `method` answers: each method here, built-in or the repository's own, by id, source and title; every file refused with its
// code and what it names; and one method whole, as it resolves (`method show <id>`).
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortOf } = require('../../contracts/codes.cjs');
const METHOD = require('../../contracts/method.json');
const { skillLines } = require('./method.helpers.cjs');

/** The methods here and the files refused; or one method as it resolves, a line per block. */
function methodText(out) {
  const listed = (out.method ? [out.method] : out.methods).map(({ id, source, method }) => filled(WORDS.methodLine, { id,
    source: WORDS.methodSources[source], title: method.title, about: method.about ? `: ${method.about}` : '' }));
  if (out.method) {
    return [...(out.file ? [`${out.file}: ${shortOf('method-added')}`] : []), ...listed, ...METHOD.blocks.filter((block) => out.method.method[block] !== undefined)
      .map((block) => `  ${block}: ${JSON.stringify(out.method.method[block])}`)].join('\n');
  }
  const refused = out.refused.length ? [WORDS.methodRefused, ...out.refused.map((one) => filled(WORDS.methodRefusedLine, one))] : [];
  return [filled(WORDS.methodList, { product: METHOD.product }), ...listed, ...refused, WORDS.methodShow].join('\n');
}

/** `method check <file>`: each refusal with its code; or that the one validator takes it, the method as it resolves, its skills and its
 * browser proof before close. */
function methodCheckText({ checked, refused, method, hunt }) {
  if (!method) return [filled(WORDS.methodCheckRefused, { file: checked }), ...refused.map((one) => `  ${one.code}: ${one.what}`)].join('\n');
  return [filled(WORDS.methodChecked, { file: checked, id: method.id }), methodText({ method }), ...skillLines(method),
    filled(WORDS.methodBrowser, { word: WORDS.methodBrowserWords[method.method.done.browser ?? 'off'] }),
    ...(hunt ? [filled(WORDS.bugHuntShown, { word: WORDS.bugHuntWords[hunt.word], from: WORDS.bugHuntFrom[hunt.from] })] : [])].join('\n');
}

/** `bug-hunt`: the switch as it stands (or as the person just set it), what each method here runs under it, the READY plans it holds. */
function bugHuntText(o) {
  return [...(o.set ? [filled(WORDS.bugHuntSet, { word: o.word })] : []),
    filled(WORDS.bugHuntShown, { word: WORDS.bugHuntWords[o.word], from: WORDS.bugHuntFrom[o.from] }),
    ...o.methods.map((one) => filled(WORDS.bugHuntMethod, { id: one.id, word: one.word, from: WORDS.bugHuntFrom[one.from] })),
    ...(o.held.length ? [filled(WORDS.bugHuntHeld, { ids: o.held.join(', ') })] : [])].join('\n');
}

/** Why a READY plan's method moved: the one it was made READY on, and the one it runs now with who picked it; one that does not
 * resolve here with why it does not (its refusal's code and what it names). */
const methodMovedWhy = (v) => filled(v.method.refusal ? WORDS.methodUnresolvedWhy : WORDS.methodMovedWhy, { now: v.method.id,
  was: v.ready.method ?? WORDS.methodNone, by: filled(WORDS.methodBy[v.method.by], { glob: v.method.glob ?? '' }),
  why: (v.method.refusal ?? []).join(': ') });

/** The READY answer's line of the method the plan runs, and who picked it, then its review steps that run on some plans only (`whens`,
 * core/review whenLines); none where it runs none here. */
function readyMethodLines(method, whens) {
  if (!method?.method) return [];
  const { build, session, carry } = method.method;
  return [filled(WORDS.readyMethod, { id: method.id, by: filled(WORDS.methodBy[method.by], { glob: method.glob ?? '' }),
    about: method.method.about ?? method.method.title }), filled(WORDS.readyNext[session.clear], { model: build.model,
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
  huntUnloadedWhy, bugHuntText };
