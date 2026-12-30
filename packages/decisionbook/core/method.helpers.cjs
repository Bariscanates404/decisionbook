// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What core/method's validator is built from: a JSON object that is no list, a text of one line within its bound, a family below the
// floor, the floor a raise must reach, a method's blocks, THE one judgement of a block of named fields (each field closed, its value one of
// its kind), an id of an earlier version.
const { text: { secrets, lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const METHOD = require('../contracts/method.json');
const { method: BOUND } = require('../contracts/bounds.json');
const { RUBRIC } = require('../contracts/rubric.cjs');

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
/** The count a raise of `row` must reach at `level`: the rubric's floor there, else one. */
const raiseFloor = (row, level) => RUBRIC.find((one) => one.id === row).floor[level] ?? 1;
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


/** An id of an earlier version (contracts/method `gone`) is refused by name with the names that took its place, never mapped. */
const goneProblem = (id) => (METHOD.gone.includes(id) ? ['method-renamed', filled(WORDS.methodGone, { id })] : null);

module.exports = { isMapLike, notOneOf, oneLine, rankOf, belowFloor, raiseFloor, methodBlocks, fieldsProblems, goneProblem };
