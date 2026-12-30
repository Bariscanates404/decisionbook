// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// One write of records to a plan, the same for `new` and `add`: judge every record and name every problem in one reply; judge what the
// person's yes covers; write the batch once; answer with the state it leaves (no show or ready after). Here: the two judgements, each
// record on the write's standing (steps/held), and the one write; its links and the answer are steps/written's.
const { errors: { fail }, person: { typedFor } } = require('@atlasbound/kit');
const { recordProblems, shapesTold, isPlanLink } = require('../contracts/shapes.cjs');
const { awaitedOrRefused, asProblem } = require('../base/refusal.cjs');
const { anyOverlap } = require('../base/glob.cjs');
const { termsNamed, pinsUnread } = require('../core/pins.cjs');
const { termsRefused } = require('../core/text/contract.cjs');
const { yesOf } = require('../core/heard.cjs');
const { unnamedRefused, takenRecord, namesLines, signedRecord, NO_VALUE } = require('../core/whose.cjs');
const { isLive, holdsAlone } = require('../contracts/line.cjs');
const { recordPlace, batchRefusal } = require('../core/text/refused.cjs');
const { noAnswer } = require('../core/agreement.cjs');
const { trackedNow } = require('./changed.cjs');
const { openingOf, approvalLeft } = require('./opening.cjs');
const { sessionEvidence, actedBy, keepQuestion } = require('./heard.cjs');
const { hold, heldPlan, heldAsRead, heldWeb, heldTrial } = require('./held.cjs');
const { recordRefused, recordStored } = require('./recordrules.cjs');
const { sourceRead } = require('./source.cjs');
const { unmetBefore, besideBegun, linksBrought, writtenState } = require('./written.cjs');
const store = require('./store.cjs');

// a record naming a term of a pin that applies to the plan as the whole write leaves it (a link after the record too) and is not verified
// here (never read included) plans on what no one read: refused, with what to tell; judged once every record of the write is held
function termsUnread(io, write, { values, held, besideHead }) {
  const termed = held.filter(({ record }) => ['decision', 'assumption', 'item'].includes(record.t)); // no web told for a write of none
  const view = termed.length ? heldWeb(io, write).views.find((v) => v.id === write.id) : null;
  const unread = termed.length ? pinsUnread(view) : [];
  return termed.flatMap(({ record, sent }) => {
    const named = termsNamed(view, [record], false).filter((term) => term.named).map((term) => term.ref);
    if (!named.length) return [];
    return [{ place: recordPlace(values.indexOf(sent), values.length, besideHead), problems: [termsRefused(named, unread, write.fresh)] }];
  });
}
/** A confirm judged on the plan as the write leaves it (core/heard yesOf), with what only this step reads for it: the plan's records
 * where a session acts, the policy's zones (a policy that does not read refuses the yes). -> { amended, said?, request? } | { refused } */
async function yesJudged(io, write, confirm, evidence) {
  const acting = actedBy(evidence);
  const opening = await openingOf(io, acting.heard, write);
  const rows = acting.actor.who === 'prompt' ? heldPlan(io, write).rows : [];
  return yesOf(confirm, acting, { ...store.bookConfig(io), rows, view: heldAsRead(io, write), opening });
}

/** What is wrong with a record as it is `taken` (core/whose), before a rule reads what it says: no name to sign it, its shape (none for an
 * answer refused for the value it lacks: named once, by what to add), whose words it holds left out. Past it every rule is handed a
 * record whose shape holds. -> [[code, detail]] */
function formRefused(io, { value, sent, named, refused }, person) {
  const as = value ?? { ...sent, by: named };
  return [unnamedRefused(as, person, typedFor(io)), ...(refused?.[0] === NO_VALUE ? [] : recordProblems(as)), refused].filter(Boolean);
}
/** `taken` signed (core/whose): a decision, a waiver or an unlink judged whose it is on what this step gathers for it: the web's decisions
 * where it names lines, the other plans' lines a decision would meet once held, and what the product reads itself at the source of a
 * record given as someone else's answer; any other as it was taken. The `value` is what is stored. -> { value, refused?, asks? } */
async function signed(io, write, taken, { view, evidence }) {
  if (!taken.sent) return taken;
  const decisions = namesLines(taken.sent) ? heldWeb(io, write).decisions : [];
  const read = taken.sent.saidBy && taken.sent.source ? await sourceRead(io, taken.sent.source) : undefined;
  const tried = taken.sent.t === 'decision' ? heldTrial(io, write, { ...taken.sent, by: taken.named }).decisions : [];
  // the line as a merge would meet it: the newest of its key in this plan, with the other plans' lines it meets (core/validity)
  const own = tried.filter((d) => d.plan === write.id && d.key === taken.sent.key).sort((a, b) => a.line - b.line).at(-1);
  const made = signedRecord(taken, { ...actedBy(evidence), view, decisions, read, meets: own?.meets ?? [] });
  return { ...made, refused: made.refused ?? noAnswer(made.value, { view, heard: evidence.heard }) };
}

