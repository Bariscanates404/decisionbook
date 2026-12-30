// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE: what a process was started as, by its command words (io/ps), read with the data of contracts/person.json. run/person asks here for
// each ancestor of a process, and for the parent of a hook call.
const RULES = require('../contracts/person.json');
const { programOf } = require('../base/paths.cjs');
const { shellLang } = require('../text/shell-win.cjs');
const { isTypedInto } = require('../text/shell-open.cjs');
const { rowWordsOf } = require('../text/shell-rows.cjs');

const PLUS = '+'; // how a shell of sh's family turns an option off: `+o vi` takes what `-o vi` does
const LONG = '--';
const SCRIPTS = ['.js', '.cjs', '.mjs']; // the endings of a script a host is run from
const { names: NAMES, folders: FOLDERS } = RULES.aiHosts;

/** Whether a path a process was started as, its program's or its script's, is an AI host's: by its own name, or by an install's folder. */
function isHosts(path) {
  const name = programOf(path);
  const ending = SCRIPTS.find((one) => name.endsWith(one)) ?? '';
  return NAMES.includes(name.slice(0, name.length - ending.length)) || FOLDERS.some((folder) => `/${path.toLowerCase()}/`.includes(`/${folder}/`));
}

/** The words behind a shell read by its options that take the next word -> whether they hold a command (`-c`, a shortened `--command`), and
 * the first that is no option: a script. */
function givenTo(program, words) {
  const { opts, files } = rowWordsOf(words.map((word) => ({ word: word.startsWith(PLUS) ? `-${word.slice(1)}` : word })),
    { takes: RULES.shells[program] ?? [] });
  const isShortened = (name) => name.length > LONG.length + 1 && name.startsWith(LONG);
  const isCommand = ({ name }) => RULES.commandOptions.some((one) => one === name || (isShortened(name) && one.startsWith(name)));
  return { command: opts.some(isCommand), script: files.map(({ word }) => word).find((word) => word !== '-') };
}
/** The words behind a program that runs scripts any of which may be the script: the first that is no option and no listed option's value;
 * one behind an option no row holds may be that option's value, so the next counts too, unless it is a path. */
function scriptsOf(takes, words) {
  const found = [];
  for (let i = 0, isUnsure = false; i < words.length; i += 1) {
    if (words[i].startsWith('-')) {
      isUnsure = !takes.includes(words[i]) && !words[i].includes('=');
      i += Number(takes.includes(words[i]));
    } else if (found.length || !RULES.subcommands.includes(words[i])) {
      found.push(words[i]);
      if (!isUnsure || words[i].includes('/')) return found;
      isUnsure = false;
    }
  }
  return found;
}

const ranBy = (program, given, first) => (Object.hasOwn(RULES.runners, program) ? scriptsOf(RULES.runners[program], given)
  : [first].filter((word) => word !== undefined));

/** `words`: a process's command words -> { host: it is an AI host, by its own program or the script it was handed (behind a program that
 * runs scripts, a shell too, the one past its options, else its first word); shell: a known shell; typed: a shell a person types into }.
 * That is a shell (a login shell says so by a `-` before its name, one of a program that holds many by its first word) given options
 * alone, each with the word it takes, and no command or script; which words hand a Windows shell a command is the shell owner's answer. */
function startedAs(words) {
  const [name = '', ...given] = RULES.manyInOne.includes(programOf(words[0])) ? words.slice(1) : words;
  const program = RULES.sameRunners[programOf(name)] ?? programOf(name);
  const lang = shellLang(program);
  const { command, script } = givenTo(program, given);
  const shell = Object.hasOwn(RULES.shells, program);
  const isOpen = lang ? isTypedInto(lang, given) : (shell || name.startsWith('-')) && !command && script === undefined;
  return { host: [name, ...ranBy(program, given, shell && !command ? script : given[0])].some(isHosts), shell, typed: isOpen };
}

module.exports = { startedAs };
