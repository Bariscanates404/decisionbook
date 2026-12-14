// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/keysealed's helper module, checks over a call; a shell line's commands and words are kit's shell reader's (readWords). The text
// check: any text the call carries, made plain (as its shell opens it, kit's spelledOf: a PowerShell line's `\` a folder's `/`; and
// case folded), that holds the key folder's path or its name under the product's store, reaches the key. The expansion check: a word the
// shell expands (a glob, a brace, a bracket, a variable) whose literal start leads to the key folder may read it. The walk check: a
// recursive read (find, grep -r, rg, tar, zip, a copy's sources: never its destination) whose root is the key folder or a folder above
// it reads the folder that holds the key. A read tool meets the host's own deny rule (core/permissions denyOf). These stop a shortcut,
// not a program that builds the path in its code, nor a variable that holds the whole path from another line.
const { paths: { resolveFrom }, host: { SHELL_TOOLS, WRITE_TOOLS }, text: { shell: { readWords, spelledOf, expandsTo } } } =
  require('@atlasbound/kit');

const COPIES = ['cp', 'mv', 'rsync', 'scp']; // the last word is the destination: what they write, never what they read
const WALKERS = ['find', 'rg', 'ag', 'fd', 'tar', 'zip', ...COPIES]; // they descend from a folder named among their sources

/** The checks for one person: `home`, the key `folder` (absolute), `cwd` the folder a relative path is read from, `lang` a shell line's. */
function keyReach({ home, folder, cwd, lang }) {
  const key = folder.toLowerCase();
  const plainOf = (text) => spelledOf(text, home, lang).toLowerCase(); // as the checks compare it: case folded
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
  const commands = (line) => readWords(line, lang).map((one) => one.words.map((word) => word.word));
  const walks = (line) => commands(line).some((words) => (WALKERS.includes(words[0]) || recursiveGrep(words))
    && sources(words).some(above));
  return {
    texts: (texts) => texts.some((text) => plainHolds(plainOf(text))),
    globs: (line) => expandsTo(line, key, { home, cwd, lang }), // `~/$A$B/...`, `~/.[a]t...` expand to the key folder
    descends: walks, // a shell line's recursive read from the key folder or above it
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
