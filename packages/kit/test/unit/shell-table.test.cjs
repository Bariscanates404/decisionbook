// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// text/shell.json's commands rows as the row reader takes them (text/shell-rows optionIs): an option field is a list, never a pattern.
const test = require('node:test');
const assert = require('node:assert/strict');
const TABLE = require('../../text/shell.json');

test('every option field of every row of the table is a list of options as typed: no row holds a pattern', () => {
  const FIELDS = ['takes', 'glued', 'out', 'chdir', 'into', 'whole', 'script', 'when', 'unless', 'variable', 'clears', 'text', 'until', 'item'];
  const rowsOf = (row) => [row, ...Object.values(row.sub ?? {}).flatMap(rowsOf)];
  const rows = [...Object.values(TABLE.commands), ...Object.values(TABLE.windows.cmd.commands)].flatMap(rowsOf);
  const lists = rows.flatMap((row) => [...FIELDS, ...(typeof row.runs === 'number' ? [] : ['runs'])].filter((field) => row[field] !== undefined).map((field) => row[field]));
  assert.ok(rows.length > 100 && lists.length > 100, `${rows.length} rows, ${lists.length} lists`);
  for (const list of lists) assert.ok(Array.isArray(list) && list.every((option) => typeof option === 'string' && option !== ''), JSON.stringify(list));
  const undashed = lists.flat().filter((option) => !option.startsWith('-'));
  assert.deepEqual([...new Set(undashed)].sort(), ['+', ';', '{}'], 'the only words that are no option: what ends a find -exec, and the place of its file');
});
