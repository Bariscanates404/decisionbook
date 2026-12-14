// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Every row of the verb table this install serves, judged in this process by the code the bin runs for it (core/help, contracts/verbs,
// core/refusal): its help and -h, each flag it names taken, a flag it does not know refused, and the help a newcomer reads. A new verb
// is judged here with no process of its own; each contract test keeps one real call through the bin (help, verbs, money, help-newcomer).
const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { catalog } = require('../../adapters/compose.cjs');
const { groupHelp, overview } = require('../../core/help.cjs');
const { HELP_FLAGS, argvRead } = require('../../contracts/verbs.cjs');
const { SHAPES } = require('../../contracts/shapes.cjs');
const { verbRow } = require('../../core/refusal.cjs');

const TABLE = catalog();
const unwrapped = (text) => text.replace(/\s+/g, ' '); // the help wraps at 100 columns
const rowWords = (row) => row.words.join(' ');
// what `<words> --help` prints where every module is set up: the help of that row and its group's (adapters/argv helpOf)
const helpOf = (words) => {
  const listed = TABLE.under(words);
  return groupHelp(listed.length ? listed : [TABLE.route(words)], words);
};
/** The keys `value` holds that no shape names, at any depth: a reader ignores one, so a misspelt key is a promise nobody keeps. */
function unnamed(type, value) {
  const base = type.replace('?', '').replace('[]', '').replace('{}', '');
  const fields = SHAPES[base];
  if (type.includes('[]') || type.includes('{}')) return Object.values(value ?? {}).flatMap((one) => unnamed(base, one));
  if (!fields || !value) return [];
  return [...Object.keys(value).filter((key) => !Object.hasOwn(fields, key)).map((key) => `${base}.${key}`),
    ...Object.entries(fields).flatMap(([key, held]) => unnamed(held, value[key]))];
}

test('no package here declares a key the manifest\'s shape does not name: a misspelt one switches its promise off in silence', () => {
  const root = path.join(__dirname, '..', '..', '..');
  const declared = fs.readdirSync(root).map((name) => path.join(root, name, 'package.json')).filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8'))).filter((manifest) => manifest.atlasbound);
  assert.ok(declared.length >= 2);
  assert.deepEqual(declared.flatMap(({ name, atlasbound }) => unnamed('Manifest', atlasbound).map((key) => `${name}: ${key}`)), []);
  assert.deepEqual(unnamed('Manifest', { hookconfig: [], verbs: [{ words: [], whta: 'x' }] }), ['Manifest.hookconfig', 'VerbDecl.whta']);
});

const acting = TABLE.verbs.filter((row) => (row.run || row.call) && row.run !== 'help' && row.words[0] !== 'hook');

/** Runs `fn` with every child-process start and every file write of this process counted. -> the names called */
function watched(fn) {
  const calls = [];
  const spied = [[cp, ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']],
    [fs, ['writeFileSync', 'appendFileSync', 'mkdirSync', 'rmSync', 'renameSync', 'unlinkSync']]];
  const real = spied.flatMap(([mod, names]) => names.map((name) => [mod, name, mod[name]]));
  real.forEach(([mod, name, fnReal]) => { mod[name] = (...args) => { calls.push(name); return fnReal(...args); }; });
  try { fn(); } finally { real.forEach(([mod, name, fnReal]) => { mod[name] = fnReal; }); }
  return calls;
}

test('[I-19] each row asked with --help or -h gets its own help: its words and what it does, nothing written, no child', () => {
  assert.ok(TABLE.verbs.length > 20, `${TABLE.verbs.length} rows`);
  const calls = watched(() => {
    for (const row of TABLE.verbs) {
      for (const flag of HELP_FLAGS) { // the port asks the help of the words a help flag leaves (adapters/argv helpOf)
        const asked = argvRead(TABLE.verbs, [...row.words, flag]).words.filter((word) => !HELP_FLAGS.includes(word));
        assert.deepEqual(asked, row.words, `${rowWords(row)} ${flag}: its own words`);
      }
      if (row.words[0] === 'help') {
        assert.match(overview({ version: 'x', rows: TABLE.verbs, steps: TABLE.next, slash: TABLE.slash, off: [] }), /^USAGE\n/m);
      } else assert.ok(unwrapped(helpOf(row.words)).includes(rowWords(row)) && unwrapped(helpOf(row.words)).includes(unwrapped(row.what)), rowWords(row));
    }
  });
  assert.deepEqual(calls, [], 'no child process and no file written');
});

test('[I-30] each row takes every flag it names and --json: the words route to that row and nothing is refused before it runs', () => {
  for (const row of acting) {
    for (const flag of ['--json', ...(row.flags || [])]) {
      const typed = argvRead(TABLE.verbs, [...row.words, `${flag}=1`, '--target', '/no/such/folder']);
      assert.deepEqual(verbRow(TABLE, typed).words, row.words, `${rowWords(row)} ${flag}`);
    }
  }
});

test('each row refuses a flag it does not know as flag-unknown, naming that flag, before anything is composed', () => {
  for (const row of acting) {
    assert.throws(() => verbRow(TABLE, argvRead(TABLE.verbs, [...row.words, '--nope', '--target', '/no/such/folder'])),
      (err) => err.code === 'flag-unknown' && err.message.startsWith('flag-unknown: --nope on '), rowWords(row));
  }
});

test('each command of the open package explains itself: usage, when, an example, what it changes, who, its flags, exit codes', () => {
  const open = new Set([undefined, 'telemetry', 'handoff', 'decisionbook']);
  const every = TABLE.verbs.filter((row) => open.has(row.pkg));
  assert.deepEqual(every.filter((row) => !row.help).map(rowWords), [], 'every row has its help');
  const wordless = (row) => row.noWords || !(row.run || row.call) || row.help.usage !== undefined;
  assert.deepEqual(every.filter((row) => !wordless(row)).map(rowWords), [], 'a row that takes words says them as data');
  for (const row of every.filter((one) => one.words[0] !== 'help')) { // `help --help` is the whole help
    const out = helpOf(row.words);
    assert.match(out, new RegExp(`^USAGE\\n {2}atlasbound ${rowWords(row)}\\b.*\\[flags\\]`, 'm'), rowWords(row));
    for (const part of ['\nWHEN\n', '\nEXAMPLE\n  $ atlasbound ', '\nCHANGES\n', '\nWHO\n', '\nFLAGS\n', '--target <dir>', '\nEXIT\n']) {
      assert.ok(out.includes(part), `${rowWords(row)} --help says ${part}`);
    }
    if (row.by === 'person') assert.match(unwrapped(out), /WHO .*only you, at your own terminal/, rowWords(row));
    (row.flags || []).forEach((flag) => assert.match(out, new RegExp(`^ {2}${flag}\\b`, 'm'), `${rowWords(row)} names ${flag}`));
    assert.deepEqual(out.split('\n').filter((line) => line.length > 100 && !line.startsWith('  $ ')), [], `${rowWords(row)} within 100 columns`);
  }
});
