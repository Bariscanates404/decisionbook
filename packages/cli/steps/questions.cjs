// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup's questions to the person, in the order they are put: their name, what to protect and, once files are, where the team's rules live
// outside the code. At their terminal each is a step that says which of how many it is, and what was chosen before the next. Where no
// person is at a terminal none is put: setup says which, why, and where the person can answer them.
const { text: { lines: { filled } }, person: { noPersonWhy, OWN_TERMINAL } } = require('@atlasbound/kit');
const { WORDS: { questions: W } } = require('../contracts/codes.cjs');
const { keptPerson } = require('./keptperson.cjs');
const { personAtSetup } = require('./whoami.cjs');
const { protectOffer, protectRows } = require('./protect.cjs');
const { sourcesOpen, sourcesRows } = require('./sources.cjs');

/** The questions `open` here (by name, in order) as steps at the person's terminal -> { <name>: { begin: its heading over its lines, a
 * blank line before every step but the first; choose: an answer by its number, asked under the step's own title; end: in one line, what
 * was chosen; leaveOut: said in the step's place where an earlier answer leaves nothing to ask } }. */
const numberedSteps = ({ terminal }, open) => Object.fromEntries(open.map((name, i) => {
  const place = { n: i + 1, of: open.length, title: W.titles[name] };
  return [name, { begin: (lines) => terminal.say(`${i ? '\n' : ''}${[filled(W.step, place), ...lines].join('\n')}\n`),
    choose: (answers) => terminal.choose(filled(W.answer, place), answers), end: (said) => terminal.say(`  ${said}\n`),
    leaveOut: () => terminal.say(`\n${filled(W.leftOut, place)}\n`) }];
}));

/** The lines of the questions that were left (`open`, by name): which, why, and what the person does to answer them. */
const unaskedLines = (io, open, verb) => W.unasked.map((line) => filled(line, { verb, titles: open.map((name) => W.titles[name]).join(', '),
  why: noPersonWhy(io.actor()), ownTerminal: OWN_TERMINAL }));

/** The questions that are open here, by name, in the order they are put. */
const openNames = (io, paths, places) => [['name', !keptPerson(io.home, io.root)], ['protect', paths.offer],
  ['sources', places.unanswered || (paths.offer && places.unnamed)]].filter(([, isOpen]) => isOpen).map(([name]) => name);

/** Every open question, put or left with its reason -> setup's rows: { person, unasked, asked: the paths', sources }, and `left`, each
 * question left ({ question: its name, why }), for a reader of the JSON answer. */
async function putQuestions(io, verb) {
  const paths = await protectOffer(io);
  const places = await sourcesOpen(io);
  const open = openNames(io, paths, places);
  const isPut = open.length > 0 && io.terminal.on;
  const steps = isPut ? numberedSteps(io, open) : {};
  const person = await personAtSetup(io, steps.name);
  const { rows: asked, protects } = await protectRows(io, { ...paths, step: steps.protect });
  const sources = await sourcesRows(io, { ...places, protects, step: steps.sources });
  if (isPut) io.terminal.say('\n'); // apart from what setup says next
  const left = isPut ? [] : open.map((question) => ({ question, why: noPersonWhy(io.actor()) }));
  return { person, unasked: left.length > 0 ? unaskedLines(io, open, verb) : [], left, asked, sources };
}

module.exports = { putQuestions };
