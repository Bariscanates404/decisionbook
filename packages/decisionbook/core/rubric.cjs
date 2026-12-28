// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A rubric row's behaviour as ONE record (contracts/rubric holds its data: id, code, floor): `holds` (view, the row's floor at the
// level, danger) is the test READY reads; `says` what a reply names where it does not hold; `fill` (view, floor, ctx) the records it
// still needs as fill-ins (core/skeleton); `with` the row a new record of it needs in the same call. READY is an empty list, no score.
const { levelRows, UI_PATHS } = require('../contracts/rubric.cjs');
const { shortOf } = require('../contracts/codes.cjs');
const { refOf } = require('../contracts/shapes.cjs');
const { anyOverlap, tooBroad } = require('../base/glob.cjs');
const { ofKind, isWaiting } = require('../contracts/line.cjs');
const { times, item, theirs, answerTo, ai, person, planPaths } = require('../base/fill.cjs');
const { scopeOf, dangerSince } = require('./fold.cjs');
const { pinsUnread, termsUnnamed } = require('./pins.cjs');
const { forksOf, noFork, readResearch, unreadPlanned, yesTakenBack, isFrozen } = require('./ready.cjs');
const { raisesOf, sourcesStanding } = require('./looks.cjs');
const { E2E_JUDGES } = require('./e2e.cjs');

