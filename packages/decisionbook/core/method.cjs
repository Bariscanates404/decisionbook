// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A development method (decisionbook-method/1, contracts/method.json): ONE validator for every file, a built-in's as a
// repository's; the catalog of the files read, each refused with its code and what it names, or resolved over the method it extends
// (whole blocks, one level within a source; a built-in is taken resolved) with the digest of what it does (its blocks: a title or an id
// is no change of method); the one order that picks a plan's method, and whether a READY plan's method moved since READY bound it.
const { hash: { sha256 }, canonical: { canonical }, text: { secrets } } = require('@atlasbound/kit');
const METHOD = require('../contracts/method.json');
const { method: BOUND } = require('../contracts/bounds.json');
const { LEVELS } = require('../contracts/rubric.cjs');
const { globCovers } = require('../base/glob.cjs');
const { isMapLike, notOneOf, oneLine, rankOf, belowFloor, raiseFloor, methodBlocks, fieldsProblems,
  methodPicked } = require('./method.helpers.cjs');
const { skipOf, stepsRun } = require('./review.helpers.cjs');

const ID = new RegExp(METHOD.id, 'u');
const BUILT_IN = 'built-in';

// one review step: an agent's names its model (sonnet or above), a person's names none of the agent's fields
function reviewProblems(entry, i) {
  const place = `review.${i}`;
  const own = fieldsProblems(place, 'review', entry);
  if (own.length || entry.by === 'person') {
    return [...own, ...(isMapLike(entry) && entry.by === 'person' ? METHOD.agentOnly.filter((key) => entry[key] !== undefined)
      .map((key) => ['method-value-unknown', `${place}.${key}: a person's review names no ${key}`]) : [])];
  }
  if (entry.model === undefined) return [['method-invalid', `${place} needs model`]];
  if (entry.step === METHOD.bugHunt.step.step && entry.skill?.required === false) {
    return [['method-value-unknown', `${place}.skill.required is false: a bug-hunt step's skill is always required`]];
  }
  return belowFloor(entry.model) ? [['method-floor-low', `${place}.model is ${entry.model}`]] : [];
}

// a raise of one row at each level it names: at least its floor there, at most the cap
const raised = (row, levels) => Object.entries(levels).map(([level, n]) => {
  if (!LEVELS.includes(level)) return notOneOf(`ready.raise.${row}`, level, LEVELS);
  const least = raiseFloor(row, level);
  if (!Number.isInteger(n) || n < least) return ['method-raise-lower', `ready.raise.${row}.${level} is ${n}: at least ${least}`];
  return n > BOUND.raiseCap ? ['method-raise-cap', `ready.raise.${row}.${level} is ${n}: at most ${BOUND.raiseCap}`] : null;
}).filter(Boolean);

const BLOCKS = {
  carry: (value) => (Array.isArray(value) && new Set(value).size === value.length && value.every((one) => METHOD.carry.includes(one)) ? []
    : [notOneOf('carry', value, METHOD.carry.map((one) => `[${JSON.stringify(one)}]`))]),
  ready: (value) => {
    const raise = isMapLike(value) && Object.keys(value).length === 1 ? value.raise : undefined;
    if (!isMapLike(raise)) return [['method-block-unknown', 'ready takes one field, raise: {"<row>": {"<level>": n}}']];
    return Object.entries(raise).flatMap(([row, levels]) => {
      if (!METHOD.raise.rows.includes(row)) return [notOneOf('ready.raise', row, METHOD.raise.rows)];
      return isMapLike(levels) ? raised(row, levels) : [['method-invalid', `ready.raise.${row} is no object`]];
    });
  },
  review: (value) => (Array.isArray(value) && value.length <= BOUND.reviews ? value.flatMap(reviewProblems)
    : [['method-invalid', `review is a list of at most ${BOUND.reviews} steps`]]),
};
const blockProblems = (name, value) => (BLOCKS[name] ? BLOCKS[name](value) : fieldsProblems(name, name, value));

// the builder never ranks below the floor, nor below its own gate's
function buildProblems({ build }) {
  if (!isMapLike(build)) return [];
  return [...['model', 'floor'].filter((key) => belowFloor(build[key])).map((key) => ['method-floor-low', `build.${key} is ${build[key]}`]),
    ...(rankOf(build.model) >= 0 && rankOf(build.model) < rankOf(build.floor)
      ? [['method-floor-low', `build.model ${build.model} is below build.floor ${build.floor}`]] : [])];
}

