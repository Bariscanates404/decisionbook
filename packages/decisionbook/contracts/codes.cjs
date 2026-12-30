// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE decisionbook codes and their wording: every verdict and refusal with the text a person or an agent reads (data in
// contracts/words.json, this module their one door); SHOWN.<view>.<field>(value), a value cut to its contracts/bounds.json bound, marked ~
// when cut, and a commit said short; the steps a step records itself (every other step is a row of run/verbs: its vocabulary joins them).
const { codes: { createCodes }, text: { safe: { clip }, lines: { filled } }, person: { shortCall } } = require('@atlasbound/kit');
const { codes: ROWS, words } = require('./words.json');
const FINDINGS = require('./bug-words.json'); // the finding records' codes and words, in a file of their own (WORDS.bug)
const BOUNDS = require('./bounds.json');

const STEP = Object.freeze({ debug: 'decisionbook.debug', phase: 'plan.phase', flow: 'plan.flow', read: 'research.read',
  pointer: 'research.pointer', research: 'ready.research', contracts: 'ready.contracts' });

const clipsOf = (fields) => Object.fromEntries(Object.entries(fields).map(([field, max]) => [field, (value) => clip(value, max)]));
const SHOWN = Object.fromEntries(Object.entries(BOUNDS.shown).map(([view, fields]) => [view, clipsOf(fields)]));
/** A commit as a text says it: its first characters (bounds.json `commit`), never marked as cut. */
const shortCommit = (commit) => String(commit).slice(0, BOUNDS.commit);

/** A commit as an issue on the code's host says it (bounds.json `issueCommit`). */
const issueCommit = (commit) => String(commit).slice(0, BOUNDS.issueCommit);
/** A digest as a text or a file name says it (bounds.json `digest`). */
const shortDigest = (digest) => String(digest).slice(0, BOUNDS.digest);

/** A plan's or HEAD's branch as a text says it: a detached HEAD (no branch) in words, never null. */
const branchWord = (branch) => branch ?? words.detachedHead;

const TABLE = createCodes([...ROWS, ...FINDINGS.codes]);
/** A code's sentence (`textOf`: its short or its rule) with the command it hands the person, where it hands one (words `theirs`), as
 * `types` says it (kit person typedFor; none: by its short name). */
const handing = (textOf) => (code, types = shortCall) => (Object.hasOwn(words.theirs, code)
  ? textOf(code) && filled(textOf(code), { typed: types(words.theirs[code]) }) : textOf(code));

module.exports = { ...TABLE, shortOf: handing(TABLE.shortOf), ruleOf: handing(TABLE.ruleOf),
  WORDS: Object.freeze({ ...words, bug: FINDINGS.words }), SHOWN, shortCommit, issueCommit, shortDigest, STEP, branchWord };
