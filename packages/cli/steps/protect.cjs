// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup's question about what to protect, once per repository; with no person at a terminal the AI only relays it (the product cannot
// prove who typed the yes).
const { traced, text: { lines: { counted, filled }, safe }, person: { personTypes } } = require('@atlasbound/kit');
const { WORDS: { protect: W, setup: { protectRow, offHere, noProtect } } } = require('../contracts/codes.cjs');
const { saidFailure, errorLine } = require('./failure.cjs');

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

/** What the person chose at the terminal, as the words of DecisionBook's verb; null where there was no answer. */
async function heard(io, step) {
  const answer = await step.choose(ANSWERS);
  const globs = answer === 'chosen' ? await io.terminal.ask(W.paths) : '';
  if (!answer || (answer === 'chosen' && !globs)) return null;
  return { flags: { source: answer === 'source', none: answer === 'none' }, rest: globs ? [globs] : [], door: 'setup-terminal' };
}

/** What can be protected here, asked of DecisionBook once, before setup's first question -> { offer } while nobody answered; else `rows`,
 * what setup says instead (none once it is answered, or why nothing here protects files), or `failed`: it cannot be read. */
async function protectOffer(io) {
  const absent = io.absent('protect');
  if (absent) {
    const off = absent === 'off' ? io.catalog.plain(io.catalog.provides.protect.pkg) : null;
    return { rows: [filled(protectRow, { why: off ? filled(offHere, { name: off }) : noProtect })] };
  }
  return Promise.resolve().then(async () => {
    const { out } = await io.answer('protect', {});
    return out.answer || out.current ? { rows: [] } : { offer: out };
  }).catch((err) => ({ failed: err }));
}

/** The question put to the person at the terminal (`step`, steps/questions), or handed to the AI. */
async function setupQuestion(io, { offer, failed, step }) {
  if (failed) throw failed;
  const lines = questionLines(io, step ? W.forThePerson : W.forTheAi, offer);
  if (!step) return { lines, door: 'ai' };
  step.begin(lines);
  const args = await heard(io, step);
  if (!args) {
    step.end(W.ended.unanswered);
    return { lines: [W.noAnswer], door: 'none' };
  }
  const { out: { current }, text } = await io.answer('protect', { ...args, asksSources: true }); // setup asks of them next
  step.end(filled(W.ended[current.length ? 'some' : 'none'], { paths: safe.line(current.join(', ')) }));
  return { lines: [text.trimEnd()], door: 'person', protects: current.length > 0 };
}

async function askProtect(offered, io) {
  const { lines, door, protects = false } = await setupQuestion(io, offered);
  return { out: { rows: lines, protects }, n: { lines: lines.length }, codes: {}, ref: { door } };
}
/** The rows setup says of the paths, and whether the person's answer protects any now (`protects`); a refused answer is a row. */
const protectRows = async (io, offered) => (offered.rows ? { rows: offered.rows, protects: false }
  : traced(io, 'protect', askProtect)(offered, { run: io.run }).then((res) => res.out).catch((err) => {
    offered.step?.end(filled(W.ended.refused, { why: errorLine(err) }));
    return { rows: [saidFailure(io, 'setup', 'protect-refused', err)], protects: false };
  }));

/** What is protected, in the words of the answer `notice` (DecisionBook's; setup and doctor say it); null where nothing on here provides
 * it or it cannot say it (the record keeps why). */
const protectedLine = (io) => Promise.resolve().then(async () => (await io.answer('notice', {}))?.text.trimEnd() ?? null).catch((err) => {
  saidFailure(io, 'protect', 'notice-unread', err);
  return null;
});

module.exports = { protectOffer, protectRows, protectedLine };
