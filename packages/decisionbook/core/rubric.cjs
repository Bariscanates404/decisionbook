// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE conditions of READY, each a rubric row's behaviour as ONE record (contracts/rubric holds its data: id, code, floor): what it
// asks of a draft, and of the plan once it is READY. `holds` (view, the row's floor at the level, danger): the test READY reads; `says`:
// what a reply names where it does not hold; `fill` (view, floor, ctx): the records it still needs as fill-ins (core/skeleton); `with`:
// the row a new record of it needs in the same call. After READY: `once`: it is asked again only at a higher level; `held`: what of it
// takes every edit back until it is put right ({ code, holds, why: what it names in this plan, byReady: its way on is `ready`, again:
// whether that READY is recorded anew }). READY is an empty list, no score.
const { LEVELS, levelRows, higher, FORKS } = require('../contracts/rubric.cjs');
const { wordCount } = require('../base/words.cjs');
const { isDraft, isReady, isClosed } = require('../contracts/planstate.cjs');
const { shortOf } = require('../contracts/codes.cjs');
const { ladder } = require('../contracts/verdicts.cjs');
const { refOf } = require('../contracts/shapes.cjs');
const { anyOverlap, tooBroad } = require('../base/glob.cjs');
const { ofKind, WAITED_FOR, questionsIn, yesAgain } = require('../contracts/line.cjs');
const { times, item, theirs, answerTo, ai, person, twoParts, planPaths } = require('../base/fill.cjs');
const { scopeOf, dangerSince } = require('./fold.cjs');
const { pinsUnread, pinsMoved, termsUnnamed } = require('./pins.cjs');
const { methodMoved, raiseOf } = require('./method.cjs');
const { forksOf, noFork, readResearch, unreadPlanned, yesTakenBack, waitsNow } = require('./ready.cjs');
const { ownChoices, lateChoices, unseenChoices, choiceText } = require('./choices.cjs');
const { sourcesStanding } = require('./looks.cjs');
const { assumedLines, openQuestionText } = require('./text/records.cjs');
const { ownChoice } = require('./text/refused.cjs');
const { conflictWhy, outgrownWhy, lackingWhy } = require('./text/gate.cjs');
const { pinsHeldWhy } = require('./text/contract.cjs');
const { methodMovedWhy } = require('./text/method.cjs');
const { E2E_JUDGES } = require('./e2e.cjs');
const { personSees } = require('./seam.cjs');

/** Whether a plan is frozen at the level it was made READY at: what a row asks `once` is not asked again. */
const isFrozen = (v) => Boolean(v.ready) && !higher(v.level.level, v.ready.level);

/** Who else plan `v` affects, or that none was seen and where that was looked, as it says so: a bare "none" says neither. */
const affectsOf = (v) => ofKind(v, 'impact').map((one) => one.text).filter((text) => wordCount(text) >= FORKS.NONE_WORDS);

