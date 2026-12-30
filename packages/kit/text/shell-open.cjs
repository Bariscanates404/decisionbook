// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: whether a Windows shell stands open for a person once it has started, by the words behind its name and the rows
// of shell.json `windows`. run/started asks it of each process above a terminal.
const { optionOf, isOption } = require('./shell-win.cjs');
const { windows: { powershell: PS } } = require('./shell.json');

const RUNS_TEXT = ['c', 'k', 'r']; // cmd's switches that run the words behind them; `k` leaves the shell open
const takesValue = (opt) => PS.takes.some((name) => name === opt || (opt.length >= 2 && name.startsWith(opt)));

/** Whether a person types into the Windows shell started with the words behind its name: it is handed no text and no script, or one it is
 * told to stay open behind (PowerShell's -NoExit before it, cmd's /k), as a terminal that starts it with a script of its own does. */
const isTypedInto = (lang, words) => (lang === 'cmd' ? cmdStaysOpen : powershellStaysOpen)(words);
function cmdStaysOpen(words) {
  const at = words.findIndex((word) => !word.startsWith('/') || switchesOf(word).some((letter) => RUNS_TEXT.includes(letter)));
  return at === -1 || switchesOf(words[at]).find((letter) => RUNS_TEXT.includes(letter)) === 'k';
}
const switchesOf = (word) => word.toLowerCase().split('/').slice(1).map((one) => one[0]);
function powershellStaysOpen(words) {
  let isOpen = false;
  for (let i = 0; i < words.length; i += 1) {
    const opt = optionOf(words[i]);
    if (!opt || [PS.command, PS.encoded, PS.file].some((list) => isOption(list, opt))) return isOpen;
    isOpen = isOpen || isOption(PS.open, opt);
    i += Number(takesValue(opt)); // its value is no script
  }
  return true;
}

module.exports = { isTypedInto };