function headProblems(value) {
  const schema = value.schema === METHOD.schema ? [] : [['method-invalid', typeof value.schema === 'string'
    ? `schema ${JSON.stringify(value.schema).slice(0, 80)}: a version this one cannot read` : 'no "schema": "decisionbook-method/1"']];
  // a text of the head: refused as a secret by its field, else as no line within its bound
  const texts = [['title', BOUND.title], ['about', BOUND.about]].filter(([field]) => field === 'title' || value[field] !== undefined)
    .filter(([field, max]) => !oneLine(value[field], max)).map(([field, max]) => (secrets.find(String(value[field])).length
      ? ['record-secret', field] : ['method-invalid', `${field} is one line of at most ${max} characters`]));
  return [...schema, ...(ID.test(String(value.id ?? '')) ? [] : [['method-invalid', `id must match ${METHOD.id}`]]), ...texts,
    ...(value.extends === undefined || ID.test(String(value.extends)) ? [] : [['method-extends-unknown', String(value.extends).slice(0, 80)]])];
}

/** Every reason `value` is no decisionbook-method/1 file, in one pass: [[code, what], ...]; none: []. */
function methodProblems(value) {
  if (!isMapLike(value)) return [['method-invalid', 'not a JSON object']];
  const stray = Object.keys(value).filter((key) => !METHOD.head.includes(key) && !METHOD.blocks.includes(key))
    .map((key) => ['method-block-unknown', `"${key}" is no block of a method; the blocks are: ${METHOD.blocks.join(', ')}`]);
  const blocks = METHOD.blocks.filter((name) => value[name] !== undefined).flatMap((name) => blockProblems(name, value[name]));
  return [...headProblems(value), ...stray, ...blocks, ...buildProblems(value)];
}

// why `file` extends nothing it may: an id no method of its source or a built-in holds, or one of its source that extends another of it
function extendsProblem(file, byId) {
  const base = byId.get(file.value.extends);
  if (!base || (base.source !== file.source && base.source !== BUILT_IN)) return ['method-extends-unknown', file.value.extends];
  const chained = base.source === file.source && byId.get(base.value.extends)?.source === file.source;
  return chained ? ['method-extends-chain', `${file.value.extends} extends ${base.value.extends}`] : null;
}

/** The methods of the files read (`files`: [{ file, source: built-in | repository, value }]; a file that did not read as JSON has no
 * value): each refused with its code and what it names, or resolved over the method it extends with the digest of what it does.
 * A repository's file may not take a built-in's id, two files of one id are both refused, and a method extends a built-in (taken
 * resolved) or one of its own source that extends none of it. -> { methods: { [id]: { id, source, file, method, digest } }, refused } */
function methodCatalog(files) {
  const refused = [];
  const out = (file) => (problem) => refused.push({ file: file.file, code: problem[0], what: problem[1] });
  const sound = files.filter((file) => {
    const problems = file.value === undefined ? [['method-invalid', 'not JSON']] : methodProblems(file.value);
    problems.forEach(out(file));
    return !problems.length;
  });
  const builtIns = new Set(sound.filter((file) => file.source === BUILT_IN).map((file) => file.value.id));
  const taken = (file) => file.source !== BUILT_IN
    && (builtIns.has(file.value.id) || sound.filter((one) => one.value.id === file.value.id).length > 1);
  sound.filter(taken).forEach((file) => out(file)(['method-id-taken', file.value.id]));
  const byId = new Map(sound.filter((file) => !taken(file)).map((file) => [file.value.id, file]));
  // -> the method `file` resolves to, or [code, what] where it resolves to none
  const resolve = (file) => {
    const problem = file.value.extends === undefined ? null : extendsProblem(file, byId);
    const base = file.value.extends === undefined ? {} : !problem && resolve(byId.get(file.value.extends));
    if (problem || Array.isArray(base)) return problem ?? ['method-extends-unknown', `${file.value.extends}: ${base[1]}`];
    const method = { ...methodBlocks(base), ...file.value };
    delete method.extends;
    const missing = METHOD.needs.find((name) => method[name] === undefined);
    return missing ? ['method-invalid', `holds no ${missing} block and extends no method that does`] : method;
  };
  const methods = {};
  byId.forEach((file, id) => {
    const method = resolve(file);
    if (Array.isArray(method)) out(file)(method);
    else methods[id] = { id, source: file.source, file: file.file, method, digest: sha256(canonical(methodBlocks(method))) };
  });
  return { methods, refused };
}

// a required skill of a method that is found nowhere it can be looked for: `<phase>: <name>`, else none
const skillMissing = (skills) => skills.filter((one) => one.required && one.found === 'missing').map((one) => `${one.phase}: ${one.name}`)
  .join(', ');

