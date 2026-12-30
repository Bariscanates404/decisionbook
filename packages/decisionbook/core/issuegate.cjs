// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. G4, an issue for a bug, before and after it opens. Before (the shell gate): a command that opens an issue for a bug (its label
// bug, or a body from the page folder) waits for the issue format's skill ('issue-skill-unloaded') and opens only from a finding's built
// body, <page folder>/<id>.md of a finding a plan keeps ('issue-unrecorded'). The command is read from its own words, never from its
// text (core/issuecommand). After: the issue it opened is kept for its check, and a turn or an agent may not end, nor its plan close, until
// that finding is issued by its check ('issue-unchecked'); a waiver counts only from the person's own typed words in the main chat:
// inside a subagent the judge hands subagent=true and no waiver made there stands.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { isBefore } = require('../base/time.cjs');
const ISSUE = require('../contracts/issue.json');
const { WORDS } = require('../contracts/codes.cjs');
const { issueSkillLoaded, issueWaived } = require('./issuecheck.cjs');
const { issuesCreatedBy } = require('./issuecommand.cjs');

const W = WORDS.bug.gate;
const ADDRESS = /\/issues\/(\d+)(?!\d)/gu; // an issue's address in what the host printed (never a pattern over the command)
/** What the shell gate says of a command line by `commands` (the commands it runs, as kit's shell reading names them): null where it
 * opens no issue for a bug; else { code, reason } where it may not run yet (`loaded`: the skills the session loaded; `known()`: the ids
 * of the findings the plans here keep, read only for such a command), or { code: null } where it may. */
function rawIssue(commands, { loaded, known, waiting = [] }) {
  const created = issuesCreatedBy(commands);
  const bugs = created.filter((one) => one.label || one.bug);
  // no bug label and no built body: held all the same while a plan open here keeps a finding with no issue (`waiting`: their ids)
  const owed = created.length && !bugs.length ? waiting : [];
  if (owed.length) return { code: 'issue-unrecorded', reason: filled(W.unbuiltWaiting, { ids: owed.join(', ') }) };
  if (!bugs.length) return null;
  if (!issueSkillLoaded(loaded)) return { code: 'issue-skill-unloaded', reason: filled(W.skill, { skill: ISSUE.skill }) };
  const ids = known();
  return bugs.every((one) => ids.has(one.bug)) ? { code: null, bug: bugs[0].bug } : { code: 'issue-unrecorded', reason: W.unbuilt };
}

/** The issue a command line opened from a finding's built body, read from its `commands` and what it printed: { bug, number }, the
 * number of the last issue address printed (the host prints its notes first, the issue it opened last); none: null. */
function issueOpenedBy(commands, printed) {
  const built = issuesCreatedBy(commands).filter((one) => one.bug).at(-1);
  const address = built && [...String(printed ?? '').matchAll(ADDRESS)].at(-1);
  return address ? { bug: built.bug, number: Number(address[1]) } : null;
}

/** The issues of `opened` (the rows of the issues this session opened, oldest first, each { bug, number }) whose finding is not issued
 * by its check -> { said: in words, ids: their findings }. `found` (each { plan, bug }): the findings the caller judges (an end: those of
 * every plan this checkout holds; a close: the plan's own); a row whose finding is not among them names nothing to check here and holds
 * nothing. Of a finding's rows only the newest counts: an issue opened again replaces the one that failed its check. `subagent`: the
 * end is an agent's: a waiver written since `since` (its start) was made inside it and never stands. */
function unchecked(found, opened, { subagent, since }) {
  const byId = new Map(found.map(({ bug }) => [bug.id, bug]));
  const newest = new Map(opened.filter((row) => byId.has(row.bug)).map((row) => [row.bug, row]));
  const held = [...newest.values()].flatMap(({ bug: id, number }) => {
    const bug = byId.get(id);
    const issued = bug.outcome.state === 'issued' && bug.outcome.issue === `#${number}`;
    const inside = issued && subagent && waivedSince(bug, since);
    if (issued && !inside) return [];
    const said = filled(W.unchecked, { number, bug: id });
    return [{ id, said: inside ? `${said} (${issueWaived({ number, said: [], subagent: true }).why})` : said }];
  });
  return { ids: held.map(({ id }) => id), said: held.map(({ said }) => said) };
}
// a waiver kept on `bug` since `since` (its line's time; either unknown: taken as since)
function waivedSince(bug, since) {
  return Boolean(bug.outcome.waived) && !isBefore(bug.at, since);
}

module.exports = { rawIssue, issueOpenedBy, unchecked };
