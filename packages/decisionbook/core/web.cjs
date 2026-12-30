// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The web of every plan: each with its state among its branch's plans, its level and what it lacks; every decision line as
// core/validity reads it; the links between plans, files, commits and decisions; and what a search or a new record finds in it.
const { text: { lines: { escapedRe } }, said: { SPACED } } = require('@atlasbound/kit');
const { RELS, BUILT_ON, nodeOf, refOf, refValue, refIs } = require('../contracts/shapes.cjs');
const { PLAN, isDraft, isReady, isUnsealed, isAtWork, isBuilt, isDraftFiled, isClosedFiled } = require('../contracts/planstate.cjs');
const { WORDS, SHOWN: { web: shown } } = require('../contracts/codes.cjs');
const { find: { stem: STEM } } = require('../contracts/bounds.json');
const { isLive, decisionRef } = require('../contracts/line.cjs');
const { mentions, asciiFolded } = require('../base/words.cjs');
const { byTime } = require('../base/time.cjs');
const { globCovers, keyMeets } = require('../base/glob.cjs');
const { scopeOf, seenView } = require('./fold.cjs');
const { validity } = require('./validity.cjs');
const { planLevel } = require('./level.cjs');
const { levelAt, undecidedOf, changedOf } = require('./ready.cjs');
const { unmet } = require('./rubric.cjs');
const { methodOf } = require('./method.cjs');

// a whole word (`port` is not in report); one of `n` letters or more also finds the words its first `n` begin (`dugmesinin`: `dugmesi`)
const wordStem = (word) => ([...word].length < STEM ? escapedRe(word) : `${escapedRe([...word].slice(0, STEM).join(''))}[\\p{L}\\p{N}]*`);
const wordIn = (word, re = new RegExp(`(?<!${SPACED})${wordStem(word)}(?!${SPACED})`, 'u')) => (text) => re.test(text);

// a draft's supersedes binds nothing; of the READY ones the newest of a branch is ready, the rest parked; one closed that waits for the
// commit of its record (`waits`: steps/closing) is unsealed where its branch holds no READY one
function statesOf(views) {
  const replaced = new Set(views.filter((v) => !isDraftFiled(v)).flatMap((v) => v.links.filter((l) => l.rel === 'supersedes'))
    .map((l) => refValue(l.to)));
  const stageOf = (v) => (isClosedFiled(v) || !replaced.has(v.id) ? v.stage : PLAN.superseded);
  const isStanding = (v) => stageOf(v) === PLAN.ready;
  const active = new Map(views.filter(isStanding).sort((a, b) => byTime(a.ready, b.ready)).map((v) => [v.branch, v.id]));
  const isUnheld = (v) => v.waits && stageOf(v) === PLAN.closed && !active.has(v.branch);
  return (v) => (isUnheld(v) && PLAN.unsealed) || (isStanding(v) && active.get(v.branch) !== v.id ? PLAN.parked : stageOf(v));
}

/** The branch's newest draft among those `holds` keeps, by when it was opened, never by its id. -> the view | undefined */
const newestDraft = ({ views }, branch, holds = () => true) => views
  .filter((v) => isDraft(v) && v.branch === branch && holds(v)).sort(byTime).at(-1);
/** THE plan the work of `branch` is built under: its READY plan, else the newest of its unsealed ones. -> the view | undefined */
const buildingPlan = ({ views }, branch) => views.find((v) => isReady(v) && v.branch === branch)
  ?? views.filter((v) => isUnsealed(v) && v.branch === branch).sort((a, b) => byTime(b.ready, a.ready))[0];
/** The branch's open plan, the work under way whichever session began it: its READY plan (frozen: every later session builds from
 * it), else its newest draft, which goes before an unsealed one. The gate's denial, the
 * session's start and recall name the same one, so no session plans the same work
 * twice. -> the view | undefined */
