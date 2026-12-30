// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a writing verb answers: what it started and recorded and the state it left the plan in, so no show or
// ready call follows a write; `ready` answers the state alone; `close`, what shipped.
const { text: { lines: { filled, counted }, shell } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { state: shown } } = require('../../contracts/codes.cjs');
const { planFile } = require('../../contracts/shapes.cjs');
const { mentions } = require('../../base/words.cjs');
const { KEY } = require('../riskarea.cjs');
const { shippedCounts, unsureCommits, planPromiseLine, levelLine, lineAs, decidedAs, whoseOf, teamSendsLines } = require('./records.cjs');
const { readyLines } = require('./ready.cjs');
const { unusedLines } = require('./grounding.cjs');

const RISEN = ['level-raised', 'level-micro-rejected'];

/** A new plan judged above the level it proposed, a READY plan that outgrew its level, or a plan told every row it misses (a `new`,
 * `ready`): the reply says why the level is what it is first, and the person's way to lower it where there is one. */
function hasRisen({ file, state }) {
  if (!state.level || !RISEN.includes(state.level.code)) return false;
  return Boolean(file || (state.was && state.was !== state.level.level) || (state.ready === false && !state.before));
}

function recordedLine(o) {
  const what = o.records > 1 ? filled(WORDS.recordedMany, { n: o.records, kinds: o.t }) : filled(WORDS.recordedOne, { kind: o.t });
  return `${o.id}: ${what}`;
}

/** The issue a new plan was linked to, then the earlier plans this write linked as the session read them, and what such a link is. */
function linkedLines(o) {
  const issues = (o.issues || []).map((l) => filled(WORDS.linkedIssue, { to: l.to, from: l.source }));
  return o.linked.length ? [...issues, ...o.linked.map((l) => `built-on ${l.id}: ${l.why}`), WORDS.linked] : issues;
}

/** A decision that already stands on a written record's files (records lineAs). */
const REUSED_DECISION = { head: (d) => d.ref, line: (d) => `${d.ref}${d.scope ? ` [${d.scope}]` : ''} = ${decidedAs(d, shown)}` };
/** The decisions that already stand on the files a written record names. */
const reuseLines = (o) => (o.existing.length ? [WORDS.reuse, ...o.existing.map((d) => `  ${lineAs(d, REUSED_DECISION)}`)] : []);

/** Each decision recorded as a human's, with whose it is, the words stored and what it replaces or keeps: the AI sees in the same turn
 * whose words stand behind it. */
const theirsLines = (o) => (o.theirs || []).map(({ key, said, replaces = [], keeps = [], stated, ...whose }) => filled(
  WORDS.recordedTheirs, { whose: whoseOf(whose), key: shown.key(key), said: shown.said(said),
    replaces: replaces.length ? filled(WORDS.replacesRefs, { refs: shown.replaces(replaces.join(', ')) }) : '',
    keeps: keeps.length ? filled(WORDS.keepsRefs, { refs: shown.keeps(keeps.join(', ')) }) : '',
    stated: stated ? `; ${WORDS.recordedStated}` : '' }));

/** The areas the person's answer made risky from now on; where their word raised this work, the one question about its areas (`asked`). */
const riskLines = ({ added = [], asked = [] } = {}) => [
  ...(added.length ? [filled(WORDS.riskAdded, { areas: added.join(', ') })] : []),
  ...(asked.length ? [filled(WORDS.riskAsked, { areas: asked.map((name) => `"${name}"`).join(', '), record: JSON.stringify({ t: 'decision',
    key: `${KEY}${asked[0]}`, value: 'risky', why: WORDS.riskWhy, whose: 'person', said: WORDS.theirWords }) })] : [])];
// a reply's end: an add-on's word on other people's open plans (`beside`), how the plan stands, the rule of whose words count (`rule`)
const endingLines = (o, state) => [...(o.beside || []), ...riskLines(o.risk), ...readyLines(state), ...(o.rule ?? [])];
/** The reply of `new`, `add` and `ready`; a promise the write took on comes before what it recorded, `endingLines` after it. */
function writtenText(o) {
  if (o.code === 'plan-close-done') return closedText(o); // `ready` on a closed plan
  const state = o.state || o; // `ready` answers the state alone
  const risen = hasRisen({ file: o.file, state }) ? [levelLine(state.level)] : [];
  const promises = (o.promises || []).map(planPromiseLine);
  const started = o.file ? [filled(WORDS.planStarted, { id: o.id, file: o.file })] : [];
  const pointers = (o.pointers || []).length
    ? [filled(WORDS.pointerKept, { tools: shown.pointers([...new Set(o.pointers)].join(', ')) })] : [];
  const recorded = o.records ? [recordedLine(o), ...pointers, ...unusedLines(o.unused), ...theirsLines(o), ...teamSendsLines(o),
    ...linkedLines(o), ...reuseLines(o)] : [];
  return [...risen, ...promises, ...started, ...recorded, ...endingLines(o, state)].join('\n');
}

// the subject of the work's commit: the closer's line of what shipped, else the plan's title, then its
// issues as git hosts link them (one the title names already is not said twice)
function commitSubject({ title, issues, subject = shown.title(title) }) { // the closer's own line is never cut
  const tags = issues.map((issue) => (Number.isInteger(Number(issue[0])) ? `#${issue}` : issue)).filter((tag) => !mentions(subject, tag));
  return `${subject}${tags.length ? ` (${tags.join(', ')})` : ''}`;
}

/** The one commit a close leaves to make: the plan record alone, the work being committed; none where git ignores the plan's file. */
const recordCommit = (id, outOfGit = false) => filled(outOfGit ? WORDS.closeOutOfGit : WORDS.closeCommit, { id, file: planFile(id) });
/** A close no commit holds, with the one commit that is the next step. */
const commitWaits = (id) => filled(WORDS.closeWaits, { id, commit: recordCommit(id) });
/** What is left of a plan closed with its record in no commit whose method or pin moved since: that commit alone, no READY follows it. */
const onlyCommitLeft = (id) => filled(WORDS.closeOnlyCommit, { id, commit: recordCommit(id) });
/** The commit of the plan's work not committed yet (`rides`), made before its close. */
function workCommit(o) {
  const [subject, ...files] = [commitSubject(o), ...o.rides].map(shell.word);
  return filled(WORDS.workCommit, { files: files.join(' '), subject });
}

/** What `close` answers: what shipped, and the one commit left to make. */
function closedText(o) {
  // this clone lacks the commit it began at (`start`): what is certain without it, and what brings it back
  const lost = o.start ? filled(WORDS.closeLost, o) : '';
  if (['plan-close-empty', 'plan-close-done'].includes(o.code)) {
    return [`${o.id}: ${shortOf(o.code)}${lost}`, ...(o.waits ? [recordCommit(o.id)] : [])].join('; ');
  }
  const unplanned = o.unplanned ? `; ${filled(WORDS.closeUnplanned, { n: o.unplanned })}` : '';
  const other = counted(o.other, WORDS.otherUnit);
  const commit = recordCommit(o.id, o.outOfGit);
  const slots = { id: o.id, counts: shippedCounts(o), other, unplanned, unsure: unsureCommits(o), lost, commit };
  return [filled(WORDS.closedLine, slots), ...o.open].join('\n');
}

module.exports = { writtenText, closedText, recordCommit, commitWaits, onlyCommitLeft, workCommit };
