// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a writing verb answers: what it started and recorded and the state it left the plan in, so no show or
// ready call follows a write; `ready` answers the state alone; `close`, what shipped.
const { text: { lines: { filled, counted } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { state: shown } } = require('../../contracts/codes.cjs');
const { planFile } = require('../../contracts/shapes.cjs');
const { mentions } = require('../../base/words.cjs');
const { shippedCounts, planPromiseLine, levelLine, lineAs, whoseOf } = require('./records.cjs');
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
const REUSED_DECISION = { head: (d) => d.ref, line: (d) => `${d.ref}${d.scope ? ` [${d.scope}]` : ''} = ${d.value}` };
/** The decisions that already stand on the files a written record names. */
const reuseLines = (o) => (o.existing.length ? [WORDS.reuse, ...o.existing.map((d) => `  ${lineAs(d, REUSED_DECISION)}`)] : []);

/** Each decision recorded as a human's, with whose it is, the words stored and what it replaces or keeps: the AI sees in the same turn
 * whose words stand behind it. */
const theirsLines = (o) => (o.theirs || []).map(({ key, said, replaces = [], keeps = [], stated, ...whose }) => filled(
  WORDS.recordedTheirs, { whose: whoseOf(whose), key: shown.key(key), said: shown.said(said),
    replaces: replaces.length ? filled(WORDS.replacesRefs, { refs: shown.replaces(replaces.join(', ')) }) : '',
    keeps: keeps.length ? filled(WORDS.keepsRefs, { refs: shown.keeps(keeps.join(', ')) }) : '',
    stated: stated ? `; ${WORDS.recordedStated}` : '' }));

// a reply's end: an add-on's word on other people's open plans (`beside`), how the plan stands, the rule of whose words count (`rule`)
const endingLines = (o, state) => [...(o.beside || []), ...readyLines(state), ...(o.rule ?? [])];
/** The reply of `new`, `add` and `ready`; a promise the write took on comes before what it recorded, `endingLines` after it. */
function writtenText(o) {
  if (o.code === 'plan-close-done') return closedText(o); // `ready` on a closed plan
  const state = o.state || o; // `ready` answers the state alone
  const risen = hasRisen({ file: o.file, state }) ? [levelLine(state.level)] : [];
  const promises = (o.promises || []).map(planPromiseLine);
  const started = o.file ? [filled(WORDS.planStarted, { id: o.id, file: o.file })] : [];
  const pointers = (o.pointers || []).length
    ? [filled(WORDS.pointerKept, { tools: shown.pointers([...new Set(o.pointers)].join(', ')) })] : [];
  const recorded = o.records ? [recordedLine(o), ...pointers, ...unusedLines(o.unused), ...theirsLines(o), ...linkedLines(o),
    ...reuseLines(o)] : [];
  return [...risen, ...promises, ...started, ...recorded, ...endingLines(o, state)].join('\n');
}

// a word of a printed shell command: as it is where a shell reads it plainly, else in single quotes
const shellWord = (word) => (/^[\w./:@%+=,-]+$/.test(word) ? word : `'${word.replaceAll('\'', '\'\\\'\'')}'`);
// the subject of the work's commit: the closer's line of what shipped, else the plan's title, then its
// issues as git hosts link them (one the title names already is not said twice)
function commitSubject({ title, issues, subject = shown.title(title) }) { // the closer's own line is never cut
  const tags = issues.map((issue) => (/^\d/.test(issue) ? `#${issue}` : issue)).filter((tag) => !mentions(subject, tag));
  return `${subject}${tags.length ? ` (${tags.join(', ')})` : ''}`;
}

/** The one commit a close leaves to make: the plan record alone, the work being committed; none where git ignores the plan's file. */
const recordCommit = (id, outOfGit = false) => filled(outOfGit ? WORDS.closeOutOfGit : WORDS.closeCommit, { id, file: planFile(id) });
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
  const commit = recordCommit(o.id, o.outOfGit);
  return [filled(WORDS.closedLine, { id: o.id, counts: shippedCounts(o), other, unplanned, commit }), ...o.open].join('\n');
}

module.exports = { writtenText, closedText, recordCommit, workCommit };
