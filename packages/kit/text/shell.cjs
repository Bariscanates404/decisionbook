// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// kit's shell owner, PURE: `word` quotes repository text for a shell; `writtenBy` reads the files a command writes and the variables it
// sets for what it runs, by the rows of shell.json (a target it cannot tell is `unplaced`); `setBy` asks that reading about names.
const { codeWrites } = require('./shell-code.cjs');
const { patchNames } = require('./shell-patch.cjs');
const { lineRecord, sourcesStartup, scriptRan, fedWrote, fedOf, scriptsRewritten } = require('./shell-line.cjs');
const win = require('./shell-win.cjs');
const { lexIn, commandsOf, scopeCd, namedWords, movesFolder, cdTo, readWords, readBy, word, spelled, writeMarks } = require('./shell-words.cjs');
const { variablesSet } = require('./shell-values.cjs');
const TABLE = require('./shell.json');
const { optionIs, rowWordsOf, outsOf, rowFiles, oldStyle, commandsRun, interpreterOf } = require('./shell-rows.cjs');
const { programOf } = require('../base/paths.cjs');
const { isDigits } = require('../base/text.cjs');

const INPUTS = ['<<', '<<-', '<<<', '<', '<&']; // what feeds a command's standard input: of several, the shell takes the last
const DEPTH = 4; // a command string in a command string in ...: deeper is unplaced
const RUNS = 16; // a command a command runs (sudo nohup nice ... rm x), in one more: deeper is unplaced; no real chain is so long
const READS = 10000; // the commands one line is read for, in every text inside it: past them the rest is unread; no real line holds so many
const SHELLS = Object.fromEntries(Object.entries(TABLE.shells).map(([name, source]) => [name, new RegExp(source)]));
const CODE = new RegExp(TABLE.code.option);
const STDIN_OPTION = new RegExp(TABLE.shellStdin); // a shell told to read its commands from what it is fed (`bash -s`)
const PRINTS = new RegExp(TABLE.shellPrints); // a shell told only to print (`bash --version`): it runs nothing
const DEVICES = new RegExp(TABLE.devices);
const WIN_DEVICES = new RegExp(TABLE.windows.devices, 'i');
const ITEM = { word: 'item', literal: false, subs: [], why: 'shell-handed' }; // a file a row hands the command it runs (its `item` words): no one can place it
const EVERY = '*'; // every variable: an emptied environment
const DRIVE = new RegExp(TABLE.sets.drive, 'i');
const STATEMENTS = TABLE.sets.statements.map((source) => new RegExp(source, 'i'));
// a variable that names what a shell or git runs (shell.json `sets.unplaced`): one of its names, or a numbered start and its number
const namesProgram = (name) => TABLE.sets.unplaced.names.includes(name)
  || TABLE.sets.unplaced.numbered.some((start) => name.startsWith(start) && isDigits(name.slice(start.length)));
