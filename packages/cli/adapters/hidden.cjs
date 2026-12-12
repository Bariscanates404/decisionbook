// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// adapters/terminal's secret question: a passphrase typed with no echo where the input is a terminal, kept exactly as typed (spaces
// too). Raw mode turns the echo off and line editing with it, so here a backspace is applied, Ctrl-D ends the line (it is never part of
// the answer: the line reader is handed the line end it waits for) and Ctrl-C ends the question with no answer.

const CTRL_C = '\u0003';
const CTRL_D = '\u0004';
const BACKSPACE = '\u007f';

/** The secret question over a terminal's own line reader (`line`: one line back, untrimmed) -> (question) -> the typed text, or null. */
const hiddenAsk = ({ input, err, line }) => async (question) => {
  const raw = Boolean(input.isTTY && input.setRawMode);
  const ended = (chunk) => String(chunk).includes(CTRL_D) && setImmediate(() => input.emit('data', '\n'));
  if (raw) input.setRawMode(true);
  if (raw) input.on('data', ended);
  try {
    const [typed] = String((await line(question)) ?? CTRL_C).split(CTRL_D);
    return typed.includes(CTRL_C) ? null : [...typed].reduce((text, char) => (char === BACKSPACE ? text.slice(0, -1) : `${text}${char}`), '');
  } finally {
    if (raw) input.off('data', ended);
    if (raw) input.setRawMode(false);
    if (raw) err.write('\n');
  }
};

module.exports = { hiddenAsk };
