// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/keysealed's helper module, checks over a call; a shell line's commands, words and cds are kit's shell reader's. The text check:
// any text the call carries, in either reading of a path (as typed, and as its shell opens it), that holds the key folder's path or its
// name under the product's store, reaches the key. The place check: each command stands where the cds before it lead, one into the home
// too, and one that stands in the key folder, or is given a word that leads to it or may expand to it, reads it, by whatever name or
// path the program is called and behind any wrapper. The walk check: a recursive read (find, grep -r, rg, tar, zip, a copy's sources:
// never its destination) whose root is the key folder or a folder above it reads the folder that holds the key. A read tool meets the
// host's own deny rule (core/permissions denyOf). These stop a shortcut, not a program that builds the path in its code, nor a variable
// that holds the whole path from another line.
const { paths: { resolveFrom, folderAfter }, host: { SHELL_TOOLS, WRITE_TOOLS }, text: { shell: { writtenBy, readingsOf, expandsTo } } } =
  require('@atlasbound/kit');

const COPIES = ['cp', 'mv', 'rsync', 'scp', 'ditto']; // the last word is the destination: what they write, never what they read
const GREPS = ['grep', 'egrep', 'fgrep', 'zgrep']; // they descend where an option says so
const SEARCHES = ['rg', 'ag', 'fd', ...GREPS]; // their first operand is a pattern; with no other they read the folder they stand in
const WALKERS = ['find', 'rg', 'ag', 'fd', 'tar', 'zip', 'cpio', ...COPIES]; // they descend from a folder named among their sources
const MOVES = ['cd', 'pushd', 'popd', 'chdir', 'pwd', 'set-location', 'push-location', 'pop-location']; // these read nothing of it
const isRecursive = (words) => words.some((word) => word === '--recursive' || word === '--dereference-recursive'
  || (word.startsWith('-') && !word.startsWith('--') && (word.includes('r') || word.includes('R'))));
const isWalk = ({ name, words }) => WALKERS.includes(name) || (GREPS.includes(name) && isRecursive(words));
/** The folders and files a walk descends from: its operands, a copy's but the last, and where they name none the folder it stands in. */
function rootsOf({ name, words }) {
  const operands = (COPIES.includes(name) ? words.slice(0, -1) : words).filter((word) => !word.startsWith('-'));
  const isHere = operands.length < (SEARCHES.includes(name) ? 2 : 1) && !COPIES.includes(name);
  return isHere ? [...operands, '.'] : operands;
}

/** -> dirAt(trail): the folder the cds of `trail` (kit's text/shell-cd) lead to from `cwd`, or null; each step is followed once a line. */
function dirsFrom(cwd, standing) {
  const dirs = new Map();
  return (trail) => {
    const steps = [];
    let from = trail;
    for (; from?.before && !dirs.has(from); from = from.before) steps.push(from);
    const start = from && (from.before ? dirs.get(from) : cwd);
    return steps.reduceRight((dir, one) => dirs.set(one, folderAfter([one.step], dir, standing)).get(one), start);
  };
}

/** The checks for one person: `home`, the key `folder` (absolute), `cwd` the folder a relative path is read from, `lang` a shell line's. */
function keyReach({ home, folder, cwd, lang }) {
  const key = folder.toLowerCase();
  const [store, ...rest] = key.slice(home.length + 1).split('/'); // the store's folder in the home, then the key folder under it
  const sub = rest.join('/');
  const opened = (text) => readingsOf(text, { home, lang }).opened;
  const at = (path, dir) => opened(resolveFrom(dir, opened(path)));
  const isIn = (place) => `${place}/`.startsWith(`${key}/`);
  const isAbove = (place) => key.startsWith(place.endsWith('/') ? place : `${place}/`) || place === key;
  const holds = (plain) => plain.includes(key) || plain.includes(`${store}/${sub}`)
    || (plain.includes(store) && plain.includes(`${sub}/key`)); // `cd <store> && cat <sub>/key...`
  // each command where it stands: `dir`, the folder its cds lead to (taken as there: a read of what is not there reads nothing)
  const standing = { past: () => false, isFolder: () => true, home };
  const commandsOf = (line) => {
    const dirAt = dirsFrom(cwd, standing);
    const { commands } = writtenBy(line, standing.past, { lang });
    return commands.filter(({ name }) => !MOVES.includes(name)).map(({ name, words, trail }) => ({ name,
      words: words.flatMap((w) => w.items || [w]).map((w) => w.raw ?? w.word), dir: dirAt(trail) })).filter(({ dir }) => dir !== null);
  };
  const walks = (command) => isWalk(command) && rootsOf(command).some((word) => isAbove(at(word, command.dir)));
  const reads = ({ words, dir }) => isIn(opened(dir)) || expandsTo(dir, key, { home, cwd, lang })
    || words.some((word) => isIn(at(word, dir))) || expandsTo(words.join(' '), key, { home, cwd: dir, lang });
  return {
    texts: (texts) => texts.flatMap((text) => Object.values(readingsOf(text, { home, lang }))).some(holds),
    globs: (line) => expandsTo(line, key, { home, cwd, lang }), // `~/$A$B/...`, `~/.[a]t...` expand to the key folder
    descends: (line) => commandsOf(line).some((command) => walks(command) || reads(command)),
  };
}

// what the gate reads of a call: a shell line, a write tool's target path, never what a write puts into a file (a text that only names
// the key folder or the trust list, a GUIDE or a brief, reaches neither); any other tool's every field
function judgedTexts(payload) {
  const input = payload.tool_input ?? {};
  const textsOf = (value) => (typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(textsOf));
  if (Object.hasOwn(SHELL_TOOLS, payload.tool_name)) return [String(input.command ?? '')];
  return Object.hasOwn(WRITE_TOOLS, payload.tool_name) ? [String(input[WRITE_TOOLS[payload.tool_name]] ?? '')] : textsOf(input);
}

module.exports = { keyReach, judgedTexts };
