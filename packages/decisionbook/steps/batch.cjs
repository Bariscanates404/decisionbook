// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// One write of records to a plan, the same for `new` and `add`: judge every record and name every problem in one reply; judge what the
// person's yes covers; write the batch once; answer with the state it leaves (no show or ready after). Here: the two judgements, each
// record on the write's standing (steps/held), and the one write; its links and the answer are steps/written's.
const { errors: { fail }, person: { typedFor } } = require('@atlasbound/kit');
const { bound, recordProblems, shapesTold, shapeOf, nodeOf, isPlanLink, isLook, refOf } = require('../contracts/shapes.cjs');
const { awaitedOrRefused, asProblem, problemOf } = require('../base/refusal.cjs');
const { anyOverlap, wordGlob } = require('../base/glob.cjs');
const { questionRefused, outcomeAssumed, noForkRefused } = require('../core/ready.cjs');
const { termsNamed, pinsUnread } = require('../core/pins.cjs');
const { termsRefused } = require('../core/text/contract.cjs');
const { isOwnAct, laterUnasked, skipUnasked, ownRefused, comparedUnsaid, saidKept, yesOf } = require('../core/heard.cjs');
const { unnamedRefused, takenRecord, namesLines, signedRecord, NO_VALUE } = require('../core/whose.cjs');
const { isLive, holdsAlone } = require('../contracts/line.cjs');
const { isPointerTool } = require('../contracts/rubric.cjs');
const { recordPlace, batchRefusal, noSuchLine, teammates } = require('../core/text/refused.cjs');
const { startGiven, noAnswer } = require('../core/agreement.cjs');
const { trackedNow } = require('./changed.cjs');
const { openingOf } = require('./opening.cjs');
const { sessionEvidence, actedBy } = require('./heard.cjs');
const { hold, heldPlan, heldWeb } = require('./held.cjs');
const { meetsOnceHeld } = require('./meets.cjs');
const { lookRefused } = require('./looks.cjs');
const { teammateOf, standingLinesOf, teammatesLineRefused } = require('./teammate.cjs');
const { sourceRead, citedLine } = require('./source.cjs');
const { shapeQuoted } = require('../core/carry.cjs');
const { SHOWN } = require('../contracts/codes.cjs');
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
/** The problem of a record whose `<file>:<line>` names no line here (a last newline starts none); a source no ref is its shape's. */
function uncited(io, record) {
  const code = (record.t === 'research' && record.settles && !isLook(record) && 'research-uncited')
    || (shapeOf(record) === 'Gap' && record.source && 'gap-uncited');
  if (!code || bound.problems('ref', record.source).length) return null;
  return citedLine(io, record.source).text !== undefined ? null : [code, noSuchLine(record.source)];
}

/** A confirm judged on the plan as the write leaves it (core/heard yesOf), with what only this step reads for it: the plan's records
 * where a session acts, the policy's zones (a policy that does not read refuses the yes). -> { amended, said?, request? } | { refused } */
async function yesJudged(io, write, confirm, { view, evidence }) {
  const acting = actedBy(evidence);
  const opening = await openingOf(io, acting.heard, write);
  const rows = acting.actor.who === 'prompt' ? heldPlan(io, write).rows : [];
  return yesOf(confirm, acting, { ...store.bookConfig(io), rows, view, opening });
}

/** A `compared` link is the person's answer to the lost item it names (core/lost), on a plan of this clone's own (a teammate clears
 * theirs), in their words (core/heard). -> [code, detail] | null */
async function comparedRefused(io, write, value, evidence) {
  if (value.rel !== 'compared') return null;
  const teammate = await teammateOf(io, write.id);
  return teammate ? teammates('compared-theirs', write.id, teammate) : comparedUnsaid(value, actedBy(evidence));
}

/** A put-off of a question the plan does not ask, a source left out that no record says could not be used, else an act only the person
 * gives (an aside, a put-off, a source left out) that is not theirs
 * (core/heard): who acts is asked only for such an act. -> [code, detail] | null */
const ownActRefused = (view, value, evidence) => laterUnasked(view, value) ?? skipUnasked(view, value)
  ?? (isOwnAct(value) ? ownRefused(view, value, actedBy(evidence)) : null);

/** `raw` signed as the product signs it (core/whose): taken by who acts, then, a decision, a waiver or an unlink, judged whose it is on
 * what this step gathers for it: the web's decisions where it names lines, the other plans' lines a decision would meet once held, and
 * what the product reads itself at the source of a record given as someone else's answer. The `value` is what is stored. */
async function signed(io, write, raw, { view, evidence }) {
  const taken = takenRecord(raw, evidence.person, view);
  if (!taken.sent) return taken;
  const decisions = namesLines(taken.sent) ? heldWeb(io, write).decisions : [];
  const read = taken.sent.saidBy && typeof taken.sent.source === 'string' ? await sourceRead(io, taken.sent.source) : undefined;
  const meets = taken.sent.t === 'decision' ? meetsOnceHeld(io, write, { ...taken.sent, by: taken.named }) : [];
  const made = signedRecord(taken, { ...actedBy(evidence), view, decisions, read, meets });
  return { ...made, refused: made.refused ?? noAnswer(made.value, { view, heard: evidence.heard }) };
}

/** The `at` of each standing person line of `d`'s key in `view` (standingLinesOf), the product's stamp, never the sender's, so lines
 * written apart meet in a conflict (core/validity). -> [at] | undefined */
