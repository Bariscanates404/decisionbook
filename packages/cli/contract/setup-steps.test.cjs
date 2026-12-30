// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup's questions as a person meets them, through the real bin: at their terminal, steps that say which of how many each is and what was
// chosen; where no person is at a terminal, that none was put, why, and what to do.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeWorld, makeRepo, run, typedYes, tmp } = require('./support.cjs');

const TTY = typedYes().env;
const CART = { 'src/cart.js': 'x\n', 'test/cart.test.js': 'y\n' };
/** `verb` typed in `repo` at a person's terminal with `input`, on a machine where no setup ran yet (a home of its own). */
const typedIn = (world, repo, { verb = 'setup', input = '', env = {}, home = tmp('cli-home-') } = {}) => run(world.bin, [verb, '--target', repo],
  { input, env: { ...TTY, HOME: home, ...env } });

test('at a person\'s terminal setup asks name, paths and sources as three steps, each with its prompt and what was chosen', () => {
  const world = makeWorld();
  const repo = makeRepo(CART);
  const res = typedIn(world, repo, { input: '\n9\n2\nsrc/**, test/**\n1\n' });
  assert.equal(res.code, 0, res.err);
  // no typed word is echoed here, so what follows a prompt stands on its line; what is connected on this computer is not compared
  const PROMPT = 'what to protect (type 1, 2 or 3): ';
  assert.deepEqual(res.err.split('\n').filter((line) => !line.includes(' on this computer') && !line.startsWith('  AtlasBound can protect')), ['Step 1 of 3: your name',
    '  Your decisions here are recorded under your name. git names you "Ada".', 'your name (press Enter to keep "Ada", or type another):   chosen: Ada', '',
    'Step 2 of 3: what to protect', '  protect your source files?', '  1  automatic: lib/** (1 file), src/** (1 file), test/** (1 file)',
    '     an AI needs a plan you approve before every edit in these folders', '  2  choose them yourself, for example only src/**',
    '  3  not now: nothing is protected, an AI edits with no plan', '  you can change this any time with atlasbound protect',
    `${PROMPT}${PROMPT}paths to protect, comma separated (for example src/**,app.js):   chosen: src/**, test/**. An AI needs a plan you approve to edit them`,
    '', 'Step 3 of 3: where your team\'s rules live', '  does your team keep rules outside the code (Confluence, Jira, Asana, Figma, a knowledge base, an internal site)?',
    '  until you name such a place, your AI session researches a plan in the code only: a rule that lives elsewhere is not looked for.',
    '  1  yes: your AI session asks you which at its next start (/sources)', '  2  no: this repository has no outside source',
    '  3  later: nothing is recorded, and your AI session goes on saying that it read the code only',
    'where your team\'s rules live (type 1, 2 or 3):   chosen: yes. In your AI session, /sources asks you which places', '', '']);
  assert.equal(res.out.includes('asked no question'), false);
  const doctor = run(world.bin, ['doctor', '--target', repo]).out;
  assert.ok(doctor.includes('\nprotected paths: src/**, test/**\n') && doctor.includes('deny (plan-none) for src/cart.js, which is protected'), doctor);
});

test('an answer that leaves nothing for a later step says so there; a step alone is step 1 of 1; a refused path says why', () => {
  const world = makeWorld();
  const repo = makeRepo(CART);
  const LEFT_OUT = '\n\nStep 3 of 3, where your team\'s rules live, is left out: nothing is protected, so no plan is researched\n\n';
  const home = tmp('cli-home-');
  const refused = typedIn(world, repo, { home, input: '\n2\nsorc/**\n1\n' }).err;
  assert.ok(refused.includes('  nothing is protected: protect-refused: sorc/**: covers no tracked file') && refused.endsWith(LEFT_OUT), refused);
  assert.equal(run(world.bin, ['protect', 'src', '--target', repo]).code, 0);
  const alone = typedIn(world, repo, { home, verb: 'update', input: '3\n' }).err;
  assert.ok(alone.startsWith('Step 1 of 1: where your team\'s rules live\n') && alone.endsWith('  chosen: later. Nothing is recorded\n\n'), alone);
  const none = typedIn(world, makeRepo(CART), { input: '\n3\n' }).err;
  assert.ok(none.endsWith(`  chosen: nothing is protected${LEFT_OUT}`), none);
});

test('setup that finds no person at a terminal says which questions it did not ask, why in words, and where they are answered', () => {
  const world = makeWorld();
  const repo = makeRepo(CART);
  const home = tmp('cli-home-');
  const TO_ANSWER = '  to answer yourself, type atlasbound setup in a terminal of your own (a shell you type into, that no AI tool started); atlasbound debug who says who a terminal is taken for, and why\n';
  const ALL = 'your name, what to protect, where your team\'s rules live';
  const NO_SHELL = 'no shell that a person types into was found on this terminal (it was opened for one command or a script, or its shell is one the product does not know)';
  const alone = typedIn(world, repo, { home, env: { TTY_PRELOAD_LEADS: '1', TTY_PRELOAD_SHELL: 'interpreter pty.py' } });
  assert.deepEqual([alone.code, alone.err], [0, '']);
  assert.ok(alone.out.includes(`\nsetup asked no question (${ALL}): ${NO_SHELL}\n${TO_ANSWER}protect your source files? (for the AI: `), alone.out);
  const who = run(world.bin, ['debug', 'who', '--target', repo], { env: { ...TTY, HOME: home, TTY_PRELOAD_SHELL: 'sh -c x' } }).out;
  assert.ok(who.split('\n').some((line) => line.startsWith('  why ') && line.includes(' no-typing-shell ') && line.endsWith(NO_SHELL)), who);
  const session = typedIn(world, repo, { home, env: { CLAUDECODE: '1' } });
  assert.ok(session.out.includes(`\nsetup asked no question (${ALL.slice('your name, '.length)}): it runs inside an AI session\n${TO_ANSWER}`), 'the name is kept by now');
  assert.equal(run(world.bin, ['protect', 'src', '--target', repo]).code, 0);
  const piped = run(world.bin, ['update', '--target', repo], { env: { HOME: home } });
  assert.ok(piped.out.includes('\nsetup asked no question (where your team\'s rules live): its input is no terminal (a script, a pipe or an AI session\'s shell)\n'), piped.out);
  assert.equal(run(world.bin, ['protect', '--none', '--target', repo], { input: 'protect none\n', env: TTY }).code, 0);
  assert.equal(typedIn(world, repo, { home, env: { CLAUDECODE: '1' } }).out.includes('asked no question'), false, 'nothing is open: nothing was left out');
});

test('setup --json names each question it did not put and why: all with no person there, telemetry\'s alone at a terminal', () => {
  const world = makeWorld();
  const CLOSED = 'its input is no terminal (a script, a pipe or an AI session\'s shell)';
  const unasked = (res) => JSON.parse(res.out).unasked;
  const alone = run(world.bin, ['setup', '--json', '--target', makeRepo(CART)], { env: { HOME: tmp('cli-home-') } });
  assert.deepEqual(unasked(alone).filter(({ question }) => question !== 'telemetry'), ['name', 'protect', 'sources'].map((question) => ({ question, why: CLOSED })));
  const typed = run(world.bin, ['setup', '--json', '--target', makeRepo(CART)], { input: '\n3\n', env: { ...TTY, HOME: tmp('cli-home-') } });
  assert.deepEqual(unasked(typed).filter(({ question }) => question !== 'telemetry'), [], 'a person at a terminal is asked as without --json');
  assert.ok(typed.err.includes('Step 1 of 3: your name'), typed.err);
});
