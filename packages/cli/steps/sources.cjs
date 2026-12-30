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

async function askSources(io, { says, failed, step }) {
  if (failed) throw failed;
  if (!step) return [says];
  const found = connectedSaid((await io.answer('sourcesScan', {})).out);
  step.begin(W.question.map((line) => filled(line, { found })));
  const answer = await step.choose(ANSWERS);
  const said = answer === 'no' ? (await io.answer('sourcesNone', { door: 'setup-terminal' })).text.trimEnd() : null;
  step.end(W.ended[answer ?? 'none']);
  return [said ?? (answer === 'yes' ? W.yes : says)];
}

/** What is known of the sources before setup's first question -> { unnamed: nobody said where the rules live or that there is no such
 * place, unanswered: so, while files are protected already, says: DecisionBook's line of it }, or `failed`: it cannot be read. */
const sourcesOpen = (io) => Promise.resolve().then(async () => {
  if (io.absent('sources')) return {};
  const { out: { cards, none, unanswered }, text } = await io.answer('sources', {});
  return { unnamed: !cards.length && !none, unanswered, says: text.trimEnd() };
}).catch((err) => ({ failed: err }));

/** The lines setup says of the sources (`known`: sourcesOpen; `protects`: the person's answer to the paths protects some; `step`: the
 * question at their terminal, steps/questions); none where they are named or answered, or nothing is protected. Never throws: what setup
 * wrote stands, and the line says why nothing was asked or kept. */
async function sourcesRows(io, known) {
  const { failed, unanswered, unnamed, protects, step } = known;
  if (!failed && !unanswered && !(protects && unnamed)) {
    step?.leaveOut();
    return [];
  }
  return askSources(io, known).catch((err) => {
    saidFailure(io, 'setup', 'sources-unread', err);
    const why = filled(W.failed, { why: errorLine(err) });
    step?.end(why);
    return [why];
  });
}

module.exports = { sourcesOpen, sourcesRows };
