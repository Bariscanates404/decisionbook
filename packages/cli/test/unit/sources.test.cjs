// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup's question of the team's sources over an io with no install behind it: what it says it found, how often it asks, and that an answer
// DecisionBook cannot give or keep is a line, never a setup that stops.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { createTerminal } = require('../../adapters/terminal.cjs');
const { sourcesRows } = require('../../steps/sources.cjs');

const NOTHING = { servers: [], commands: [], unread: [] };
/** The question answered with the lines `typed`; `answers`: what DecisionBook's verbs say, a thrown error for one that refuses. */
async function askedWith(typed, answers = {}) {
  const told = { sources: { out: { unanswered: true }, text: 'not answered\n' }, sourcesScan: { out: NOTHING }, sourcesNone: { text: 'kept\n' }, ...answers };
  let shown = '';
  const events = [];
  const terminal = createTerminal({ in: Readable.from(typed.map((line) => `${line}\n`)), err: { write: (text) => (shown += text) }, person: () => true });
  const rows = await sourcesRows({ terminal, absent: () => null, run: {}, trace: { event: (_run, step, { code }) => events.push([step, code]) },
    answer: async (name) => {
      if (told[name] instanceof Error) throw told[name];
      return told[name];
    } });
  return { rows, shown, events };
}

test('the question names each connection and tool that was found, on one line, and each file it could not read', async () => {
  const found = { servers: [{ name: 'atlassian' }, { name: 'figma\n1  yes' }], commands: ['gh'], unread: ['~/.cursor/mcp.json'] };
  const { shown } = await askedWith(['3'], { sourcesScan: { out: found } });
  assert.ok(shown.includes('\n  found on this computer, by name alone: atlassian, figma 1 yes, gh; could not read ~/.cursor/mcp.json\n'), shown);
});

test('where nothing is connected the question says so, and that an account\'s own connectors are not seen', async () => {
  const { shown } = await askedWith(['3']);
  assert.ok(shown.includes('\n  no connection to such a place was found on this computer (an AI account\'s own connectors are in no file, so they are not seen here)\n'), shown);
});

test('an answer that is none of the three is asked again, three times at most, and then nothing is recorded', async () => {
  const again = await askedWith(['no', '2']);
  assert.deepEqual([again.shown.split('answer 1, 2 or 3: ').length - 1, again.rows], [2, ['kept']]);
  const never = await askedWith(['no', 'none', 'toString', '2']);
  assert.deepEqual([never.shown.split('answer 1, 2 or 3: ').length - 1, never.rows], [3, ['not answered']]);
});

test('a "no" that cannot be kept, or sources that do not read, are said with why, and setup goes on', async () => {
  const refused = (code) => Object.assign(new Error(`${code}: why`), { code });
  const kept = await askedWith(['2'], { sourcesNone: refused('person-unnamed') });
  const unread = await askedWith([], { sources: refused('sources-unreadable') });
  assert.deepEqual([kept.rows, kept.events], [['outside sources: nothing was asked or recorded: person-unnamed: why'], [['setup', 'notice-unread']]]);
  assert.deepEqual([unread.rows, unread.shown], [['outside sources: nothing was asked or recorded: sources-unreadable: why'], '']);
});
