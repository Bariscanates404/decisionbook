// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE file-IO owner: absent is null, never '' or []; a write is atomic and never goes through a link; a read follows links unless `noLink`
// ('symbolic' lets a hard link through). A `noLink` read judges the file it opened (its type, its names, the file the walk found), so a
// folder swapped after the walk reads nothing. Named limit: a write's PARENT swapped after its check is followed.
const fs = require('node:fs');
const os = require('node:os');
const { isUtf8 } = require('node:buffer');
const { under, dirOf, repoRel, join, parentDir, hostChain, nameOf, resolveFrom, inStore } = require('../base/paths.cjs');
const { fail, isFail, thrownCode } = require('../base/errors.cjs');
const { isDigits } = require('../base/text.cjs');
const { now } = require('./clock.cjs');
const { temporary: TEMP, leftAfterMs: LEFT_MS } = require('../contracts/files.json');

const TOO_LONG = 'ENAMETOOLONG';
const ABSENT = new Set(['ENOENT', 'ENOTDIR', TOO_LONG]); // the last: a name longer than a disk holds is on no disk
const READ_REFUSALS = ['path-link', 'io-read-too-large', 'io-read-failed', 'io-read-not-utf8'];
const { O_RDONLY, O_NONBLOCK, O_NOFOLLOW, O_WRONLY, O_APPEND, O_CREAT, X_OK } = fs.constants;
const READ = O_RDONLY | O_NONBLOCK;
const APPEND = O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW;
const READ_CAP = 256 * 1024 * 1024; // half of V8's longest string, so a read never ends in ERR_STRING_TOO_LONG after paying for it
const OPEN = { dir: 0o777, file: 0o666, tight: false }; // the umask decides
const PRIVATE = { dir: 0o700, file: 0o600, tight: true };
// the product's own store in a repository: as private, but a disk that refuses the mode keeps the write (doctor names a store left wide)
const STORE = { ...PRIVATE, refusable: true };
const NOWHERE = { ...Object.fromEntries(['readText', 'readBytes', 'real', 'keyAt', 'list', 'mtimeMs', 'modeOf'].map((name) => [name, () => null])),
  exists: () => false, isFolder: () => false, placeAt: async () => null }; // the disk under root null
let temps = 0;
function unless(errno, op) {
  try {
    op();
    return true;
  } catch (err) {
    if (err.code === errno) return false;
    throw err;
  }
}

/** The file a temporary name (`<file>.tmp.<pid>.<n>`, replace's) was made for, or null for any other name. */
function tempOf(name) {
  const at = name.lastIndexOf(TEMP);
  const numbers = name.slice(at + TEMP.length).split('.');
  return at > 0 && numbers.length === 2 && numbers.every(isDigits) ? name.slice(0, at) : null;
}
/** Takes away the temporary names that writers killed before their rename left in the folder of `file`: its own, and in the product's
 * store (`stored`) those of every file. One younger than LEFT_MS may be a live writer's, and stays. The write this follows is done, so
 * what cannot be listed or taken now is left to a later one. */
function leftoversTaken(impl, file, stored) {
  const dir = parentDir(file);
  const last = Date.parse(now()) - LEFT_MS;
  const isTemporary = (name) => (stored ? tempOf(name) !== null : tempOf(name) === nameOf(file));
  const isLeft = (path) => impl.statSync(path, { throwIfNoEntry: false })?.mtimeMs < last;
  thrownCode(() => impl.readdirSync(dir).filter(isTemporary).map((name) => resolveFrom(dir, name)).filter(isLeft)
    .forEach((path) => impl.rmSync(path, { force: true })));
}

/** The file holds `text` whole or as it was, and keeps the mode its owner gave it; a `tight` one is the user's from its first byte. One
 * that was not there and is not `stored` has nothing left, so its folder is not listed. */
function replace(impl, file, text, { tight, file: mode, stored }) {
  const before = impl.statSync(file, { throwIfNoEntry: false });
  const held = tight ? undefined : before;
  let tmp;
  const isMade = () => unless('EEXIST', () => impl.writeFileSync(tmp, text, { flag: 'wx', mode: held ? 0o600 : mode }));
  try {
    do tmp = `${file}${TEMP}${process.pid}.${(temps += 1)}`; while (!isMade()); // a name in use is another writer's: never touched
    if (held) impl.chmodSync(tmp, held.mode & 0o777); // set on it: the umask would take bits of a mode given at the open
    impl.renameSync(tmp, file);
  } catch (err) {
    thrownCode(() => impl.rmSync(tmp, { force: true })); // one that stays is a later write's to take
    throw err;
  }
  if (before || stored) leftoversTaken(impl, file, stored);
}

