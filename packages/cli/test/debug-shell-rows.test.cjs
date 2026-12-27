// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `debug shell` is asked every row the shell gate is held to for a protected source file (the tables truth-shell*.test.cjs and
// locked-shell.test.cjs send through the real hook), in the same world, against the same hand-written verdict and words: the two
// answers are one. It is called in this process, on the io the composition root makes for it, since a process a row would take minutes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tableWorld, shellEvent, expectedReply } = require('../contract/truth-world.cjs');
const { compose } = require('../adapters/compose.cjs');
const { debugShell } = require('../debug/shell.cjs');
const TABLE = require('./fixtures/shell-commands.json');
const FORMS = require('./fixtures/shell-forms.json');
const LOCKED = require('./fixtures/locked-lines.json');

const FILE = 'app/models/user.rb'; // locked-shell.test.cjs's: a danger path of the table's policy, outside its plan
const lockedRows = LOCKED.filter((one) => one.asked === 'source' || one.answer === 'passes').map(({ form, line, asked }) => ({ from: form, cwd: '',
  command: line.replaceAll('{file}', FILE), human: asked === 'source' ? { verdict: 'ask', file: FILE } : { verdict: 'allow' } }));
/** Every file under `dir` with its bytes. */
const bytesUnder = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name)).sort().map((file) => [file, fs.readFileSync(file, 'latin1')]);

test('[I-73] debug shell answers each row of the shell gate\'s tables as the hook does, in its words, and keeps nothing', async () => {
  const { repo, env } = tableWorld(TABLE.policy);
  const { HOME, PASSWD_HOME } = process.env;
  Object.assign(process.env, { HOME: env.HOME, PASSWD_HOME: env.HOME }); // the home where the person's yes to the plan is kept
  const before = [repo, env.HOME].map(bytesUnder);
  const answers = [];
  try {
    for (const row of [...TABLE.rows, ...FORMS.rows, ...lockedRows]) {
      const { cwd, tool_input: { command } } = shellEvent(repo, row);
      const { out } = await debugShell({ rest: [command] }, { ...compose({ start: cwd, mode: 'look' }), session: 's1' });
      const told = expectedReply(row).hookSpecificOutput;
      answers.push([row.from, out.gate, told ? { verdict: told.permissionDecision, reason: told.permissionDecisionReason } : null]);
    }
  } finally {
    Object.assign(process.env, { HOME, PASSWD_HOME });
  }
  assert.deepEqual(answers.filter(([, said, want]) => JSON.stringify(said) !== JSON.stringify(want)), []);
  assert.ok(answers.filter(([, , want]) => want).length > 180, `${answers.length} rows`);
  assert.deepEqual([repo, env.HOME].map(bytesUnder), before);
});
