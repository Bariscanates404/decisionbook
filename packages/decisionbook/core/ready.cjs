// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a plan's rubric rows read (core/rubric holds each row's tests): the forks it settled, the research it read, the person's
// answers and yes, the level it is read at; which questions, assumptions and no-fork items a write may add; when READY is stored again.
const { FORKS, higher, levelRows, isPointerTool } = require('../contracts/rubric.cjs');
const { shortOf } = require('../contracts/codes.cjs');
const { restatesTask, asksPermission, settledDecision, unknownRefs } = require('./text/refused.cjs');
const { asksLeave, refOf, isLook } = require('../contracts/shapes.cjs');
const { globCovers, globsOverlap, anyOverlap, isGlob } = require('../base/glob.cjs');
const { personAnswers, isWaiting, putOff, personSigned, isTheirs, holdsAlone, locksKey, isLive, isKeeping, isDecided, conflictsIn,
  lineIn, isKeep, ofKind, stepPath, forkQuestions, yesAgain, asList } = require('../contracts/line.cjs');
const { alike, wordCount, mentions } = require('../base/words.cjs');
const { isAfter } = require('../base/time.cjs');
const { scopeOf, seenView, dangerSince } = require('./fold.cjs');
const { planLevel } = require('./level.cjs');
const { pinsMoved } = require('./pins.cjs');
const { methodMoved } = require('./method.cjs');
const { raisesOf } = require('./looks.cjs');

function lands(v, effect) {
  const kind = effect.split(':')[0];
  const value = effect.slice(effect.indexOf(':') + 1);
  if (kind === 'file') return scopeOf(v).some((glob) => globsOverlap(glob, value));
  return kind === 'check' ? v.checks.some((c) => c.id === value) : ofKind(v, kind).some((i) => i.text === value);
}
const askedFork = (v, d) => d.effect.length > 0 && d.effect.every((e) => lands(v, e)) && personSigned(d)
  && forkQuestions(v).some((q) => q.whyNotCode && personAnswers(d, q));
const forksOf = (v) => [
  ...new Set(
  [...[...v.research, ...v.looks].map((r) => r.settles).filter(Boolean),
    ...v.decisions.filter((d) => askedFork(v, d)).map((d) => d.key)])];
