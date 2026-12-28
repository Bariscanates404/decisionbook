// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The published data: decisionbook-record/1, its relations, enums and shapes as data in contracts/record.json (any language can read
// it), and this module, its one door: the validator bound to it, the store's paths, and the reads a verb's words go through.
const { createValidate, errors: { fail }, text: { secrets, lines: { filled } }, host: { RESUME_PROMPT },
  person: { isAiName }, said: { lengthRead } } = require('@atlasbound/kit');
const { problemOf } = require('../base/refusal.cjs');
const { mentions } = require('../base/words.cjs');
const { isCode, WORDS, shortOf } = require('./codes.cjs');
const { LEVELS, FORKS, GAPS } = require('./rubric.cjs');
const { asList, isKeep } = require('./line.cjs');
const RECORD = require('./record.json');
const FINDINGS = require('./bug.json'); // the finding records (bug, evidence): their kinds, enums and shapes in one file of their own
const SOURCES = require('./sources.json'); // the grounding sources a team names: their products and shapes in one file of their own
const { prompt: { task: TASK_MIN } } = require('./bounds.json');

const SCHEMA = 'decisionbook-record/1';
const DIR = '.decisionbook';
const isBookFile = (key) => key.startsWith(`${DIR}/`); // a file of the store itself: a plan's records, the policy; never the work
const CONFIG = `${DIR}/config.json`;
const CARDS = Object.freeze({ folder: 'contracts', suffix: '.card.json' }); // a contract card: contracts/<module>/<contract>.card.json
const METHODS_DIR = `${DIR}/methods`; // a repository's own development methods (core/method), one file each, the person's alone
const PLAN_END = '.jsonl';
/** A plan's file in the store, by its id (`*`: every plan's); and the id a name in the store's folder holds, null where it is
 * no plan's file. */
const planFile = (id) => `${DIR}/${id}${PLAN_END}`;
const planIdAt = (name) => (name.endsWith(PLAN_END) ? name.slice(0, -PLAN_END.length) : null);
const screened = (key, value) => (typeof value === 'string' && secrets.find(value).length ? secrets.scrub(value) : value);
/** One record as one line of a store's file, stamped with its time: the one write path, each text screened for secrets. */
const storedLine = (record, at) => `${JSON.stringify({ ...record, at }, screened)}\n`;
/** A task prompt (the nudge's and the recall cards' one reading): neither a slash command nor a short reply. */
const isTaskPrompt = (text) => lengthRead(text) >= TASK_MIN && !text.startsWith('/');
/** What a prompt is, as a flag: the person's /resume-handoff (kit's one reading), a task prompt, or other. Its words decide nothing about
 * the branch's open plan: that plan is the work in progress whatever a message says, and only the person's answer sets it aside. */
const promptAs = (text) => (RESUME_PROMPT.test(text) && 'resume') || (isTaskPrompt(text) && 'task') || 'other';
/** Whether a question's text asks the AI's own leave to edit `path`, a file the plan already names (data: `leave`, each form with the file
 * in it): no fork. A question about the product's own permissions is one. */
function asksLeave(text, path) {
  const said = text.toLowerCase().replaceAll('`', '').replaceAll('"', '');
  return WORDS.leave.some((form) => WORDS.leaveVerbs.some((edit) => mentions(said, filled(form, { edit, file: path.toLowerCase() }))));
}

const RELS = Object.freeze(RECORD.rels);
const BUILT_ON = Object.freeze(RECORD.builtOn); // the rule of the one link add writes by itself (core/web builtOnOf), as data
const NODE_TYPES = ['plan', 'decision', 'file', 'test', 'issue', 'commit', 'handoff'];
// What `show <id> <field>...` may pick; id, title, state, level and branch always come, and a decision always keeps its state, scope and
// conflicts.
const FIELDS = ['why', 'goal', 'plan', 'promise', 'gaps', 'research', 'pointers', 'checks', 'items', 'decisions', 'questions',
  'assumptions', 'confirm', 'links', 'notes', 'resumes', 'sources', 'closed'];
// written by their own verb or the product only: `add` refuses them
const VERB_ONLY = ['plan', 'ready', 'closed', 'review', ...FINDINGS.types];

const ENUMS = { ...RECORD.enums, ...FINDINGS.enums, ...SOURCES.enums, t: [...RECORD.enums.t, ...FINDINGS.types], schema: [SCHEMA],
  lookState: Object.values(SOURCES.states).flat(),
  rel: Object.keys(RELS).filter((rel) => !RELS[rel].derived), level: LEVELS, gap: GAPS };
// a decision as it is sent: the stored shape without what the product writes (who recorded it, whose answer it is, the commit, the
// lines it revises), and `whose` (person, a teammate's name, assumed) in their place; an answer may leave key and why to its question
const WRITTEN = ['by', 'saidBy', 'confirmed', 'head', 'revises'];
const sentDecision = ({ t, key, value, why, said, ...rest }) => ({ t, key, value, why, whose: 'str', said,
  ...Object.fromEntries(Object.entries(rest).filter(([field]) => !WRITTEN.includes(field))) });
