// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE terminal port: one question to a person, one line back. Nothing asks unless kit's one answer to "who is acting" names a person at
// this terminal (`on`); a verb's own question is its grave act's typed phrase, or a secret (a passphrase), which the cli asks through it
// (steps/person). A secret is typed with no echo where the input is a terminal, and goes nowhere but the verb that asked it.
const readline = require('node:readline');
const { hiddenAsk } = require('./hidden.cjs');

/** Questions go to stderr (--json stays one document); `person()`: whether a person is at this terminal (the root's actor), asked once. */
function createTerminal({ in: input, err, person }) {
  let lines = null;
  let seated = null;
  const open = () => lines || (lines = readline.createInterface({ input, terminal: false })[Symbol.asyncIterator]());
  const close = () => lines && lines.return();
  async function line(question) { // the line as typed; none where the input ended
    err.write(question);
    const { value, done } = await open().next();
    return done ? null : value;
  }
  const ask = async (question) => (await line(question))?.trim() ?? null;
  const isPerson = () => (seated ??= person());
  return { get on() {
    return isPerson();
  }, ask, secret: hiddenAsk({ input, err, line }), close };
}

module.exports = { createTerminal };
