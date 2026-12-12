// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Treaty's helper module: the small pure pieces two or more treaty files share, so no rule file grows its own copy. Nothing here decides.
// What a rule asks of the history's ORDER (the records of a type, the answers to a proposal, what has ended) is in contracts/reading.
const { canonical: { canonical }, errors: { isFail } } = require('@atlasbound/kit');
const { saysMeaning } = require('./terms.cjs');

/** obj[key] only when it is the object's own: an id from a record may be a name every object has (`constructor`). */
const own = (obj, key) => (Object.hasOwn(obj, key) ? obj[key] : undefined);
/** What `made` makes; where it stops with a coded refusal, { why: that code }. Anything uncoded is a fault and is thrown on. */
function orWhy(made) {
  try {
    return made();
  } catch (err) {
    if (!isFail(err)) throw err;
    return { why: err.code };
  }
}
/** A refusal: a code of contracts/codes and the NAME of the field it is about, never what the field held. */
const refusalOn = (code, field) => ({ code, field });
const ascending = (list) => [...list].sort();
const namedTwice = (ids) => new Set(ids).size !== ids.length;
const uniqueSorted = (list) => ascending(new Set(list));
const recordType = (record) => record.signed.type;
const recordBody = (record) => record.signed.body;

/** The record `id` names among `standing` (records by id) when it is of `type` in the same organisation and contract as `record`, else
 * undefined. */
function referred(record, id, type, standing) {
  const found = own(standing, id);
  const same = found && recordType(found) === type && found.signed.contract === record.signed.contract
    && found.signed.organisation === record.signed.organisation;
  return same ? found : undefined;
}

/** The end a record states, as its author wrote it for people: a proposal's deadline, an override's `expires`, a delegation's `expires`;
 * null when it states none. */
const statedEnd = (
  record) => ({ proposal: recordBody(record).deadline, approval: recordBody(record).override?.expires,
  ownership: recordBody(record).expires }[recordType(record)] ?? null);

/** The line of providers of a contract, oldest first, as { party, since: the record that made it so }; [] before its first acceptance
 * (core/ownership). */
const providerLine = (history, contract) => own(history.providers, contract) || [];
/** The delegations of a contract that are live where the history ends, as { record, party, to, scope } (core/ownership). */
const liveDelegations = (history, contract) => own(history.delegations, contract) || [];

/** A term as its meaning, what the revision address covers of it: an absent check, schema or key of `says` is the same as a null one. */
const termMeaning = ({ id, kind, says, text, check, schema }) =>
  ({ id, kind, says: saysMeaning(says), text, check: check ?? null, ...(schema && { schema }) });
const revisionTerms = (revision) => (revision ? recordBody(revision).terms : []);
const termsById = (revision) => new Map(revisionTerms(revision).map((term) => [term.id, term]));

/** What changed between two lists of terms, by term id, each list sorted. */
function termDelta(before, after) {
  const was = new Map(before.map((term) => [term.id, term]));
  const now = new Map(after.map((term) => [term.id, term]));
  const moved = (id) => canonical(termMeaning(was.get(id))) !== canonical(termMeaning(now.get(id)));
  const only = (terms, others) => ascending([...terms.keys()].filter((id) => !others.has(id)));
  return { added: only(now, was), changed: ascending([...now.keys()].filter((id) => was.has(id) && moved(id))), removed: only(was, now) };
}
/** What changed between two revisions (`before` may be null). */
const delta = (before, after) => termDelta(revisionTerms(before), revisionTerms(after));
/** The relied term ids a change moved: the ones it changed or removed, sorted. */
const reliedMoved = (relied, { changed, removed }) => ascending(relied.filter((id) => changed.includes(id) || removed.includes(id)));
/** What a pin relies on once it stands on `after` with no terms named: its relied ids that `after` holds, then every id added. */
const reliedAfter = (relied, after, { added }) => [...new Set([...relied.filter((id) => after.some((term) => term.id === id)), ...added])];

/** The approvers a proposal needs whoever relies on what: `provider`, the party that provides the contract where the proposal stands
 * (core/ownership), and nobody when the change only adds terms to an accepted revision under the light policy the proposal carries. A first
 * revision is never light. */
function standingApprovers(proposal, before, after, provider) {
  const { changed, removed } = delta(before, after);
  const light = proposal.signed.policy.lightAdditions && Boolean(before) && changed.length + removed.length === 0;
  return light ? [] : [provider];
}

/** Does the author of `signed` speak for `party` in a record of its type? As one of the party's owners under the policy the record carries,
 * or as the delegate of a delegation in `lent` (the ones live where the record stands) that names the party and the type. */
const speaksFor = ({ type, author, policy }, party, lent) =>
  (own(policy.owners, party) || []).includes(author)
    || lent.some((row) => row.party === party && row.to === author && row.scope.includes(type));

module.exports = { own, orWhy, refusalOn, ascending, namedTwice, uniqueSorted, recordType, recordBody, referred, statedEnd, providerLine,
  liveDelegations, termMeaning, termsById, termDelta, delta, reliedMoved, reliedAfter, standingApprovers, speaksFor };