// the variable a word names where the name is written out (`NAME`, `NAME=$value`, quoted or not); one that only expands names none here
const variableOf = (w) => /^["']?([A-Za-z_]\w*)(?=\W|$)/.exec(w.literal ? w.word : spelled(w))?.[1] ?? [];

// `why`: each cause once, a code of contracts/codes and the word that caused it
const markUnplaced = (found, code, word = null) => Object.assign(found, {
  unplaced: true, why: found.why.some((u) => u.code === code && u.word === word) ? found.why : [...found.why, { code, word }] });
const cutShort = (found) => Object.assign(markUnplaced(found, 'shell-cut-short'), { unread: true }); // what the reader did not read is unplaced

const isDevice = (c, w) => w.literal && (DEVICES.test(w.word) || (c.at.lang !== 'sh' && WIN_DEVICES.test(w.word)));
const causeOf = (w) => w.why || (w.literal ? 'shell-cd-lost' : 'shell-word-expands');
function written(c, w, from, by = c.name) { // `by`: the redirection or the command that writes it
  if (isDevice(c, w) && !(w.word === '-' && TABLE.redirects.includes(by))) return; // `> -` is a file of that name
  c.wrote = true;
  if (!w.literal || c.at.lost) markUnplaced(c.found, causeOf(w), spelled(w));
  if (w.literal) c.found.writes.push({ path: w.word, cd: c.at.cd, by, ...(from ? { from } : {}), ...writeMarks(w) });
}

function mergeRead(c, sub) {
  for (const row of sub.writes) c.found.writes.push(row);
  c.found.sets.push(...sub.sets);
  c.found.commands.push(...sub.commands);
  sub.why.forEach(({ code, word: cause }) => markUnplaced(c.found, code, cause));
  Object.assign(c.found, { unread: c.found.unread || sub.unread, unseen: c.found.unseen || sub.unseen });
}
const deeper = (at, lang = at.lang) => ({ ...at, depth: at.depth + 1, lang });

function movedBy(c, row, { opts }) {
  const dirs = opts.filter(({ name }) => optionIs(row, 'chdir', name)).map(({ arg }) => arg || { literal: false });
  if (dirs.length) c.at = { ...c.at, cd: [...c.at.cd, ...dirs.filter((d) => d.literal).map((d) => d.word)], lost: c.at.lost
    || dirs.some((d) => !d.literal) };
}

function runInner(c, row, args, { at }) {
  if (c.runs >= RUNS) return markUnplaced(c.found, 'shell-too-deep', c.name);
  for (const [start, end] of commandsRun(row, args, at)) {
    const words = args.slice(start, end).map((w) => (optionIs(row, 'item', w.word) ? ITEM : { ...w, subs: [] }));
    readCommand({ words: row.items ? [...words, ITEM] : words, redirs: c.ins }, c.at, c.found, c.runs + 1);
  }
}

const sources = (files) => files.slice(0, -1).map((w) => w.word);
const CONTENTS = /(?:^|\/)\.{0,2}$/; // a copy's source spelled as a folder (`.`, a final `/`): its contents land there, so none is named
const copied = (files) => (sources(files).some((word) => CONTENTS.test(word)) ? [] : sources(files));
const WRITES = { // which of a row's files it writes
  all: (c, files, row) => (files.length || !row.bare ? files : [win.HERE]).forEach((w) => written(c, w)),
  last: (c, files) => files.length && written(c, files.at(-1), copied(files)),
  move: (c, files) => files.forEach((w, i) => written(c, w, i === files.length - 1 ? sources(files) : undefined)),
  unplaced: (c) => markUnplaced(c.found, 'shell-writes-unnamed', c.name),
  patch: (c, files, row, { opts }) => !opts.some(({ name }) => optionIs(row, 'whole', name)) && patchRun(c, files), // whole: names none
};

// a row's command: its own options first (`git -c x status`: before its subcommand), then its subcommand's row or what it does itself
function byRow(c, row, words) {
  const args = oldStyle(row, words);
  const parts = rowWordsOf(args, row);
  movedBy(c, row, parts);
  parts.opts.filter(({ name }) => optionIs(row, 'whole', name)).forEach(({ name }) => markUnplaced(c.found, 'shell-writes-unnamed', name));
  const sub = row.sub && row.sub[(args[parts.at[0]] || {}).word];
  if (sub) return byRow(c, sub, args.slice(parts.at[0] + 1));
  outsOf(row, parts).forEach((w) => written(c, w));
  if (row.runs !== undefined && !parts.opts.some(({ name }) => optionIs(row, 'unless', name))) runInner(c, row, args, parts);
  if (row.package) packageRun(c, row.package === true ? args[parts.at[0]] : { word: row.package, literal: true });
  const files = row.writes ? rowFiles(row, parts) : null;
  if (files) WRITES[row.writes](c, files, row, parts);
  setByRow(c, row, parts);
}

// what a row sets for what runs after it (shell.json `sets`): its operands where it names variables (none where an option only
// prints them), its `variable` options' names, every variable where one `clears`; and the command text an option hands
function setByRow(c, row, { opts, files }) {
  const given = (field) => opts.filter(({ name, arg }) => arg && optionIs(row, field, name)).map(({ arg }) => arg);
  const named = row.names && !opts.some(({ name }) => optionIs(row, 'unless', name)) ? files : [];
  c.found.sets.push(...[...named, ...given('variable')].flatMap(variableOf));
  if ([...opts.map(({ name }) => name), (files[0] || {}).word].some((name) => optionIs(row, 'clears', name))) c.found.sets.push(EVERY);
  given('text').forEach((text) => textRun(c, text, 'sh'));
}

// A package script (npm run x, npm test): its text and its pre and post scripts, read where package.json names them; else unplaced.
function packageRun(c, name) {
  if (!name) return;
  const scripts = name.literal ? c.at.scripts(c.at.cd) : null;
  if (!scripts) markUnplaced(c.found, name.literal ? 'shell-writes-unnamed' : 'shell-word-expands', spelled(name));
  else [`pre${name.word}`, name.word, `post${name.word}`].filter((key) => typeof scripts[key] === 'string')
    .forEach((key) => mergeRead(c, commandWrites(scripts[key], deeper(c.at, 'sh'))));
}

function runText(c, option, inputs) {
  const at = c.args.findIndex((w) => option.test(w.word));
  const code = at === -1 ? undefined : (option.exec(c.args[at].word).groups || {}).code;
  return code === undefined ? (at === -1 ? inputs[0] : c.args[at + 1]) || null : { ...c.args[at], word: code };
}

function codeIn(c, text, words = []) {
  const { paths, unplaced, unread } = codeWrites(text, c.at.past, words);
  paths.forEach((path) => written(c, { word: path, literal: true, code: true })); // `code`: a program's code writes it, no word of the line
  if (unread) cutShort(c.found);
  else if (unplaced) markUnplaced(c.found, 'shell-code-path', c.name);
}

// An expanded word is not read (grep -e "$x" is no code), so it sets nothing. A program with no row may run its first operand as a
// script of its own (`python3 x.py`; shell.json `readsOnly` do not): not read, but unplaced where the line wrote it from a heredoc.
function codeRun(c) {
  const runner = !Object.hasOwn(TABLE.commands, c.name) && !TABLE.readsOnly.includes(c.name) && !c.args.some((w) => CODE.test(w.word));
  const script = runner && c.args.find((w) => !w.word.startsWith('-'));
  if (script?.literal) scriptRan(c.at.line, { cd: c.at.cd, path: script.word, kind: 'program', by: c.name });
  const text = runText(c, CODE, c.wrote ? [] : c.inputs);
  if (text && text.literal) codeIn(c, text.word, c.args.includes(text) ? c.args.slice(c.args.indexOf(text) + 1) : []);
}

// the text of a file a command reads where it stands (`file`), or null: not readable, or the time is up
const textOnDisk = (c, w) => (!w.literal || c.at.lost || c.at.past() ? null : c.at.file(c.at.cd, w.word));

// a patch git applies or am takes: always unplaced (where git places its names and which text it reads are git's: its top, its
// standard input, its mail reading); every name a text it may read shows (an operand's file, a heredoc or here-string, a file fed to
// it) is still judged at the repository's top (`top`): more is judged, never less
function patchRun(c, files) {
  markUnplaced(c.found, 'shell-writes-unnamed', c.name);
  const texts = [...files.map((w) => textOnDisk(c, w)), ...c.fed.map((fed) => (fed.file ? textOnDisk(c, fed.file) : fed.text))];
  const atTop = { ...c, at: { ...c.at, cd: [c.at.top], lost: false } };
  if (c.at.top) texts.filter((text) => typeof text === 'string').flatMap(patchNames).forEach((name) => written(atTop, { word: name, literal: true }));
  c.wrote = c.wrote || atTop.wrote;
  const stdin = !files.length || files.some((w) => w.word === '-'); // git reads what it is fed: none the line shows (a pipe) is `unseen`
  c.found.unseen = c.found.unseen || (stdin && typeof (c.fed.length ? texts.at(-1) : null) !== 'string');
}

// a text another shell runs: read in its language, or unplaced where it expands or cannot be read
function textRun(c, text, lang) {
  if (text && text.unparsed) markUnplaced(c.found, 'shell-unparsed', spelled(text.unparsed));
  else if (text && text.literal) mergeRead(c, commandWrites(text.word, deeper(c.at, lang)));
  else if (text) markUnplaced(c.found, 'shell-word-expands', spelled(text));
}

// a text a shell reads when it runs by its path: its #! line names a shell (env's too), or none; a binary or another program's is not
const shellsText = (text) => typeof text === 'string' && [null, ...Object.keys(SHELLS)].includes(interpreterOf(text));

// THE one rule of a script a shell runs from a file (`sh x.sh`, `source x.sh`, `. x.sh`, `sh < x.sh`, `bash -s < x.sh`, `./x.sh`): read
// from the disk where the command stands, as sh; one that is not named, not read, or whose file the same line writes anywhere (judged
// at the line's end, text/shell-line) is unplaced. `byPath`: run as a program, so its #! line says what runs it: a shell, or none, is
// read; another program's text (and a binary) is that program's, not read.
function scriptRun(c, w, byPath = false) {
  if (!w.literal || c.at.lost) return markUnplaced(c.found, causeOf(w), spelled(w));
  scriptRan(c.at.line, { cd: c.at.cd, path: w.word, kind: byPath ? 'path' : 'shell', by: c.name });
  const text = textOnDisk(c, w);
  if (byPath && !shellsText(text)) return null;
  return typeof text === 'string' ? mergeRead(c, commandWrites(text, deeper(c.at, 'sh'))) : markUnplaced(c.found, 'shell-writes-unnamed', w.word);
}

// a shell's script operand: none where it is given a command string (`stringed`), reads what it is fed (`-s`), or is trap
const scriptOperand = (c, stringed) => c.name !== 'trap' && !stringed && !c.args.some((w) => STDIN_OPTION.test(w.word))
  && c.args.find((w) => !/^[-+]/.test(w.word));
// a shell: a command string (`-c`), else a script operand, else what it is fed (`-s`, or nothing named): the last heredoc or
// here-string as a command string, the last file as a script (scriptRun); fed no text of the line (a pipe, `<&`), it is unplaced
function shellRun(c) {
  const stringed = c.args.some((w) => SHELLS[c.name].test(w.word));
  const script = scriptOperand(c, stringed);
  if (script) return scriptRun(c, script);
  const fed = c.fed.at(-1);
  if (fed?.file && !stringed) return scriptRun(c, fed.file);
  const text = runText(c, SHELLS[c.name], fed?.file ? [] : c.inputs);
  if (!text && c.name !== 'trap' && !c.args.some((w) => PRINTS.test(w.word))) return markUnplaced(c.found, 'shell-writes-unnamed', c.name);
  return textRun(c, text, 'sh');
}

const sourceRun = (c) => c.args[0] && !(c.at.depth === 0 && sourcesStartup(c.at.line, spelled(c.args[0]))) && scriptRun(c, c.args[0]);
const READERS = [ // a name's rows, every one that holds
  [movesFolder, (c) => cdTo(c.at, c.args)],
  [(name) => Object.hasOwn(SHELLS, name), shellRun],
  [(name) => TABLE.sources.includes(name), sourceRun],
  [(name) => TABLE.evals.includes(name), (c) => {
    if (c.args.every((w) => w.literal)) mergeRead(c, commandWrites(c.args.map((w) => w.word).join(' '), deeper(c.at, 'sh')));
    else markUnplaced(c.found, 'shell-word-expands', spelled(c.args.find((w) => !w.literal)));
  }],
  [(name) => Object.hasOwn(TABLE.commands, name), (c) => byRow(c, TABLE.commands[c.name], c.args)],
  [(name) => !Object.hasOwn(SHELLS, name) && !['runs', 'sub'].some((key) => key in (TABLE.commands[name] || {})), codeRun],
];

function byCmdlet(c, row) {
  const { files, unplaced, runs } = win.cmdletWrites(row, c.args);
  unplaced.forEach(([code, w]) => markUnplaced(c.found, code, w ? spelled(w) : c.name));
  const variable = (w) => (w.literal && DRIVE.exec(w.word)) || null; // a path on the env: drive is a variable, never a file
  files.forEach(({ w, from }) => (variable(w) ? c.found.sets.push(variable(w).groups.name) : written(c, w, from)));
  runs.forEach((text) => textRun(c, text, 'powershell'));
}

const KINDS = { text: (c, k) => textRun(c, k.text, k.lang), cmdlet: (c, k) => byCmdlet(c, k.row), cmd: (c, k) => byRow(c, k.row, k.args) };
const programNamed = (head) => (TABLE.sources.includes(head.word) ? head.word : programOf(head.word)); // `.` is a command of its own
// a path to a program (`./x.sh`, `bin/run`): run by its path, as a script where it is one
const byItsPath = (w) => w.literal && w.word.includes('/');
const readersOf = (c, head) => {
  const kind = win.rowKind(c, head.word);
  const byPath = byItsPath(head) && c.at.lang === 'sh' ? [(x) => scriptRun(x, head, true)] : [];
  if (kind) return [(x) => KINDS[kind.kind](x, kind)];
  return [...READERS.filter(([fits]) => fits(c.name, c.at.lang)).map(([, read]) => read), ...byPath];
};

const isDup = (r) => r.op === '>&' && /^(?:\d+-?|-)$/.test(r.target.word); // 2>&1: a descriptor, not a file

// a command's reading state: its input redirections, what they feed it, and the text it reads on its input (the last, where it is one)
function commandOf(redirs, at, found, runs) {
  const ins = redirs.filter((r) => INPUTS.includes(r.op));
  const fed = fedOf(ins);
  const last = fed.at(-1) ?? {}; // the shell takes the last
  const inputs = typeof last.text === 'string' ? [{ word: last.text, literal: true }] : [];
  return { at, found, ins, fed, inputs, wrote: false, runs };
}

// `runs`: how deep in commands that run it. Past the caller's time or the line's READS, the rest is unread at once.
function readCommand({ words, redirs }, at, found, runs = 0) {
  if (at.past() || (at.line.reads += 1) > READS) return cutShort(found);
  const c = commandOf(redirs, at, found, runs);
  [...words, ...redirs.map((r) => r.target).filter(Boolean)].flatMap((w) => w.subs)
    .forEach((sub) => mergeRead(c, commandWrites(sub, deeper(at))));
  const outs = redirs.filter((r) => r.target && TABLE.redirects.includes(r.op) && !isDup(r));
  outs.forEach((r) => written(c, r.target, undefined, r.op));
  if (c.fed.length) outs.filter((r) => r.target.literal).forEach((r) => fedWrote(at.line, at.cd, r.target.word, c.inputs[0]?.word));
  const [head, ...args] = namedWords(words, at.lang);
  found.sets.push(...variablesSet({ words, redirs }, at.lang));
  // a PowerShell statement that is an expression ([IO.File]::WriteAllText(...), $env:NAME = …) is read as code
  if (head && !head.literal && at.lang === 'powershell') expression(c, words.map(spelled).join(' '));
  if (!head || !head.literal) return;
  Object.assign(c, { name: programNamed(head), args });
  found.commands.push({ name: c.name, words: args }); // each command the line runs, behind any wrapper or command string: one reading
  readersOf(c, head).forEach((read) => read(c));
}

function expression(c, text) {
  codeIn({ ...c, name: c.at.lang }, text);
  c.found.sets.push(...STATEMENTS.flatMap((re) => re.exec(text)?.groups.name ?? []));
}

// A cd list is only replaced, never changed, so a write shares it and the work stays linear; once `past()`, the rest is unread. `line`:
// what the whole line holds, shared by every text read inside it (text/shell-line).
function commandWrites(command, { depth, past, cd, lost, lang, scripts, file, top, line }) {
  const found = { writes: [], sets: [], unplaced: false, unread: false, unseen: false, why: [], commands: [] };
  if (depth > DEPTH) markUnplaced(found, 'shell-too-deep');
  const at = { cd, lost, scopes: [], depth, past, lang, scripts, file, top, line };
  for (const cmd of found.unplaced ? [] : commandsOf(lexIn(command, lang))) {
    if (past()) return cutShort(found);
    if (cmd.mark) scopeCd(at, cmd.mark);
    else readCommand(cmd, at, found);
  }
  return found;
}

/** `lang`: the language the text is in: `sh` (bash, zsh, dash), `powershell` or `cmd`; `scripts(cd)`: the package scripts (package.json
 * `scripts`) where the cds leave the command, null where none is known (a script run there is unplaced); `file(cd, word)`: the text of
 * the script or patch file a command runs or applies, null where none is read; `top`: the repository's top, where a patch's names are
 * judged (null: none is). Unplaced too: a script the line runs and writes; a line that sets a variable naming what a shell or git
 * runs (shell.json `sets.unplaced`). `unseen`: a patch git reads from its standard input, whose names no text of the line shows.
 * `commands`: every command the line runs, as read ({ name: its program's base name, words: its words after the name }). */
function writtenBy(command, past = () => false, { lang = 'sh', scripts = () => null, file = () => null, top = null } = {}) {
  const at = { depth: 0, past, cd: [], lost: false, lang, scripts, file, top, line: lineRecord(String(command ?? '')) };
  const found = commandWrites(command, at);
  for (const { run, texts } of scriptsRewritten(at.line, found.writes, past)) { // unplaced, and what the line fed into it judged too
    markUnplaced(found, 'shell-writes-unnamed', run.path);
    const c = { at: { ...at, cd: run.cd, depth: 1 }, found, name: run.by, wrote: false };
    texts.forEach((text) => (run.kind === 'program' || (run.kind === 'path' && !shellsText(text)) ? codeIn(c, text)
      : mergeRead(c, commandWrites(text, c.at))));
  }
  found.sets.filter(namesProgram).forEach((name) => markUnplaced(found, 'shell-writes-unnamed', name));
  return found;
}
/** Of `names`, the variables a command read by `writtenBy` sets, exports, unsets or clears for what it runs; one it only reads is none. */
const setBy = (read, names) => names.filter((name) => read.sets.includes(name) || read.sets.includes(EVERY));

module.exports = { word, writtenBy, setBy, isCodeOption: (text) => CODE.test(text), readWords, readBy, rowWordsOf };
