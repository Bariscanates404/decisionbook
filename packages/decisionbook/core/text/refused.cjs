// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a writing verb says when it refuses: every refused record of a batch with its place, in one reply; what the plan refuses of
// a question or a step; a yes or a resume no person gave; a close on another branch than the plan's.
const { text: { lines: { filled }, safe: { copyable } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { refused: shown } } = require('../../contracts/codes.cjs');
const { mentions } = require('../../base/words.cjs');
const { decidedAs } = require('./records.cjs');

/** A question that restates a field of the task: which field, and its text. */
const restatesTask = (q, field, text) => filled(WORDS.restates, { q: q.q, field, value: shown.text(text) });
/** Whether a question's text asks the AI's own leave to edit `path`, a file the plan already names (data: `leave`, each form with the file
 * in it): no fork. A question about the product's own permissions is one. */
function asksLeave(text, path) {
  const said = text.toLowerCase().replaceAll('`', '').replaceAll('"', '');
  return WORDS.leave.some((form) => WORDS.leaveVerbs.some((edit) => mentions(said, filled(form, { edit, file: path.toLowerCase() }))));
}
/** A question that asks leave to edit a file the plan already names: which, and why that is no fork. */
const asksPermission = (q, file) => `${filled(WORDS.permission, { q: q.q, file: shown.file(file) })}: ${shortOf('question-permission')}`;
/** A question whose fork a person's standing decision settles: that decision and who made it, then the way on: the same
 * question naming it as what it asks the person to replace. */
const settledDecision = (q, standing) => filled(WORDS.settledBy, { q: q.q, ref: standing.ref, value: decidedAs(standing, shown),
  by: shown.by(standing.by) });
/** A decision refused for the standing decisions it names (`refs`): which, then the way on. -> [code, detail] */
const refusedRefs = (code, refs) => [code, `${shown.refs(refs.join(', '))}: ${shortOf(code)}`];

/** A choice of the AI's, as the refusal of a yes that does not cover it says it. */
const ownChoice = (text) => filled(WORDS.ownChoice, { text: shown.text(text) });

/** Refs that name no standing decision (core/ready unstanding); of one another decision replaced, which holds in its place and how the
 * person takes the old one back. -> [code, detail] */
function unknownRefs(refs, decisions) {
  const [code, detail] = refusedRefs('supersede-unknown', refs);
  const replaced = decisions.filter((d) => refs.includes(d.ref) && d.supersededBy)
    .map((d) => filled(WORDS.replacedSince, { ref: shown.ref(d.ref), by: shown.ref(d.supersededBy) }));
  return [code, [detail, ...new Set(replaced)].join('. ')];
}

/** A keep whose answer says another value than the line it keeps (`kept`): that line, and its value whole, as the one string to copy
 * (a reader cuts a long value). -> [code, detail] */
const keptOtherValue = (kept) => ['keep-other-value',
  `${shown.ref(kept.ref)}: ${shortOf('keep-other-value')}${filled(WORDS.valueToCopy, { value: copyable(kept.value) })}`];

/** A record's place in its batch; one record of an add stands alone, unless a refused plan record stands beside it. */
const recordPlace = (i, count, beside) => (count > 1 || beside ? filled(WORDS.recordOf, { n: i + 1, count }) : '');

/** Every refused record of a batch, as { code, detail }: the first problem's code is the refusal's, each other code is named before its
 * detail, which says first that nothing was written. `refused`: [{ place, problems: [[code, detail], ...] }, ...]. */
function batchRefusal(refused) {
  const [[code]] = refused[0].problems;
  const problemText = ([other, detail]) => (other === code ? detail : `${other}: ${detail}`);
  const recordText = ({ place, problems }) => {
    const said = problems.map(problemText).join(', ');
    return place ? `${place}: ${said}` : said;
  };
  return { code, detail: `${WORDS.noneWritten}: ${refused.map(recordText).join('; ')}` };
}
/** Words the person typed, given as `who`'s, that no format names: the question to put to them and what each answer makes of it. */
const whoseUnasked = (who, said) => filled(WORDS.whoseAsk, { who: shown.by(who), said: shown.text(said) });
/** The words sent as the person's yes to that question are none they typed since: how to send one, and what stands where there is none. */
const whoseNoYes = (who, said) => filled(WORDS.whoseNoYes, { who: shown.by(who), said: shown.text(said) });
/** The words a person was asked about ([{ who, said }]), numbered per teammate, as the record keeps them beside their yes. */
const whoseListing = (asks) => [...Map.groupBy(asks, (one) => one.who)].map(([who, list]) => filled(WORDS.whoseListing,
  { who: shown.by(who), list: list.map((one, i) => `${i + 1}) "${one.said}"`).join(' ') })).join(' ; ');

/** Why a yes or a resume is not the person's; `told`: a message of theirs here says otherwise, else the product saw none, said first. */
const notSaid = (code, told) => [...(told ? [] : [WORDS.unseen]), shortOf(code)].join(': ');

/** A confirm on a plan that grew past what the person saw: what grew. */
const yesOutgrown = (grown) => filled(WORDS.confirmGrew, { what: grown.join('; ') });
/** A confirm after the plan's goal, tasks or checks changed, or it took a choice of the AI's, and no message of the person since: which. */
const yesUnseen = (kinds, choices) => filled(WORDS.confirmUnseen, { what: [...kinds, ...choices.map(ownChoice)].join('; ') });
/** A confirm on words typed before the person saw what reached the plan after the session last spoke to them: what reached it. */
const yesUnshown = (rows) => filled(WORDS.confirmUnshown, { what: [...new Set(rows.map((r) => (r.answers
  ? filled(WORDS.reached.answer, { who: r.saidBy ?? r.by, q: r.answers }) : filled(WORDS.reached.record, r))))].join('; ') });

/** A close on another branch than the plan's: where to close it, and how to bring that branch back if it is gone. */
function closeElsewhere(view, here) {
  const revive = view.branch ? filled(WORDS.branchBack, { b: view.branch }) : WORDS.checkoutDetach;
  const slots = { id: view.id, branch: view.branch || WORDS.detached, revive, here: here || WORDS.detached };
  return filled(WORDS.closeElsewhere, slots);
}

/** What is refused of a teammate's, named by `ref` (their plan's id: its close by an AI session, a compared link; `<plan>/<key>`: a
 * decision written over their line): who committed it, then the way on (`types`: codes shortOf). -> [code, detail] */
const teammates = (code, ref, author, types) => [code, `${shown.refs(ref)} (${WORDS.cameWith} ${shown.author(author)}): ${shortOf(code, types)}`];

const noSuchLine = (source) => filled(WORDS.noSuchLine, { source }); // a record cites a line its file does not have

module.exports = { ownChoice, restatesTask, asksPermission, asksLeave, settledDecision, refusedRefs, unknownRefs, keptOtherValue,
  recordPlace, noSuchLine, batchRefusal, whoseUnasked, whoseNoYes, whoseListing, notSaid, yesOutgrown, yesUnseen, yesUnshown,
  closeElsewhere, teammates };
