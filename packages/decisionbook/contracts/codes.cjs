// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE decisionbook codes and their wording: every verdict and refusal with the text a person or an agent reads (data in
// contracts/words.json, this module their one door); SHOWN.<view>.<field>(value), a value cut to its contracts/bounds.json bound, marked ~
// when cut, and a commit said short; the steps a step records itself (every other step is a row of run/verbs: its vocabulary joins them).
const { codes: { createCodes }, text: { safe: { clip } } } = require('@atlasbound/kit');
const { codes: ROWS, words } = require('./words.json');
const FINDINGS = require('./bug-words.json'); // the finding records' codes and words, in a file of their own (WORDS.bug)
const BOUNDS = require('./bounds.json');

const STEP = Object.freeze({ debug: 'decisionbook.debug', phase: 'plan.phase', flow: 'plan.flow', read: 'research.read',
  pointer: 'research.pointer', research: 'ready.research', contracts: 'ready.contracts' });

const clipsOf = (fields) => Object.fromEntries(Object.entries(fields).map(([field, max]) => [field, (value) => clip(value, max)]));
const SHOWN = Object.fromEntries(Object.entries(BOUNDS.shown).map(([view, fields]) => [view, clipsOf(fields)]));
/** A commit as a text says it: its first characters (bounds.json `commit`), never marked as cut. */
const shortCommit = (commit) => String(commit).slice(0, BOUNDS.commit);

/** A plan's or HEAD's branch as a text says it: a detached HEAD (no branch) in words, never null. */
const branchWord = (branch) => branch ?? words.detachedHead;

module.exports = { ...createCodes([...ROWS, ...FINDINGS.codes]), WORDS: Object.freeze({ ...words, bug: FINDINGS.words }), SHOWN,
  shortCommit, STEP, branchWord };