const ROWS = {
  success: {
    holds: (v) => Boolean(v.success && v.kind),
    fill: (v) => ai(v.success && v.kind ? [] : [{ t: 'amend', success: '', kind: '' }]),
  },
  research: {
    once: true, // judged where the plan was made READY: that machine keeps what was read
    holds: (v, n) => readResearch(v).length >= n,
    says: (v, n) => ({ read: readResearch(v).length, needs: n, notRead: unreadPlanned(v) }),
    fill: (v, n) => ai(times(n - v.research.length, () => ({ t: 'research', tool: 'read', asked: '', answer: '', source: '' }))),
  },
  sources: {
    once: true,
    holds: (v) => !v.receipts.sources.unreadable && !sourcesStanding(v).owed.length,
    says: (v) => (v.receipts.sources.unreadable ? { code: 'sources-unreadable', text: `${shortOf('sources-unreadable')} (${v.receipts.sources.unreadable})` }
      : { owed: sourcesStanding(v).owed }),
    // a look where none is recorded; where one could not be used, the person's own word to go on without it
    fill: (v) => (({ look = [], word = [] }) => twoParts(
      look.map(({ card }) => ({ t: 'research', tool: 'source', source: card.id, state: '', asked: '', answer: '', ref: '' })),
      word.map(({ card }) => ({ t: 'skip', source: card.id, said: '' }))))(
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
    holds: (v) => !waitsNow(v).length,
    // one decision per open question, with its effect; a blocking one is handed here, the others by the answers row
    fill: (v, n, ctx) => person(waitsNow(v).map((q) => answerTo(q, ctx.checks[0]))),
    // after READY the same ones, until they answer, or say to go on with an assumption stated (never in critical work)
    held: [{ code: 'ready-open-question', holds: (v) => waitsNow(v).length > 0,
      why: (v) => waitsNow(v).map((q) => openQuestionText(v, q)).join('; ') }],
  },
  gaps: {
    holds: (v) => !unseenChoices(v).length,
    says: (v) => ({ gaps: unseenChoices(v).map((a) => a.text) }),
    fill: (v) => ai(unseenChoices(v).map(({ text }) => ({ t: 'assumption', text, why: '', changes: 'nothing-seen' }))), // for its line
  },
  replaces: {
    holds: (v) => !v.changed?.length, // asked of the branch's plans (core/web changedOf); a plan read alone holds none
    says: (v) => ({ changed: v.changed }),
    held: [{ code: 'plan-conflict', holds: (v) => v.decisions.some((d) => d.conflict), why: conflictWhy }],
  },
  danger: {
    holds: (v, n, danger) => scopeOf(v).filter((f) => anyOverlap([f], danger))
      .every((f) => v.decisions.some((d) => anyOverlap([f], d.files))),
    fill: (v, n, ctx) => person([...scopeOf(v), ...ctx.files]
      .filter((f) => anyOverlap([f], ctx.danger) && !v.decisions.some((d) => anyOverlap([f], d.files))).map((f) => theirs({ files: [f] }))),
  },
  standards: {
    fill: () => person([]), // each is told with its ways and the line that answers it (core/text/ready)
    holds: (v) => !v.undecided?.length, // asked only where `ready` read the standards (steps/write); unread is said in its n
    says: (v) => ({ standards: v.undecided }),
  },
  contracts: {
    holds: (v) => !pinsUnread(v).length && !termsUnnamed(v).length,
    says: (v) => ({ missing: pinsUnread(v), unnamed: termsUnnamed(v),
      ...(!pinsUnread(v).length && { code: 'ready-contract-term-unnamed', text: shortOf('ready-contract-term-unnamed') }) }),
    // after READY: a term no record names, until one does; then a pin not verified here for it, or pins other than its READY read (one
    // moved, one newly applies, one applies no more, another clone), until `ready` reads again
    held: [{ code: 'ready-contract-term-unnamed', holds: (v) => termsUnnamed(v).length > 0, why: (v) => termsUnnamed(v).join(', ') },
      { code: 'plan-contract-unread', byReady: true, again: (v) => pinsMoved(v).length > 0, holds: (v) => pinsUnread(v).length > 0 || pinsMoved(v).length > 0,
        why: (v) => pinsHeldWhy(pinsUnread(v), pinsMoved(v)) }],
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
    once: true, // a plan made READY before the row was asked at its level is not held by it
    holds: (v) => affectsOf(v).length > 0
      && ofKind(v, 'consumer').every((c) => ofKind(v, 'impact').some((i) => i.covers.includes(c.text))),
    fill: (v) => ai(affectsOf(v).length ? [] : [item('impact',
      ofKind(v, 'consumer').length ? { covers: ofKind(v, 'consumer').map((c) => c.text) } : {})]),
  },
  answers: {
    once: true, // the forks were settled when the plan was made READY; a question asked since holds by the questions row alone
    holds: (v, n) => {
      const said = ROWS.answers.says(v, n);
      return said.forks.length >= n || (said.waiting !== undefined && !said.waiting.length && !said.unread.length);
    },
    says: (v, n) => ({ forks: forksOf(v), needs: n, ...noFork(v, n) }),
    // the forks settled count; the questions asked and not answered are answered first. Nothing blank is handed for this row: a blank
    // question pushed the AI to invent one, a blank "no further fork" item to ask nothing (the cheapest plan was the one with no
    // question). The row's own sentence says the duty: every behaviour left open is a question
    fill: (v, n, ctx) => {
      const asked = questionsIn(v, WAITED_FOR).filter((q) => q.decides && q.whyNotCode && !q.to && !q.blocking);
      return twoParts([], ROWS.answers.holds(v, n) ? [] : asked.map((q) => answerTo(q, ctx.checks[0])));
    },
  },
  repro: {
    holds: (v) => v.kind !== 'bug' || ofKind(v, 'repro').length > 0,
    fill: (v) => ai(v.kind === 'bug' && !ofKind(v, 'repro').length ? [item('repro')] : []),
  },
  precedent: {
    holds: (v) => !scopeOf(v).some(personSees) || ofKind(v, 'precedent').length > 0,
    fill: (v, n, ctx) => ai([...scopeOf(v), ...ctx.files].some(personSees) && !ofKind(v, 'precedent').length ? [item('precedent')] : []),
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
    fill: (v) => twoParts(...row.missing(v, readResearch(v))) }])),
  method: {
    holds: (v) => !v.method?.refusal, // a plan read alone runs no method here (core/web)
    says: (v) => ({ code: v.method.refusal[0], text: `${shortOf(v.method.refusal[0])}: ${v.method.refusal[1]}` }),
    held: [{ code: 'plan-method-moved', byReady: true, again: methodMoved, holds: methodMoved, // another than the one READY bound
      why: (v) => lackingWhy(v, methodMovedWhy(v)) }],
  },
  confirm: {
    // the yes holds for the plan it saw, and of a frozen plan for what it grew by since, but a danger path, until a newer decision takes
    // it back
    holds: (v, n, danger) => Boolean(v.confirm) && !yesTakenBack(v)
      && (v.ready ? !dangerSince(v, danger).length : v.confirm.after === scopeOf(v).length),
    held: [{ code: 'plan-yes-taken', holds: yesTakenBack,
      why: (v) => lateChoices(v, v.confirm.at).map(choiceText).map(ownChoice).join('; ') }],
    // the danger paths that joined since the yes on record; who else the plan affects, for the person to hear with it; the AI's own choices
    // the next yes would take; each stand-in it takes
    says: (v, n, danger) => ({ ...(v.confirm && { yesFor: dangerSince(v, danger) }), affects: affectsOf(v),
      assumed: (v.confirm ? lateChoices(v, v.confirm.at) : ownChoices(v)).map(choiceText), besides: assumedLines(v) }),
    // never handed beside an answer they still owe: the yes is their next message
    fill: (v) => person(questionsIn(v, WAITED_FOR).some((q) => !q.to) ? [] : [{ t: 'confirm', by: '', said: '' }]),
  },
};