const revisedAt = (view, d, standing = standingLinesOf(view, d)) => (standing.length ? standing.map((o) => o.at) : undefined);

/** A tool's answer sent as research is stored as a pointer to what it pointed at (contracts/rubric isPointerTool). */
const pointerOf = ({ tool, asked, answer, source }) => ({ t: 'pointer', tool, asked, answer, ...(source !== undefined && { source }) });

/** The person's words a record stands on, their whole sentences: an act of theirs with their name, a passage they pasted from a source. */
function wordsStored(value, { person, heard }) {
  if (isOwnAct(value) || value.rel === 'compared') return { said: saidKept(value, heard), by: person };
  return isLook(value) && value.said ? { said: saidKept(value, heard) } : {};
}
/** A record as it is stored: a plan word in the protect verb's reading (`src` is `src/**`); a confirm with what changed since the person
 * saw the plan, an aside and a compared link with their words (core/heard), each signed with their name; a decision with its commit. */
async function storedForm(io, value, { tracked, yes, view, evidence: { person, heard } }) {
  if (value.t === 'research' && isPointerTool(value.tool)) return pointerOf(value);
  // by: the gate's
  const planned = isPlanLink(value) ? { to: refOf('file', wordGlob(nodeOf(value.to).value, tracked)), by: undefined } : {};
  const amended = yes ? { amended: yes.amended, request: yes.request, open: yes.open, by: person,
    ...(yes.said !== undefined && { said: yes.said }) } : {};
  const head = value.t === 'decision' ? { head: await io.git.head(), revises: revisedAt(view, value) } : {};
  const start = value.t === 'later' && { start: startGiven(value, { view, heard }) }; // the product's, never the sender's
  return { ...value, ...planned, ...amended, ...wordsStored(value, { person, heard }), ...head, ...start };
}

/** A record's shape problems; none for an answer already refused for the value it lacks: that is named once, by what to add. */
const shapeProblems = (value, refused) => (refused && refused[0] === NO_VALUE ? [] : recordProblems(value));

// a shape stands word for word in a message the person typed in this session, or in what the product itself read at its source
const shapeRefused = async (io, value, evidence) => (value.t !== 'shape' || typeof value.text !== 'string' || shapeQuoted(value.text,
  evidence.heard, typeof value.source === 'string' ? await sourceRead(io, value.source) : null) ? null
  : ['shape-unquoted', SHOWN.refused.text(value.text)]);

/** One record against the plan as the write leaves it so far -> { problems } | { record, existing }: every reason it is refused, in one
 * pass (its shape and checks, what the plan refuses of it, a yes no person gave, a cited line not here); one that holds comes back as
 * stored, with the decisions already on the files it names (a key in a conflict as that conflict). */
async function judgeRecord(io, write, sent, { tracked, evidence }) {
  const { view } = heldPlan(io, write);
  const { value, refused: refusedAs } = await signed(io, write, sent, { view, evidence });
  const shaped = shapeProblems(value, refusedAs);
  const files = Array.isArray(value.files) ? value.files : [];
  const decisions = value.t === 'question' || files.length ? heldWeb(io, write).decisions : [];
  const yes = value.t === 'confirm' ? await yesJudged(io, write, value, { view, evidence }) : null;
  const problems = [unnamedRefused(value, evidence.person, typedFor(io)), // no name first: its shape's too
    outcomeAssumed(view, value), ...shaped, refusedAs, value.t === 'question' && questionRefused(view, decisions, value),
    noForkRefused(view, value),
    ...(shaped.length ? [] : [ownActRefused(view, value, evidence), await comparedRefused(io, write, value, evidence),
      problemOf(() => lookRefused(io, write.id, value, evidence.heard))]),
    await teammatesLineRefused(io, write.filed, value),
    await shapeRefused(io, value, evidence),
    yes && yes.refused,
    problemOf(() => uncited(io, value))].filter(Boolean);
  if (problems.length) return { problems };
  const existing = decisions.filter((d) => isLive(d) && anyOverlap(d.files, files))
    .map((d) => (holdsAlone(d) ? { ref: d.ref, key: d.key, scope: d.scope, value: d.value } : { ref: d.ref, conflict: d.conflict }));
  return { record: await storedForm(io, value, { tracked, yes, view, evidence }), existing };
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
    } else refused.push({ place: recordPlace(values.indexOf(sent), values.length, besideHead), problems: judged.problems });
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
  const brought = await linksBrought(io, write, values); // step 3: the links the write brings, then the one write
  return store.commit(io, write) === false ? null : writtenState(io, write, { before, beside, held, ...brought });
}

/** Steps 1 and 2 short of the write: every record judged and held, or the batch's one refusal thrown. -> the records held */
async function judgedBatch(io, write, values, { tracked, refusedHead }) {
  const evidence = await sessionEvidence(io); // read once: the person's prompts, their Allow of this call's prompt; who acts where asked
  const { held, refused } = await judgeAll(io, write, values, { tracked, evidence, besideHead: refusedHead.length > 0 });
  const allRefused = [...refusedHead, ...refused, ...termsUnread(io, write, { values, held, besideHead: refusedHead.length > 0 })];
  if (!allRefused.length) return held;
  const { code, detail } = batchRefusal(allRefused);
  const lacked = allRefused.some((one) => one.problems.some(([why]) => why === 'research-first')) ? [{ t: 'research' }] : [];
  throw Object.assign(fail(code, detail), { refused: allRefused, ...shapesTold([...values, ...lacked]) }); // a kind sent wrong or lacked
}

module.exports = { writeBatch };