const HUNT = METHOD.bugHunt.step.step;
/** `method` as the repository's bug-hunt switch lays it over (contracts/method bugHunt; `word`: the policy's method.bugHunt): off takes
 * every bug-hunt step away; a word gives the method's own bug-hunt step that `when`, or adds the product's step with it; none set keeps
 * the method's own step as written, else adds the product's with the default. A bug-hunt step's skill is the team's own it names, else
 * the product's, and always required. -> { method, hunt: { word, from: policy | method | default } } */
function withBugHunt(method, word) {
  const { words, default: fallback, skill, step: product } = METHOD.bugHunt;
  const set = words.includes(word) ? word : null;
  const own = method.review.find((one) => one.step === HUNT);
  const from = (set && 'policy') || (own && 'method') || 'default';
  if (set === 'off') return { method: { ...method, review: method.review.filter((one) => one.step !== HUNT) }, hunt: { word: set, from } };
  const hunted = (one) => ({ ...one, when: set ?? one.when ?? 'always', skill: { name: one.skill?.name ?? skill, required: true } });
  const review = own ? method.review.map((one) => (one.step === HUNT ? hunted(one) : one))
    : [...method.review, hunted({ ...product, when: fallback })];
  return { method: { ...method, review }, hunt: { word: review.find((one) => one.step === HUNT).when, from } };
}

// the skills of a method a plan runs that its phases need: plan, build, and each review step the plan runs (core/review.helpers skipOf),
// each where the reader found it
const neededSkills = (method, view, found = {}) => methodSkills(method)
  .filter((one) => !one.phase.startsWith('review ') || !skipOf(view, method.review[Number(one.phase.split(' ')[1]) - 1]))
  .map((one) => ({ ...one, found: found[one.name] ?? 'missing' }));

/** The method a plan runs, in one order code decides (the AI proposes nothing that counts): the person's own pick (their live decision
 * keyed contracts/method `pick`) unless the policy locks the choice, else the first `paths` rule whose glob meets a planned path, else
 * the policy's `default`, else the product's; it must be a method here, and one the policy's `allow` names where it names any. The
 * repository's bug-hunt switch is laid over it (withBugHunt), and READY binds the digest of what it then does.
 * -> { id, by: pick | path | default | product, glob?, digest, method, written, skills, hunt } | { id, by, refusal: [code, what] } */
// why the method `id` picked cannot run: locked, not here, not allowed, or a skill it needs found nowhere; else undefined
function refusalOfMethod({ id, pick, entry, skills }, { allow = null, lock = false }, catalog) {
  const missing = skillMissing(skills);
  return [[pick && lock, 'method-locked', id], [!entry, 'method-unknown', `${id}: ${Object.keys(catalog.methods).join(', ')}`],
    [allow && !allow.includes(id), 'method-not-allowed', `${id}: ${(allow ?? []).join(', ')}`],
    [missing, 'method-skill-missing', missing]].find(([holds]) => holds);
}

function methodOf(catalog, policy, view) {
  const { id, by, pick, rule } = methodPicked(policy ?? {}, view);
  const entry = catalog.methods[id];
  const { method, hunt } = entry ? withBugHunt(entry.method, policy?.bugHunt) : {};
  const skills = entry ? neededSkills(method, view, catalog.skillsFound) : [];
  const refusal = refusalOfMethod({ id, pick, entry, skills }, policy ?? {}, catalog);
  if (refusal) return { id, by, refusal: refusal.slice(1) };
  return { id, by, ...(by === 'path' && { glob: rule.glob }), digest: sha256(canonical(methodBlocks(method))), method,
    written: entry.method, skills, hunt };
}

/** A READY plan whose method moved since READY bound it: it resolves now to another method, to what its method no longer does, or to
 * none (a READY record of no method included). A plan read alone (no method resolved for it) moved nothing. */
const methodMoved = (v) => Boolean(v.method && v.ready)
  && (Boolean(v.method.refusal) || v.ready.method !== v.method.id || v.ready.methodDigest !== v.method.digest);

/** The READY rows a plan's method raises ({ <row>: { <level>: n } }); none where it runs no method here. */
const raiseOf = (v) => v.method?.method?.ready?.raise ?? {};
/** What a plan's method carries across /clear (contracts/method `carry`); none where it runs no method here. */
const carryOf = (v) => v.method?.method?.carry ?? [];

/** The family a model id names by its word (claude-sonnet-5-5, a gateway id that holds the word), else unread: never a guess. */
const familyOf = (model) => METHOD.families.find((family) => new RegExp(`(^|[^a-z])${family}([^a-z]|$)`, 'iu')
  .test(String(model ?? ''))) ?? 'unread';