// a source's card as it is sent: the stored shape without what the product writes (who named it, when), and how this machine reaches it
const sentSource = (card) => ({ ...Object.fromEntries(Object.entries(card).filter(([field]) => !['by', 'at'].includes(field))), via: 'str?' });
const SHAPES = { ...RECORD.shapes, ...FINDINGS.shapes, ...SOURCES.shapes, DecisionSent: sentDecision(RECORD.shapes.decision),
  SourceSent: sentSource(SOURCES.shapes.Source) };
/** The shape a record is read by: its type's, or the variant one of its fields names (record.json variants: a step item, a run probe). */
function shapeOf(value) {
  const [field, by] = Object.hasOwn(RECORD.variants, value.t) ? RECORD.variants[value.t] : [];
  return by && Object.hasOwn(by, value[field]) ? by[value[field]] : value.t;
}
const isPlanLink = (value) => Boolean(value) && value.t === 'link' && value.rel === 'plans'; // a typed word the plan stores as its glob
/** A node reference `type:value` (plan:<id>, file:<path or glob>, decision:<key>, …), and what follows a reference's type. */
const refOf = (type, value) => `${type}:${value}`;
const refValue = (ref) => String(ref).slice(String(ref).indexOf(':') + 1);
const refIs = (type, ref) => String(ref).startsWith(refOf(type, ''));
const isLook = (value) => shapeOf(value) === 'Look'; // research of tool `source`: a look in a source the team named
const plannedPath = (link) => refValue(link.to); // a `plans` link's file or glob
const VARIANTS = Object.values(RECORD.variants).flatMap(([, by]) => Object.values(by));
const REFUSE = { ...Object.fromEntries([...ENUMS.t, 'Record', ...VARIANTS].map((name) => [name, 'record-invalid'])),
  Cited: 'research-uncited' };
/** A decision's effects are `kind:value` of a known kind, and one that answers a question names at least one, unless it only keeps. */
const effectOk = (e) => typeof e === 'string' && /^[^:]+:./.test(e) && FORKS.EFFECTS.includes(e.split(':')[0]);
const effectHolds = (v, e = v.effect ?? []) => Array.isArray(e) && !(v.answers && !e.length && !isKeep(v)) && e.every(effectOk);

const bound = createValidate({ shapes: SHAPES, enums: ENUMS, refuse: REFUSE, isCode });

/** Every key `value` holds at any depth that shape `type` does not name, as `<Shape>.<key> is not a field`. */
function strayFields(type, value) {
  const name = type.endsWith('?') ? type.slice(0, -1) : type;
  if (name.endsWith('[]')) return (Array.isArray(value) ? value : []).flatMap((one) => strayFields(name.slice(0, -2), one));
  const fields = SHAPES[name];
  if (!fields || !value || typeof value !== 'object' || Array.isArray(value)) return [];
  const odd = Object.keys(value).filter((key) => !Object.hasOwn(fields, key)).map((key) => `${name}.${key} is not a field`);
  return [...odd, ...Object.entries(fields).flatMap(([field, t]) => strayFields(t, value[field]))];
}

/** A node reference `type:value` -> { type, value }, or node-invalid. */
function nodeOf(ref) {
  const at = String(ref).indexOf(':');
  const type = String(ref).slice(0, at);
  if (at < 1 || !NODE_TYPES.includes(type) || at === String(ref).length - 1) throw fail('node-invalid', String(ref).slice(0, 80));
  return { type, value: String(ref).slice(at + 1) };
}

/** A verb's JSON word -> its value, an object or a list; plan-args names the usage when the word is missing or is neither. */
function argOf(text, usage) {
  const value = text === undefined ? null : bound.json(text, 'record-invalid');
  if (value === null || typeof value !== 'object') throw fail('plan-args', usage);
  return value;
}

/** The nodes `show` was asked for, each `<field>` or `<field>.<pick>` (a key, gap, id, q or order, else a 0-based index); a word that is no
 * field is plan-args, naming the fields. */
function fieldsAsked(words) {
  const asked = words.map((word) => ({ field: word.split('.')[0], pick: word.includes('.') ? word.slice(word.indexOf('.') + 1) : null }));
  const stray = asked.find(({ field }) => !FIELDS.includes(field) && field !== 'steps');
  if (stray !== undefined) {
    throw fail('plan-args', filled(WORDS.showTakes, { field: stray.field, fields: FIELDS.join(', ') }));
  }
  return asked;
}

/** What a look's state needs that it does not say, as its fields' names. */
function lookLacks({ state, said, ...look }) {
  const needs = SOURCES.states.answered.includes(state) ? ['asked', 'answer', ...(state === 'empty' || said ? [] : ['ref'])] : ['observed'];
  return needs.filter((field) => !look[field]);
}