// where the read of a file of `size` bytes, over maxBytes, begins: its last maxBytes with `tail`, its first with `head`; neither: refused
function cutAt({ key, maxBytes, tail, head }, size) {
  if (!tail && !head) throw fail('io-read-too-large', `${key}: ${size} bytes`);
  return tail ? size - maxBytes : 0;
}

/** The file a read opened, judged: a regular one, and under `noLink` the very file the walk found (`walked`), with no second name. */
function openedJudged(st, { key, noLink, walked }) {
  if (!st.isFile()) throw fail('io-read-failed', `${key}: not a regular file`);
  const swapped = walked && (st.dev !== walked.dev || st.ino !== walked.ino);
  if (swapped || (noLink && noLink !== 'symbolic' && st.nlink > 1)) throw fail('path-link', key);
  return st;
}
/** Whether others than its user may read or write a file, as its descriptor's mode and owner say (ssh's rule for a key); POSIX ACL grants
 * are not read, and Windows keeps no mode bits (its ACLs are the operator's): false there. */
const reachedByOthers = (st) => process.platform !== 'win32' && (Boolean(st.mode & 0o077) || st.uid !== process.getuid());

/** A file over maxBytes is refused, but with `tail` it gives its last maxBytes bytes (its first line may be cut) and with `head` its first
 * (its last line may be cut). */
function readBounded(impl, file, opts) {
  const { key, noLink, maxBytes, wholeUtf8, raw, withReach } = opts;
  const fd = impl.openSync(file, noLink ? READ | O_NOFOLLOW : READ);
  try {
    const st = openedJudged(impl.fstatSync(fd), opts);
    const from = st.size > maxBytes ? cutAt(opts, st.size) : null;
    const bytes = from === null ? impl.readFileSync(fd) : Buffer.alloc(maxBytes);
    if (from !== null) impl.readSync(fd, bytes, 0, maxBytes, from);
    if (wholeUtf8 && !isUtf8(bytes)) throw fail('io-read-not-utf8', key);
    const read = raw ? bytes : bytes.toString('utf8'); // `raw`: the bytes as the disk holds them, for a hash or a copy of a file that is no text
    return withReach ? { text: read, othersReach: reachedByOthers(st) } : read;
  } finally {
    impl.closeSync(fd);
  }
}

// `hold`: a folder kept in this process ('': all), so a verb that only reads leaves no file there yet reads back what it wrote; a removed
// file is null, its folders stay.
function holding(disk, dir) {
  const held = new Map();
  const folders = new Set();
  const holds = (key) => !dir || key.startsWith(`${dir}/`);
  const textOf = (key, opts) => (held.has(key) ? held.get(key) : disk.readText(key, opts));
  const exists = (key) => (held.has(key) ? held.get(key) !== null : folders.has(key) || disk.exists(key));
  function list(key) {
    const found = disk.list(key);
    if (found === null && !folders.has(key)) return null;
    const names = new Set([...(found || []), ...[...folders].filter((f) => dirOf(f) === key).map(nameOf)]);
    for (const [k, text] of held) if (dirOf(k) === key) names[text === null ? 'delete' : 'add'](nameOf(k));
    return [...names].sort();
  }
  const folder = (key) => {
    for (let up = key; up; up = dirOf(up)) folders.add(up);
  };
  const put = (key, text) => folder(dirOf(key)) ?? Boolean(held.set(key, text)); // its folders, then the file: true
  return {
    ...disk, readText: textOf, exists, list,
    readBytes: (key, opts) => (held.has(key) ? held.get(key) && Buffer.from(held.get(key)) : disk.readBytes(key, opts)),
    writeAtomic: (key, text) => (holds(key) ? put(key, text) : disk.writeAtomic(key, text)),
    append: (key, text) => (holds(key) ? put(key, (textOf(key) ?? '') + text) : disk.append(key, text)),
    remove: (key) => (holds(key) ? exists(key) && put(key, null) : disk.remove(key)),
    makeDir: (key) => (holds(key) ? folder(key) : disk.makeDir(key)),
    createExclusive: (key, text) => (holds(key) ? !exists(key) && put(key, text) : disk.createExclusive(key, text)),
    rename: (from, to) => {
      if (holds(from) || holds(to)) throw fail('io-write-failed', `${to}: a held folder takes no rename`);
      return disk.rename(from, to);
    },
  };
}

/** `private` (a person's home): what this fs makes is the user's alone, folders 0700 and files 0600, and a wider one is tightened at its
 * next write; else its own store alone is so. Root null (outside any repository): nothing is found, what is written stays in memory. */
