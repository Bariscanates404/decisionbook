// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Which words each reading program may be handed beside a guarded file: a plain name, a glob, a value its line shows, one nothing shows, a
// brace. The program's own row says it (shell.json `reads`).
const test = require('node:test');
const assert = require('node:assert/strict');
const { text: { shell: { writtenBy, writerOf } } } = require('@atlasbound/kit');
const { reads } = require('../../text/shell.json');

const AT = { home: '/h', cwd: '/r', root: '/r', lang: 'sh' };
const FORMS = { file: '.g/f', glob: '.g/*', shown: '"$X" .g/f', unshown: '"$Y" .g/f', brace: '.g/{a,b}' };
const ALL = 'file glob shown unshown brace';
// the programs that take other words than their kind does: the rest of those that `expands` take all, the rest of the others all but a variable
const ODD = { test: 'file glob brace', '[': 'file glob brace', command: '', sed: '', printf: 'file', uniq: 'file', awk: 'file', gawk: 'file' };
const takes = (program) => Object.entries(FORMS).filter(([, words]) => {
  const line = `X=a; ${program} ${words}`;
  return writerOf(line, writtenBy(line), { names: (text) => text.includes('.g/'), looks: () => false, at: AT, past: () => false }) === null;
}).map(([form]) => form).join(' ');

test('beside a guarded file a program takes a word that expands only where its row says so', () => {
  const programs = Object.keys(reads).filter((name) => name !== '$comment');
  const wanted = (name) => ODD[name] ?? (reads[name].any || reads[name].expands ? ALL : 'file glob brace');
  assert.deepEqual(programs.map((name) => [name, takes(name)]), programs.map((name) => [name, wanted(name)]));
  assert.deepEqual(programs.filter((name) => reads[name].expands && !reads[name].any && !ODD[name]), ['file', 'git diff', 'git log', 'git show', 'git blame'], 'where that word of the row alone decides');
});
