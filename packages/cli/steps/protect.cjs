// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup's one question, once per repository; with no person at a terminal the AI only relays it (the product cannot prove who typed the
// yes).
const { text: { lines: { counted, filled }, safe }, person: { personTypes } } = require('@atlasbound/kit');
const { WORDS: { protect: W } } = require('../contracts/codes.cjs');
const { saidFailure } = require('./failure.cjs');

const ANSWERS = { 1: 'source', 2: 'chosen', 3: 'none' };

// each candidate, its name said clean (a stranger's text), with the source and test files it holds, and of how many where it covers more
const offerSaid = ({ glob, files, total }) => `${safe.line(glob)} (${total > files ? filled(W.sizeOf, { files, total }) : counted(files, 'file')})`;

/** The question's lines, as the AI relays it (`forTheAi`) or a person at a terminal answers it; last, what the list leaves out, in
 * DecisionBook's own line. A line's {what}, {automatic} and {later} are the words beside it. */
function questionLines(io, lines, said) {
  const folders = said.candidates.map(offerSaid).join(', ') || W.noneFound;
  const typed = personTypes(io, 'protect --none', { under: true });
  return [...lines.map((line) => filled(line, { ...W, folders, typed })), said.leftOutLine].filter(Boolean);
}

/** The person's choice: an answer that is none of the three is asked again (three times at most); an empty one is no answer. */
async function protectChoice(io, question) {
  let typed = 'none of the three';
  for (let tries = 3; tries > 0 && typed && !ANSWERS[typed]; tries -= 1) typed = String((await io.terminal.ask(question)) ?? '').trim();
  return ANSWERS[typed];
}

async function heard(io, question, choices) {
  const answer = await protectChoice(io, question);
  const globs = answer === 'chosen' ? await io.terminal.ask(filled(W.paths, { choices })) : '';
  if (!answer || (answer === 'chosen' && !globs)) return null;
  return { flags: { source: answer === 'source', none: answer === 'none' }, rest: globs ? [globs] : [], door: 'setup-terminal' };
}

/** The answer `protect` (DecisionBook's verb) asked once with no word, then with what the person chose at a terminal. */
async function setupQuestion(io) {
  const { out: said, text: choices } = await io.answer('protect', {});
  if (said.answer || said.current) return { lines: [], door: 'answered' };
  const lines = questionLines(io, io.terminal.on ? W.forThePerson : W.forTheAi, said);
  if (!io.terminal.on) return { lines, door: 'ai' };
  try {
    const args = await heard(io, `${lines.join('\n')}\n${W.answer}`, choices);
    if (!args) return { lines: [W.noAnswer], door: 'none' };
    return { lines: [(await io.answer('protect', args)).text.trimEnd()], door: 'person' };
  } finally {
    io.terminal.close();
  }
}

async function askProtect(_input, io) {
  const { lines, door } = await setupQuestion(io);
  return { out: lines, n: { lines: lines.length }, codes: {}, ref: { door } };
}

/** What is protected, in the words of the answer `notice` (DecisionBook's; setup and doctor say it); null where nothing on here provides
 * it or it cannot say it (the record keeps why). */
const noticeOf = (io) => Promise.resolve().then(async () => (await io.answer('notice', {}))?.text.trimEnd() ?? null).catch((err) => {
  saidFailure(io, 'protect', 'notice-unread', err);
  return null;
});

module.exports = { askProtect, noticeOf };
