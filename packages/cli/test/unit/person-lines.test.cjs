// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A command only a person types is said in both its forms, by kit's personTypes alone: no text of the open packages' words spells one
// itself, but the lines named here, each with why. Verbs and texts are read from the packages' own data, so a new one is judged too.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CLI_VERBS } = require('../../contracts/verbs.cjs');

const HEADING = 'a heading of the run they typed';
const CLOSED = 'its list ends with the line that hands both forms';
const DONE = 'what they did, no command to type';
const SPELLED = { 'leftovers.notTaken': HEADING, 'leftovers.tookHead': HEADING, 'setup.purge': HEADING, 'setup.uninstallHead': HEADING,
  'setup.keptStore': CLOSED, 'setup.keptHome': CLOSED, 'leftovers.part': CLOSED, 'module-kept-home': CLOSED,
  'modules.turnsOn.not-set-up': 'a first setup, which anyone may run', byVerb: DONE, rewordedByVerb: DONE, 'debug.typedLine': DONE,
  'contract-file-invalid': 'the provider\'s command, on a machine of theirs', 'contract.rekeyed': 'its first step hands both forms',
  'contract.rekey': 'its first step hands both forms' };
const OPEN = ['decisionbook', 'telemetry', 'handoff'];
const dataOf = (...file) => JSON.parse(fs.readFileSync(path.join(__dirname, '../../..', ...file), 'utf8'));
const DATA = [['cli', 'words'], ['decisionbook', 'words'], ['decisionbook', 'bug-words'], ['telemetry', 'codes'], ['handoff', 'words']]
  .map(([pkg, name]) => dataOf(pkg, 'contracts', `${name}.json`));
const PERSONS = [CLI_VERBS, ...OPEN.map((pkg) => dataOf(pkg, 'package.json').atlasbound.verbs)].flat().filter((row) => row.by === 'person');

/** Every text of the words, each by the path that names it. */
const wordRows = (value, at = []) => (typeof value === 'string' ? [[at.join('.'), value]]
  : Object.entries(value).flatMap(([key, one]) => wordRows(one, [...at, key])));

test('no line of an open package spells a command only a person types: each takes it in both forms, or is named here with why', () => {
  const persons = PERSONS.flatMap(({ words: verb, when }) => (when ?? ['']).map((flag) => [...verb, flag].join(' ').trim()));
  const commands = [...persons, 'setup --with', 'modules on|off'].map((command) => `atlasbound ${command}`);
  const texts = DATA.flatMap(({ codes = [], ...rest }) => [...codes.flatMap(([code, ...said]) => said.map((text) => [code, text])), ...wordRows(rest.words ?? rest.texts ?? rest)])
    .map(([name, text]) => [name, text.replaceAll('{call}', 'atlasbound decisionbook')]);
  const spelling = texts.filter(([, text]) => commands.some((command) => text.includes(command))).map(([name]) => name);
  assert.deepEqual([...new Set(spelling)].sort(), Object.keys(SPELLED).sort());
});
