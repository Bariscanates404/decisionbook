// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: THE reading of where the commands of a line stand: the folder a cd names, or none that can be told (`lost`),
// and the words a command hands the programs it runs, each with the cds before it. Whether that folder is there is the disk's to say
// (base/paths folderAfter).
const { lexIn, commandsOf, namedWords, movesFolder, spelled } = require('./shell-words.cjs');
const { spelledOf, opensAt } = require('./shell-reads.cjs');
const { wordShows } = require('./shell-proofs.cjs');
const { cdLost: LOST, skip: SKIP, windows: { cd: WINDOWS } } = require('./shell.json');
const { programOf } = require('../base/paths.cjs');

const OPTIONS = { sh: ['--', '-P', '-L'], powershell: ['-path', '-literalpath', '-passthru'], cmd: ['/d'] }; // those that change no folder
const STACKED = ['-', '+']; // how a word begins that is an option no one listed, the last folder, or an entry of the stack

/** The folder the command `name` moves the line to, as written, or null: no one can tell it from the text (home, the last folder, a word
 * that expands, more than one word, an option not listed, a command that moves in one shell and not in another). */
function cdTarget(name, args, lang) {
  if (LOST.includes(lang === 'powershell' ? WINDOWS[name] ?? name : name)) return null;
  const [to, ...more] = args.filter((w) => !OPTIONS[lang].includes(lang === 'sh' ? w.word : w.word.toLowerCase()));
  return to?.literal && more.length === 0 && wordShows(to) && !STACKED.includes(to.word[0]) ? to.word : null;
}
const START = Object.freeze({ step: null, before: null }); // the trail of who has gone nowhere yet
/** Where the commands of a text stand: `cd`, the cds behind them, `lost`, that no one can tell the folder; and what says whether a cd
 * surely ran: `list`, the folder its and-or list began in; `chain`, a command of that list may keep the next from running; `doubt`, a cd
 * of it may not have run; `firm`, which of `cd` (by their places in it) what stands here runs behind by a `&&`, so only where they did
 * not fail, and `floor`, those of the blocks around; `open`, the blocks and parentheses around; `beside`, the operators at the command;
 * `known`, movesIn's answer; `trail`, below. */
const placeFrom = ({ cd = [], firm = [], lost = false, trail = START, lang, known = [] }) => ({ cd, lost, trail, lang, known,
  list: { cd, lost, trail }, chain: false, doubt: false, firm, floor: firm, open: [], opened: 0, beside: {} });

const PIPES = ['|', '|&'];
const OPENS = { if: 'fi', while: 'done', until: 'done', for: 'done', select: 'done', case: 'esac', '{': '}' };
const CLOSERS = Object.values(OPENS);
const REPEATS = ['while', 'until', 'for', 'select'];
const NAMING = ['for', 'select', 'case']; // the words behind them are a name's and a list's
const BRANCHES = ['else', 'elif', ';;']; // what runs where the branch before did not
const lose = (at) => Object.assign(at, { lost: true, doubt: false });
const isPiped = ({ before, behind }) => PIPES.includes(before) || PIPES.includes(behind);

// what stands between a command and the one before it: a `&` put that list aside, its cds with it, but zsh only its last pipe; behind a
// list's end, and in the branch of `a && cd b || c`, no one can tell whether a cd that may not have run did
function betweenLists(at, before) {
  if (PIPES.includes(before)) return;
  if (before === '&' && at.lang === 'sh') listEnded(at); // in cmd it only parts two commands
  if (before !== '&&' && at.doubt) lose(at);
  if (before === ';;') branch(at);
  const isChained = ['&&', '||'].includes(before);
  Object.assign(at, isChained ? { chain: true, hasEarlier: at.cd !== at.list.cd || at.lost !== at.list.lost }
    : { chain: false, hasEarlier: false, list: { cd: at.cd, lost: at.lost, trail: at.trail } });
  if (before !== '&&') at.firm = at.floor;
}
function listEnded(at) {
  const isSplit = at.hasEarlier; // `cd a && b &`: bash moves in another process, zsh here
  Object.assign(at, at.list, { doubt: false });
  if (isSplit) lose(at);
}
// another branch begins where the block did, but behind a condition that held a cd: it may have run (`if cd a && b; then …; else …`)
function branch(at) {
  const block = at.open.at(-1);
  if (block?.isMovedFirst) lose(at);
  else if (block) Object.assign(at, block.at, { doubt: false });
}
/** A block or a parenthesis opens. Behind a loop's head a body that moves the folder runs again from where it ended, and a function's body
 * runs where it is called: both are lost, where a cd is there to move them (`known`). */
