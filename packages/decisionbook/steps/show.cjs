// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
const { errors: { fail }, paths: { join } } = require('@atlasbound/kit');
const { nodeOf, fieldsAsked, planFile } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { ASKED, questionState } = require('../contracts/line.cjs');
const { sessionRead, sessionReads, sessionSearched } = require('./here.cjs');
const { withAuthors, parkedWaiting } = require('./teammate.cjs');
const { PROMISE_LINK } = require('./promise.cjs');
const { linksOf, found } = require('../core/web.cjs');
const { scopeOf, withProposed } = require('../core/fold.cjs');
const { openLines } = require('../core/text/open.cjs');
const { withTouched, openItems } = require('./touch.cjs');
const { closeAsShipped } = require('./close.cjs');
const { placedWork, closeWaits } = require('./closing.cjs');
const store = require('./store.cjs');
const trust = require('./trust.cjs');

const PICK_BY = ['key', 'gap', 'id', 'q', 'order'];
/** The rows of a field's `value` that `pick` names: by key, gap, id, q or order, else by a 0-based index. */
function picked(value, pick) {
  const list = Array.isArray(value) ? value : [];
  const named = list.filter((row) => row && PICK_BY.some((field) => String(row[field]) === pick));
  return named.length ? named : list.filter((_, i) => String(i) === pick);
}

/** How many rows each field holds (a single value counts one); an empty field is left out. */
function nodeCounts(fields) {
  const held = Object.entries(fields).filter(([, value]) => (Array.isArray(value) ? value.length : Boolean(value)));
  return Object.fromEntries(held.map(([field, value]) => [field, Array.isArray(value) ? value.length : 1]));
}

// `waiting`: the plan's questions that wait with someone on the team (steps/teammate parkedWaiting), as the lists say them
const allFields = async (io, v, links, waiting) => ({
  why: v.why, goal: v.goal, plan: scopeOf(v), promise: v.links.filter((l) => l.rel === PROMISE_LINK), steps: v.steps, gaps: v.gaps,
    research: v.research, pointers: v.pointers, sources: [...v.looks, ...v.skips], checks: v.checks, items: v.items,
  decisions: withProposed(v, await withAuthors(io, await withTouched(io, v.decisions))),
    questions: v.questions.map((q) => [q, questionState(v, q)]).map(([q, { state, later, assumed }]) => ({ ...q,
      answered: state === ASKED.answered, later, assumed,
      ...(({ unsent = null, sent = null } = {}) => ({ unsent, sent }))(waiting.find((one) => one.q === q.q)) })),
    assumptions: v.assumptions,
  // here: whether a receipt of this yes is kept on this machine (a hand-added line, or another machine's, has none)
  confirm: v.confirm && { ...v.confirm, amended: v.amended, here: trust.confirmedHere(io, v) },
    links: links.filter((l) => l.rel !== PROMISE_LINK), notes: v.notes,
    resumes: v.resumes, closed: v.closed && await closeAsShipped(io, v) });

// the node a show names: a bare id is a plan, `src\a.js` and `./src/a.js` are the file src/a.js
const shownNode = (word, node = word.includes(':') ? nodeOf(word) : { type: 'plan', value: word }) => (node.type === 'file'
  ? { type: 'file', value: join('', node.value) } : node);

async function showNode({ rest, flags = {} }, io) {
  if (!rest[0]) throw fail('plan-args', WORDS.usage.show);
  const node = shownNode(rest[0]);
  const ref = `${node.type}:${node.value}`;
  if (node.type === 'plan') store.readPlan(io, node.value);
  const work = await placedWork(io);
  const { web } = work;
  const items = await openItems(io, web);
  const links = linksOf(web, ref);
  const v = web.views.find((one) => node.type === 'plan' && one.id === node.value);
  if (!v) {
    const named = web.decisions.filter((d) => node.type === 'decision' && d.key === node.value);
    const decisions = await withAuthors(io, await withTouched(io, named));
    const plans = decisions.map((d) => d.plan);
    sessionRead(io, io.session, plans, 'show'); // a decision's plans were read
    if (node.type === 'file') sessionSearched(io, io.session); // a search by file, really run in this session
    return { out: { node: ref, decisions, links, open: openLines(items, plans) }, code: 'plan-shown', n: { links: links.length } };
  }
  const asked = fieldsAsked(rest.slice(1));
  // read once, then walk: a bare show this session already gave in full answers its head and node map only
  const seen = sessionReads(io, io.session).some((r) => r.id === v.id && r.door === 'show') && !asked.length && !flags.full;
  sessionRead(io, io.session, [v.id], 'show');
  const all = await allFields(io, v, links, await parkedWaiting(io, [v]));
  const chosen = seen ? [] : Object.entries(all).flatMap(([field, value]) => {
    const hit = asked.filter((a) => a.field === field);
    return !asked.length || hit.length
      ? [[field, hit.some((a) => a.pick === null) || !hit.length ? value : hit.flatMap((a) => picked(value, a.pick))]] : [];
  });
  const out = { id: v.id, title: v.title, state: v.state, level: v.level, branch: v.branch, unmet: v.unmet, refused: v.refused,
    open: [...openLines(items, [v.id]), await closeWaits(v.id, work)].filter(Boolean),
    nodes: nodeCounts(all), seen, ...Object.fromEntries(chosen) };
  return { out, code: 'plan-shown', n: { links: links.length, fields: chosen.length, ...(seen ? { seen: 1 } : {}) } };
}

async function findWords({ rest }, io) {
  if (!rest.length) throw fail('plan-args', WORDS.usage.find);
  const { web } = await placedWork(io);
  sessionSearched(io, io.session); // a search really run in this session: its receipt (an e2e intake reads it)
  const hits = found(web, rest).map(({ view, score, matched }) => ({ id: view.id, title: view.title, state: view.state, plan: scopeOf(view),
    matched, score, source: planFile(view.id) }));
  const open = openLines(await openItems(io, web), hits.map((hit) => hit.id));
  return { out: { hits, refused: web.refused, open }, code: 'plan-shown', n: { hits: hits.length } }; // what it could not read is named
}

module.exports = { showNode, findWords };