/** Whether the session's model (`model`: { family }) ranks below the floor a plan's method builds on; unread is never below. */
const modelBelow = (v, model) => Boolean(v.method?.method) && rankOf(model.family) >= 0
  && rankOf(model.family) < rankOf(v.method.method.build.floor);

/** The skills a method names, by the phase that uses each: plan, build, review <n>. -> [{ phase, name, required }] */
const methodSkills = (method) => [['plan', method.plan], ['build', method.build], ...method.review.map((step, i) => [`review ${i + 1}`, step])]
  .filter(([, block]) => block.skill).map(([phase, block]) => ({ phase, name: block.skill.name, required: block.skill.required === true }));

/** Whether a plan's method builds with a required skill this session has not loaded (`loaded`: its names). */
const skillUnloaded = (v, loaded) => Boolean(v.method?.method?.build.skill?.required) && !loaded.includes(v.method.method.build.skill.name);
/** The skill of the bug-hunt step plan `v` runs (the team's own, else the product's), where its hunt runs; else null. */
const huntSkillOf = (v) => (v.method?.method ? stepsRun(v).find(([step]) => step.step === HUNT)?.[0].skill.name ?? null : null);
/** Whether the bug hunt runs on plan `v` and this session has not loaded its skill (`loaded`: the names the host showed loaded: a
 * Skill tool call, or the person's own /<name>; a text that names it loads nothing). */
const huntSkillUnloaded = (v, loaded) => Boolean(huntSkillOf(v)) && !loaded.includes(huntSkillOf(v));

/** Whether the plan's method asks the failing test first for `file` (tests.mode written): every file, a risk area named in its path
 * (a folder of it, or its file before the first `.`), or a glob of its own. */
function testsFirstFor(v, file) {
  const tests = v.method?.method?.tests;
  if (tests?.mode !== 'written') return false;
  if (!tests.scope || tests.scope === 'all') return true;
  const words = file.toLowerCase().split('/').map((part, i, all) => (i === all.length - 1 ? part.split('.')[0] : part));
  const { risk = [], paths = [] } = tests.scope;
  return risk.some((area) => words.includes(area.toLowerCase())) || paths.some((glob) => globCovers(glob, file));
}

// the closed words of what a method's blocks do, each with whether a method does it: what a company's own method is said as
const BLOCK_WORDS = {
  'block-carry-task': (m) => m.carry.includes('task'), 'block-carry-shapes': (m) => m.carry.includes('shapes'),
  'block-ready-raise': (m) => Boolean(m.ready), 'block-tests-written': (m) => m.tests.mode === 'written',
  'block-done-checks': (m) => m.done.proof === 'checks', 'block-done-also': (m) => Boolean(m.done.also?.length),
  'block-review-agent': (m) => m.review.some((one) => one.by === 'agent'), 'block-review-person': (m) => m.review.some((one) => one.by === 'person'),
  'block-review-two': (m) => m.review.length > 1, 'block-floor-opus': (m) => rankOf(m.build.floor) >= rankOf('opus'),
  'block-skill': (m) => [m.plan, m.build, ...m.review].some((block) => block.skill),
  'block-review-bug-hunt': (m) => m.review.some((one) => one.step === 'bug-hunt'),
  'block-review-critical': (m) => m.review.some((one) => one.when === 'critical'),
  'block-review-asked': (m) => m.review.some((one) => one.when === 'asked'),
};
/** The trace codes of the method a plan runs: a built-in's by its id; a repository's own as method-custom with the words of its blocks,
 * never its id, title or about (a name can say who the company is). None where it runs none here. */
function methodCodes(v) {
  if (!v.method?.method) return {};
  const hunt = v.method.hunt ? { [`bughunt-${v.method.hunt.word}`]: 1, [`bughunt-by-${v.method.hunt.from}`]: 1 } : {};
  if (METHOD.builtIns.includes(v.method.id)) return { [`method-${v.method.id}`]: 1, ...hunt };
  const written = v.method.written ?? v.method.method; // the blocks of the file the team wrote, never what the switch laid over it
  return { 'method-custom': 1, ...hunt, ...Object.fromEntries(Object.keys(BLOCK_WORDS).filter((word) => BLOCK_WORDS[word](written))
    .map((word) => [word, 1])) };
}

module.exports = { methodCodes, testsFirstFor, skillUnloaded, huntSkillOf, huntSkillUnloaded, methodSkills, methodCatalog, methodOf,
  withBugHunt, methodMoved, raiseOf, carryOf, familyOf, modelBelow, BUILT_IN };