// what `add` refuses beyond a type's shape, per type: [holds, code, what it names]; each judges any value, a shape problem is the shape's
// to name
const CHECKS = {
  link: [[(v) => !RELS[v.rel] || nodeOf(v.to).type === RELS[v.rel].to, 'node-invalid',
    (v) => filled(WORDS.pointsAt, { rel: v.rel, type: RELS[v.rel].to })],
    // a comparison says what the code holds
    [(v) => v.why || (v.source && v.rel !== 'compared'), 'link-unsourced', (v) => `${v.rel} ${v.to}`]],
  // a question for someone else rests on what names them as the one to answer it
  question: [[(v) => !v.to || v.source, 'question-unsourced', (v) => `${v.q} for ${v.to}`]],
  confirm: [[(v) => !isAiName(v.by), 'confirm-by-person', (v) => v.by]],
  unlink: [[(v) => !isAiName(v.by), 'unlink-by-person', (v) => v.by]], // removing a link DecisionBook wrote is the person's
  aside: [[(v) => !isAiName(v.by), 'aside-not-asked', (v) => v.by]], // leaving an open plan for other work is the person's
  later: [[(v) => !isAiName(v.by), 'later-not-said', (v) => v.by]], // putting a question off is the person's
  // the refusal says what an effect is and the next step
  decision: [[effectHolds, 'decision-no-effect', (v) => `${v.key}: effect ${asList(v.effect).join(', ') || 'none'}: ${WORDS.effectIs}`],
    // a ref the person's answer both replaces and keeps is placed nowhere
    [(v) => !asList(v.keeps).some((ref) => asList(v.supersedes).includes(ref)), 'placed-twice',
      (v) => `${v.key}: ${shortOf('placed-twice')}`]],
  skip: [[(v) => !isAiName(v.by), 'skip-not-said', (v) => v.by]], // going on without a source is the person's
  research: [[(v) => !v.settles || isLook(v) || bound.shape('Cited', v), 'research-uncited', (v) => v.source],
    [(v) => !isLook(v) || !lookLacks(v).length, 'look-short',
      (v) => filled(WORDS.sources.lacks, { id: v.source, state: v.state, fields: lookLacks(v).join(', '), why: shortOf('look-short') })],
    [(v) => !isLook(v) || !v.settles || v.state === 'found', 'look-unsettled', (v) => `${v.source}: ${shortOf('look-unsettled')}`]],
};
/** every reason `value` is no record `add` takes, in one pass: the fields its shape misses, then each of its type's CHECKS; an
 * unknown type, or one only its verb writes, is refused alone. */
function recordProblems(value) {
  const t = bound.shape('Record', value).t;
  if (VERB_ONLY.includes(t)) throw fail('record-verb-only', t);
  const bad = bound.problems(shapeOf(value), value);
  return [...(bad.length ? [[REFUSE[shapeOf(value)] || 'record-invalid', bad.join(', ')]] : []),
    ...(CHECKS[t] || []).map(([holds, code, names]) => problemOf(() => !holds(value) && [code, names(value)])).filter(Boolean)];
}

/** For each record of `values` whose shape does not hold, once per kind: that kind's record with each required field a placeholder of
 * its type, and its optional fields, for the refusal to show the shape it takes. -> { routes } | {} */
const SENT = { decision: 'DecisionSent' };
function shapesTold(values) {
  const sentAs = (v) => SENT[v.t] ?? shapeOf(v); // the shape a sender fills, where it is not the stored one
  const told = values.filter((v) => v && typeof v === 'object' && SHAPES[shapeOf(v)] && bound.problems(sentAs(v), v).length).map((v) => {
    const [field] = shapeOf(v) === v.t ? [] : RECORD.variants[v.t]; // a variant (a step item, a run probe) keeps the word that names it
    const { value, optional } = bound.example(sentAs(v), { fixed: { t: v.t, ...(field ? { [field]: v[field] } : {}) } });
    const fields = optional.length ? filled(WORDS.shapeOptional, { fields: optional.join(', ') }) : '';
    return filled(WORDS.shapeTold, { kind: field ? v[field] : v.t, shape: JSON.stringify(value), optional: fields });
  });
  return told.length ? { routes: [...new Set(told)] } : {};
}

/** the name of the first text field kit's secret reader would clip (`said`, `files.0`), or null; never the value itself. */
function secretField(value, at = null) {
  if (typeof value === 'string') return secrets.find(value).length ? at || 'value' : null;
  if (!value || typeof value !== 'object') return null;
  return Object.entries(value).map(([key, item]) => secretField(item, at ? `${at}.${key}` : key)).find(Boolean) || null;
}
/** A batch (`place` names each item) holding a secret is refused whole, before anything is written: `.decisionbook/` is committed. */
function refuseSecrets(items, place) {
  const at = items.findIndex((item) => secretField(item));
  if (at >= 0) throw fail('record-secret', `${place(at)}: ${secretField(items[at])}`);
}

module.exports = { SCHEMA, DIR, isBookFile, CONFIG, CARDS, METHODS_DIR, planFile, planIdAt, storedLine, isTaskPrompt, promptAs, asksLeave,
  RELS, BUILT_ON, SHAPES, shapeOf, bound, strayFields, isPlanLink, isLook, plannedPath, refOf, refValue, refIs, nodeOf, argOf, fieldsAsked,
  recordProblems, shapesTold, refuseSecrets };
