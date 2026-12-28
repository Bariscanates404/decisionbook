// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The tests' world of a team's sources: a repository with a payments folder, an AI session (s1) with what the person typed in it, and the
// cards the team committed already.
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { ROOT, bookWorld, wire } = require('./world.cjs');

const SOURCES = '.decisionbook/sources.json';
const CONFIG = '.decisionbook/config.json';
const FILES = { 'src/payments/refund.js': 'a\nb\nc\n', 'src/report/export.js': 'a\nb\nc\n' };
const HANDBOOK = { id: 'payments-kb', name: 'Payments handbook', product: 'confluence', where: 'https://acme.example/wiki, space PAY',
  holds: 'refund and rounding rules', when: { paths: ['src/payments'], prefixes: ['PAY-'] } };
const FIGMA = { id: 'checkout-design', name: 'Checkout screens', product: 'figma', where: 'Figma team Acme, file Checkout', holds: 'what each checkout screen shows' };
const NAMED = 'Our refund and rounding rules are in our Confluence, space PAY.'; // the person's message that names the handbook

// what a look in the handbook records: one that answered, and one that could not be used
const LOOKED = { t: 'research', tool: 'source', source: 'payments-kb', state: 'found', asked: 'how a refund rounds', answer: 'half to even, per line',
  ref: 'https://acme.example/wiki/refunds#rounding' };
const UNUSED = { t: 'research', tool: 'source', source: 'payments-kb', state: 'login-needed', observed: '401 from the wiki' };

const saysHere = (io, prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
/** `cards`: what the team committed (Emma named each); `said`: what the person types in session s1, oldest first. */
async function sourcesWorld({ cards = [], said = [], files = {}, ...rest } = {}) {
  const committed = cards.map((card) => ({ by: 'Emma', at: '2026-11-01T09:00:00.000Z', ...card }));
  const io = bookWorld({ files: { ...FILES, ...files, ...(cards.length && { [SOURCES]: JSON.stringify({ schema: 'decisionbook-sources/1', sources: committed }) }) }, ...rest });
  io.session = 's1';
  for (const prompt of said) await saysHere(io, prompt);
  return io;
}
/** A tool of a session ending (PostToolUse, or PostToolUseFailure where it `failed`), as the host sends it. */
const toolEnds = (io, tool, { command = null, failed = false, session = 's1' } = {}) => handlers.called({ hook_event_name: failed ? 'PostToolUseFailure' : 'PostToolUse',
  session_id: session, tool_name: tool, tool_input: command ? { command } : {}, cwd: ROOT }, io);
/** The person's word that there is no outside source, as the committed policy holds it; undefined: nobody said it. */
const noneKept = (io) => JSON.parse(io.fs.readText(CONFIG) ?? '{}').answer?.sources;
const cardsKept = (io) => JSON.parse(io.fs.readText(SOURCES)).sources;
const addsSources = (io, cards) => verbs.sourcesAdd(io, { rest: [wire(cards)] });

module.exports = { CONFIG, SOURCES, HANDBOOK, FIGMA, NAMED, LOOKED, UNUSED, sourcesWorld, saysHere, toolEnds, noneKept, cardsKept, addsSources };
