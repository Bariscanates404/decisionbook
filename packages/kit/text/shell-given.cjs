// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: the values a line itself gives its variables (an assignment, a loop's list, `${x=…}`), and what a word that
// expands becomes by them. A value the text shows is put in its place, so a reader's row judges the very word the program gets; one it does
// not show (`$_`, what a command prints that may do more than read) makes a word no one can tell. A variable the line never sets is taken
// as a plain value, and so, outside a loop, is what a command prints whose row lets it stand in any word (`isKnown`): named limit. What
// another reader prints (`sort f`) may be an option, or a sum that runs, and is judged as one. A word is read as its characters, one that
// a quote or a backslash keeps from expanding with a `\` before it.
const { lexIn, commandTokens, assigned, spelled } = require('./shell-words.cjs');
const { holdsName, printsSum, withoutCommands, isMany, closeOf, pastModes, namedTo } = require('./shell-values.cjs');
const { skip: SKIP, redirects: REDIRECTS } = require('./shell.json');

const RUNS = ['[', '(', '`', '=', '\\']; // in a variable's text: what a sum that reads the variable may run, assign or decode
const VALUE = ['1']; // what stands for a value set elsewhere, and for a sum's
const CUT = '\0'; // before a value that is cut or changed: with it no text is an option of a list
const OPTION = ['-', '-', CUT];
const MAY_BE_OPTION = [VALUE, OPTION, [...VALUE, ' ', ...OPTION]]; // what stands for an output no one knows: a word, an option, or both
const COUNTS_BY = ['-l', '-c', '-m', '-w']; // wc's options
const MOST = 32; // the words one word may become: past them no one can tell
const LOOPS = ['for', 'while', 'until', 'select', 'repeat', 'foreach', 'done'];
const ROUNDS = 8; // a name given a name given a name ...: a longer chain no one can tell
const COLONED = ['-', '=', '+', '?']; // `${x:-y}`: the colon changes nothing here
const BLANKS = [' ', '\t', '\n'];
const DATA = ['"', "'", '\\', '$', '`', '{']; // in a variable's value: text, however the word that holds it is written
const kept = (chars) => chars.map((char) => (DATA.includes(char) ? `\\${char}` : char));

const both = (some, more) => (some === null || more === null || some.length + more.length > MOST ? null : [...some, ...more]);
const hides = (values) => values === null || values.some((value) => value.some((char) => ['-', '*', '?', '['].includes(char)));
const begins = (value) => value.length > 0 && value[0] !== '-';

/** What each `${name…}` gives by what stands behind the name: `own`, its values, `other(text)`, the words a text in it becomes. */
const BEHIND = {
  '': (own) => own,
  '?': (own) => own,
  '-': (own, other, text) => both(own, other(text)),
  '=': (own) => own, // the line gives it the text (givenBy)
  '+': (own, other, text) => both([[]], other(text)),
  '%': (own) => (own === null || !own.every(begins) ? null : own.map((value) => [CUT, ...value])), // it begins as it did
  '/': (own, other, text) => (hides(own) || hides(other(text)) ? null : [[CUT]]),
};

// what stands in a `${…}` behind the name and its subscript -> { sign, text }
function behindName(rest) {
  const text = rest[0] === '[' ? rest.slice(closeOf(rest, 0, '[]') + 1) : rest;
  const from = Number(text[0] === ':' && COLONED.includes(text[1]));
  return { sign: text[from] ?? '', text: text.slice(from + 1) };
}
// what a name gives, past zsh's signs before it (`$=x`); one behind a `#` is a length
const namedGives = (signed, line) => (signed[0] === '#' ? [VALUE] : line.valueOf(signed.slice(pastModes(signed, 0))));
/** What the `${…}` of the text `body` gives, or null. `line`: { valueOf(name), printed }, a variable's values and what a command's output
 * is taken as. */
