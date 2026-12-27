// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A line of a plan's file as the record format defines it and as the fold leaves it: its refs and slot, whose line it is, what
// answers a question or put it off, what a keep keeps, its state.
const { person: { isAiName } } = require('@atlasbound/kit');
const { isBefore, isAfter } = require('../base/time.cjs');
const { WORDS } = require('./codes.cjs');
const { sameName } = require('../base/words.cjs');

const decisionRef = (d) => `${d.plan}/${d.key}`;
const lineKey = (d) => `${d.plan}:${d.line}`; // one line of one plan's file, where a ref names every line of a key
const lineRef = (d) => `decision:${decisionRef(d)}@${d.at}`; // one line itself, apart from another of its plan and key (core/lost)
const lineRefAt = (ref) => (ref.includes('@') ? ref.slice(ref.lastIndexOf('@') + 1) : null); // when the line a line ref names was written
// where two lines of one key meet: its key and scope (a sent record may hold no scope, a folded line holds null)
const slotOf = (d) => `${d.key}|${d.scope ?? null}`;
const sameSlot = (a, b) => slotOf(a) === slotOf(b);
const planSlot = (d) => `${d.plan}/${slotOf(d)}`; // one key and scope of one plan
const saidOf = (record) => (typeof record.said === 'string' ? record.said : ''); // a record's `said`, '' where it holds none
const stepPath = (file) => String(file).split(':')[0].trim(); // `<path>[:<line or symbol>]`: the path is what the plan must cover
/** Whose answer a record says it is, where that is someone other than `person` (who works here); else null. */
const otherOf = (record, person) => (record.saidBy && !sameName(record.saidBy, person) ? record.saidBy : null);
const personSigned = (d) => !d.proposed && !isAiName(d.by); // the person's own record: their name, on words they typed or an act of theirs
// a human's line: the person's own, or someone's answer the AI wrote down, naming whose it is (`saidBy`) and where their words are
const isTheirs = (d) => personSigned(d) || (!d.proposed && Boolean(d.saidBy && d.source));
// in words the person typed: their own, or a colleague's they pass on
const isTypedHere = (d) => !d.saidBy || d.source === WORDS.saidInSession;
// a human's line that holds its key against anyone else's answer; one `stated` (task words, unasked) once the person's yes came after it
const locksKey = (d) => isTheirs(d) && !d.stated;
// the person's question is answered by the person, one parked with someone else (`to`) by any human's line, made after it was written
const personAnswers = (d, q) => d.answers === q.q && isTheirs(d) && !isBefore(d.at, q.at);
const isAnswered = (view, q) => view.decisions.some((d) => personAnswers(d, q));
/** The person's word that put a question off, where no answer of a person ended it since; null where none stands. */
const putOff = (view, q) => (isAnswered(view, q) ? null : view.later.findLast((l) => l.q === q.q && !isBefore(l.at, q.at)) ?? null);
/** The AI's own assumption the work goes on with while a question stays open: only where a message of the person put the question off and
 * told the work to begin (`start`: core/agreement startGiven), never one that asks to replace a decision of theirs (that decision holds
 * meanwhile); null: the question waits for them, whatever the AI assumed. */
const assumedFor = (view, q) => (!q.supersedes.length && putOff(view, q)?.start
  ? view.assumptions.findLast((a) => a.q === q.q && !isBefore(a.at, q.at)) ?? null : null);
/** Whether a question holds its plan's close: a blocking one with no answer; and one that was put off, or that an assumption stands in for,
 * however it was written since and whoever it is addressed to, until it is answered: one put off by words the person typed after that. */
function holdsClose(view, q) {
  const mark = view.later.findLast((l) => l.q === q.q);
  if (mark) return !view.decisions.some((d) => d.answers === q.q && isTheirs(d) && isTypedHere(d) && isAfter(d.at, mark.at));
  return (q.blocking || view.assumptions.some((a) => a.q === q.q)) && !isAnswered(view, q);
}
const isWaiting = (view, q) => !isAnswered(view, q) && !assumedFor(view, q); // the plan goes no further without their answer
const asList = (value) => [].concat(value || []); // a record field that holds one value or a list of them, as a list
// a person's answer (sent or folded) keeping the standing decisions it names, replacing none (state `kept`, core/web): no yes
const isKeep = (d) => asList(d.keeps).length > 0 && !asList(d.supersedes).length;
// a key's person lines (keeps too) no other replaced: each names in `revises` the `at` of those standing when written (steps/batch)
const headsOf = (lines) => lines.filter((d) => !lines.some((o) => o !== d && asList(o.revises).includes(d.at)));
const replacedOf = (d) => asList(d.supersedes).filter((ref) => ref !== decisionRef(d)); // the other decisions it replaces
const personsOwn = (d) => isTheirs(d) && !isKeep(d); // a person's decision, not a keep
// the conflicts some of `lines` are in (core/validity: one object per conflict, on every line of it), each once
const conflictsIn = (lines) => [...new Set(lines.map((d) => d.conflict).filter(Boolean))];
const lineIn = (conflict, plan) => conflict.lines.find((o) => o.plan === plan); // a plan's first line in a conflict
const refsNamed = (record) => [...asList(record.supersedes), ...asList(record.keeps)]; // every ref a record places
// the lines in a conflict that a record names, under any key
const namedInConflict = (record, decisions) => decisions.filter((d) => d.conflict && refsNamed(record).includes(d.ref));
// THE states the fold gives a line (core/validity), read through these names alone
const STATE = Object.freeze({ proposed: 'proposed', revised: 'revised', kept: 'kept', replaced: 'superseded', live: 'active',
  dropped: 'set aside' });
const isLive = (d) => d.state === STATE.live; // it stands for its key and none replaced it (it may be in a conflict)
const isKeeping = (d) => d.state === STATE.kept; // a person's keep that stands: never live itself, it stands in what it keeps
const isReplaced = (d) => d.state === STATE.replaced; // another decision replaced it
const isShown = (d) => d.state !== STATE.revised; // what a text shows of a plan: not a line its plan wrote again
const isDecided = (d) => isLive(d) || isReplaced(d); // what its plan decided, whether or not another plan replaced it since
const holdsAlone = (d) => isLive(d) && !d.conflict; // live, and in no conflict
// the forks a plan asks: the person's questions, and one parked with someone else (`to`) once a human answered it; unanswered it is
// none: it never counts and never waits
const forkQuestions = (view) => view.questions.filter((q) => q.decides && (!q.to || isAnswered(view, q)));
const yesAgain = (view) => isAfter(view.confirm.at, view.ready.at); // a yes given again, to a READY plan
const ofKind = (view, kind) => view.items.filter((i) => i.kind === kind);
const keyArea = (key) => String(key).split('.')[0]; // `auth.session-ttl` -> `auth`

module.exports = { decisionRef, lineKey, lineRef, lineRefAt, slotOf, sameSlot, planSlot, saidOf, stepPath, otherOf, personSigned,
  isTheirs, isTypedHere, locksKey, personAnswers, isAnswered, putOff, assumedFor, holdsClose, isWaiting, asList, isKeep, headsOf,
  replacedOf, personsOwn, conflictsIn, lineIn, refsNamed, namedInConflict, STATE, isLive, isKeeping, isReplaced, isShown, isDecided,
  holdsAlone, forkQuestions, yesAgain, ofKind, keyArea };
