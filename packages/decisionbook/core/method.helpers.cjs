// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/method's helper module, the pieces more than one of its judgements reads: a JSON object that is no list, a text of one line
// within its bound, a family below the floor, the floor a raise must reach, a method's blocks, THE one judgement of a block of named
// fields (each field closed, its value one of its kind), who picks a plan's method (its words, a path rule, its level: the ladder), and
// a method with one model laid over its model fields.
const { text: { secrets, lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const METHOD = require('../contracts/method.json');
const { method: BOUND } = require('../contracts/bounds.json');
const { RUBRIC } = require('../contracts/rubric.cjs');
const { isLive, isTheirs } = require('../contracts/line.cjs');
const { anyOverlap } = require('../base/glob.cjs');
const { scopeOf } = require('./fold.cjs');

const isMapLike = (value) => typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
/** A refusal of `value` at `place` that is none of `list`. */
const notOneOf = (place, value, list) => ['method-value-unknown', `${place} is ${JSON.stringify(value)}; it takes one of: ${list.join(', ')}`];
/** A text of one line, not blank, within `max` characters, that kit's secret reader would not clip. */
const oneLine = (value, max) => typeof value === 'string' && value.trim() !== '' && !/[\r\n]/u.test(value) && [...value].length <= max
  && !secrets.find(value).length;
/** A family's rank (contracts/method `families`, lowest first); unread: -1. */
const rankOf = (family) => METHOD.families.indexOf(family);
/** A family read that ranks below the floor no method builds or reviews under. */
const belowFloor = (family) => rankOf(family) >= 0 && rankOf(family) < rankOf(METHOD.floor);
/** The count a raise of `row` must reach at `level`: the rubric's floor there, else its note, else one. */
const raiseFloor = (row, level, rubric = RUBRIC.find((one) => one.id === row)) => rubric.floor[level] ?? rubric.note?.[level] ?? 1;
/** A method's blocks alone: what it does, without its id, title, about or what it extends. */
const methodBlocks = (method) => Object.fromEntries(Object.entries(method).filter(([key]) => METHOD.blocks.includes(key)));
const LISTS = { family: METHOD.families, effort: METHOD.efforts, step: Object.keys(METHOD.reviewSteps) };
const SKILL = new RegExp(METHOD.skill, 'u');

const KINDS = {
  // a whole number from 1 to its bound (bounds.json method rounds, runs), else refused with the list it takes
  ...Object.fromEntries(['rounds', 'runs'].map((kind) => [kind, (place, value) => (Number.isInteger(value) && value >= 1 && value <= BOUND[kind]
    ? null : notOneOf(place, value, Array.from({ length: BOUND[kind] }, (_, i) => String(i + 1))))])),
  scope: (place, value) => {
    const [word, list] = isMapLike(value) && Object.keys(value).length === 1 ? Object.entries(value)[0] : [];
    const listed = METHOD.scope.includes(word) && Array.isArray(list) && list.length > 0
      && list.every((one) => oneLine(one, BOUND.command));
    return value === 'all' || listed ? null : notOneOf(place, value, ['"all"', ...METHOD.scope.map((one) => `{"${one}":[...]}`)]);
  },
  skill: (place, value) => (isMapLike(value) && SKILL.test(String(value.name)) && Object.keys(value).every((key) => ['name', 'required']
    .includes(key)) && ['undefined', 'boolean'].includes(typeof value.required) ? null
    : notOneOf(place, value, ['{"name": "<skill or plugin:skill>", "required": true|false}'])),
  commands: (place, value) => (Array.isArray(value) && value.length <= BOUND.also
    && value.every((one) => oneLine(one, BOUND.command)) ? null
    : ['method-command-invalid', `${place}: at most ${BOUND.also} commands, each one line of at most ${BOUND.command} characters`]),
};
const fieldProblem = (place, kind, value) => {
  if (Array.isArray(kind)) return kind.includes(value) ? null : notOneOf(place, value, kind);
  return LISTS[kind] ? (LISTS[kind].includes(value) ? null : notOneOf(place, value, LISTS[kind])) : KINDS[kind](place, value);
};
/** A block of named fields (`block`'s in contracts/method, at `place`): no other field, each required one there, each value one of its
 * kind. -> [[code, what], ...] */
function fieldsProblems(place, block, value) {
  if (!isMapLike(value)) return [['method-invalid', `${place} is no object`]];
  const fields = METHOD.fields[block];
  return [...Object.keys(value).filter((key) => !Object.hasOwn(fields, key))
    .map((key) => ['method-block-unknown', `"${place}.${key}" is no field of ${block}; its fields are: ${Object.keys(fields).join(', ')}`]),
  ...METHOD.required[block].filter((key) => value[key] === undefined).map((key) => ['method-invalid', `${place} needs ${key}`]),
  ...Object.entries(value).filter(([key]) => Object.hasOwn(fields, key))
    .map(([key, one]) => fieldProblem(`${place}.${key}`, fields[key], one)).filter(Boolean)];
}

/** The method a level picks where no plan's own words or path rule do, in one order: the policy's `levels`, its `default`, the ladder
 * (contracts/method `ladder`: a small fix picks none). -> [id | null, by: levels | default | ladder] */
const levelPicked = ({ default: fallback, levels }, level) => [[levels?.[level], 'levels'], [fallback, 'default']].find(([one]) => one)
  ?? [METHOD.ladder[level], 'ladder'];
/** Who picks a plan's method, in one order: the person's own live decision keyed contracts/method `pick`, the first of the policy's
 * `paths` rules whose glob meets a planned path, then what its level picks (levelPicked). -> { id, by, pick, rule } */
function methodPicked(policy, view) {
  const pick = view.decisions.find((d) => d.key === METHOD.pick && isLive(d) && isTheirs(d));
  const rule = (policy.paths ?? []).find((one) => anyOverlap([one.glob], scopeOf(view)));
  const [id, by] = [[pick?.value, 'pick'], [rule?.method, 'path']].find(([one]) => one) ?? levelPicked(policy, view.level.level);
  return { id, by, pick, rule };
}

/** An id of an earlier version (contracts/method `gone`) is refused by name with the names that took its place, never mapped. */
const goneProblem = (id) => (METHOD.gone.includes(id) ? ['method-renamed', filled(WORDS.methodGone, { id })] : null);
/** `method` with the family `model` on every model field it holds: its plan, its build, each agent's review step. The build floor stays. */
const withModel = (method, model) => ({ ...method, plan: { ...method.plan, model }, build: { ...method.build, model },
  review: method.review.map((step) => (step.model === undefined ? step : { ...step, model })) });

module.exports = { isMapLike, notOneOf, oneLine, rankOf, belowFloor, raiseFloor, methodBlocks, fieldsProblems, levelPicked, methodPicked,
  withModel, goneProblem };