const ROWS = {
  success: {
    holds: (v) => Boolean(v.success && v.kind),
    fill: (v) => ai(v.success && v.kind ? [] : [{ t: 'amend', success: '', kind: '' }]),
  },
  research: {
    // judged where the plan was made READY: that machine keeps what was read; a frozen plan is asked it again at a higher level alone
    holds: (v, n) => readResearch(v).length >= n || isFrozen(v),
    says: (v, n) => ({ read: readResearch(v).length, needs: n, notRead: unreadPlanned(v) }),
    fill: (v, n) => ai(times(n - v.research.length, () => ({ t: 'research', tool: 'read', asked: '', answer: '', source: '' }))),
  },
  sources: {
    holds: (v) => isFrozen(v) || (!v.receipts.sources.unreadable && !sourcesStanding(v).owed.length),
    says: (v) => (v.receipts.sources.unreadable ? { code: 'sources-unreadable', text: `${shortOf('sources-unreadable')} (${v.receipts.sources.unreadable})` }
      : { owed: sourcesStanding(v).owed }),
    // a look where none is recorded; where one could not be used, the person's own word to go on without it
    fill: (v) => (({ look = [], word = [] }) => ({
      ai: look.map(({ card }) => ({ t: 'research', tool: 'source', source: card.id, state: '', asked: '', answer: '', ref: '' })),
      person: word.map(({ card }) => ({ t: 'skip', source: card.id, said: '' })) }))(
      Object.groupBy(sourcesStanding(v).owed, ({ look }) => (look ? 'word' : 'look'))),
  },
  feature: {
    holds: (v) => ofKind(v, 'feature').length > 0,
    fill: (v) => ai(ofKind(v, 'feature').length ? [] : [item('feature')]),
  },
  plan: {
    holds: (v) => scopeOf(v).length > 0 && !scopeOf(v).some(tooBroad),
    fill: (v, n, ctx) => ai(scopeOf(v).length ? []
      : planPaths(scopeOf(v), ctx.files).map((file) => ({ t: 'link', rel: 'plans', to: refOf('file', file), why: '' }))),
  },
  checks: {
    holds: (v, n) => v.checks.length >= n,
    fill: (v, n, ctx) => ai(ctx.checks.slice(v.checks.length).map((id) => ({ t: 'check', id, text: '', command: '' }))),
    with: 'tasks', // a new check needs its task in the same call, where the level asks tasks
  },
  command: {
    holds: (v) => v.checks.some((c) => c.command),
    // the command row asked alone adds one check that carries it (core/skeleton commandOnly)
    fill: (v, n, ctx) => ai(ctx.commandOnly
      ? ctx.checks.slice(v.checks.length).map((id) => ({ t: 'check', id, text: '', command: '' })) : []),
  },
  tasks: {
    holds: (v) => v.checks.every((c) => ofKind(v, 'task').some((t) => t.covers.includes(c.id)))
      && ofKind(v, 'task').every((t) => t.covers.length > 0),
    fill: (v, n, ctx) => {
      const uncovered = ctx.checks.filter((id) => !ofKind(v, 'task').some((t) => t.covers.includes(id)));
      return ai(uncovered.length ? [item('task', { covers: uncovered })] : []);
    },
  },
  questions: {
    holds: (v) => !v.questions.some((q) => q.blocking && isWaiting(v, q)),
    // one decision per open question, with its effect; a blocking one is handed here, the others by the answers row
    fill: (v, n, ctx) => person(v.questions.filter((q) => q.blocking && isWaiting(v, q)).map((q) => answerTo(q, ctx.checks[0]))),
  },
  replaces: {
    holds: (v) => !v.changed?.length, // asked of the branch's plans (core/web changedOf); a plan read alone holds none
    says: (v) => ({ changed: v.changed }),
  },
  danger: {
    holds: (v, n, danger) => scopeOf(v).filter((f) => anyOverlap([f], danger))
      .every((f) => v.decisions.some((d) => anyOverlap([f], d.files))),
    fill: (v, n, ctx) => person([...scopeOf(v), ...ctx.files]
      .filter((f) => anyOverlap([f], ctx.danger) && !v.decisions.some((d) => anyOverlap([f], d.files))).map((f) => theirs({ files: [f] }))),
  },
  standards: {
    holds: (v) => !v.undecided?.length, // asked only where `ready` read the standards (steps/write); unread is said in its n
    says: (v) => ({ standards: v.undecided }),
  },
  contracts: {
    holds: (v) => !pinsUnread(v).length && !termsUnnamed(v).length,
    says: (v) => ({ missing: pinsUnread(v), unnamed: termsUnnamed(v),
      ...(!pinsUnread(v).length && { code: 'ready-contract-term-unnamed', text: shortOf('ready-contract-term-unnamed') }) }),
  },
  actors: {
    holds: (v) => ofKind(v, 'actor').length > 0,
    fill: (v) => ai(ofKind(v, 'actor').length ? [] : [item('actor')]),
  },
  edges: {
    holds: (v, n) => ofKind(v, 'edge').length >= n,
    fill: (v, n) => ai(times(n - ofKind(v, 'edge').length, () => item('edge'))),
  },
  impact: {
    holds: (v) => ofKind(v, 'impact').length > 0
      && ofKind(v, 'consumer').every((c) => ofKind(v, 'impact').some((i) => i.covers.includes(c.text))),
    fill: (v) => ai(ofKind(v, 'impact').length ? [] : [item('impact', { covers: ofKind(v, 'consumer').map((c) => c.text) })]),
  },
  answers: {
    holds: (v, n) => {
      const said = ROWS.answers.says(v, n);
      return said.forks.length >= n || (said.waiting !== undefined && !said.waiting.length && !said.unread.length);
    },
    says: (v, n) => ({ forks: forksOf(v), needs: n, ...noFork(v, n) }),
    // the forks settled count; the questions asked and not answered are answered first. Nothing blank is handed for this row: a blank
    // question pushed the AI to invent one, a blank "no further fork" item to ask nothing (the cheapest plan was the one with no
    // question). The row's own sentence says the duty: every behaviour left open is a question
    fill: (v, n, ctx) => {
      if (ROWS.answers.holds(v, n)) return ai([]);
      const asked = v.questions.filter((q) => q.decides && q.whyNotCode && !q.to && isWaiting(v, q));
      return person(asked.filter((q) => !q.blocking).map((q) => answerTo(q, ctx.checks[0])));
    },
  },
  repro: {
    holds: (v) => v.kind !== 'bug' || ofKind(v, 'repro').length > 0,
    fill: (v) => ai(v.kind === 'bug' && !ofKind(v, 'repro').length ? [item('repro')] : []),
  },
  precedent: {
    holds: (v) => !scopeOf(v).some((f) => UI_PATHS.some((re) => re.test(f))) || ofKind(v, 'precedent').length > 0,
    fill: (v, n, ctx) => ai([...scopeOf(v), ...ctx.files].some((f) => UI_PATHS.some((re) => re.test(f))) && !ofKind(v, 'precedent').length
      ? [item('precedent')] : []),
  },
  risk: {
    holds: (v) => ofKind(v, 'risk').length > 0,
    fill: (v) => ai(ofKind(v, 'risk').length ? [] : [item('risk')]),
  },
  rollback: {
    holds: (v) => ofKind(v, 'rollback').length > 0,
    fill: (v) => ai(ofKind(v, 'rollback').length ? [] : [item('rollback')]),
  },
  // the rows of a plan that writes end-to-end tests (core/e2e): the house rules count only from research that counts (a file read here)
  ...Object.fromEntries(Object.entries(E2E_JUDGES).map(([id, row]) => [id, { holds: (v) => row.holds(v, readResearch(v)),
    ...(row.says && { says: (v) => row.says(v, readResearch(v)) }),
    fill: (v) => (([ours, asked]) => ({ ai: ours, person: asked }))(row.missing(v, readResearch(v))) }])),
  method: {
    holds: (v) => !v.method?.refusal, // a plan read alone runs no method here (core/web)
    says: (v) => ({ code: v.method.refusal[0], text: `${shortOf(v.method.refusal[0])}: ${v.method.refusal[1]}` }),
  },
  confirm: {
    // the yes holds for the plan it saw and what the frozen plan grew by since, but a danger path, until a newer decision takes it back
    holds: (v, n, danger) => Boolean(v.confirm) && !yesTakenBack(v)
      && (v.confirm.after === scopeOf(v).length || (Boolean(v.ready) && !dangerSince(v, danger).length)),
    // the danger paths that joined the plan since the yes on record; before any yes, the AI's own choices that yes would take with it
    says: (v, n, danger) => (v.confirm ? { yesFor: dangerSince(v, danger) }
      : { assumed: v.assumptions.filter((a) => !a.q).map((a) => a.text) }),
    // never handed beside an answer they still owe: the yes is their next message
    fill: (v) => person(v.questions.some((q) => !q.to && isWaiting(v, q)) ? [] : [{ t: 'confirm', by: '', said: '' }]),
  },
};

/** The rows `view` does not hold at `level`, each with its code, its sentence and what it says. */
const unmet = (view, level, danger) => levelRows(level, raisesOf(view)).filter((row) => !ROWS[row.id].holds(view, row.floor[level], danger))
  .map((row) => ({ id: row.id, code: row.code, text: shortOf(row.code), ...ROWS[row.id].says?.(view, row.floor[level], danger) }));

module.exports = { ROWS, unmet };
