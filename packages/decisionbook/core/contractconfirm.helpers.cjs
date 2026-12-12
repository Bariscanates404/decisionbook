// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/contractconfirm's helper module: a bound command as its runner starts it.

// whether a word sets a variable for the command after it (`NAME=value`)
const isAssignment = (word) => word.indexOf('=') > 0 && [...word.slice(0, word.indexOf('='))].every((char) => char === '_'
  || (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z') || (char >= '0' && char <= '9'));
/** The command as its runner starts it: the words after any `NAME=value` and `env` in front. */
const runnerLine = (command) => {
  const words = command.split(' ');
  return words.slice(Math.max(0, words.findIndex((word) => word !== 'env' && !isAssignment(word)))).join(' ');
};
module.exports = { runnerLine };
