// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The changed lines of a diff, each fixture in the form git 2.50 prints for `diff -U0`: a hunk is read by the counts of its header, so a
// line whose own text begins `-- ` or `++ ` stays a line of its file; a file's name is read without git's prefix and the tab that ends it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { errors: { thrownCode } } = require('@atlasbound/kit');
const { changedRows, wholeRows } = require('../../core/changedrows.cjs');

const diffRows = (...lines) => changedRows(lines.join('\n')).map((row) => [row.file, row.line, row.text]);
const SQL = ['diff --git a/db/m.sql b/db/m.sql', 'index 236c871..4f0ec8d 100644', '--- a/db/m.sql', '+++ b/db/m.sql',
  '@@ -2,3 +1,0 @@ create table users (id int);', '--- drop table users', '-select 1;', '-select 2;'];
const LISTS = ['diff --git a/a.hs b/a.hs', 'index 31eb914..ab350a9 100644', '--- a/a.hs', '+++ b/a.hs', '@@ -1,0 +2,3 @@ xs = a', '+  ++ b', '+++ c',
  '+   ++ d'];

test('a removed line that begins with two dashes and an added line that begins with two pluses stay lines of their file', () => {
  assert.deepEqual(diffRows(...SQL), [['db/m.sql', 2, '-- drop table users'], ['db/m.sql', 3, 'select 1;'], ['db/m.sql', 4, 'select 2;']]);
  assert.deepEqual(diffRows(...LISTS), [['a.hs', 2, '  ++ b'], ['a.hs', 3, '++ c'], ['a.hs', 4, '   ++ d']]);
  assert.deepEqual(diffRows(...SQL, ...LISTS).map(([file]) => file), ['db/m.sql', 'db/m.sql', 'db/m.sql', 'a.hs', 'a.hs', 'a.hs'],
    'the file after such a hunk is read by its own header');
});

test('a file with no newline at its end gives its lines, and what git remarks of the end is no line', () => {
  assert.deepEqual(diffRows('diff --git a/noeol.txt b/noeol.txt', 'index 9ed40b4..54d55bf 100644', '--- a/noeol.txt', '+++ b/noeol.txt', '@@ -2 +2,2 @@ one',
    '-two', '\\ No newline at end of file', '+two', '+three', '\\ No newline at end of file'),
  [['noeol.txt', 2, 'two'], ['noeol.txt', 2, 'two'], ['noeol.txt', 3, 'three']]);
});

test('a new file gives its lines from the first, a deleted file its lines under the name it had', () => {
  assert.deepEqual(diffRows('diff --git a/added.js b/added.js', 'new file mode 100644', 'index 0000000..ca1861e', '--- /dev/null', '+++ b/added.js',
    '@@ -0,0 +1,2 @@', '+++ new file line', '+export const x = 1;'), [['added.js', 1, '++ new file line'], ['added.js', 2, 'export const x = 1;']]);
  assert.deepEqual(diffRows('diff --git a/deleted.rb b/deleted.rb', 'deleted file mode 100644', 'index a85183a..0000000', '--- a/deleted.rb',
    '+++ /dev/null', '@@ -1,2 +0,0 @@', '--- gone 1', '-gone 2'), [['deleted.rb', 1, '-- gone 1'], ['deleted.rb', 2, 'gone 2']]);
});

test('a renamed file gives its removed lines under the old name and its added lines under the new one', () => {
  assert.deepEqual(diffRows('diff --git a/plain.js b/moved.js', 'similarity index 100%', 'rename from plain.js', 'rename to moved.js',
    'diff --git a/old-name.js b/new name.js', 'similarity index 73%', 'rename from old-name.js', 'rename to new name.js', 'index 71ac1b5..f9a5503 100644',
    '--- a/old-name.js', '+++ b/new name.js\t', '@@ -3 +3 @@ b', '-c', '+-- c'), [['old-name.js', 3, 'c'], ['new name.js', 3, '-- c']]);
});

