// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The fake `io`: an in-memory fs that answers the `[I-51]` table like io/fs (keys byte-exact, absent null), and a fixed clock.
const { under, dirOf, repoRel, resolveFrom } = require('../base/paths.cjs');
const { fail } = require('../base/errors.cjs');

const ROOT = '/fake';

/** `outside`: the text of files beside this root, by host path, which `openAt` reads as io/fs opens another folder of the disk. */
function memoryFs(files = {}, { root = ROOT, outside = {} } = {}) {
  const store = new Map(Object.entries(files));
  const emptied = new Set();
  const at = (key) => {
    under(root, key);
    return key;
  };
  const changed = new Map(); // a counter stands for the disk's clock: only the order means anything, and the seed files are the oldest
  let tick = 0;
  const put = (key, text) => {
    changed.set(key, (tick += 1));
    return store.set(key, text);
  };
  const inside = (key) => [...store.keys(), ...emptied].filter((k) => k.startsWith(`${key}/`)); // an emptied folder still sits in its parent
  const isDir = (key) => emptied.has(key) || inside(key).length > 0;
  const leave = (key) => {
    if (store.delete(key) && key.includes('/')) emptied.add(dirOf(key));
  };
  function readText(key, { maxBytes = Infinity } = {}) {
    if (!store.has(at(key))) {
      if (isDir(key)) throw fail('io-read-failed', `${key}: not a regular file`);
      return null;
    }
    if (Buffer.byteLength(store.get(key)) > maxBytes) throw fail('io-read-too-large', key);
    return store.get(key);
  }
  function openAt(hostPath) {
    const folder = resolveFrom(root, hostPath);
    const disk = { ...outside, ...Object.fromEntries([...store].map(([key, text]) => [`${root}/${key}`, text])) };
    const held = Object.entries(disk).map(([file, text]) => [repoRel(folder, resolveFrom(root, file)), text])
      .filter(([key]) => key !== null);
    return memoryFs(Object.fromEntries(held), { root: folder, outside: disk });
  }
  return {
    root,
    openAt,
    store,
    readText,
    readBytes: (key, opts) => (readText(key, opts) === null ? null : Buffer.from(store.get(key))), // a seed or a write may be bytes
    real:(key) => (store.has(at(key)) || isDir(key) ? key : null),
    // no links, no case folding: the spelling
    keyAt: (hostPath) => (typeof hostPath === 'string' && hostPath !== '' ? repoRel(root, resolveFrom(root, hostPath)) : null),
    // one name each, so a file's place is its spelling
    placeAt: async (hostPath) => (typeof hostPath === 'string' && hostPath !== '' ? repoRel(root, resolveFrom(root, hostPath)) : null),
    exists: (key) => store.has(at(key)) || isDir(key),
    // this root, a folder in it or over it, or one that holds a file beside it; a step back out of a folder that is not there is none
    isFolder: (hostPath) => hostPath.split('/').every((_, i, names) => {
      const folder = resolveFrom(root, names.slice(0, i + 1).join('/') || '/');
      const key = repoRel(root, folder);
      const beside = [root, ...Object.keys(outside)].some((file) => `${file}/`.startsWith(folder === '/' ? '/' : `${folder}/`));
      return key === null ? beside : isDir(key);
    }),
    mtimeMs: (key) => (store.has(at(key)) ? changed.get(key) ?? 0 : null),
    list: (dir) => { // '' is the root, as io/fs lists it: every key is inside it
      const names = (dir === '' ? [...store.keys(), ...emptied] : inside(at(dir)).map((k) => k.slice(dir.length + 1))).map((k) => k.split('/')[0]);
      return dir === '' || isDir(dir) ? [...new Set(names)].sort() : null;
    },
    writeAtomic: (key, text) => {
      put(at(key), text);
    },
    append: (key, text) => {
      put(at(key), (store.get(key) || '') + text);
    },
    remove: (key) => {
      leave(at(key));
    },
    removeEmpty: (key) => isDir(key) && !inside(at(key)).length && emptied.delete(at(key)),
    makeDir: (key) => {
      for (let up = at(key); up; up = dirOf(up)) emptied.add(up);
    },
    createExclusive: (key, text) => !store.has(at(key)) && Boolean(put(key, text)),
    rename: (from, to) => {
      if (!store.has(at(from))) return false;
      put(at(to), store.get(from));
      leave(from);
      return true;
    },
  };
}

function fixedClock(at = '2026-11-02T06:00:00.000Z') {
  let ms = 0;
  return { now: () => at, elapsedMs: () => (ms += 5), sleep: async (wait) => {
    ms += wait;
  } };
}

// a spawn helper that starts the real bin calls countSpawn(). Under kit/tools/run-tests.cjs, which names a file in KIT_TEST_SPAWNS, one
// line naming the test file lands there, and the runner holds each package's count to its caps.spawns. Run alone, nothing is written.
const SPAWNS_VAR = 'KIT_TEST_SPAWNS';
const countSpawn = () => process.env[SPAWNS_VAR] && require('node:fs').appendFileSync(process.env[SPAWNS_VAR], `${process.argv[1]}\n`);

module.exports = { memoryFs, fixedClock, countSpawn, SPAWNS_VAR };