function bracedGives(body, quoted, line) {
  if (['!', '('].includes(body[0])) return null;
  const end = namedTo(body, 0);
  const own = namedGives(body.slice(0, end), line);
  const { sign, text } = behindName(body.slice(end));
  if (!Object.hasOwn(BEHIND, sign)) return hides(own) ? null : [[CUT]]; // cut anywhere, or changed
  return BEHIND[sign](own, (other) => textBecomes(other, line, quoted), text);
}
/** What the `$` at `at` gives -> { found: its values or null, next: where the text goes on }. */
function dollarGives(raw, at, quoted, line) {
  const next = raw[at + 1];
  if (raw.startsWith('$((', at)) return { found: [VALUE], next: closeOf(raw, at + 1, '()') + 1 };
  if (next === '[') return { found: [VALUE], next: closeOf(raw, at + 1, '[]') + 1 };
  if (next === '(') return { found: line.printed, next: closeOf(raw, at + 1, '()') + 1 };
  if (next === '{') {
    const close = closeOf(raw, at + 1, '{}');
    return { found: bracedGives(raw.slice(at + 2, close), quoted, line), next: close + 1 };
  }
  if (next === '"' && !quoted) return { found: [[]], next: at + 1 }; // bash's translated text: a quoted one
  if (next === "'" && !quoted) return { found: null, next: at + 1 }; // its escapes are not decoded
  const end = namedTo(raw, at + 1);
  return { found: end === at + 1 ? [['\\$']] : namedGives(raw.slice(at + 1, end), line), next: end };
}
const asText = (text) => [...text].map((char) => `\\${char}`);
const pastMark = (raw, mark, at) => (raw.includes(mark, at + 1) ? raw.indexOf(mark, at + 1) : raw.length) + 1;
// what a `\` at `at` leaves: the character behind it, or nothing where the line goes on
const escapedGives = (raw, at) => ({ found: [raw[at + 1] === '\n' ? [] : asText(raw[at + 1] ?? '')], next: at + 2 });
/** The same of what stands at `at` in a word, each character as the shell leaves it. */
function partGives(raw, at, quoted, line) {
  if (raw[at] === '\\') return escapedGives(raw, at);
  if (raw[at] === '`') return { found: line.printed, next: pastMark(raw, '`', at) };
  if (raw[at] === "'" && !quoted) return { found: [asText(raw.slice(at + 1, pastMark(raw, "'", at) - 1))], next: pastMark(raw, "'", at) };
  if (raw[at] !== '$') return { found: [quoted ? asText(raw[at]) : [raw[at]]], next: at + 1 };
  const { found, next } = dollarGives(raw, at, quoted, line);
  return { found: found && found.map((value) => (quoted ? value.map((char) => `\\${char.at(-1)}`) : kept(value))), next };
}
/** What a word's text becomes -> its readings, each a list of characters, or null: no one can tell. `quoted`: it is in double quotes. */
function textBecomes(raw, line, quoted = false) {
  if (isMany(raw)) return null;
  let all = [[]];
  let inside = quoted;
  for (let at = 0; at < raw.length;) {
    const isQuote = raw[at] === '"';
    const { found, next } = isQuote ? { found: [[]], next: at + 1 } : partGives(raw, at, inside, line);
    if (found === null || all.length * found.length > MOST) return null;
    inside = inside !== isQuote;
    all = all.flatMap((before) => found.map((value) => [...before, ...value]));
    at = next;
  }
  return all;
}

/** A reading cut where a blank of it splits the word. */
function wordsCut(chars) {
  const words = [[]];
  for (const char of chars) {
    if (BLANKS.includes(char)) words.push([]);
    else words.at(-1).push(char);
  }
  return words.filter((word) => word.length > 0);
}
const charsJoined = (chars) => chars.map((char) => char.at(-1)).join('');

/** What a command gives variables -> [{ name, w, shown, listed }]: `w` the word, null where none is written, `shown` its text; `listed`:
 * of a loop's list. */
function givenBy({ words }) {
  const [head, variable, sign, ...list] = words;
  const looped = (sign?.raw === 'in' ? list : [null]).map((w) => ({ name: variable?.word, w, shown: w?.word, listed: true }));
  const set = words.flatMap((w) => assigned([w, { word: '' }], 'sh')
    .map((name) => ({ name, shown: w.word.slice(w.word.indexOf('=') + 1),
      w: spelled(w)[name.length] === '+' ? null : { ...w, raw: spelled(w).slice(name.length + 1) } })));
  const byDefault = words.flatMap((w) => withoutCommands(w).split('${').slice(1).flatMap((rest) => {
    const body = `{${rest}`.slice(1, closeOf(`{${rest}`, 0, '{}'));
    const end = namedTo(body, 0);
    const sign = ['=', ':=', '::='].find((one) => body.startsWith(one, end));
    const text = body.slice(end + (sign ?? '').length);
    return sign ? [{ name: body.slice(0, end), shown: text, w: { word: '', raw: text, subs: w.subs } }] : [];
  }));
  return [...(head?.raw === 'for' ? looped : []), ...set, ...byDefault];
}
/** The values one given word is, each a list of plain characters, or null: its text shows none. A brace of a loop's list makes
 * words of it. */
