// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup asks, once files are protected, whether the team keeps rules outside the code: at a person's terminal alone, with what is connected
// here shown by name. Only "no" is recorded, as that person's word; every other answer leaves it open, and the next setup or update asks.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, makeRepo, run, cleanEnv } = require('./support.cjs');

const TTY = { NODE_OPTIONS: `${cleanEnv().NODE_OPTIONS} --require ${path.join(__dirname, 'tty-preload.cjs')}` };
const QUESTION = '  does your team keep rules outside the code (Confluence, Jira, Asana, Figma, a knowledge base, an internal site)?\n';
const OPEN = 'no grounding source named yet: in your AI session, /sources finds what is connected here';
const setupAnswer = (repo) => JSON.parse(fs.readFileSync(path.join(repo, '.decisionbook', 'config.json'), 'utf8')).answer;
const isNamed = (repo) => fs.existsSync(path.join(repo, '.decisionbook', 'sources.json'));
/** `verb` typed at a person's terminal in `repo`, with the lines they answer. */
const typedAt = (world, repo, verb, input) => run(world.bin, [verb, '--target', repo], { input, env: TTY });

test('at a terminal setup asks where the team\'s rules live, naming what is connected, and records a "no" with who said it', () => {
  const world = makeWorld();
  const connected = { mcpServers: { 'acme-atlassian': { url: 'https://mcp.acme.example/sse', headers: { 'X-Team': 'blue' } } } };
  const repo = makeRepo({ 'src/a.js': 'x\n', '.cursor/mcp.json': JSON.stringify(connected) });
  const res = typedAt(world, repo, 'setup', '1\n2\n');
  assert.equal(res.code, 0, res.err);
  const asked = res.err.slice(res.err.indexOf(QUESTION));
  const found = asked.split('\n').find((line) => line.startsWith('  found on this computer, by name alone: '));
  assert.ok(found.includes('acme-atlassian') && !asked.includes('acme.example') && !asked.includes('blue'), asked);
  const { sources, ...protect } = setupAnswer(repo);
  assert.deepEqual([protect, { ...sources, by: null }], [{ answer: 'source', door: 'setup-terminal' }, { answer: 'none', by: null, door: 'setup-terminal' }]);
  assert.ok(sources.by && res.out.includes(`: ${sources.by} said this repository has no outside source, so nobody is asked again.`), res.out);
  assert.equal(isNamed(repo), false, 'what was found is no source: a person names one');
  const again = typedAt(world, repo, 'update', '1\n');
  assert.deepEqual([again.code, again.err.includes(QUESTION), again.out.includes(OPEN)], [0, false, false], 'an answered question is not put again');
  assert.ok(run(world.bin, ['doctor', '--target', repo]).out.includes(`sources: none: ${sources.by} said this repository has no outside source`));
});

test('"yes", "later" and an input that ends record nothing, and update asks again where the paths were protected before', () => {
  const world = makeWorld();
  const repo = makeRepo({ 'src/a.js': 'x\n' });
  const said = [['setup', '1\n1\n', 'outside sources: your AI session asks you which at its next start'], ['update', '3\n', OPEN], ['setup', '', OPEN]]
    .map(([verb, input, line]) => {
      const res = typedAt(world, repo, verb, input);
      return [res.code, res.err.includes(QUESTION), res.out.split('\n').filter((one) => one.startsWith(line)).length, setupAnswer(repo).sources, isNamed(repo)];
    });
  assert.deepEqual(said, Array(3).fill([0, true, 1, undefined, false]));
});

test('with no person at a terminal setup asks nobody where the rules live: it says that this is open, and records nothing', () => {
  const world = makeWorld();
  const repo = makeRepo({ 'src/a.js': 'x\n' });
  assert.equal(run(world.bin, ['setup', '--target', repo]).out.includes(OPEN), false, 'nothing is protected yet: no plan is researched');
  run(world.bin, ['protect', '--source', '--target', repo]);
  const res = run(world.bin, ['update', '--target', repo], { input: '2\n' });
  assert.deepEqual([res.code, (res.out + res.err).includes(QUESTION), res.out.includes(OPEN), setupAnswer(repo).sources], [0, false, true, undefined], res.out);
});

test('a person who protects nothing is not asked where the rules live', () => {
  const repo = makeRepo({ 'src/a.js': 'x\n' });
  const res = typedAt(makeWorld(), repo, 'setup', '3\n2\n');
  assert.deepEqual([res.code, res.err.includes(QUESTION), setupAnswer(repo)], [0, false, { answer: 'none', door: 'setup-terminal' }], res.err);
});

test('the command doctor proposes where there is no such place: kept with who typed it at a terminal, else refused with why', () => {
  const world = makeWorld();
  const repo = makeRepo({ 'src/a.js': 'x\n' });
  run(world.bin, ['setup', '--target', repo]);
  run(world.bin, ['protect', 'src', '--target', repo]);
  const WHERE = 'atlasbound sources none in a terminal of your own (a shell you type into, that no AI tool started)';
  assert.ok(run(world.bin, ['doctor', '--target', repo]).out.includes(`sources: not answered yet: research reads the code only. In your AI session: /sources. Where your team has none, say that to your AI, or type ${WHERE}`));
  const typed = (env) => run(world.bin, ['sources', 'none', '--target', repo], { env: { ...TTY, ...env } });
  const alone = typed({ TTY_PRELOAD_LEADS: '1', TTY_PRELOAD_SHELL: 'interpreter pty.py' });
  assert.deepEqual([alone.code, setupAnswer(repo).sources], [1, undefined]);
  assert.ok(alone.err.startsWith('atlasbound: source-not-said: a person says which sources there are, and nothing shows that one typed this: no shell that a person types into was found on this terminal ('), alone.err);
  assert.equal(typed({}).code, 0);
  assert.deepEqual(setupAnswer(repo).sources, { answer: 'none', by: 'Ada', door: 'sources-command' });
});