function createFs(root, { impl = fs, hold = null, private: own = false } = {}) {
  if (root === null) return holding(NOWHERE, '');
  const text = diskFs(root, impl, (key) => ((own && PRIVATE) || (inStore(key) ? STORE : OPEN)));
  // openAt: another folder of this disk, a relative path read from this root; readBytes: a file's bytes as the disk holds them (a
  // screenshot's sha256 is of those), never through a link; over maxBytes: refused
  const openAt = (hostPath) => createFs(resolveFrom(root, hostPath), { impl });
  const disk = { ...text, root, openAt, isFolder: (hostPath) => canEnter(impl, hostPath),
    readBytes: (key, { maxBytes = READ_CAP } = {}) => text.readText(key, { noLink: true, maxBytes, raw: true }) };
  return hold === null ? disk : holding(disk, hold);
}

/** A file or folder brought to `mode` where it is wider; `refusable`: a disk that refuses keeps it as it is. */
function broughtTo(impl, file, mode, refusable) {
  if ((impl.statSync(file).mode & 0o777 & ~mode) === 0) return;
  try {
    impl.chmodSync(file, mode);
  } catch (err) {
    if (!refusable) throw err;
  }
}

/** A link at any place of a key's path refuses it (a Windows junction too: node names it a link), and at its end a second name of the
 * file (but `symbolicOnly`). -> what the walk found at the end, or null. */
function linksRefused({ impl, root }, file, key, symbolicOnly = false) {
  const chain = hostChain(root, file);
  return chain.reduce((_, at, i) => {
    const st = impl.lstatSync(at, { throwIfNoEntry: false });
    const hardLinked = !symbolicOnly && i === chain.length - 1 && st?.isFile() && st.nlink > 1;
    if (st && (st.isSymbolicLink() || hardLinked)) throw fail('path-link', key);
    return st ?? null;
  }, null);
}

function diskFs(root, impl, modesOf) {
  const at = (key) => under(root, key);
  const folderAt = (dir) => (dir === '' ? root : at(dir)); // '' is the root's own key, a folder's only: what dirOf gives a file of the root
  const tighten = (key, mode) => { // each folder of the key under the root, then the key itself
    const parts = key.split('/');
    const { tight, dir, refusable } = modesOf(key);
    if (tight && mode !== null) parts.forEach((_, i) => broughtTo(impl, at(parts.slice(0, i + 1).join('/')), i < parts.length - 1 ? dir : mode, refusable));
  };
  function orNull(op, key, noLink = false, file = at(key)) { // a refused key (path-*) stays its own code, outside the try
    try {
      return op(file);
    } catch (err) {
      if (ABSENT.has(err.code)) return null;
      if (err.code === 'ELOOP' && noLink) throw fail('path-link', key);
      throw READ_REFUSALS.includes(err.code) ? err : fail('io-read-failed', `${key}: ${err.code || err.name}`);
    }
  }
  const refuseLinks = (file, key, symbolicOnly) => linksRefused({ impl, root }, file, key, symbolicOnly);
  // `mode`: what the key is tightened to once `op` made it (false: it made nothing)
  function changing(key, op, { make = true, mode = null } = {}) {
    const file = at(key);
    try {
      refuseLinks(file, key);
      if (make) impl.mkdirSync(folderAt(dirOf(key)), { recursive: true, mode: modesOf(key).dir });
      const made = op(file);
      if (made !== false) tighten(key, mode);
      return made;
    } catch (err) {
      if (err.code === 'ELOOP') throw fail('path-link', key);
      throw isFail(err, 'path-link') ? err : fail('io-write-failed', `${key}: ${err.code || err.name}`);
    }
  }
  return {
    readText: (key, { noLink = false, maxBytes = READ_CAP, wholeUtf8 = false, ...how } = {}) => orNull((p) => {
      const walked = noLink ? refuseLinks(p, key, noLink === 'symbolic') : null;
      return readBounded(impl, p, { key, noLink, maxBytes, wholeUtf8, walked, ...how });
    }, key, noLink),
    real: (key) => orNull((p) => realKey(impl, root, p), key),
    keyAt: (hostPath) => keyAt(impl, root, hostPath),
    placeAt: (hostPath, known) => placeAt(impl, root, hostPath, known),
    list: (dir) => orNull((p) => impl.readdirSync(p).sort(), dir, false, folderAt(dir)),
    exists: (key) => orNull((p) => Boolean(impl.statSync(p)), key) === true,
    mtimeMs: (key) => orNull((p) => impl.statSync(p).mtimeMs, key), // an order to look in, never a verdict on the bytes
    modeOf: (key) => orNull((p) => impl.statSync(p).mode & 0o777, key), // doctor names a store wider than PRIVATE
    writeAtomic: (key, text) => changing(key, (file) => replace(impl, file, text, { ...modesOf(key), stored: inStore(key) }),
      { mode: modesOf(key).file }),
    append: (key, text) => changing(key, (file) => impl.appendFileSync(file, text, { flag: APPEND, mode: modesOf(key).file }),
      { mode: modesOf(key).file }),
    remove: (key) => changing(key, (file) => impl.rmSync(file, { force: true }), { make: false }),
    removeEmpty: (key) => changing(key, (dir) => unless('ENOTEMPTY', () => impl.rmdirSync(dir)), { make: false }), // a folder that holds nothing
    makeDir: (key) => changing(key, (dir) => void impl.mkdirSync(dir, { recursive: true, mode: modesOf(key).dir }),
      { make: false, mode: modesOf(key).dir }),
    createExclusive: (key, text) => changing(key, (file) => unless('EEXIST',
      () => impl.writeFileSync(file, text, { flag: 'wx', mode: modesOf(key).file })), { mode: modesOf(key).file }),
    rename: (from, to) => changing(to, (file) => unless('ENOENT', () => {
      refuseLinks(at(from), from);
      impl.renameSync(at(from), file);
    })),
  };
}