function openPlan(web, branch) {
  const building = buildingPlan(web, branch);
  return building && isReady(building) ? building : newestDraft(web, branch) || building;
}
/** The branch's plans a message of the person may still decide for: its drafts and what its work is built under, in the store's order. */
const plansAtWork = ({ views }, branch) => views.filter((v) => v.branch === branch && isAtWork(v));

// a built-on link a write stored for a reused key ("decision k ← decision k") stands where the two plans' decisions of k meet, as a
// write links one now (builtOnOf): an earlier build stored such links between plans of other files
const REUSED = /^decision (\S+) ← decision \1$/u;
function linkStands(views, v, link) {
  const key = link.rel === BUILT_ON.rel && REUSED.exec(link.why || '')?.[1];
  const other = key && views.find((o) => link.to === refOf('plan', o.id));
  const about = (p) => [...scopeOf(p), ...p.decisions.filter((d) => d.key === key).flatMap((d) => d.files)];
  return !other || keyMeets(key, about(v), about(other));
}

const fromGit = ({ files, own, tests }) => [...files.map((f) => ({ rel: 'changed', to: refOf('file', f) })),
  ...own.map((c) => ({ rel: 'shipped-in', to: refOf('commit', c.sha) })),
  ...tests.map((t) => ({ rel: 'tested-by', to: refOf('test', t) }))];
const decides = (v) => [...new Set(v.decisions.map((d) => d.key))]
  .map((key) => ({ rel: 'decides', to: refOf('decision', key), source: WORDS.decidesSource }));
const derivedOf = (v) => [...decides(v), ...(v.closed ? fromGit(v.closed).map((l) => ({ ...l, source: 'git' })) : [])];

// asked: per plan id, the rows done two ways its new files fall in (null: not read), only where `ready` read them; receipts: per plan id,
// the files read in its sessions and the files it names that are here, and the methods here (steps/store); risk: the policy's own risk
// areas, or null; method: the policy's method section, or null
function webOf(views, { danger = [], risk = null, method = null } = {}, asked = {}, receipts = {}) {
  const decisions = validity(views);
  const mine = new Map(views.map((v) => [v.id, []]));
  decisions.forEach((d) => mine.get(d.plan).push(d));
  const stateOf = statesOf(views);
  const placed = views.map((v) => ({ ...v, state: stateOf(v) }));
  const built = new Set(placed.filter(isBuilt).map((v) => v.id));
  // the files a decision governs (its own, else its plan's) once its plan stands
  const holdsOn = (d) => (!built.has(d.plan) ? [] : (d.files.length ? d.files : scopeOf(views.find((v) => v.id === d.plan))));
  const levelOf = (v, judged = planLevel(v, danger, risk)) => ({ ...judged, level: levelAt(v, judged.level, danger, risk) });
  // the method each open plan runs, picked over its decisions as the web reads them (core/method) at its level, a frozen plan's at the
  // level its yes covers (a danger path that joined it since moves no method before their yes); a plan read alone runs none here
  const pickedAt = (v) => (v.ready && v.confirm ? levelOf({ ...seenView(v), level: v.level.proposed }) : v.level);
  const runs = (v) => (v.receipts.methods
    ? methodOf(v.receipts.methods, method, { ...v, level: pickedAt(v), decisions: mine.get(v.id) }) : null);
  const marked = placed.map((v) => ({ ...v, level: levelOf(v), undecided: undecidedOf(asked[v.id], decisions),
    receipts: receipts[v.id] || v.receipts, changed: changedOf(v, decisions, holdsOn) })).map((v) => ({ ...v, method: runs(v) }))
    .map((v) => ({ ...v, unmet: unmet(v, v.level.level, danger), decisions: mine.get(v.id) }));
  const edges = marked.flatMap((v) => [...v.links.filter((l) => linkStands(views, v, l)), ...derivedOf(v)]
    .map((l) => ({ from: refOf('plan', v.id), ...l })));
  return { views: marked, decisions, edges };
}

const reaches = (edge, { type, value }, ref) => edge.to === ref
  || (type === 'file' && refIs('file', edge.to) && globCovers(refValue(edge.to), value));

