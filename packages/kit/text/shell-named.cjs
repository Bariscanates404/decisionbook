// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: whether a command's TEXT names a verb of a product, through any wrapper. No parse of the words: quotes and
// backslashes are taken out and the text is cut into words at whatever is no letter, digit, `_`, `/` or `-`, so a verb in a
// multiplexer's command string, an interpreter's -c (glued to its code: `off'.split()`), a heredoc or a file the same command writes and
// runs reads like one typed bare; but a sh line that is only data (a search, an echo, a commit's message: text/shell-data) names none.
// Named limit: a command whose text never holds the name or the verb (built or decoded at run time) is not seen. And whether a text names
// a folder (namesFolder).
const { nameOf } = require('../base/paths.cjs');
const { inName, nameEnd } = require('./shell-values.cjs');
const { isOnlyData } = require('./shell-data.cjs');

const QUOTING = /["'\\]/g;
const CUTS = /[^\w/-]+/;
const REACH = 12; // how many words on a verb's next word is looked for: past a wrapper's own options, short of another command's

const textWords = (text) => String(text ?? '').replace(QUOTING, '').split(CUTS).filter(Boolean);
const lastPart = (word) => nameOf(word).toLowerCase(); // a disk that folds case runs the name in any case
// a word is the product's name too where an option's letter is glued before it (`git grep -Oatlasbound`)
const isNamed = (names, word) => names.includes(lastPart(word)) || (word[0] === '-' && names.includes(lastPart(word.slice(2))));

/** Where `row`'s words end in `words`, read in order from `from`, each within REACH of the one before; -1: they are not there. */
function verbEnd(words, from, row) {
  let at = from;
  for (const verb of row.words) {
    const next = words.slice(at, at + REACH).indexOf(verb);
    if (next === -1) return -1;
    at += next + 1;
  }
  return at;
}

/** Whether the words from `from` on narrow `row` to what it names: one of its `when` flags; a row with none is named by its words. */
const narrowed = (words, from, row) => !row.when || row.when.some((flag) => words.includes(flag, from));

/** -> the first of `rows` ({ words, when? }) the text names after one of the product's `names` (a word, or the last part of a path),
 * or null. `lang`: the shell's language; `past`: the caller's time, past which the whole text is judged. */
function verbNamed(command, names, rows, { lang = 'sh', past = () => false } = {}) {
  const text = String(command ?? '');
  const found = verbSaid(text, names, rows) ?? verbSaid(withoutEscapes(text), names, rows);
  return found && lang === 'sh' && isOnlyData(text, past) ? null : found;
}
const ESCAPES = ['`', '^']; // PowerShell's sign and cmd's, which stand for nothing before a letter (a cmd text may be any shell's word)
const withoutEscapes = (text) => ESCAPES.reduce((line, sign) => line.split(sign).join(''), text);
function verbSaid(text, names, rows) { // a backslash is bash's escape and a Windows folder's separator: both readings are read
  return verbIn(textWords(text), names, rows) ?? verbIn(textWords(text.replace(/\\/g, '/')), names, rows);
}

function verbIn(words, names, rows) {
  const starts = words.flatMap((word, i) => (isNamed(names, word) ? [i + 1] : []));
  const named = (row) => starts.some((from) => verbEnd(words, from, row) !== -1 && narrowed(words, from, row));
  return rows.find(named) ?? null;
}

/** Whether a text takes a piece of what a variable holds: any `${…}` but a bare `${x}` is taken for one, and zsh's `$x[1,7]` and `$x:r`. */
const takesPiece = (text) => text.split('$').slice(1).some((behind) => {
  const braced = behind[0] === '{';
  const end = nameEnd(behind, Number(braced));
  return braced ? behind[end] !== '}' : end > 0 && ['[', ':'].includes(behind[end]);
});
/** Whether `text` names `folder` (its path, no `/` at the end) and not only a longer name that begins with it: an identifier's
 * (`env.claudeEnv(`: a letter, a digit or `_` goes on) or a host's (`code.claude.com`: one stands before it, and one behind the dot after
 * it). Any other sign may end the name, or stand for one that does (`-`, a quote, a backslash, `$`, `%`), and a text that takes a piece of
 * a variable may cut a longer name down to it: both name it. Named limit: a longer name another program of the line cuts. */
function namesFolder(text, folder) {
  const cuts = takesPiece(text);
  for (let at = text.indexOf(folder); at !== -1; at = text.indexOf(folder, at + 1)) {
    const end = at + folder.length;
    const isLonger = inName(text[end]) || (inName(text[at - 1]) && text[end] === '.' && inName(text[end + 1]));
    if (cuts || !isLonger) return true;
  }
  return false;
}

module.exports = { verbNamed, namesFolder };
