// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A history read by the questions the rules ask, each answered without scanning the list. reviewRecords() walks the list ONCE, and at every
// acceptance it asks what was said to a proposal so far; looking that up by a scan made the walk quadratic. So each history has one index
// beside it, extended record by record as the walk appends. The index holds nothing that `order` and `records` do not say and is never part
// of an answer: it is how a history is read, not what it is. A history only grows, and reviewRecords() is its only writer; an index that
// has read more than its history holds is thrown away and read again.
const { recordType, recordBody } = require('./helpers.cjs');

const INDEXES = new WeakMap(); // history -> its index; gone with the history
const ANSWERS = ['approval', 'rejection', 'abstention'];

const CLASH = null; // what a term id maps to when two lines of ancestors gave it two kinds: no kind equals it
const NO_KINDS = new Map();

const emptyIndex = () => ({ read: 0, place: new Map(), byType: new Map(), answers: new Map(), acceptance: new Map(), accepted: new Map(),
  rivals: new Map(), ended: new Set(), relied: new Map(), kinds: new Map() });
/** The list under `key`, made on first use. */
const listAt = (map, key) => map.get(key) ?? map.set(key, []).get(key);
// keys of two ids: an id holds no space (kit's `id`), so the pair is unambiguous
const typeKey = (contract, type) => `${contract} ${type}`;
const rivalKey = (proposal) => `${proposal.signed.contract} ${recordBody(proposal).replaces ?? ''}`;
const answerKey = (proposalId, type) => `${proposalId} ${type}`;

/** A consumer's newer reliance replaces the ones it names as predecessors; nobody replaces another's. What is left per contract is what
 * each relies on now. */
function noteReliance(index, id, record) {
  const heads = index.relied.get(record.signed.contract) ?? index.relied.set(record.signed.contract, new Map()).get(record.signed.contract);
  for (const before of record.signed.predecessors) if (heads.get(before)?.consumer === recordBody(record).consumer) heads.delete(before);
  heads.set(id, recordBody(record));
}

/** The term kinds of several lines as one Map(term id -> kind): the same object when the lines are one (a chain shares one map), else their
 * union, where an id that two lines gave two kinds is a CLASH. */
function unitedKinds(maps) {
  const [first = NO_KINDS, ...others] = new Set(maps);
  if (!others.length) return first;
  const all = new Map(first);
  for (const map of others) for (const [id, kind] of map) all.set(id, all.has(id) && all.get(id) !== kind ? CLASH : kind);
  return all;
}

/** The term kinds a record leaves to what descends from it: the ones before it, and its own terms when it is a revision. Copied only when
 * it adds an id. */
function kindsWith(before, record) {
  const added = recordType(record) === 'contract-revision' ? recordBody(record).terms.filter((term) => !before.has(term.id)) : [];
  return added.length ? new Map([...before, ...added.map((term) => [term.id, term.kind])]) : before;
}

// What the index notes of a standing record beyond its place and its type, by type.
const NOTES = {
  proposal: (index, id, record) => listAt(index.rivals, rivalKey(record)).push(id),
  acceptance: (index, id, record, history) => {
    index.acceptance.set(recordBody(record).proposal, [id, record]);
    listAt(index.accepted, record.signed.contract).push(recordBody(history.records[recordBody(record).proposal]).revision);
  },
  expiry: (index, id, record) => index.ended.add(recordBody(record).ends),
  reliance: noteReliance,
};

/** One more standing record read into the index: its place, the term kinds below it, its contract and type, and what its type adds. */
function indexRecord(index, history, id) {
  const record = history.records[id];
  const type = recordType(record);
  index.place.set(id, index.read);
  index.kinds.set(id, kindsWith(unitedKinds(record.signed.predecessors.map((before) => index.kinds.get(before))), record));
  listAt(index.byType, typeKey(record.signed.contract, type)).push([id, record]);
  if (ANSWERS.includes(type)) listAt(index.answers, answerKey(recordBody(record).proposal, type)).push([id, record]);
  else if (Object.hasOwn(NOTES, type)) NOTES[type](index, id, record, history);
}

/** The index of a history, read up to its last record. */
function indexOf(history) {
  if ((INDEXES.get(history)?.read ?? 0) > history.order.length) INDEXES.delete(history);
  const index = INDEXES.get(history) ?? INDEXES.set(history, emptyIndex()).get(history);
  for (; index.read < history.order.length; index.read += 1) indexRecord(index, history, history.order[index.read]);
  return index;
}

/** The place of a standing record in the history's order: the only "before" and "after" a rule may ask about. */
const placeInOrder = (history, id) => indexOf(history).place.get(id);
/** The standing records of one type in one contract, as [id, record] pairs in the history's order. */
const ofType = (history, type, contract) => indexOf(history).byType.get(typeKey(contract, type)) ?? [];
/** The standing answers of one type (approval, rejection, abstention) to one proposal, as [id, record] pairs in the history's order. */
const answersTo = (history, proposalId, type) => indexOf(history).answers.get(answerKey(proposalId, type)) ?? [];
/** The acceptance record that made a proposal final, as [id, record], or undefined: review lets at most one stand per proposal. */
const acceptanceOf = (history, proposalId) => indexOf(history).acceptance.get(proposalId);
/** The ids of the accepted revisions of a contract, oldest first: what its acceptance records made final, in their order. Nothing else is
 * accepted. */
const acceptedRevisions = (history, contract) => indexOf(history).accepted.get(contract) ?? [];
/** The ids of the proposals that compete with a standing proposal: the others of its contract that replace the same revision, in the
 * history's order. */
const rivalsOf = (history, proposalId) => (indexOf(history).rivals.get(rivalKey(history.records[proposalId])) ?? []).filter(
  (id) => id !== proposalId);
/** Has an expiry record named this record? What has ended, ended by a record and never by a clock. */
const hasEnded = (history, id) => indexOf(history).ended.has(id);
/** What each consumer of a contract relies on now: the bodies of its reliance records that no later one of the same consumer replaced. */
const relianceHeads = (history, contract) => [...(indexOf(history).relied.get(contract)?.values() ?? [])];
/** The kind every term id was given by the records a record descends from, through its predecessors (which stand): Map(term id -> kind). An
 * id that two lines gave two kinds maps to a value no kind equals, so nothing that descends from both can use it. */
const kindsBefore = (history, record) => unitedKinds(record.signed.predecessors.map((id) => indexOf(history).kinds.get(id)));

module.exports = { placeInOrder, ofType, answersTo, acceptanceOf, acceptedRevisions, rivalsOf, hasEnded, relianceHeads, kindsBefore };