function openBlock(at, kind, isBody = false) {
  const { hasMoved = false } = at.known[at.opened] ?? {};
  const { cd, lost, trail, list, chain, hasEarlier, doubt, floor, firm } = at;
  at.open.push({ kind, isBody, id: at.opened, at: { cd, lost, trail }, list, chain, hasEarlier, doubt, floor, firm,
    isApart: isPiped(at.beside) });
  if ((REPEATS.includes(kind) && hasMoved) || (isBody && at.known.hasCd)) lose(at);
  Object.assign(at, { chain: false, doubt: false, hasEarlier: false, opened: at.opened + 1,
    list: { cd: at.cd, lost: at.lost, trail: at.trail },
    floor: firm });
}
// whether the folder a block moved to is surely where the line stands behind it: a group's, run once, in this shell
const isSurelyLeft = ({ kind, isBody, isApart }, at) => kind === '{' && !isBody && !isApart && !isPiped(at.beside);
/** A block closes: a subshell's folder is its own; behind any other that moved it, the folder is lost unless its cds surely ran. */
function closeBlock(at, closer) {
  const top = at.open.findLastIndex(({ kind }) => (kind === '(' ? ')' : OPENS[kind]) === closer);
  if (top === -1 || (closer === ')' && at.open.at(-1).kind === 'case')) return; // a case's pattern ends in one of its own
  const [block] = at.open.splice(top);
  const { list, chain, hasEarlier, doubt, floor, firm } = block;
  if (block.kind === '(' || block.isBody) Object.assign(at, block.at);
  Object.assign(at, { list, chain, hasEarlier, doubt, floor, firm });
  if (!block.hasMoved || block.kind === '(') return;
  if (isSurelyLeft(block, at)) at.doubt = doubt || chain;
  else lose(at);
}
/** Moves `at` to the command `cmd` of its text (text/shell-words commandsOf), past what ends, opens and closes before its name. */
function stepTo(at, { mark, words = [], before = null, behind = null }) {
  if (mark === ')') return closeBlock(at, mark);
  Object.assign(at, { beside: { before, behind }, isNegated: words.some(({ raw }) => raw === '!') });
  betweenLists(at, before);
  if (mark) return openBlock(at, mark);
  const isBody = before === ')' || words[0]?.raw === 'function'; // the `{` behind either is a function's
  const isFirst = ({ raw }, i) => ![...SKIP, ...CLOSERS].includes(raw) && !(isBody && i < 2);
  const last = words.findIndex((w, i) => isFirst(w, i) || NAMING.includes(w.raw));
  (last === -1 ? words : words.slice(0, last + 1)).forEach(({ raw }) => atWord(at, raw, isBody));
  return at;
}
function atWord(at, raw, isBody) {
  if (Object.hasOwn(OPENS, raw)) openBlock(at, raw, raw === '{' && isBody);
  else if (CLOSERS.includes(raw)) closeBlock(at, raw);
  else if (BRANCHES.includes(raw)) branch(at);
  else if (raw === 'then' && at.open.length) Object.assign(at.open.at(-1), { isMovedFirst: at.open.at(-1).hasMoved });
}
const HOME = '~';
function isInHome(w) {
  const plain = spelledOf(spelled(w), HOME);
  return !w.literal && plain.split('/')[0] === HOME && opensAt(plain) === plain.length;
}
/** Where a cd leads for who asks what a line may read, though no write is placed by it: `trail`, the last cd as it is written (`step`) with
 * the trail `before` it (START: none), so a line of thousands holds each once and who follows it goes on from where it was; one into the
 * person's home as `~…`, one that is only named so as `./~…`; null: none can tell. */
