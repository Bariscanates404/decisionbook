// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The READY / not READY reply. READY says the freeze. Not READY says its progress (rows met of rows asked) and only what the
// write changed: a row said before is named by its code with what it counts now, one that did not move by its code alone; the whole
// list and the one add that supplies everything missing come with a `new` and with `ready`.
const { readyMethodLines, planStartLines } = require('./method.cjs');
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, SHOWN: { ready: shown } } = require('../../contracts/codes.cjs');
const { PLAN } = require('../../contracts/planstate.cjs');
const { planPromiseLine, affectsLines, decidedAs, lineAs } = require('./records.cjs');
const { owedLines } = require('./grounding.cjs');
const { readingLines, pinnedLines, respectLines } = require('./contract.cjs');
const { says: { ready: { standards: STANDARDS_SHOWN, ways: WAYS } } } = require('../../contracts/bounds.json');

/** One undecided key done two ways, as the question the AI relays: its top two ways with their counts and one file:line
 * each, then the /decide line that answers it. */
function standardLines(row) {
  const ways = row.values.slice(0, WAYS);
  const cited = ways.filter((way) => way.examples[0]);
  const slots = {
    family: shown.family(row.family),
    part: shown.part(row.part),
    facet: shown.facet(row.facet),
    m: row.m,
    ways: ways.map((way) => filled(WORDS.wayIn, { way: shown.way(way.value), n: way.n })).join(', '),
    examples: cited.map((way) => `${shown.file(way.examples[0].file)}:${way.examples[0].line}`).join(', '),
    key: shown.standard(row.key),
    values: ways.map((way) => `"${shown.way(way.value)}"`).join(', '),
    files: shown.globs((row.globs || []).join(', ')),
  };
  return [filled(WORDS.standardWays, slots), `  ${filled(WORDS.standardAsk, slots)}`];
}

const standardsLines = (rows) => [...rows.slice(0, STANDARDS_SHOWN).flatMap(standardLines),
  ...(rows.length > STANDARDS_SHOWN ? [filled(WORDS.standardsMore, { n: rows.length - STANDARDS_SHOWN })] : [])];

function forksLine(row, level) {
  const counted = row.forks.join(', ') || WORDS.nothing;
  const waits = row.waiting && row.waiting.length ? filled(WORDS.forksWait, { qs: row.waiting.join(', ') }) : '';
  const unread = row.unread && row.unread.length
    ? filled(WORDS.forksUnread, { asked: row.asked, files: shown.unread(row.unread.join(', ')) }) : '';
  return `${filled(WORDS.forksCounted, { counted, level: WORDS.levels[level], needs: row.needs })}${waits}${unread}`;
}

const yesAgainLines = (files = []) => (files.length ? [filled(WORDS.yesAgain, { files: shown.yesFor(files.join(', ')) })] : []);
// why the approval in the request is no yes; who else the plan affects; what a yes would take with it: the AI's own choices, so that one a
// person must decide becomes a question first, and each stand-in
const yesAskedLines = ({ missed, affects = [], assumed = [], besides = [] }) => [
  ...(missed ? [filled(WORDS.requestYes.notCounted, { why: missed })] : []), ...affectsLines(WORDS.yesAffects, affects),
  ...(assumed.length ? [filled(WORDS.yesAssumed, { texts: assumed.map((text) => `"${shown.value(text)}"`).join('; ') })] : []), ...besides];
/** One rubric row a plan does not hold, then what the row counted: the forks, the standards to ask the person, the danger paths
 * that joined after the yes. `known`: the row was said before this write, so its sentence is not said again. */
function unmetLines(row, level, known) {
  const forks = row.forks ? [forksLine(row, level)] : [];
  const standards = row.standards ? standardsLines(row.standards) : [];
  // the planned files not read yet, every one, as one plain list
  const read = row.notRead
    ? [filled(WORDS.researchRead, { read: row.read, needs: row.needs, files: row.notRead.join(', ') || WORDS.nothing })] : [];
  const guide = !known && row.forks ? [WORDS.askGuide] : []; // what to ask about: the gap list, a guide, never records
  const contracts = [...(row.missing ?? []).flatMap((one) => readingLines(one)), ...(row.unnamed ?? [])]; // pins unread, terms unnamed
  return [known ? `${row.code}:` : `${row.code}: ${row.text}`, ...guide, ...forks, ...read, ...owedLines(row.owed), ...standards, ...yesAgainLines(row.yesFor), ...yesAskedLines(row),
    ...replacedLines(row), ...unseenLines(row), ...contracts].map((line) => `  ${line}`);
}

