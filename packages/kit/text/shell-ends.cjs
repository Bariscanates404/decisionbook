// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: where in a sh text what a `$(`, a `${`, a `"` or a backtick opens ends: each read as a shell reads it, one
// inside the other, so a quote, a parenthesis or a brace in a nested text closes nothing outside it. Three readings of one text are here
// (DIALECTS), for a line two shells end at different places runs different commands: that of zsh and bash; that of an old bash (3.2,
// macOS's), which counts the parentheses and quotes in a heredoc's text and in a case's patterns inside a `$(` (`isFlat`); and that of
// bash 5.2 and later, to which a `'` inside a double-quoted `${` opens a quote (`isQuoting`).

const DIALECTS = [{ isFlat: false, isQuoting: false }, { isFlat: true, isQuoting: false }, { isFlat: false, isQuoting: true }];
const BLANKS = [' ', '\t'];
const BREAKS = [...BLANKS, '\n', ';', '&', '|', '(', ')', '<', '>']; // what stands before a word's start
const DEEPEST = 200; // a text in a text in ...: past it the end is the text's own, and all behind it is inside

/** Where `char` closes what began before `from`: inside "…" and `…` a backslash escapes the next character; in '…', a comment, a line it
 * is plain. */
function until(text, char, from) {
  let i = from;
  while (i < text.length && text[i] !== char) i += '"`'.includes(char) && text[i] === '\\' ? 2 : 1;
  return Math.min(i, text.length);
}
// where a $'…' that began before `from` ends: at its first unescaped quote
function ansiEnd(text, from) {
  let i = from;
  while (i < text.length && text[i] !== "'") i += text[i] === '\\' ? 2 : 1;
  return Math.min(i, text.length);
}

// `how`: a dialect and { depth, quoted: inside "…", where a `'` is plain, inBrace: inside a `${`, where a `"` opens a text of its own }
function pastDollar(text, i, how) {
  if (text[i + 1] === '(') return commandEnd(text, i + 2, how) + 1;
  if (text[i + 1] === '{') return braceEnd(text, i + 2, how) + 1;
  return !how.quoted && text[i + 1] === "'" ? ansiEnd(text, i + 2) + 1 : i + 1;
}
const oneDeeper = ({ isFlat, isQuoting, depth }, where = {}) => ({ isFlat, isQuoting, depth: depth + 1, ...where });
/** Where the "…" that began before `from` ends. */
function doubleEnd(text, from, outer) {
  const how = oneDeeper(outer, { quoted: true });
  if (how.depth > DEEPEST) return text.length;
  let i = from;
  while (i < text.length && text[i] !== '"') i = pastPart(text, i, how);
  return Math.min(i, text.length);
}
/** Where the `${` that began before `from` ends: at its `}`; inside "…" a `'` in it is plain. */
function braceEnd(text, from, outer) {
  const how = oneDeeper(outer, { quoted: outer.quoted && !outer.isQuoting, inBrace: true });
  if (how.depth > DEEPEST) return text.length;
  let i = from;
  for (let open = 1; i < text.length; i = pastPart(text, i, how)) {
    open += Number(text[i] === '{') - Number(text[i] === '}');
    if (open === 0) return i;
  }
  return text.length;
}
/** Past one part of a text at `i`: an escaped character, a quote's text, a nested one, else one character. */
function pastPart(text, i, how) {
  const past = Object.hasOwn(PARTS, text[i]) ? PARTS[text[i]] : null;
  return past ? past(text, i, how) : i + 1;
}
const PARTS = {
  '\\': (text, i) => i + 2,
  '`': (text, i) => until(text, '`', i + 1) + 1,
  $: pastDollar,
  '"': (text, i, how) => (!how.quoted || how.inBrace ? doubleEnd(text, i + 1, how) + 1 : i + 1),
  "'": (text, i, how) => (how.quoted ? i + 1 : until(text, "'", i + 1) + 1),
};