function valuesShown({ w, listed }, line) {
  const read = w === null ? null : textBecomes(withoutCommands(w), line);
  if (read === null) return null;
  const values = listed ? read.flatMap(wordsCut) : read;
  const braced = (value) => listed && value.includes('{');
  if (values.some((value) => braced(value) && charsJoined(value).includes('-'))) return null;
  return values.length ? values.map((value) => [...charsJoined(value)]) : [[]]; // a list of nothing
}
/** A line's variables by the values it gives them: a function name -> values or null, each name read once. `prints(one)`: the values of
 * what the commands of a given word print. */
function valuesByName(given, prints) {
  const known = new Map();
  let round = 0;
  return function valueOf(name) {
    if (name === '_' || round > ROUNDS) return null;
    if (known.has(name)) return known.get(name);
    known.set(name, null); // while it is read: a value made of itself no one can tell
    round += 1;
    const mine = given.filter((one) => one.name === name).map((one) => valuesShown(one, { valueOf, printed: prints(one) }));
    const values = mine.length ? mine.reduce(both) : [VALUE];
    round -= 1;
    known.set(name, values);
    return values;
  };
}

/** Whether a command text is one pipe that ends in a count, so a number is all it prints: wc behind it, with no file, whose name it
 * would print. */
function countsOnly(text) {
  const tokens = lexIn(text, 'sh');
  const [name, ...args] = tokens.slice(tokens.findLastIndex(({ op }) => op === '|') + 1);
  return name?.raw === 'wc' && args.every(({ raw }) => COUNTS_BY.includes(raw))
    && tokens.every(({ op }) => op === undefined || ['|', '<', ...REDIRECTS].includes(op));
}
// whether a word is given a text that shows more than a value
const isMore = ({ w, shown }) => w === null || RUNS.some((mark) => shown.includes(mark)) || (w.subs ?? []).some(printsSum);
/** The names of `starts`, and each that is given another such name or its value. */
function namesFrom(given, starts) {
  const names = new Set(starts);
  for (let size = 0; size < names.size;) {
    size = names.size;
    given.filter(({ w }) => w && holdsName(spelled(w), names)).forEach(({ name }) => names.add(name));
  }
  return names;
}
// whether one of a part's commands is the head or the end of a loop, behind the words a command may stand behind (`if while ...`)
const isLooped = (commands) => commands.some(({ words }) => words.slice(0, words.findIndex(({ raw }) => !SKIP.includes(raw)) + 1)
  .some(({ raw }) => LOOPS.includes(raw)));
/** What the `parts` of a line, each its commands, give its variables; `isRead(command, values)`: whether a command only reads; `isKnown`:
 * whether what it prints is a plain value. -> a function: a part -> { runs: the names of those a sum may run or assign by, isUnsure(w):
 * whether a word holds an output that is none, becomes(w): the words a word that expands becomes, each reading a list of words whose text
 * shows, or null: no one can tell }. What a read prints into a variable is told outside loops alone. */
function valuesOf(parts, { isRead, isKnown }) {
  const given = parts.flatMap((commands) => commands.flatMap(givenBy).map((one) => ({ ...one, looped: isLooped(commands) })));
  const isOutput = (w) => (w?.subs ?? []).some((sub) => !countsOnly(sub) && !commandTokens(sub).every(isKnown));
  const namesOf = (list) => list.map(({ name }) => name);
  const unsure = namesFrom(given, namesOf(given.filter(({ w }) => isOutput(w))));
  const runs = namesFrom(given, ['_', ...unsure, ...namesOf(given.filter(isMore))]);
  const isUnsure = (w) => isOutput(w) || holdsName(spelled(w), unsure);
  const printedBy = (w) => (w && isUnsure(w) ? MAY_BE_OPTION : [VALUE]);
  const asWord = (chars) => ({ word: charsJoined(chars), raw: chars.join(''), literal: true, subs: [] });
  const valuesBy = (prints) => {
    const valueOf = valuesByName(given, (one) => (prints(one) ? printedBy(one.w) : null));
    const read = (w) => textBecomes(withoutCommands(w), { valueOf, printed: printedBy(w) });
    return { runs, isUnsure, becomes: (w) => read(w)?.map((chars) => wordsCut(chars).map(asWord)) ?? null };
  };
  const inLoop = valuesBy(() => false);
  const outside = valuesBy(({ w, looped }) => !looped && (w?.subs ?? []).flatMap((sub) => commandTokens(sub))
    .every((one) => isRead(one, outside)));
  return (commands) => (isLooped(commands) ? inLoop : outside);
}

module.exports = { valuesOf };