function realOf(dir, impl = fs) {
  try {
    return impl.realpathSync.native(dir);
  } catch (err) {
    if (['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP'].includes(err.code)) return null; // a name too long is its caller's to say (keyAt does)
    throw err;
  }
}

function realKey(impl, root, file) {
  const base = `${impl.realpathSync.native(root)}/`;
  const found = impl.realpathSync.native(file);
  return found.startsWith(base) ? found.slice(base.length) : null;
}

// whether a cd may enter what a HOST path names, as it is written: a folder, through its links, that this user may enter
const canEnter = (impl, hostPath) => thrownCode(() => impl.accessSync(hostPath, X_OK)) === null && impl.statSync(hostPath).isDirectory();
// the file a HOST path names, or null: it says none, or one no disk can hold
const fileNamed = (impl, root, hostPath) => (typeof hostPath === 'string' && hostPath !== ''
  && thrownCode(() => impl.lstatSync(resolveFrom(root, hostPath))) !== TOO_LONG ? resolveFrom(root, hostPath) : null);
// The key a HOST path writes on this disk, so a gate judges the file and never a spelling; a link out of the root keeps its name.
function keyAt(impl, root, hostPath) {
  const base = realOf(root, impl) ?? root;
  const rest = [];
  for (let at = fileNamed(impl, root, hostPath); at !== null; at = parentDir(at) === at ? null : parentDir(at)) {
    const real = realOf(at, impl);
    const dir = real === base ? '' : real && repoRel(base, real);
    if (typeof dir === 'string') return join(dir, rest.join('/')) || null;
    rest.unshift(nameOf(at));
  }
  return null;
}

/** how many names the file at a host path has, and which file of this disk it is -> { links, id }; null for no file or where the
 * disk answers no inode, so two names of one file cannot be told from two files. */
function linkAt(impl, file) {
  const st = file && impl.statSync(file, { bigint: true, throwIfNoEntry: false });
  return st && st.isFile() && st.ino ? { links: Number(st.nlink), id: `${st.dev}:${st.ino}` } : null;
}

/** THE place of a file a gate judges: where a HOST path is a second name of one of the keys `known()` answers (a hard link: the same
 * device and inode) it is that key, else the key the disk writes (keyAt). `known` is asked only where the file has a second name. */
async function placeAt(impl, root, hostPath, known) {
  const target = linkAt(impl, fileNamed(impl, root, hostPath));
  const keys = target && target.links > 1 ? await known() : [];
  return keys.find((key) => linkAt(impl, resolveFrom(root, key))?.id === target.id) ?? keyAt(impl, root, hostPath);
}

/** A scratch folder of this process (debug inject's copy of a repository), made under the system's temp folder in its real spelling:
 * `copy` lays a tree under a key of that folder, its links kept as links and the `skip` names left out; `remove` takes that folder
 * whole, and only it. No program runs: Windows has no sh or tar. */
function scratch(prefix) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(resolveFrom(os.tmpdir(), prefix)));
  const how = (skip) => ({ recursive: true, verbatimSymlinks: true, filter: (src) => !skip.includes(nameOf(src)) });
  return Object.freeze({ dir, copy: (from, key, skip) => fs.cpSync(from, under(dir, key), how(skip)),
    remove: () => fs.rmSync(dir, { recursive: true, force: true }) });
}

module.exports = { createFs, realOf, scratch };