// Research is the AI's own reading: a record counts only where its source names a file of this repository read in the plan's sessions
// (`receipts.read`, steps/here); a tool's answer is a pointer (steps/batch), never research. What it lacks names the planned files that are
// here and were not read. a run probe also names what it ran (its command): one that runs a file the session read rests on that reading
const citedFiles = (r) => `${r.source || ''} ${r.tool === 'run' ? r.asked : ''}`.split(/[,;\s]+/)
  .map((s) => stepPath(s).replace(/^\.\//, '')).filter(Boolean);
const readResearch = (v) => v.research.filter((r) => citedFiles(r).some((file) => v.receipts.read.includes(file)));
/** A frozen plan at the level it was made READY at: what it read and looked in is not asked again, only at a higher level. */
const isFrozen = (v) => Boolean(v.ready) && !higher(v.level.level, v.ready.level);
const unreadPlanned = (v) => v.receipts.there.filter((file) => scopeOf(v).includes(file) && !v.receipts.read.includes(file));
// a file the plan names was read, or is not here yet (a new file has nothing to read)
const readOrNew = (v, file) => v.receipts.read.includes(file) || !v.receipts.there.includes(file);
// "no further fork" with its reason stands for the forks beyond those found (ADR I-19): never while a person's choice waits (the AI's
// own answer still waits), only once the asking reached the number or each planned path has its own (`file`; at critical one read in
// the plan's sessions, never a tool's pointer) saying why nothing there is open (`unread`: the paths with none)
const noFork = (v, n) => {
  const said = ofKind(v, FORKS.NONE).filter((i) => wordCount(i.text) >= FORKS.NONE_WORDS);
  const asked = forkQuestions(v);
  const own = said.filter((i) => i.file && (v.level?.level !== 'critical' || readOrNew(v, stepPath(i.file)))); // critical: read it
  const unread = asked.length >= n ? [] : scopeOf(v).filter((glob) => !own.some((i) => globCovers(glob, stepPath(i.file))));
  return said.length > 0 && { waiting: asked.filter((q) => isWaiting(v, q)).map((q) => q.q), unread, asked: asked.length };
};
// a decision of theirs written after the person's yes takes it back: of a draft any (but one stated before the plan), it was not whole when
// they said it; of a frozen plan a keep of a decision a question or a decision of the plan names to replace, what the plan was to replace
// they kept since (core/gate). A record keeps no mark of its message, so the order decides, never the words: one word typed twice is two
// answers. A keep of any other line stands beside the plan
const namedToReplace = (v) => [...v.questions, ...v.decisions].flatMap((record) => asList(record.supersedes));
const takesBack = (v, d) => (!v.ready && isTheirs(d) && !d.stated)
  || (isKeep(d) && d.keeps.some((ref) => namedToReplace(v).includes(ref)));
const yesTakenBack = (v) => Boolean(v.confirm) && v.decisions.some((d) => isAfter(d.at, v.confirm.at) && takesBack(v, d));
/** The level a plan's rubric is read at: the one code decides (`level`), but a frozen plan keeps the level of its READY for as long
 * as its yes holds: what the AI linked to it since changes nothing, a danger path that joined it does, and so does a file the
 * person's yes to the gate added (core/fold seenLinks) where the paths that yes covers run at a higher level. */
function levelAt(v, level, danger, risk) {
  if (!(v.ready && v.ready.level && v.confirm && !yesAgain(v) && !dangerSince(v, danger).length)) return level;
  const seen = planLevel(seenView(v), danger, risk).level;
  return higher(seen, v.ready.level) ? seen : v.ready.level;
}
// a person's standing decision settles a question of its key on these files, and one whose text names it (its id, or decision:<key>
// of another plan's); not a question that names it as what it asks the person to replace (`supersedes`), nor the question it answers
// (sent again), and it must stand
const settledBy = (view, decisions, q) => decisions.filter((d) => d.plan !== view.id || d.answers !== q.q)
  .find((d) => holdsAlone(d) && locksKey(d) && !asList(q.supersedes).includes(d.ref)
  && ((d.key === q.decides && (!d.files.length || !scopeOf(view).length || anyOverlap(d.files, scopeOf(view))))
    || (d.plan !== view.id && [d.ref, refOf('decision', d.key)].some((name) => mentions(q.text, name)))));

// THE reading of a `supersedes`/`keeps` ref: another plan's standing decision or a person's keep of one (or one this plan's READY replaced,
// or one replaced by a decision named beside it: taken back from it), or a decision of this plan (core/web) -> refs naming none
const unstanding = (view, decisions, refs) => asList(refs).filter((ref) => !decisions.some((d) => d.ref === ref && (d.plan === view.id
  || isLive(d) || isKeeping(d) || String(d.supersededBy).startsWith(`${view.id}/`) || asList(refs).includes(d.supersededBy))));
function questionRefused(view, decisions, q) {
  const field = FORKS.TASK.find((name) => view[name] && alike(q.text, view[name], FORKS.RESTATE));
  if (field) return ['question-restates', restatesTask(q, field, view[field])];
  const named = newPathsOf(view, []).find((path) => asksLeave(q.text, path)); // leave to edit a file the plan names is no fork
  if (named) return ['question-permission', asksPermission(q, named)];
  const unknown = unstanding(view, decisions, q.supersedes);
  if (unknown.length) return unknownRefs(unknown, decisions);
  const settled = settledBy(view, decisions, q);
  return settled ? ['question-settled', settledDecision(q, settled)] : null;
}

/** A `new` whose records (`values`) bring no research plans on what no one read, whatever its level; a tool's answer is a pointer and a
 * look in a source of the team is no reading of the code. -> [code, detail] | null */
const ungrounded = (values) => (values.some((value) => value?.t === 'research' && !isPointerTool(value.tool) && !isLook(value)) ? null
  : ['research-first', shortOf('research-first')]);

/** An assumption that changes an outcome, or does not say whether it does, is the person's to decide: refused, but where it stands in for
 * a question they put off. -> [code, detail] | null */
function outcomeAssumed(view, record) {
  if (record.t !== 'assumption' || record.changes === 'nothing-seen') return null;
  const asked = view.questions.find((q) => q.q === record.q);
  return asked && putOff(view, asked) ? null : ['assumption-outcome', shortOf('assumption-outcome')];
}

/** "No further fork" with no why is refused, and so is one about a file the plan does not plan (the files it names are the plan's);
 * stated beside questions that wait, it counts only once the person answered them (HOLDS). */
function noForkRefused(view, record) {
  if (record.t !== 'item' || record.kind !== FORKS.NONE) return null;
  if (wordCount(record.text) < FORKS.NONE_WORDS) return ['no-fork-unsaid', shortOf('no-fork-unsaid')];
  const planned = !record.file || scopeOf(view).some((glob) => globCovers(glob, stepPath(record.file)));
  return planned ? null : ['no-fork-unplanned', `${record.file}: ${shortOf('no-fork-unplanned')}`];
}

// a new file is a planned path or step file no glob and not tracked (none tracked: every file the plan names); a key done two ways
// is decided by a person's standing decision of it in any plan
function newPathsOf(v, tracked) {
  return [...new Set([...scopeOf(v), ...v.steps.map((s) => stepPath(s.file))])].filter((p) => !isGlob(p) && !tracked.includes(p));
}
const undecidedOf = (rows, decisions) => rows
  && rows.filter((row) => !decisions.some((d) => d.key === row.key && isDecided(d) && isTheirs(d)));

/** The person's standing decisions draft `v` places before READY: each conflict a person's line of `v` is in (core/validity: only their
 * answer ends it), and one of another plan that holds on a file `v` edits (`holdsOn`), unless a person's answer here replaces or keeps it,
 * a blocking question names it (core/whose), or a non-goal item covers it. -> [{ ref, conflict } | { ref, value | conflict, files }] */
function changedOf(v, decisions, holdsOn) {
  const mine = decisions.filter((d) => d.plan === v.id && isTheirs(d));
  const contested = conflictsIn(mine).map((conflict) => ({ ref: lineIn(conflict, v.id).ref, conflict })); // it holds a READY plan too
  if (v.stage !== 'draft') return contested;
  const asked = v.questions.filter((q) => q.blocking).flatMap((q) => q.supersedes);
  const placed = [...mine.flatMap((d) => [...d.supersedes, ...d.keeps, ...(d.conflict?.refs ?? [])]), ...asked,
    ...ofKind(v, 'non-goal').flatMap((i) => i.covers)]; // a line in a conflict with one of `v` is said there
  const held = decisions.filter((o) => o.plan !== v.id && isLive(o) && isTheirs(o) && !placed.includes(o.ref))
    .map((o) => ({ ref: o.ref, ...(o.conflict ? { conflict: o.conflict } : { value: o.value }),
      files: scopeOf(v).filter((f) => anyOverlap([f], holdsOn(o))) }));
  return [...contested, ...held.filter((o) => o.files.length)];
}

/** The state every answer of a plan that is not made READY holds; `was`: the level its stored READY has; `rows`: how many of the
 * rows its level asks it holds. */
function unreadyState(view) {
  const was = view.ready ? view.ready.level : null;
  const asked = levelRows(view.level.level, raisesOf(view)).length;
  return { id: view.id, ready: false, code: 'plan-not-ready', level: view.level, unmet: view.unmet, parked: null, was,
    rows: { met: asked - view.unmet.length, asked } };
}

// after a write a complete draft becomes READY; a READY plan is frozen, and stored again only when it holds a yes newer than its READY
// (a danger path joined it and the person said yes again: the scope and level that yes covers are the new READY), or it grew to a
// higher level and holds that level's rows now, or the pins it rests on are other ones
const readyAgain = (v) => v.state === 'draft'
  || (v.state === 'ready' && (yesAgain(v) || v.level.level !== v.ready.level || pinsMoved(v).length > 0 || methodMoved(v)));

module.exports = { forksOf, noFork, yesTakenBack, unreadyState, levelAt, unstanding, questionRefused, ungrounded, outcomeAssumed,
  noForkRefused, newPathsOf, undecidedOf, changedOf, readyAgain, readResearch, unreadPlanned, isFrozen };
