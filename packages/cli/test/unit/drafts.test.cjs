// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A verb's JSON draft: `--file` of a verb that takes JSON (its row names `stdin`) is read from the session's own drafts folder alone; the
// `--file` of a verb that takes no JSON names a file the person chose, which the verb itself reads.
const test = require('node:test');
const assert = require('node:assert/strict');
const { draftGiven } = require('../../steps/drafts.cjs');

const io = { session: null, fs: { keyAt: (at) => at.replace(/^\/repo\//u, ''), readText: () => '{"title":"x"}' } };

test('only a verb that takes JSON reads its --file as a draft; a person\'s --file of another verb is left to that verb', () => {
  assert.equal(draftGiven(io, { words: ['decisionbook', 'method', 'add'] }, { flags: { file: 'team-method.json' }, rest: [] }, '/repo'),
    null);
  assert.throws(() => draftGiven(io, { words: ['decisionbook', 'new'], stdin: 0 }, { flags: { file: 'team-method.json' }, rest: [] }, '/repo'),
    (err) => err.code === 'draft-refused', 'a JSON draft outside the drafts folder is refused');
});
