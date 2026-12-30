// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const nodeFs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { io: { createFs, clock, scratch }, errors: { isFail } } = require('@atlasbound/kit');

test('io/fs: absent is null (file and directory), writeAtomic leaves no tmp file, append appends', () => {
  const root = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'kit-fs-'));
  try {
    const fs = createFs(root);
    assert.equal(fs.readText('a/b.txt'), null);
    assert.equal(fs.list('a'), null);
    fs.writeAtomic('a/b.txt', 'one\n');
    fs.append('a/c.jsonl', '{"x":1}\n');
    fs.append('a/c.jsonl', '{"x":2}\n');
    assert.equal(fs.readText('a/b.txt'), 'one\n');
    assert.equal(fs.readText('a/c.jsonl'), '{"x":1}\n{"x":2}\n');
    assert.deepEqual(fs.list('a'), ['b.txt', 'c.jsonl']);
    assert.throws(() => fs.readText('../outside'), (e) => isFail(e, 'path-outside-repo'));
    assert.throws(() => fs.readText('a'), (e) => isFail(e, 'io-read-failed') && /not a regular file/.test(e.message));
    assert.throws(() => fs.readText('a/c.jsonl', { maxBytes: 9 }), (e) => isFail(e, 'io-read-too-large'), 'over the bound: refused');
    assert.equal(fs.readText('a/c.jsonl', { maxBytes: 8, tail: true }), '{"x":2}\n', 'tail gives the last bytes');
    assert.equal(fs.readText('a/c.jsonl', { maxBytes: 8, head: true }), '{"x":1}\n', 'head gives the first bytes');
    assert.equal(fs.readText('a/b.txt', { maxBytes: 9, tail: true }), 'one\n', 'a file within the bound: whole');
  } finally {
    nodeFs.rmSync(root, { recursive: true, force: true });
  }
});

/** A write to `key` under `root` whose process is killed between the write and its rename. */
function killedIn(root, key) {
  const code = `const fs = require('node:fs');
    require(${JSON.stringify(require.resolve('@atlasbound/kit'))}).io.createFs(${JSON.stringify(root)},
      { impl: { ...fs, renameSync: () => process.kill(process.pid, 'SIGKILL') } }).writeAtomic(${JSON.stringify(key)}, 'cut short');`;
  const { signal, stderr } = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8' });
  assert.equal(signal, 'SIGKILL', stderr);
}

test('io/fs: what a write killed before its rename left goes with a later write, once it is too old to be a live writer\'s', () => {
  const root = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'kit-left-'));
  try {
    const fs = createFs(root);
    const [store, team] = ['.atlasbound/notes', '.team'];
    const seen = (dir) => fs.list(dir).map((name) => (name.split('.').every((part) => part !== 'tmp') ? name : `${name.split('.tmp.')[0]} left`));
    fs.writeAtomic(`${team}/sync.json`, 'held');
    [`${store}/a.json`, `${team}/sync.json`, `${team}/other.json`].forEach((key) => killedIn(root, key));
    nodeFs.writeFileSync(path.join(root, team, 'sync.json.tmp.mine'), 'a person\'s own');
    assert.equal(fs.readText(`${team}/sync.json`), 'held', 'the file is whole, as it was');
    fs.writeAtomic(`${store}/b.json`, 'next');
    assert.deepEqual(seen(store), ['a.json left', 'b.json'], 'a young one may be a live writer\'s');
    [store, team].forEach((dir) => fs.list(dir).forEach((name) => nodeFs.utimesSync(path.join(root, dir, name), new Date(0), new Date(0))));
    [`${store}/b.json`, `${team}/sync.json`].forEach((key) => fs.writeAtomic(key, 'next'));
    assert.deepEqual(seen(store), ['b.json'], 'in the product\'s store those of every file go');
    assert.deepEqual(seen(team), ['other.json left', 'sync.json', 'sync.json left'], 'elsewhere those of the file written, and no name but a write\'s');
    assert.equal(fs.readText(`${team}/sync.json.tmp.mine`), 'a person\'s own');
  } finally {
    nodeFs.rmSync(root, { recursive: true, force: true });
  }
});

test('io/fs: a temporary name in use is another writer\'s and stays; a write that fails says its own failure', () => {
  const root = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'kit-two-'));
  try {
    let theirs = null;
    const writeFileSync = (file, ...rest) => { // a process of another container on this disk, of the same pid, came first
      if (theirs === null) nodeFs.writeFileSync(theirs = file, 'theirs');
      return nodeFs.writeFileSync(file, ...rest);
    };
    createFs(root, { impl: { ...nodeFs, writeFileSync } }).writeAtomic('a.json', 'ours');
    assert.deepEqual([theirs, path.join(root, 'a.json')].map((file) => nodeFs.readFileSync(file, 'utf8')), ['theirs', 'ours']);
    const refused = (code) => () => { throw Object.assign(new Error(code), { code }); };
    assert.throws(() => createFs(root, { impl: { ...nodeFs, renameSync: refused('EPERM'), rmSync: refused('EBUSY') } }).writeAtomic('a.json', 'x'),
      (err) => err.message === 'io-write-failed: a.json: EPERM', 'not that of what it could not take away');
  } finally {
    nodeFs.rmSync(root, { recursive: true, force: true });
  }
});

test('io/fs reads by the on-disk spelling; on a byte-exact fs an NFD name is found by its disk bytes only', () => {
  const nfd = 'test/cafe\u0301.js';
  const disk = new Map([[`/repo/${nfd}`, 'x\n']]); // byte-exact lookup, like ext4: no normalisation
  const enoent = () => Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  const fs = createFs('/repo', { impl: {
    openSync: (p) => { if (!disk.has(p)) throw enoent(); return p; },
    fstatSync: () => ({ isFile: () => true, size: 2 }),
    readFileSync: (fd) => disk.get(fd),
    closeSync: () => {},
  } });
  assert.equal(fs.readText(nfd), 'x\n');
  assert.equal(fs.readText(nfd.normalize('NFC')), null);
  assert.throws(() => fs.readText('../x'), (e) => isFail(e, 'path-outside-repo'));
});

test('io/scratch: a copy lands only under a name in the folder it made, and remove takes that folder and no other', () => {
  const from = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'kit-scratch-from-'));
  nodeFs.writeFileSync(path.join(from, 'a.txt'), 'a');
  const made = scratch('kit-scratch-');
  try {
    made.copy(from, 'repo', []);
    assert.equal(nodeFs.readFileSync(path.join(made.dir, 'repo/a.txt'), 'utf8'), 'a');
    assert.throws(() => made.copy(from, '../beside', []), (e) => isFail(e, 'path-outside-repo'));
    assert.throws(() => made.copy(from, from, []), (e) => isFail(e, 'path-absolute'));
    made.remove(from);
    assert.deepEqual([nodeFs.existsSync(made.dir), nodeFs.existsSync(path.join(from, 'a.txt'))], [false, true], 'a folder handed to remove stays');
  } finally {
    nodeFs.rmSync(from, { recursive: true, force: true });
  }
});

test('io/clock: ISO wall time and a monotonic timer', () => {
  assert.match(clock.now(), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  const a = clock.elapsedMs();
  assert.ok(clock.elapsedMs() >= a);
});
