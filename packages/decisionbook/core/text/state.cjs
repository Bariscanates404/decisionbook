// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a writing verb answers: what it started and recorded and the state it left the plan in, so no show or
// ready call follows a write; `ready` answers the state alone; `close`, what shipped.
const { text: { lines: { filled, counted } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { state: shown } } = require('../../contracts/codes.cjs');
const { DIR } = require('../../contracts/shapes.cjs');
const { mentions } = require('../../base/text.cjs');
const { shippedCounts, planContractLine, levelLine, rivalText, whoseOf } = require('./records.cjs');
const { readyLines } = require('./ready.cjs');

const RISEN = ['level-raised', 'level-micro-rejected'];

/** A new plan judged above the level it proposed, a READY plan that outgrew its level, or a plan told every row it misses (a `new`,
 * `ready`): the reply says why the level is what it is first, and the person's way to lower it where there is one. */
function hasRisen({ file, state }) {
  if (!state.level || !RISEN.includes(state.level.code)) return false;
  return Boolean(file || (state.was && state.was !== state.level.level) || (state.ready === false && !state.before));
}

function recordedLine(o) {
  const what = o.records > 1 ? `${o.records} records recorded (${o.t})` : `${o.t} recorded`;
  return `${o.id}: ${what}`;
}

/** The issue a new plan was linked to, then the earlier plans this write linked as the session read them, and what such a link is. */
function linkedLines(o) {
  const issues = (o.issues || []).map((l) => filled(WORDS.linkedIssue, { to: l.to, from: l.source }));
  return o.linked.length ? [...issues, ...o.linked.map((l) => `built-on ${l.id}: ${l.why}`), WORDS.linked] : issues;
}

function reusedLine(d) {
  const scope = d.scope ? ` [${d.scope}]` : '';
  return d.conflict ? `  ${d.ref} ${rivalText(d.conflict)}` : `  ${d.ref}${scope} = ${d.value}`;
}
/** The decisions that already stand on the files a written record names. */
const reuseLines = (o) => (o.existing.length ? [WORDS.reuse, ...o.existing.map(reusedLine)] : []);

/** Each decision recorded as a human's, with whose it is, the words stored and what it replaces or keeps: the AI sees in the same turn
 * whose words stand behind it. */
const theirsLines = (o) => (o.theirs || []).map(({ key, said, replaces = [], keeps = [], stated, ...whose }) => filled(
  WORDS.recordedTheirs, { whose: whoseOf(whose), key: shown.key(key), said: shown.said(said), replaces: replaces.length ? `, replaces ${shown.replaces(replaces.join(', '))}` : '',
  keeps: keeps.length ? `, keeps ${shown.keeps(keeps.join(', '))}` : '', stated: stated ? `; ${WORDS.recordedStated}` : '' }));

/** The reply of `new`, `add` and `ready`; a contract the write took on comes before what it recorded. */
function writtenText(o) {
  if (o.code === 'plan-close-done') return closedText(o); // `ready` on a closed plan
  const state = o.state || o; // `ready` answers the state alone
  const risen = hasRisen({ file: o.file, state }) ? [levelLine(state.level)] : [];
  const contracts = (o.contracts || []).map(planContractLine);
  const started = o.file ? [`${o.id} started: ${o.file}`] : [];
  const pointers = (o.pointers || []).length ? [filled(WORDS.pointerKept, { tools: shown.pointers([...new Set(o.pointers)].join(', ')) })] : [];
  const recorded = o.records ? [recordedLine(o), ...pointers, ...theirsLines(o), ...linkedLines(o), ...reuseLines(o)] : [];
  return [...risen, ...contracts, ...started, ...recorded, ...readyLines(state)].join('\n');
}

// a word of a printed shell command: as it is where a shell reads it plainly, else in single quotes
const shellWord = (word) => (/^[\w./:@%+=,-]+$/.test(word) ? word : `'${word.replaceAll('\'', '\'\\\'\'')}'`);
// the subject of the work's commit: the closer's line of what shipped, else the plan's title, then its
// issues as git hosts link them (one the title names already is not said twice)
function commitSubject({ title, issues, subject = shown.title(title) }) { // the closer's own line is never cut
  const tags = issues.map((issue) => (/^\d/.test(issue) ? `#${issue}` : issue)).filter((tag) => !mentions(subject, tag));
  return `${subject}${tags.length ? ` (${tags.join(', ')})` : ''}`;
}

/** The one commit a close leaves to make: the plan record alone, the work being committed. */
const recordCommit = (id) => filled(WORDS.closeCommit, { id, file: `${DIR}/${id}.jsonl` });
/** The commit of the plan's work not committed yet (`rides`), made before its close. */
function workCommit(o) {
  const [subject, ...files] = [commitSubject(o), ...o.rides].map(shellWord);
  return filled(WORDS.workCommit, { files: files.join(' '), subject });
}

/** What `close` answers: what shipped, and the one commit left to make. */
function closedText(o) {
  if (['plan-close-empty', 'plan-close-done'].includes(o.code)) return `${o.id}: ${shortOf(o.code)}`;
  const unplanned = o.unplanned ? `; ${filled(WORDS.closeUnplanned, { n: o.unplanned })}` : '';
  const other = counted(o.other, WORDS.otherUnit);
  return [filled(WORDS.closedLine, { id: o.id, counts: shippedCounts(o), other, unplanned, commit: recordCommit(o.id) }), ...o.open].join('\n');
}

module.exports = { writtenText, closedText, recordCommit, workCommit };