// the delimiter behind a `<<` at `at` -> { delim, strip, to: where it ends }
function delimiterAt(text, at) {
  const strip = text[at] === '-';
  let i = at + Number(strip);
  while (BLANKS.includes(text[i])) i += 1;
  const from = i;
  while (i < text.length && !BREAKS.includes(text[i])) i = pastPart(text, i, { depth: DEEPEST });
  return { delim: [...text.slice(from, i)].filter((char) => !['"', "'", '\\'].includes(char)).join(''), strip, to: i };
}
/** Past the texts of the heredocs `docs` that begin at `from`; a line that is the delimiter, or begins with it before a `)`, ends one. */
function pastTexts(text, from, docs) {
  let i = from;
  for (const { delim, strip } of docs) {
    for (let isOpen = true; isOpen && i < text.length;) {
      const end = until(text, '\n', i);
      let at = i;
      while (strip && text[at] === '\t') at += 1;
      const line = text.slice(at, end);
      isOpen = line !== delim && !line.startsWith(`${delim})`);
      i = isOpen || line === delim ? end + 1 : at + delim.length;
    }
  }
  return Math.min(i, text.length);
}

/** Where the `(` of a command that began before `from` ends: at its own `)`. */
function commandEnd(text, from, outer) {
  const how = oneDeeper(outer);
  if (how.depth > DEEPEST) return text.length;
  const at = { i: from, open: ['('], docs: [], how, from };
  while (at.i < text.length && at.open.length) STEPS.find(([isHere]) => isHere(text, at))[1](text, at);
  return at.open.length ? text.length : at.i - 1;
}
const isStart = (text, at) => at.i === at.from || BREAKS.includes(text[at.i - 1]);
const isWordAt = (word) => (text, at) => !at.how.isFlat && isStart(text, at) && text.startsWith(word, at.i)
  && (at.i + word.length === text.length || BREAKS.includes(text[at.i + word.length]));
const isSign = (sign) => (text, at) => text.startsWith(sign, at.i);
const shellsOwn = (isHere) => (text, at) => !at.how.isFlat && isHere(text, at);
const moved = (by) => (text, at) => {
  at.i += by;
};
// what may stand at a place of a command, the first that holds, and what it moves: `i`, what is `open` ('(' or a case), the heredocs
// (`docs`) whose texts begin behind the next line break. In a case a `)` ends a pattern.
const STEPS = [
  [(text, at) => text[at.i] === '#' && isStart(text, at), (text, at) => {
    at.i = until(text, '\n', at.i);
  }],
  [(text, at) => text[at.i] === ')', (text, at) => {
    if (at.open.at(-1) === '(') at.open.pop();
    at.i += 1;
  }],
  [shellsOwn(isSign('<<<')), moved('<<<'.length)],
  [shellsOwn(isSign('<<')), (text, at) => {
    const { to, ...doc } = delimiterAt(text, at.i + '<<'.length);
    at.docs.push(doc);
    at.i = to;
  }],
  [(text, at) => text[at.i] === '\n' && at.docs.length > 0, (text, at) => {
    at.i = pastTexts(text, at.i + 1, at.docs.splice(0));
  }],
  [isWordAt('case'), (text, at) => {
    at.open.push('case');
    at.i += 'case'.length;
  }],
  [(text, at) => at.open.at(-1) === 'case' && isWordAt('esac')(text, at), (text, at) => {
    at.open.pop();
    at.i += 'esac'.length;
  }],
  [() => true, (text, at) => {
    if (text[at.i] === '(') at.open.push('(');
    at.i = pastPart(text, at.i, at.how);
  }],
];

/** Where the command that a `$(` or a `<(` opened before `from` ends, and where a `${` does (`quoted`: inside "…"), by dialect. */
const commandEnds = (text, from) => DIALECTS.map((dialect) => commandEnd(text, from, { ...dialect, depth: 0 }));
const braceEnds = (text, from, quoted) => DIALECTS.map((dialect) => braceEnd(text, from, { ...dialect, depth: 0, quoted }));

module.exports = { DIALECTS, until, commandEnds, braceEnds };
