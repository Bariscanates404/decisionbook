// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: whether a sh line is only data: every command of it is of one closed list (shell.json `data`: readers, printers
// and a plain commit), every word shows its text, and nothing else stands on it, so no program can run a word it holds. A form that is
// not proved here is none: a false `no` costs an answer, a false `yes` runs a command. Named limit: what an earlier line left behind (a git
// hook, a git setting, an alias of the shell's own start) and a later one that reads what this one kept.
const { lexIn, readingsIn, commandsOf } = require('./shell-words.cjs');
const { commandReads } = require('./shell-readers.cjs');
const { wordShows } = require('./shell-proofs.cjs');
const { inName } = require('./shell-values.cjs');
const { data: DATA, redirects: REDIRECTS } = require('./shell.json');

const HEREDOC = '<<';
const SPLITS = ['"', "'", '`', '(', ')', '\\', '$']; // where shells differ in what ends a heredoc's text inside `$(…)`
const OPENS_IN_TEXT = ['`', '\\', '$']; // what a shell still reads in a heredoc whose delimiter is not quoted
const SPACE = 32; // the signs before it, but a line break and a tab, are a blank to some shells and a word's own to others
const DELETE = 127;
const STREAMS = ['1', '2'];

const isWritten = (w) => w.literal && wordShows(w);
const holdsNone = (text, marks) => ![...text].some((char) => marks.includes(char));
const isPlainSign = (char) => ['\n', '\t'].includes(char) || (char.codePointAt(0) >= SPACE && char.codePointAt(0) !== DELETE);
const signsOf = (text) => text.split('#').length;
// a shell a line is typed into may take a comment for words: a `#` that stands in no word and no heredoc is one
const hasComment = (line, tokens) => signsOf(line) !== signsOf(tokens.map(({ raw = '', body = '' }) => raw + body).join(''));

// a heredoc whose end every shell sees where the reader does, and whose text no shell reads
const isQuoted = ({ raw, word }) => ['"', "'"].some((mark) => raw === mark + word + mark);
function isWrittenText({ op, target, body }) {
  const end = target?.word ?? '';
  return op === HEREDOC && end !== '' && [...end].every(inName) && (isQuoted(target) || (target.raw === end && holdsNone(body, OPENS_IN_TEXT)));
}
const isNowhere = ({ op, target }) => (op === '>&' ? STREAMS.includes(target?.raw) : REDIRECTS.includes(op) && target?.raw === '/dev/null');
/** Whether a word is a text a `cat` of a heredoc writes out inside double quotes (`"$(cat <<'EOF' … )"`), the same in every shell. */
function isTextFed({ raw = '', subs: [text, ...others] }) {
  if (text === undefined || others.length > 0 || raw !== `"$(${text})"`) return false;
  const [cat, fed, target, ...rest] = lexIn(text, 'sh');
  return cat?.raw === 'cat' && isWrittenText({ ...fed, target }) && holdsNone(fed.body, SPLITS) && rest.every(({ op }) => op === '\n');
}
const TAKES = { // how many words an option takes by its kind in shell.json `data.keeps`, itself one; none: it is not so given
  alone: () => 1,
  message: (next) => (next !== undefined && (isWritten(next) || isTextFed(next)) ? 2 : 0),
  fed: (next, isFed) => (next?.word === '-' && isFed ? 2 : 0),
};
/** Whether git's `add` or `commit` is given only what its row holds; a commit its message too, so it opens no editor. */
function keepsPlain(row, args, redirs) {
  const isFed = redirs.some(({ op }) => op === HEREDOC);
  let isGiven = !Object.values(row).includes('message');
  for (let i = 0; i < args.length;) {
    const kind = isWritten(args[i]) && row[args[i].word.startsWith('-') ? args[i].word : 'operand'];
    const taken = kind ? TAKES[kind](args[i + 1], isFed) : 0;
    if (taken === 0) return false;
    isGiven = isGiven || taken === 2;
    i += taken;
  }
  return isGiven;
}
function isDataCommand({ words, redirs }) {
  const [name, ...args] = words;
  if (name === undefined || name.raw !== name.word || !redirs.every((one) => isWrittenText(one) || isNowhere(one))) return false;
  const [program, given] = name.word === 'git' ? [`git ${args[0]?.raw}`, args.slice(1)] : [name.word, args];
  if (Object.hasOwn(DATA.keeps, program)) return keepsPlain(DATA.keeps[program], given, redirs);
  return DATA.programs.includes(program) && commandReads({ words, redirs })
    && given.every((w) => isWritten(w) && !DATA.runs.includes(w.word));
}

/** Whether nothing the sh `line` holds can be run by it: every word of it is read, printed or kept as a commit's message. `past`: the
 * caller's time; a line not read within it is no such line. */
function isOnlyData(line, past) {
  if (![...line].every(isPlainSign)) return false;
  const [tokens, ...others] = readingsIn(line, 'sh');
  const isJoined = ({ op }) => op === undefined || DATA.joins.includes(op) || op === HEREDOC || REDIRECTS.includes(op);
  const isRead = others.length === 0 && tokens.every(isJoined) && !hasComment(line, tokens);
  return isRead && commandsOf(tokens).every((command) => !past() && isDataCommand(command)) && !past();
}

module.exports = { isOnlyData };