function linksOf(web, ref) {
  const node = nodeOf(ref);
  const out = web.edges.filter((e) => e.from === ref);
  const back = web.edges.filter((e) => reaches(e, node, ref)).map((e) => ({ ...e, from: ref, rel: RELS[e.rel].back, to: e.from }));
  return [...out, ...back];
}

const searchFields = (v) => ({ title: v.title, why: v.why, goal: v.goal, tags: v.tags.join(' '),
  checks: v.checks.map((c) => c.text).join(' '), research: v.research.map((r) => `${r.asked} ${r.answer}`).join(' '),
  questions: v.questions.map((q) => q.text).join(' '),
  links: v.links.map((l) => l.to).join(' '), decisions: v.decisions.map((d) => `${d.key} ${d.value} ${d.why}`).join(' ') });

function found(web, words) {
  const wanted = words.map((word) => ({ word: word.toLowerCase(), holds: wordIn(asciiFolded(word)) })); // `carpim` finds `Çarpım`, and back
  return web.views.map((v) => {
    const fields = Object.entries(searchFields(v)).map(([name, text]) => [name, asciiFolded(text || '')]);
    const hits = wanted.filter(({ holds }) => fields.some(([, text]) => holds(text)));
    const matched = fields.filter(([, text]) => hits.some(({ holds }) => holds(text))).map(([name]) => name);
    return { view: v, score: hits.length, words: hits.map(({ word }) => word), matched };
  }).filter((h) => h.score > 0).sort((a, b) => b.score - a.score || byTime(b.view, a.view));
}

// what a record uses of an earlier plan: a named active decision or its id, or a reused active key; a paraphrase names nothing
const decisionNamed = (text, id, keys) => keys.filter((k) => mentions(text, refOf('decision', k)) || mentions(text, decisionRef({ plan: id, key: k })))
  .map((k) => `decision ${k}`)[0];
const USES = {
  names: (r, text, id, { keys }) => decisionNamed(text, id, keys) || (mentions(text, id) ? WORDS.itsId : null),
  reuses: (r, text, id, { met }) => (met.includes(r.key) ? `decision ${r.key}` : null), // a reused key links where the two decisions meet
};
const firstOf = (r) => [r.key, r.gap, r.order, r.q, r.id, r.asked, r.command, r.text].find((v) => v !== undefined) ?? '';
const labelOf = (r) => shown.label(`${r.t === 'item' ? r.kind : r.t} ${firstOf(r)}`);

// one built-on link per earlier plan read this session and used by a record; never itself, one linked already, or one the person unlinked
function builtOnOf(web, view, records, read) {
  const slot = (id) => `${BUILT_ON.rel} plan:${id}`;
  const held = new Set([...view.links.filter((l) => l.rel === BUILT_ON.rel).map((l) => `${l.rel} ${l.to}`), ...view.unlinked,
    slot(view.id)]);
  const useOf = (r, id, of) => BUILT_ON.use.map((use) => USES[use](r, Object.values(r).flat().join('\n'), id, of)).find(Boolean);
  return records.filter((r) => BUILT_ON.records.includes(r.t)).flatMap((r) => read.flatMap(({ id, door }) => {
    const active = web.decisions.filter((d) => d.plan === id && isLive(d));
    const reach = (d) => [...scopeOf(web.views.find((v) => v.id === id)), ...d.files];
    const met = active.filter((d) => r.t === 'decision' && keyMeets(d.key, [...scopeOf(view), ...(r.files ?? [])], reach(d)))
      .map((d) => d.key);
    const what = !held.has(slot(id)) && BUILT_ON.read.includes(door) && useOf(r, id, { keys: active.map((d) => d.key), met });
    if (!what) return [];
    held.add(slot(id));
    return [{ t: 'link', rel: BUILT_ON.rel, to: refOf('plan', id), why: shown.linkWhy(`${labelOf(r)} ← ${what}`),
      source: `read: ${door}` }];
  }));
}

module.exports = { webOf, newestDraft, buildingPlan, openPlan, plansAtWork, linksOf, found, builtOnOf };
