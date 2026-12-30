// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Where a cd leads: one reading for every reader of a shell line, and the disk's word on whether that folder is there.
const test = require('node:test');
const assert = require('node:assert/strict');
const { text: { shell: { writtenBy, writerOf, readBy } }, paths: { folderAfter }, testing: { memoryFs } } = require('@atlasbound/kit');

const LOST = null;
// a cd -> the folder every reader takes it to lead to; LOST: none can tell, so what follows it is unplaced
const CDS = [['cd app', 'app'], ['cd -- app', 'app'], ['cd -P app', 'app'], ['cd "a b"', 'a b'], ['cd .', '.'], ['pushd app', 'app'],
  ...['cd', 'cd -', 'cd ~', 'cd "$D"', 'pushd -1', 'popd', 'popd -n', 'cd -e app', 'cd a b', 'cd .[c]laude', 'cd ap*', 'cd +x', 'cd +1', 'pushd +1', 'popd +1', 'pushd -n app', 'chdir app']
    .map((cd) => [cd, LOST])];

test('a cd leads the reader of writes, the reader of reads and the guard\'s to one folder, or all three to none', () => {
  const at = { home: '/h', cwd: '/r', root: '/r', lang: 'sh' };
  const knows = (line) => writerOf(line, writtenBy(line), { names: (text) => text.includes('.g/'), looks: () => false, at, past: () => false }) === null;
  const seen = CDS.map(([cd]) => {
    const { writes, unplaced } = writtenBy(`${cd}; touch f`);
    const read = readBy(`${cd}; cat f`);
    return [cd, unplaced ? LOST : writes[0].cd.join('>'), read.length ? read.at(-1).cd.join('>') : LOST, knows(`${cd}; touch f; cat .g/f`)];
  });
  assert.deepEqual(seen, CDS.map(([cd, folder]) => [cd, folder, folder, folder !== LOST]));
});

// a line -> where its last write, `rm y`, is placed; LOST: a cd before it may not have run, or ran elsewhere or more than once
const LISTS = [['cd a && rm x; rm y', 'a'], ['cd a &&\nrm x\nrm y', 'a'], ['cd a || exit 1; rm y', 'a'], ['{ cd a; rm x; }; rm y', 'a'], ['t && cd a && rm y', 'a'], ['t; cd a; rm y', 'a'], ['t && { cd a; rm y; }', 'a'],
  ['(cd a; rm x); rm y', ''], ['cd a & rm y', ''], ['t && cd a & rm y', ''], ['a && (cd b); rm y', ''], ['if t; then cd a; rm y; fi', 'a'], ['cd a && for f in *; do rm x; done; rm y', 'a'],
  ['case x in p) cd a; rm x;; q) rm y;; esac', ''], ['command cd a; rm y', 'a'], ['time cd a; rm y', 'a'],
  ['mkdir d && cd d && rm y', 'd'],
  ...['if cd a; then t; else rm y; fi', 'if ! cd a; then t; else rm y; fi', 'cd a && t & rm y', '! cd a && rm y', 't || cd a && rm y', 't && cd a; rm y', 't || cd a; rm y', 't && cd a && rm x; rm y', 't && cd a || rm y', 'cd a | rm y', 't | cd a; rm y', 'if t; then cd a; fi; rm y', 'while t; do cd a; done; rm y', 'for i in 1 2; do rm y; cd a; done',
    'f() { cd a; }; rm y', 'f() { rm y; }; cd a; f', 't && { cd a; }; rm y', '{ cd a; } | t; rm y', 't | { cd a; }; rm y', 'case x in p) cd a;; esac; rm y', "eval 'cd a'; rm y"].map((line) => [line, LOST])];
test('a write stands behind a cd only where the cd surely ran once, in this shell; else no one can tell where it stands', () => {
  const placed = (line) => {
    const { writes, unplaced } = writtenBy(line);
    return unplaced ? LOST : writes.find(({ path }) => path === 'y').cd.join('>');
  };
  assert.deepEqual(LISTS.map(([line]) => [line, placed(line)]), LISTS);
});

test('a write says which of its cds cannot have failed where it runs, in a text inside its command too', () => {
  const guarded = (line) => writtenBy(line).writes.map((write) => (write.guarded ?? []).join('')).join(' ');
  assert.deepEqual(['cd a && touch y', 'cd a; touch y', 'cd a; cd b && touch y', 'cd a && cd b && touch y', 'cd a && sh -c "touch y"', 'cd a && { touch x; touch y; }', 'cd a && t; touch y', 'cd a || touch y',
    'tar x -C a', 'cd a; tar x -C b', 'cd a && (cd b; touch y)'].map(guarded), ['0', '', '1', '01', '0', '0 0', '', '', '0', '1', '0']);
});

test('a Windows shell\'s cd names its folder behind the options that change none', () => {
  const placed = (line, lang) => writtenBy(line, () => false, { lang });
  const powershell = (cd) => placed(`${cd}; Set-Content f x`, 'powershell');
  assert.deepEqual(['Set-Location app', 'cd -Path app', 'chdir -LiteralPath app', 'Push-Location app -PassThru'].map((cd) => powershell(cd).writes[0].cd), Array(4).fill(['app']));
  assert.deepEqual(['cd -', 'cd +', 'Pop-Location', 'Set-Location -StackName s', 'cd a b'].map((cd) => powershell(cd).unplaced), Array(5).fill(true));
  assert.deepEqual(placed('cd /d app & del f', 'cmd').writes[0].cd, ['app']);
});

test('a cd leads only to a folder that is there: the disk says it, by whatever length and letters a name has', () => {
  const io = memoryFs({ 'app/x.rb': '', 'lib/a/b.rb': '' });
  const after = (cd, past = () => false) => folderAfter(cd, '/fake', { past, isFolder: io.isFolder });
  assert.deepEqual([[], ['app'], ['lib', 'a'], ['lib/a', '../..', 'app'], ['/fake/app'], ['..'], ['.']].map((cd) => after(cd)),
    ['/fake', '/fake/app', '/fake/lib/a', '/fake/app', '/fake/app', '/', '/fake']);
  assert.deepEqual([['nosuch'], ['app/x.rb'], ['nosuch/../app'], ['app', 'app'], ['ap*'], ['a'.repeat(5000)], Array(3000).fill('.')].map((cd) => after(cd, cd.length > 9 ? () => true : undefined)), Array(7).fill(null));
});