/** The rows a plan is asked at `level`, each at its floor there: the level's own, those its method raises or adds, and the sources' where
 * its work must look in one or their file does not read. */
const rubricRows = (view, level) => levelRows(level, { ...raiseOf(view), ...((view.receipts.sources.unreadable
  || sourcesStanding(view).duties.length) && { sources: Object.fromEntries(LEVELS.map((one) => [one, 1])) }) });
/** The rows `view` does not hold at `level`: each its code, its sentence, whether only a person fills it (`theirs`), and what it says. */
const unmet = (view, level, danger) => rubricRows(view, level)
  .filter(({ id, floor }) => !(ROWS[id].once && isFrozen(view)) && !ROWS[id].holds(view, floor[level], danger))
  .map(({ id, code, floor: { [level]: n } }) => ({ id, code, text: shortOf(code),
    ...(ROWS[id].fill?.(view, n, { files: [], checks: [], danger }).whose === 'person' && { theirs: true }),
    ...ROWS[id].says?.(view, n, danger) }));

// what holds a READY plan, one cause per code, in the order they are said: what waits for the person, then for a record, then for `ready`
// last the level, whatever raised it past the one of its READY (a file the person's yes added, a danger zone or a risk area that counts
// since): until `ready` records it anew, with that level's rows (a danger path the AI linked is the yes's own cause, core/ready levelAt; a
// method that moved with the level says both)
const outgrown = (v) => Boolean(v.confirm) && higher(v.level.level, v.ready.level) && !v.unmet.some((row) => row.id === 'confirm')
  && !methodMoved(v);
const HELD = ladder('write', [...['replaces', 'questions', 'confirm', 'contracts', 'method'].flatMap((id) => ROWS[id].held),
  { code: 'plan-outgrown', byReady: true, holds: outgrown, why: outgrownWhy }]);
/** Every cause that holds a READY plan, with what it names in it (none: []): what the gate answers, and what its trace, a session's start
 * and the inbox name. -> [{ code, why, byReady? }] */
const heldCauses = (view) => HELD.filter((cause) => cause.holds(view))
  .map(({ code, why, byReady }) => ({ code, why: why?.(view), ...(byReady && { byReady }) }));
/** The cause among `causes` (its held ones) that only the commit of closed plan `view`'s record frees: one a new READY would, for a closed
 * plan is never made READY again; none: undefined. */
const onlyCommitFrees = (view, causes = heldCauses(view)) => (isClosed(view) ? causes.find((cause) => cause.byReady) : undefined);
/** Whether a plan that misses no row is recorded as READY: a draft; a READY plan the person said yes to again (a danger path joined it: the
 * scope and level that yes covers are the new READY), one that holds another level's rows now, one held by what a new READY frees. */
const readyAgain = (view) => isDraft(view) || (isReady(view)
  && (yesAgain(view) || view.level.level !== view.ready.level || HELD.some((cause) => cause.again?.(view))));

/** The state every answer of a plan that is not made READY holds; `was`: the level its stored READY has; `rows`: how many of the
 * rows its level asks it holds. */
function unreadyState(view) {
  const was = view.ready ? view.ready.level : null;
  const asked = rubricRows(view, view.level.level).length;
  return { id: view.id, ready: false, code: 'plan-not-ready', level: view.level, unmet: view.unmet, parked: null, was,
    rows: { met: asked - view.unmet.length, asked } };
}

module.exports = { ROWS, affectsOf, rubricRows, unmet, heldCauses, onlyCommitFrees, readyAgain, unreadyState };