/** One record against the plan as the write leaves it so far -> { problems, asks? } | { record, existing }: what is wrong with its form, or
 * every reason the plan refuses it, in one pass; one that holds comes back as stored, with the decisions already on the files it names (a
 * key in a conflict as that conflict). */
async function judgeRecord(io, write, sent, { tracked, evidence }) {
  const { view } = heldPlan(io, write);
  const taken = takenRecord(sent, evidence.person, view);
  const misformed = formRefused(io, taken, evidence.person);
  if (misformed.length) return { problems: misformed };
  const { value, refused, asks } = await signed(io, write, taken, { view, evidence });
  const files = value.files ?? []; // an optional field sent as null is one left out
  const decisions = value.t === 'question' || files.length ? heldWeb(io, write).decisions : [];
  const yes = value.t === 'confirm' ? await yesJudged(io, write, value, evidence) : null;
  const ask = { io, write, view, value, decisions, evidence, tracked, yes };
  const problems = await recordRefused(ask, refused);
  if (problems.length) return { problems, asks };
  const existing = decisions.filter((d) => isLive(d) && anyOverlap(d.files, files))
    .map(({ ref, key, scope, value: held, by, said, saidBy, conflict, state }) => (holdsAlone({ state, conflict })
      ? { ref, key, scope, value: held, by, said, saidBy } : { ref, conflict }));
  return { record: await recordStored(ask), existing };
}

/** Steps 1 and 2: each record judged as if the ones before it were written, held when it passes; a refused one named with its place,
 * the rest still judged; a refusal thrown while one is read is its problem, a fault passes. -> { held, refused } */
async function judgeAll(io, write, values, { tracked, evidence, besideHead }) {
  const held = [];
  const refused = [];
  const isYes = (value) => value?.t === 'confirm'; // a yes covers the plan as the write leaves it: judged and stamped after the rest
  for (const sent of [...values.filter((value) => !isYes(value)), ...values.filter(isYes)]) {
    const judged = await awaitedOrRefused(() => judgeRecord(io, write, sent, { tracked, evidence }),
      (refusal) => ({ problems: [asProblem(refusal)] }));
    if (!judged.problems) {
      hold(io, write, judged.record);
      held.push({ t: judged.record.t, existing: judged.existing, record: judged.record, sent });
    } else {
      const place = recordPlace(values.indexOf(sent), values.length, besideHead);
      refused.push({ place, problems: judged.problems, asks: judged.asks });
    }
  }
  return { held, refused };
}

/** `write`: what one write holds (steps/held), for a `new` its plan record; `refusedHead`: that record's problems. Nothing is written
 * unless every record holds. -> null where another process made a new's file meanwhile: nothing was written. */
async function writeBatch(io, write, values, refusedHead) {
  const beside = besideBegun(io, values);
  const tracked = values.some(isPlanLink) ? await trackedNow(io) : []; // git is asked only for a plan link
  const before = unmetBefore(io, write);
  const held = await judgedBatch(io, write, values, { tracked, refusedHead });
  const missed = await approvalLeft(io, write);
  const brought = await linksBrought(io, write, values); // step 3: the links the write brings, then the one write
  return store.commit(io, write) === false ? null : writtenState(io, write, { before, beside, held, missed, ...brought });
}

/** Steps 1 and 2 short of the write: every record judged and held, or the batch's one refusal thrown. -> the records held */
async function judgedBatch(io, write, values, { tracked, refusedHead }) {
  const evidence = await sessionEvidence(io); // read once: the person's prompts and answers; who acts where asked
  const { held, refused } = await judgeAll(io, write, values, { tracked, evidence, besideHead: refusedHead.length > 0 });
  const allRefused = [...refusedHead, ...refused, ...termsUnread(io, write, { values, held, besideHead: refusedHead.length > 0 })];
  if (!allRefused.length) return held;
  const asks = refused.map((one) => one.asks).filter(Boolean); // put to the person by the refusal: their next message answers
  if (asks.length) keepQuestion(io, io.session, asks);
  const { code, detail } = batchRefusal(allRefused);
  const lacked = allRefused.some((one) => one.problems.some(([why]) => why === 'research-first')) ? [{ t: 'research' }] : [];
  const said = allRefused.map(({ place, problems }) => ({ place, problems }));
  throw Object.assign(fail(code, detail), { refused: said, ...shapesTold([...values, ...lacked]) }); // a kind sent wrong or lacked
}

module.exports = { writeBatch };
