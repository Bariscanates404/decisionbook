// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// READY: a plan whose rubric holds at its level is recorded as READY; one that misses rows is answered with every missing row and the one
// add that fills them. The verb and every write (steps/batch) read the rubric and answer through here.
const { errors: { fail }, person: { isAiName } } = require('@atlasbound/kit');
const { isTheirs, isLive } = require('../contracts/line.cjs');
const { isDraft, isReady, isAside, isClosedFiled } = require('../contracts/planstate.cjs');
const { scopeOf } = require('../core/fold.cjs');
const { readResearch, unreadPlanned } = require('../core/ready.cjs');
const { affectsOf, rubricRows, readyAgain, unreadyState } = require('../core/rubric.cjs');
const { pinsNew, pinsFramed } = require('../core/pins.cjs');
const { STEP, WORDS } = require('../contracts/codes.cjs');
const { nextAdd } = require('../core/text/calls.cjs');
const { standardsAsked, standardsN } = require('./standards.cjs');
const { PROMISE_LINK } = require('./promise.cjs');
const { phase, flowRow } = require('./phase.cjs');
const { readyFlow } = require('../core/flow.cjs');
const store = require('./store.cjs');
const { placedWork, closeWaits } = require('./closing.cjs');
const { assumedLines } = require('../core/text/records.cjs');
const { openLines, NONE } = require('../core/text/open.cjs');
const { unreadableLine } = require('../core/text/start.cjs');
const { openItems } = require('./touch.cjs');
const { withWhose } = require('./teammate.cjs');
const trust = require('./trust.cjs');
const { readForPlan } = require('./relied.cjs');
const { keepTask } = require('./carry.cjs');
const { sessionModel } = require('./model.cjs');
const { skillsLoaded } = require('./skill.cjs');
const { spentOf } = require('./usage.cjs');
const { methodCodes } = require('../core/method.cjs');
const { whenLines } = require('../core/review.cjs');

/** What planRubric reads of a plan as the files hold it (the `ready` verb; a write hands what it left, steps/held): the plan, and the
 * web with the standards `asked` of it. */
const filedReading = (io, id, branches) => ({ branches, plan: () => store.readPlan(io, id),
  web: (asked) => store.readWeb(io, { asked, branches }) });

/** The plan (`read`: its reading) with its standards asked, its place among the branch's plans and the open items. A judgement that can
 * record READY reads every pin it rests on fresh, a draft's write each pin it newly stands on, once (ADR I-35); a reading leaves receipts,
 * so the web is read again. `bound`: the frames shown, those pins' and each whose terms no record names yet. */
async function planRubric(io, id, read, { asked = false } = {}) {
  const standards = { [id]: await standardsAsked(io, read.plan()) };
  const told = read.web(standards);
  const first = told.views.find((v) => v.id === id);
  const due = first.receipts.pins.length > 0
    && (asked || (readyAgain(first) && first.unmet.every((row) => row.id === 'contracts' && isDraft(first))));
  const fresh = pinsNew(first);
  const reads = due || fresh.length > 0;
  const relied = reads ? await readForPlan(io, id, due ? first.receipts.pins.map((one) => one.reading.pin) : fresh, due) : [];
  const web = await withWhose(io, reads ? store.readWeb(io, { asked: standards, branches: read.branches }) : told);
  const view = web.views.find((v) => v.id === id);
  researchJudged(io, view);
  return { web, view, relied, bound: pinsFramed(view, relied, fresh), items: await openItems(io, web),
    n: { unmet: view.unmet.length, ...standardsN(standards[id], view.undecided) } };
}

/** The research a plan asks to be READY on (every other row holds), once per judgement: `ready.research` with the records that cite a
 * file read in its sessions, what the level asks, and the planned files here not read. */
function researchJudged(io, view) {
  if (!isDraft(view) || view.unmet.some((u) => u.id !== 'research')) return;
  const { floor } = rubricRows(view, view.level.level).find((row) => row.id === 'research'); // the floor its row is judged at
  const needs = floor[view.level.level];
  const met = readResearch(view).length;
  io.trace.record({ run: io.run, step: STEP.research, ok: true, n: { met, asked: needs, notRead: unreadPlanned(view).length },
    codes: { [met >= needs ? 'research-met' : 'research-short']: 1 }, ref: { plan: view.id, session: io.session ?? null } });
}

/** Not READY. `before` (the rows a write found unmet, as they were said; none: a `new` or the `ready` verb): the reply says only
 * what the write changed; with none it says every row and the one add of everything the plan still lacks. `relied`: the pins `bound`. */
function missingAnswer(io, { view, n, bound }, before = null) {
  const said = before ? { before } : { next: nextAdd(view, store.bookConfig(io).danger, io.session), planOn: view.method };
  return { out: { ...unreadyState(view), ...said, relied: bound }, code: 'plan-not-ready', n };
}

/** Who decided what in a plan made READY, for the person to see before the build: each standing decision as a teammate's words, the
 * person's own, or assumed (the AI's, no one's words). -> [{ as: said | person | assumed, who, key, value, by, said, saidBy? }] */
const decidedBy = (web, view) => web.decisions.filter((d) => d.plan === view.id && isLive(d) && !d.proposed)
  .map(({ key, value, by, said, saidBy }) => ({ as: (saidBy && 'said') || (isAiName(by) ? 'assumed' : 'person'), who: saidBy ?? by, key,
    value, by, said, ...(saidBy && { saidBy }) }));

