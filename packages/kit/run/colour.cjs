// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE colour of a line at a person's terminal: ok green, a problem red, not measured or skipped yellow. Colour only wraps a line and never
// stands for a word, so a screen reader, a log and a pipe keep the meaning; where colour is off a line stays as it came.
const RULES = require('../contracts/colour.json');
const { aiSessionMarks } = require('./person.cjs');

/** Whether the lines a stream gets are coloured: never in an AI session; FORCE_COLOR turns it on (0 and false off), NO_COLOR off; else
 * only on a terminal. `tty`: the stream is a terminal; `env`: kit's env. */
function colourOn({ tty, env }) {
  if (aiSessionMarks(env).length) return false;
  const forced = env.get(RULES.force);
  if (forced !== null) return !RULES.forceOff.includes(forced.toLowerCase());
  return env.get(RULES.off) === null && tty === true;
}

/** PURE. `text` in the colour of `tone` (ok | problem | skip; null or any other: a plain line), each of its lines wrapped alone. */
function painted(text, tone, on) {
  if (!on || !RULES.tones[tone]) return text;
  return text.split('\n').map((line) => (line ? `${RULES.tones[tone]}${line}${RULES.reset}` : line)).join('\n');
}

module.exports = { colourOn, painted };