function trailAfter(trail, folder, args, lang) {
  const to = args.length === 1 ? args[0] : { literal: true, word: STACKED[0] };
  const step = folder ?? (to.literal && !STACKED.includes(to.word[0]) ? to.word : null); // a glob's as it is written
  if (step !== null) return trail && { step: step[0] === HOME ? `./${step}` : step, before: trail };
  return lang === 'sh' && isInHome(to) ? { step: spelledOf(spelled(to), HOME), before: START } : null;
}
/** The cd `name` with the words `args`, at `at`: to the folder it names while it surely ran; else the folder is lost: in a pipe, where it
 * moves another process, and where what follows runs without it (`a || cd b && c`, `! cd a && c`). */
function cdTo(at, name, args) {
  const folder = cdTarget(name, args, at.lang);
  const isPassed = at.beside.before === '||' || at.isNegated;
  at.trail = trailAfter(at.trail, folder, args, at.lang);
  if (folder === null || isPassed || isPiped(at.beside) || at.known.hasBlocks) lose(at);
  else Object.assign(at, { cd: [...at.cd, folder], firm: [...at.firm, at.cd.length], doubt: at.doubt || at.chain });
  at.open.forEach((block) => Object.assign(block, { hasMoved: true }));
}
const cdOf = ({ words = [] }, lang) => {
  const [name, ...args] = namedWords(words, lang);
  return name && movesFolder(programOf(name.word), lang) ? { name: programOf(name.word), args } : null;
};
/** The blocks of a text's `commands` in the order they open, each whether a cd in it moves the folder, `hasCd`, whether any does at all,
 * and `hasBlocks`, whether a Windows shell's text has blocks, which are not followed here: read once before the text is. */
function movesIn(commands, lang) {
  const at = placeFrom({ lang });
  const known = Object.assign([], { hasCd: false, hasBlocks: commands.some(({ isBlock }) => isBlock) });
  for (const cmd of commands) {
    stepTo(at, cmd);
    if (cdOf(cmd, lang)) Object.assign(known, { hasCd: true }, ...at.open.map(({ id }) => ({ [id]: { hasMoved: true } })));
  }
  return known;
}

/** The words a command in `lang` hands each program it runs (literal, no option, a `<` file too), each with the folders a `cd` before it
 * moved to: what it may read, whatever program reads it; the caller keeps the ones that are files. After a cd no one can follow, no word
 * can be placed. -> [{ word, cd }] */
function readBy(command, { lang = 'sh' } = {}) {
  const commands = commandsOf(lexIn(command, lang));
  const at = placeFrom({ lang, known: movesIn(commands, lang) });
  const out = [];
  for (const cmd of commands) {
    stepTo(at, cmd);
    const cd = cmd.mark ? null : cdOf(cmd, lang);
    if (cd) cdTo(at, cd.name, cd.args);
    else if (!cmd.mark && !at.lost) {
      const [, ...args] = namedWords(cmd.words, lang);
      const ins = cmd.redirs.filter(({ op, target }) => op === '<' && target).map(({ target }) => target);
      [...args, ...ins].flatMap((w) => w.items || [w]).filter((w) => w.literal && !w.word.startsWith('-'))
        .forEach((w) => out.push({ word: w.word, cd: at.cd }));
    }
  }
  return out;
}

module.exports = { cdTarget, placeFrom, movesIn, stepTo, cdTo, lose, readBy };
