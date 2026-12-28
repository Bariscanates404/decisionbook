// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup's question after what to protect, while files are protected and nobody said where the team's rules live outside the code: is there
// such a place? It shows what is connected here, by name alone, and makes no source of it: naming one is the conversation of `/sources`.
// Only "no" records anything, through DecisionBook's own verb. With no person at a terminal it asks nobody.
const { text: { lines: { filled }, safe } } = require('@atlasbound/kit');
const { WORDS: { sources: W } } = require('../contracts/codes.cjs');
const { saidFailure, errorLine } = require('./failure.cjs');

const ANSWERS = { 1: 'yes', 2: 'no', 3: 'later' };

function connectedSaid({ servers, commands, unread }) {
  const said = (names) => names.map((name) => safe.line(name)).join(', ');
  const names = [...servers.map(({ name }) => name), ...commands];
  return [names.length ? filled(W.found, { names: said(names) }) : W.noneFound, ...(unread.length ? [filled(W.notRead, { files: said(unread) })] : [])].join('; ');
}

async function askSources(io) {
  const { out, text } = await io.answer('sources', {});
  if (!out.unanswered) return [];
  const unanswered = text.trimEnd();
  if (!io.terminal.on) return [unanswered];
  const found = connectedSaid((await io.answer('sourcesScan', {})).out);
  const answer = await io.terminal.choose(`${W.question.map((line) => filled(line, { found })).join('\n')}\n${W.answer}`, ANSWERS);
  if (answer === 'no') return [(await io.answer('sourcesNone', { door: 'setup-terminal' })).text.trimEnd()];
  return [answer === 'yes' ? W.yes : unanswered];
}

/** The lines setup says of the sources; none where they are named, answered, or nothing here provides them. Never throws: what setup wrote
 * stands, and the line says why nothing was asked or kept. */
async function sourcesRows(io) {
  if (io.absent('sources')) return [];
  return askSources(io).catch((err) => {
    saidFailure(io, 'setup', 'notice-unread', err);
    return [filled(W.failed, { why: errorLine(err) })];
  });
}

module.exports = { sourcesRows };
