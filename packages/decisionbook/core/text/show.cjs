// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. `show` and `find`: a plan with the nodes asked for, one node with what links to it, the plans a search
// found; each within its byte budget.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, SHOWN: { show: shown }, branchWord } = require('../../contracts/codes.cjs');
const { isDraft } = require('../../contracts/planstate.cjs');
const { refIs } = require('../../contracts/shapes.cjs');
const { isShown } = require('../../contracts/line.cjs');
const { boundedLines } = require('./budget.cjs');
const { jsonCall } = require('./calls.cjs');
const { lineAs, DECISION_SHOWN, stepLine, gapLine, linkLine, confirmLines, assumptionLine, shippedCounts, unsureCommits, planPromiseLine,
  levelLine, deciderOf, putOffSaid, onTeamSaid, lookLine } = require('./records.cjs');
const { says: { show: { bytes: SHOW_BYTES, found: FOUND_SHOWN } } } = require('../../contracts/bounds.json');

/** The research and the pointers of a plan, a line each: the record's kind first, the tool, what was asked, the answer, its source. */
const TOOL_KINDS = { research: 'research', pointers: 'pointer' }; // a view's list -> the kind its lines start with
const TOOL_SECTIONS = Object.fromEntries(Object.entries(TOOL_KINDS).map(([field, kind]) => [field,
  (o) => o[field].map((r) => `${kind} ${shown.tool(r.tool)}: ${shown.asked(r.asked)} -> ${shown.answer(r.answer)}${
    r.source ? ` (${shown.source(r.source)})` : ''}`)]));
function criterionLine(c) {
  const command = c.command ? ` [${shown.command(c.command)}]` : '';
  return filled(WORDS.showCheck, { id: shown.id(c.id), text: shown.text(c.text), command });
}
function planItemLine(i) {
  const covers = i.covers.length ? filled(WORDS.showCovers, { ids: shown.covers(i.covers.join(', ')) }) : '';
  return `${i.kind}: ${shown.text(i.text)}${covers}`;
}
const questionLine = (q) => `- ${shown.q(q.q)} ${q.answered ? WORDS.questionAnswered : WORDS.questionOpen}${onTeamSaid(q)}: ${
  shown.text(q.text)}${putOffSaid(q.later, q.assumed)}`;
// an older record names no one who closed it
const closedLine = (closed) => `${filled(WORDS.closedCounts, { by: closed.by ? filled(WORDS.byWho, { who: deciderOf(closed.by) }) : '',
  counts: shippedCounts(closed), other: closed.other, unsure: unsureCommits(closed) })}${closed.waits ? WORDS.closedWaits : ''}`;
const plansFirst = (a, b) => refIs('plan', b.to) - refIs('plan', a.to);

// the lines of each node `show` may hold, in the order they are said
const SECTIONS = {
  why: (o) => [filled(WORDS.whyLine, { why: shown.why(String(o.why)) })],
  goal: (o) => (o.goal ? [filled(WORDS.goalLine, { goal: shown.goal(o.goal) })] : []),
  plan: (o) => [filled(WORDS.planLine, { plan: shown.plan(o.plan.join(', ')) || WORDS.nothing })],
  promise: (o) => o.promise.map(planPromiseLine),
  steps: (o) => o.steps.map(stepLine),
  gaps: (o) => o.gaps.map(gapLine),
  ...TOOL_SECTIONS,
  sources: (o) => o.sources.map(lookLine),
  checks: (o) => o.checks.map(criterionLine),
  items: (o) => o.items.map(planItemLine),
  decisions: (o) => o.decisions.filter(isShown).flatMap((d) => [`- ${lineAs(d, DECISION_SHOWN)}`,
    ...(d.proposedThen && !d.conflict ? [`  ${filled(WORDS.proposedThen, { proposal: shown.proposedThen(d.proposedThen) })}`] : [])]),
  questions: (o) => o.questions.map(questionLine),
  assumptions: (o) => (o.assumptions.length ? [WORDS.assumed, ...o.assumptions.map(assumptionLine)] : []),
  confirm: (o) => confirmLines(o.confirm, o.confirm?.amended),
  links: (o) => [...o.links].sort(plansFirst).map(linkLine), // links to plans first: never the ones cut
  notes: (o) => o.notes.map((n) => filled(WORDS.noteLine, { note: shown.note(n.text) })),
  resumes: (o) => o.resumes.map((r) => filled(WORDS.resumedLine, { at: shown.at(String(r.at)), why: shown.resumedWhy(r.why) })),
  closed: (o) => (o.closed ? [closedLine(o.closed)] : []),
};

/** A plan: its head, the rubric rows a draft still misses, the nodes asked for, its node map. A bare show the session already had in full
 * answers the head and the node map only. */
function showText(out) {
  const missing = isDraft(out) && out.unmet ? out.unmet : [];
  const top = filled(WORDS.showHead, { id: out.id, state: out.state, branch: branchWord(out.branch), title: shown.title(out.title) });
  const head = [top, levelLine(out.level), ...out.open, ...missing.map((row) => filled(WORDS.showMissing, { id: row.id, text: row.text }))];
  const nodes = Object.entries(out.nodes || {}).map(([name, count]) => `${name} ${count}`).join(', ');
  const map = filled(WORDS.nodeMap, { id: out.id, nodes });
  if (out.seen) return [...head, WORDS.readOnce, map].join('\n');
  const list = Object.keys(SECTIONS).filter((field) => field in out).flatMap((field) => SECTIONS[field](out));
  const more = jsonCall('show', out.id, '<node>');
  return boundedLines({ head, list, tail: [map], max: SHOW_BYTES, more }).join('\n');
}

/** One node (`type:value`): the decisions of that key with their plans, then every link to or from it, then their plans' open items. */
function nodeText(ref, links, decisions, open) {
  // a conflict is said once, by its first line here; every other line of it is in that text
  const once = decisions.filter((d, i) => !d.conflict || decisions.findIndex((o) => o.conflict === d.conflict) === i);
  const list = [...once.map((d) => filled(WORDS.showIn, { line: lineAs(d, DECISION_SHOWN), plan: d.plan })), ...links.map(linkLine)];
  return boundedLines({ head: [ref], list, tail: open, max: SHOW_BYTES, more: jsonCall('show', ref) }).join('\n');
}

function foundLine(hit) {
  const plan = shown.foundPlan(hit.plan.join(', ')) || WORDS.nothing;
  return filled(WORDS.foundLine, { id: hit.id, state: hit.state, matched: hit.matched.join(', '), title: shown.title(hit.title), plan });
}
/** The plans a search found, then each plan file it could not read and the open items of the plans found. */
function foundText({ hits, refused, open }) {
  const found = hits.length ? hits.slice(0, FOUND_SHOWN).map(foundLine) : [WORDS.foundNone];
  return [...found, ...refused.map((r) => filled(WORDS.foundUnread, { id: r.id, code: r.code })), ...open].join('\n');
}

module.exports = { showText, nodeText, foundText };
