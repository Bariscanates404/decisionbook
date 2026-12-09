// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: every name a patch's text shows, to be judged as a write. Where git places them and which text it reads
// are git's (its top, its standard input, its mail reading), so a patch is never placed by them: they only add to what is judged. A
// header line names its files wherever it stands (a hunk, a mail's message); a name is taken whole, without its first folder (`a/`,
// `b/`), and cut at the first blank git ends a name at (a carriage return among them).
const HEADS = ['diff --git ', '--- ', '+++ ', 'rename from ', 'rename to ', 'copy from ', 'copy to '];
const BLANK = /[ \t\r\v\f]/; // what ends a name for git
const QUOTE = /^"|"$/g;

/** One header's names: each word of it and, but for `diff --git`'s two, the whole (to a tab), each also without its first folder. */
function headerNames(rest, head) {
  const whole = rest.split('\t')[0];
  return [...(head === HEADS[0] ? [] : [whole]), ...whole.split(BLANK)].map((name) => name.replace(QUOTE, '')).filter(Boolean)
    .flatMap((name) => [name, name.slice(name.indexOf('/') + 1)]).filter((name) => name && !name.endsWith('/'));
}

/** -> every name `text` shows on a header line, each once. */
function patchNames(text) {
  const names = new Set();
  for (const line of String(text).split('\n')) {
    const head = HEADS.find((start) => line.startsWith(start));
    if (head) headerNames(line.slice(head.length), head).forEach((name) => names.add(name));
  }
  return [...names];
}

module.exports = { patchNames };