test('a binary file and a file whose mode alone changed give no line, and the file after them keeps its own', () => {
  assert.deepEqual(diffRows('diff --git a/blob.bin b/blob.bin', 'index 0f49c4a..0d4028e 100644', 'Binary files a/blob.bin and b/blob.bin differ',
    'diff --git a/run.sh b/run.sh', 'old mode 100644', 'new mode 100755', ...LISTS).map(([file, line]) => `${file}:${line}`), ['a.hs:2', 'a.hs:3', 'a.hs:4']);
});

test('a line of a file with CRLF ends keeps its carriage return, as the file holds it', () => {
  assert.deepEqual(diffRows('diff --git a/crlf.txt b/crlf.txt', 'index b952bf5..daf03ec 100644', '--- a/crlf.txt', '+++ b/crlf.txt', '@@ -2 +2,2 @@ first',
    '-second\r', '+-- second\r', '+++ third\r'), [['crlf.txt', 2, 'second\r'], ['crlf.txt', 2, '-- second\r'], ['crlf.txt', 3, '++ third\r']]);
});

test('a name with a space is read without the tab git ends it with', () => {
  assert.deepEqual(diffRows('diff --git a/with space.txt b/with space.txt', 'index 7898192..dd1f6f6 100644', '--- a/with space.txt\t',
    '+++ b/with space.txt\t', '@@ -1,0 +2 @@ a', '+++ b'), [['with space.txt', 2, '++ b']]);
});

test('a hunk that carries unchanged lines is counted by its header: they give no row and move both numbers', () => {
  assert.deepEqual(diffRows('diff --git a/ctx.txt b/ctx.txt', 'index b8cb000..a52bdfb 100644', '--- a/ctx.txt', '+++ b/ctx.txt', '@@ -2,3 +2,3 @@ l1', ' l2',
    '-l3', '+-- l3', ' l4', '@@ -9 +9,2 @@', ' l9', '+++ l10'), [['ctx.txt', 3, 'l3'], ['ctx.txt', 3, '-- l3'], ['ctx.txt', 10, '++ l10']]);
});

test('a diff whose hunk does not hold the lines its header counts is refused by name, never half read', () => {
  const HEAD = ['--- a/a.js', '+++ b/a.js'];
  const refusal = (...lines) => thrownCode(() => changedRows([...HEAD, ...lines].join('\n')));
  assert.equal(refusal('@@ -1 +1,2 @@', '-a', '+b', '+c'), null);
  assert.equal(refusal('@@ -1 +1,2 @@', '-a', '+b'), 'git-failed', 'the text ends inside a hunk');
  assert.equal(refusal('@@ -1 +1,2 @@', '-a', '+b', 'diff --git a/b.js b/b.js'), 'git-failed', 'a line of neither side inside a hunk');
  assert.equal(refusal('@@ -1 +1 @@', '-a', '-b', '+c'), 'git-failed', 'more removed lines than the header counts');
  assert.equal(refusal('@@ -1,x +1 @@', '-a', '+b'), 'git-failed', 'a count that is no number');
  assert.equal(refusal('@@@ -1 -1 +1,2 @@@', '- a', ' +b', '++c'), 'git-failed', 'a merge\'s hunk of three sides is none this reader counts');
  assert.equal(thrownCode(() => changedRows('@@ -0,0 +1 @@\n+x')), 'git-failed', 'a hunk before any file is named');
  assert.equal(thrownCode(() => changedRows('--- a/a.js\n+++ /dev/null\n@@ -1 +1 @@\n-a\n+b')), 'git-failed', 'an added line where git names no file');
  assert.equal(thrownCode(() => changedRows('--- a/a.js\n+++ b/a.js\n@@ -1 +1 @@\n-a\n+b\n+c\n@@ -9 +9 @@\n-x\n+y')), null,
    'a line after a full hunk is none of it');
  assert.deepEqual([changedRows(''), changedRows(null)], [[], []], 'no diff: no line');
});

test('a whole file is every line of it as a row, from line 1', () => {
  assert.deepEqual(wholeRows('db/m.sql', '-- up\nselect 1;'), [{ file: 'db/m.sql', line: 1, text: '-- up' }, { file: 'db/m.sql', line: 2, text: 'select 1;' }]);
});
