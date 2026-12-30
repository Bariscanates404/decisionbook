// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Telemetry's reasons, on top of kit's table, and the sentences it says to a person: both data (contracts/codes.json). Nobody else types
// them. `sentence(name, words)` fills a sentence's `{word}` places; `questionBlock` is the block setup and the notice show.
const { codes: { createCodes }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { codes: ROWS, texts: TEXT } = require('./codes.json');

const sentence = (name, words = {}) => filled(TEXT[name], words);
/** Why a data home holds the reports here, by what is off (`off`), with the command that turns Team on (`types`: kit person typedFor). */
const reportsHeldWhy = (off, types) => filled(TEXT.heldWhy[off], { typed: types('modules on team') });
/** The first line of a changed choice: what `act` (on | off) did, for the namespaces `names` or all of them. */
const changedSaid = (act, names) => sentence('changed', { act, names: names.join(', ') || TEXT.everyModule });
/** The namespaces asked about, each with the line it says of itself (shown here, never sent). */
const forLine = (spaces) => `  For: ${spaces.map((space) => `${space.ns} (${space.says})`).join(', ')}`;
/** Where the report goes (`goes`: steps/home goesLine of the data home `home`) and that it holds for that place alone, what is sent, never
 * sent and kept, under its first line and the namespaces it covers. */
const questionBlock = (first, spaces, { goes, home }) => [first, `  ${goes}`, TEXT.perHome, forLine(spaces), ...TEXT.sent,
  filled(TEXT.kept, { keeps: filled(TEXT.keeps[home.to] ?? '', { days: home.keepDays }) })].join('\n');

module.exports = { TEXT, sentence, reportsHeldWhy, changedSaid, forLine, questionBlock, ...createCodes(ROWS) };