/** A person's standing decision this plan places nowhere (core/ready changedOf): a conflict its line is in, or the files of another
 * plan's decision it holds on; one line each. */
const CHANGED_DECISION = {
  head: (c) => `${c.ref}:`,
  line: (c) => filled(WORDS.replaceHeld,
    { ref: c.ref, value: decidedAs(c, shown), files: shown.globs((c.files ?? []).join(', ')) }),
};
const replacedLines = (row) => (row.changed || []).map((c) => lineAs(c, CHANGED_DECISION));

/** Each choice of the plan nothing was seen for (core/choices unseenChoices). */
const unseenLines = ({ gaps = [] }) => gaps.map((text) => filled(WORDS.gapUnseen, { text: shown.value(text) }));

/** The one add as a draft to write and the call that reads it, above it what its blanks hold if not free text, last what to tell. */
const fillInLines = (next) => (!next?.call ? [next?.tell].filter(Boolean)
  : [`${WORDS.nextAdd}${next.shapes ? `; ${next.shapes}` : ''}:`, next.call, next.tell].filter(Boolean));

/** A row as one text, to tell whether a write moved what is said of it (whose it is moves nothing a reply says). */
const rowSaid = (row) => JSON.stringify({ ...row, theirs: undefined });
/** The rows a plan misses, as a reply says them: with no `before`, every row; with it (a write's reply), the rows the write moved
 * in full and the rest by their codes on one line. */
function missingLines(o) {
  const moved = o.unmet.filter((row) => !o.before || o.before[row.id] !== rowSaid(row));
  const still = o.unmet.filter((row) => !moved.includes(row)).map((row) => row.code);
  return [...moved.flatMap((row) => unmetLines(row, o.level.level, Boolean(o.before && o.before[row.id]))),
    ...(still.length ? [`  ${WORDS.stillUnmet} ${still.join(', ')}`] : [])];
}

/** What a plan is told once, when it is made READY: that it holds no decision of the person (a value their message set is a decision to
 * record); one whose yes came with the request is told to the person. */
const madeNotes = (o) => [...(o.undecided ? [WORDS.statedNote] : []), ...(o.unseen ? [WORDS.requestYes.ready] : [])];

/** Who decided what, as a plan made READY says it for the person: a teammate's words, their own, what was assumed; then each question the
 * work goes on an assumption for (`open`: core/text/records assumedLines). */
const whoDecidedLines = (decided = [], open = []) => [...(decided.length ? [WORDS.whoDecided, ...decided.map(({ as, who, ...d }) => filled(
  WORDS.whoLine[as], { who: shown.by(who), key: shown.key(d.key), value: decidedAs(d, shown) }))] : []), ...open];

/** A plan's state after a write or a `ready`: READY (frozen, with the promise it took on and, once each, the data frame of every
 * pinned contract read for it), not READY (its progress, the rows, the frames of the pins this write first stood on with the call that
 * shows them again, then the fill-in), or the state of a parked, closed or replaced plan, which is only told. */
function readyLines(o) {
  if (o.open?.length) return [filled(WORDS.notCovered[o.code], o), ...o.open]; // never 'pass in silence' while it stands
  if (o.state && o.state !== PLAN.ready) return [`${o.id} ${o.state}`];
  const level = WORDS.levels[o.level.level];
  const parked = o.parked ? filled(WORDS.readyParked, { id: o.parked }) : '';
  const promised = (o.promised || []).map(planPromiseLine);
  if (!o.ready) {
    const progress = filled(WORDS.progress, o.rows);
    return [filled(WORDS.readyNot, { id: o.id, level, parked, progress }), ...missingLines(o),
      ...pinnedLines(o.relied.map((reading) => ({ reading })), o.id, readingLines),
      ...respectLines(o.relied), ...planStartLines(o.planOn), ...fillInLines(o.next), ...promised];
  }
  const askedOnce = o.here ? [] : [WORDS.askedOnce];
  const relied = (o.relied ?? []).flatMap((one) => readingLines(one));
  return [filled(WORDS.readyIs, { id: o.id, level, parked, frozen: WORDS.frozen }), ...readyMethodLines(o.method, o.whens, o.level.level),
    ...affectsLines(WORDS.readyAffects, o.affects), ...whoDecidedLines(o.decided, o.assumed), ...madeNotes(o), ...askedOnce, ...promised,
    ...relied];
}

module.exports = { rowSaid, readyLines };