/** The rubric holds: READY is recorded, with the version of each pinned contract it rests on (the fold's own list: every one is
 * verified here) and the development method it runs (its id and the digest of what it does: core/method). Made again, its work still
 * begins where it did; another READY plan of the branch is parked by it; one a commit brought (not confirmed on this machine) is asked
 * once at the gate. */
async function becomeReady(io, { web, view, relied, n }) {
  const parked = web.views.find((v) => isReady(v) && v.branch === view.branch && v.id !== view.id);
  const head = view.ready ? view.ready.head : await io.git.head();
  const planned = sessionModel(io, io.session); // the model the plan was made on, as the session's rows and transcript say
  const rests = view.receipts.pins.map(({ key, reading: { pin, source, revision } }) => ({ pin, key, commit: source.commit, revision }));
  store.put(io, view.id, { t: 'ready', head, scope: scopeOf(view), level: view.level.level, ...(rests.length && { relied: rests }),
    ...(view.method.id && { method: view.method.id, methodDigest: view.method.digest }), planModel: planned.family });
  if (!view.builtAt) {
    flowRow(io, view.id, { name: 'ready', n: { ...readyFlow(view, io.clock.now()), ...spentOf(io, view.id, ['plan'], 'plan_') },
      codes: methodCodes(view) });
  }
  await keepTask(io, view); // what crosses /clear beside the plan, where its method carries the task
  const here = trust.confirmedHere(io, view);
  if (here) trust.keepReady(io, store.readPlan(io, view.id), 'ready-here');
  const promised = view.links.filter((l) => l.rel === PROMISE_LINK); // the READY reply repeats the plan's promise once
  const out = { id: view.id, ready: true, code: 'plan-ready', level: view.level, unmet: [], parked: parked ? parked.id : null, here,
    promised, undecided: !view.decisions.some(isTheirs), decided: decidedBy(web, view), relied, method: view.method,
    whens: whenLines(view), affects: affectsOf(view), assumed: assumedLines(view), unseen: Boolean(view.confirm?.request) };
  return { out, code: 'plan-ready', n, codes: { [`model-plan-${planned.family}`]: 1, ...planSkillCode(io, view) } };
}
// the skill the plan's method plans with, loaded in the session that made it READY or not: traced, never gated (a plan may be planned
// in one session and made READY in another)
const planSkillCode = (io, view) => {
  const skill = view.method.method?.plan.skill;
  return skill ? { [skillsLoaded(io, io.session).includes(skill.name) ? 'skill-plan-loaded' : 'skill-plan-unloaded']: 1 } : {};
};

/** A plan whose decision lost a conflict after it edited is told with that item, nothing stored as READY again. -> the answer | null */
function lostAnswer({ view, items, n }) {
  const open = openLines({ ...NONE, lost: items.lost }, [view.id]);
  return open.length ? { out: { ...unreadyState(view), code: 'plan-lost', open }, code: 'plan-lost', n } : null;
}

/** A plan judged while the policy does not read is told so and is not READY: its danger zones and its method are not known. -> | null */
function tornAnswer(io, { view, n }) {
  const { unreadable } = store.readPolicy(io);
  const code = 'policy-unreadable';
  return unreadable ? { out: { ...unreadyState(view), code, open: [unreadableLine(unreadable)] }, code, n } : null;
}

/** THE state a plan is left in, by `ready <id>` (`asked`) and by every write (`before`: the rows it found unmet): not judged; its lost
 * item; aside stays aside unless asked; its missing rows; made READY (a draft, a yes given again, asked: one parked or aside; `made`);
 * else as is. */
async function stateLadder(io, judged, { before, asked }) {
  const { view, n } = judged;
  const held = tornAnswer(io, judged) ?? lostAnswer(judged);
  if (held) return held;
  if (isAside(view) && !asked) return { out: { ...unreadyState(view), state: view.state }, code: 'plan-set-aside', n };
  if (view.unmet.length) return missingAnswer(io, judged, before);
  if (readyAgain(view) || (asked && !isReady(view))) return { ...await becomeReady(io, judged), made: true };
  return { out: { ...unreadyState(view), ...leftAs(io, judged, asked) }, code: 'plan-ready', n };
}
const leftAs = (io, { view, relied }, asked) => (asked ? { ready: true, code: 'plan-ready', here: trust.confirmedHere(io, view), relied,
  method: view.method, whens: whenLines(view) }
  : { ready: isReady(view), state: view.state, here: true });

/** `ready <id>`: READY at the level code decides, else each missing row. */
async function ready({ rest: [id] }, io) {
  if (!id) throw fail('plan-args', WORDS.usage.ready);
  const work = await placedWork(io);
  const judged = await planRubric(io, id, filedReading(io, id, work.branches), { asked: true });
  if (isClosedFiled(judged.view)) { // a closed plan is never made READY again
    return { out: { id, code: 'plan-close-done', waits: Boolean(await closeWaits(id, work)) }, code: 'plan-close-done', n: judged.n };
  }
  const { made, ...left } = await stateLadder(io, judged, { before: null, asked: true });
  if (made) phase(io, {}, id, 'ready');
  return left;
}

module.exports = { ready, planRubric, stateLadder };
