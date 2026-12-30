// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: a command's words as a shell cuts them: `word` quotes repository text for a shell, `lexIn` cuts a text in
// its language, `commandsOf` groups tokens into commands, `namedWords` is the one reading of a command's name, `readWords` is what debug
// shows. Where a cd leads is text/shell-cd's.
const { lex, lexAll } = require('./shell-lex.cjs');
const { lexWin } = require('./shell-win.cjs');
const TABLE = require('./shell.json');

const SAFE = /^[\w@%+=:,./-][\w@%+=:,./#-]*$/; // `#` opens a comment only at a word's start
const SEPARATORS = [';', ';;', '&&', '||', '|', '|&', '&', '\n'];
const PARENS = ['(', ')'];
const SUM = '(('; // a sum's command, by its sign
const GOES_ON = ['&&', '||', '|', '|&'];
const ASSIGN = /^(?<name>[A-Za-z_]\w*)\+?=/;

const word = (text) => (SAFE.test(text) ? text : `'${String(text ?? '').replace(/'/g, "'\\''")}'`);
const spelled = (w) => w.raw ?? w.word; // as written (a row's ITEM has no `raw`)

const lexIn = (command, lang) => (lang === 'sh' ? lex(String(command ?? '')) : lexWin(command, lang));
/** Every reading of a text in `lang`: two where the shells of its family end a command in it at different places. */
const readingsIn = (command, lang) => (lang === 'sh' ? lexAll(String(command ?? '')) : [lexWin(command, lang)]);

// where the `(` at `from` closes among `tokens`, or their end
function closedAt(tokens, from) {
  let depth = 0;
  for (let i = from; i < tokens.length; i += 1) {
    depth += Number(tokens[i].op === '(') - Number(tokens[i].op === ')');
    if (depth === 0) return i;
  }
  return tokens.length;
}
// a `(` that opens no command: an array's words (`x=(a $(b))`), a sum (`((x > 1))`) -> { last: its last token, word: it as one word, with
// the commands that run in it }, or null
function wordsInParens(tokens, from, before) {
  const last = closedAt(tokens, from);
  const isGlued = before !== undefined && before.at + before.raw.length === tokens[from].at;
  const isArray = isGlued && ASSIGN.test(before.word) && before.word.endsWith('=');
  const isPair = (i) => tokens[i]?.op === tokens[i + 1]?.op && tokens[i]?.at + 1 === tokens[i + 1]?.at;
  if (last === tokens.length || !(isArray || (isPair(from) && isPair(last - 1)))) return null;
  const subs = tokens.slice(from, last).flatMap((one) => one.subs ?? []);
  const sum = { word: SUM, raw: SUM, literal: true, subs, at: tokens[from].at };
  return { last, word: isArray ? { ...before, isArray, subs: [...before.subs, ...subs] } : sum };
}

/** A text's commands in order, each its words, its redirections and the operators beside it (`before`, `behind`; null: the text's edge),
 * and the parentheses between them ({ mark, before }). */
function commandsOf(tokens) {
  const out = [];
  let cmd = { words: [], redirs: [], before: null };
  const flush = (op, isBlock = false) => {
    const isEmpty = !cmd.words.length && !cmd.redirs.length;
    if (!isEmpty) out.push({ ...cmd, behind: op, ...(isBlock ? { isBlock } : {}) });
    if (PARENS.includes(op)) out.push({ mark: op, before: isEmpty ? cmd.before : null });
    const goesOn = isEmpty && op === '\n' && GOES_ON.includes(cmd.before); // a line that ends in `&&`
    cmd = { words: [], redirs: [], before: goesOn ? cmd.before : op };
  };
  for (let i = 0; i < tokens.length; i += 1) {
    const { op, body } = tokens[i];
    const target = tokens[i + 1] && tokens[i + 1].op === undefined ? tokens[i + 1] : null;
    const inParens = op === '(' ? wordsInParens(tokens, i, cmd.words.at(-1)) : null;
    if (inParens) {
      if (inParens.word.raw !== SUM) cmd.words.pop();
      cmd.words.push(inParens.word);
      i = inParens.last;
    } else if (op === undefined) cmd.words.push(tokens[i]);
    else if ([...SEPARATORS, ...PARENS].includes(op)) flush(op, tokens[i].isBlock);
    else {
      cmd.redirs.push({ op, target, body });
      if (target) i += 1; // the redirection's file, not a word of the command
    }
  }
  flush(null);
  return out;
}

/** A command's words from its name on, past its assignments and the shell words before it. */
function namedWords(words, lang) {
  const skip = lang === 'powershell' ? TABLE.windows.powershell.lex.skip : TABLE.skip;
  const body = lang === 'sh' && words[0]?.raw === 'function' ? words.findIndex((w) => w.raw === '{') : -1; // `function f { rm x`
  const start = words.findIndex((w, i) => i > body && !ASSIGN.test(w.word) && !skip.includes(w.word));
  return start === -1 ? [] : words.slice(start);
}

/** The variables a command's assignment words set, before its name (`NAME=…`, `NAME+=…`). */
const assigned = (words, lang) => words.slice(0, words.length - namedWords(words, lang).length)
  .flatMap((w) => ASSIGN.exec(w.word)?.groups.name ?? []);

/** Whether a command of this name moves the working folder (PowerShell has names of its own). */
const movesFolder = (name, lang) => TABLE.cd.includes(name) || (lang === 'powershell' && Object.hasOwn(TABLE.windows.cd, name));

/** Every command of a text cut in `lang`, its words and redirections as tokens, then the commands its words and targets run first ($( ),
 * backticks, <( ), >( ), an unquoted heredoc's). */
const commandTokens = (command, lang = 'sh') => commandsOf(lexIn(command, lang)).filter((cmd) => !cmd.mark).flatMap((cmd) => [cmd,
  ...[...cmd.words, ...cmd.redirs.map((one) => one.target ?? {})].flatMap((one) => one.subs ?? [])
    .flatMap((sub) => commandTokens(sub, lang))]);

/** What the reader saw, cut in `lang`: each command of commandTokens, its words as written (`literal` false where one expands; a PowerShell
 * list's items) and its redirections. */
const readWords = (command, lang = 'sh') => commandTokens(command, lang).map(({ words, redirs }) => ({
  words: words.flatMap((w) => w.items || [w]).map((w) => ({ word: spelled(w), literal: w.literal })),
  redirs: redirs.map(({ op, target }) => ({ op, word: target ? spelled(target) : null })) }));

/** What a written word is marked as in its row: a file only where the disk holds one (`maybe`), written by a program's code (`code`). */
const writeMarks = ({ maybe, code }) => ({ ...(maybe && { maybe: true }), ...(code && { code: true }) });

module.exports = { word, lexIn, readingsIn, commandsOf, namedWords, assigned, movesFolder, commandTokens, readWords, spelled, writeMarks };
