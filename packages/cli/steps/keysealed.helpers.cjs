// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/keysealed's helper module, two checks over a call. The text check: any text the call carries, made plain (the home's spellings
// expanded, `//` and `/./` collapsed, quotes and backslashes dropped, case folded), that holds the key folder's path or its name under
// the product's store, reaches the key. The walk check: a search tool's folder or glob, and a shell command's recursive read (find,
// grep -r, rg, tar, zip, a copy's sources: never its destination), whose root is the key folder or a folder above it, reads the folder
// that holds the key. These stop a shortcut, not a program that builds the path in its code.
const { paths: { resolveFrom }, glob: { globsOf } } = require('@atlasbound/kit');

const HOME_SPELLINGS = ['${HOME%/}', '${HOME}', '$HOME', '~']; // the longest first, so `${HOME}` is not read as `$HOME` and `{}`
const QUOTES = ['"', "'", '\\'];
const SEGMENT_ENDS = ['&&', '||', ';', '|', '\n']; // where one command of a shell line ends and the next begins
const COPIES = ['cp', 'mv', 'rsync', 'scp']; // the last word is the destination: what they write, never what they read
const WALKERS = ['find', 'rg', 'ag', 'fd', 'tar', 'zip', ...COPIES]; // they descend from a folder named among their sources

/** The commands of a shell line, each as its words (quotes dropped). */
const shellCommandsOf = (line) => SEGMENT_ENDS.reduce((parts, end) => parts.flatMap((part) => part.split(end)), [String(line)])
  .map((part) => part.split('\t').join(' ').split(' ').map((word) => QUOTES.reduce((one, mark) => one.split(mark).join(''), word))
    .filter(Boolean)).filter((words) => words.length);

/** The checks for one person: `home`, the key `folder` (absolute) and its files' `names`, `cwd` the folder a relative path is read from. */
function keyReach({ home, folder, names, cwd }) {
  const key = folder.toLowerCase();
  // a text as the text check reads it: the home's spellings expanded, quotes and backslashes dropped, `//` and `/./` collapsed, case folded
  const plainOf = (text) => {
    const homed = HOME_SPELLINGS.reduce((line, spelling) => line.split(spelling).join(home),
      QUOTES.reduce((line, mark) => line.split(mark).join(''), String(text)));
    let collapsed = homed;
    while (collapsed.includes('//') || collapsed.includes('/./')) collapsed = collapsed.split('//').join('/').split('/./').join('/');
    return collapsed.toLowerCase();
  };
  const files = names.map((name) => `${key}/${name.toLowerCase()}`);
  const steps = key.slice(home.length + 1).split('/'); // the store's folder in the home, then the key folder under it
  const store = steps[0];
  const sub = steps.slice(1).join('/');
  const at = (path) => plainOf(resolveFrom(cwd, plainOf(path)));
  const above = (path) => key.startsWith(at(path).endsWith('/') ? at(path) : `${at(path)}/`) || at(path) === key;
  const recursiveGrep = (words) => words[0] === 'grep' && words.slice(1).some((word) => word === '--recursive'
    || (word.startsWith('-') && !word.startsWith('--') && (word.includes('r') || word.includes('R'))));
  const sources = (words) => (COPIES.includes(words[0]) ? words.slice(1, -1) : words.slice(1)).filter((word) => !word.startsWith('-'));
  const plainHolds = (plain) => plain.includes(key) || plain.includes(`${store}/${sub}`)
    || (plain.includes(store) && plain.includes(`${sub}/key`)); // `cd <store> && cat <sub>/key...`
  const inside = (path) => at(path) === key || at(path).startsWith(`${key}/`);
  const walks = (line) => shellCommandsOf(line).some((words) => (WALKERS.includes(words[0]) || recursiveGrep(words))
    && sources(words).some(above));
  // a shell word or a Glob with wildcards that could match a key file; a Glob from the key folder or above that descends (`**`)
  const globbed = (word) => ['*', '?', '['].some((char) => word.includes(char)) && files.some((file) => globsOf([at(word)]).test(file));
  const shellGlobs = (line) => shellCommandsOf(line).some((words) => words.some(globbed));
  return {
    texts: (texts) => texts.some((text) => plainHolds(plainOf(text))),
    globs: (shell, tool, input) => (shell ? shellGlobs(String(input.command ?? ''))
      : tool === 'Glob' && above(input.path ?? cwd) && String(input.pattern ?? '').includes('**')),
    readsInside: (tool, input) => tool === 'Read' && inside(String(input.file_path ?? '')),
    // a shell line's recursive read, or a Grep, from the key folder or above it (a Glob lists names only: not a read)
    descends: (shell, tool, input) => (shell ? walks(String(input.command ?? '')) : tool === 'Grep' && above(input.path ?? cwd)),
  };
}

module.exports = { keyReach, shellCommandsOf };
