// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// An extra module is its own package and nothing else: no file of the cli changes. A toy package brings its module row in its manifest
// (`module`) beside a verb, a hook and an answer; the cli lists it, routes it and wires it only when a person names it, says which
// package is missing when a second one of the row is not here, and knows nothing of it once the package that brings the row is gone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, writeFake, writeFiles, makeRepo, run, typedYes, readSettings, traceRows, fileJson, fire, portRow, replyJson } = require('./support.cjs');

const TOY_ROW = { name: 'toy', title: 'a toy module', packages: ['toy', 'toy-two'], what: 'atlasbound toy', loses: 'you lose the toy verb',
  words: ['toy', 'second'] };
const TOY = {
  manifest: { module: TOY_ROW, verbs: [{ words: ['toy'], call: 'hello', noWords: true, what: 'say hello from the toy module' }],
    hooks: [{ event: 'SessionStart', matcher: null, handler: 'start', timeout: 10 }], provides: { toyWord: 'word' } },
  body: '{ hello: () => ({ out: { hi: 1 }, text: "toy says hi\\n" }), handlers: { start: () => ({}) }, word: "toy" }',
};
const hooksOf = (repo) => JSON.stringify(readSettings(repo).hooks.SessionStart ?? []);

test('a toy module is listed, routed and wired from the row its own package brings, and only when a person names it', () => {
  const world = makeWorld({ own: true });
  writeFake(world.dir, 'toy', TOY);
  const repo = makeRepo();
  assert.match(run(world.bin, ['help', '--all']).out, /atlasbound toy +say hello from the toy module/);
  const plain = run(world.bin, ['setup', '--target', repo], { plain: true });
  assert.equal(plain.code, 0, plain.err);
  assert.match(plain.out, /^ {2}toy is installed and not wired: a plain setup leaves it off; the person wires it, in a terminal of their own: atlasbound setup --with toy$/m);
  assert.doesNotMatch(hooksOf(repo), /toy/, 'a plain setup wires no module an add-on brings');
  assert.equal(run(world.bin, ['toy', '--target', repo]).out, 'atlasbound toy: module toy: off (by choice): you lose the toy verb; only the person turns it back on, in a terminal of their own: atlasbound modules on toy\n'
    + `    if it is not found there: "${process.execPath}" "${world.bin}" modules on toy\n`);
  assert.equal(run(world.bin, ['setup', '--with', 'toy', '--target', repo], typedYes()).code, 0);
  assert.match(hooksOf(repo), /hook SessionStart/, 'named by the person, its hook row is wired');
  const said = run(world.bin, ['toy', '--target', repo]);
  assert.equal(said.code, 0, said.err);
  assert.equal(said.out, 'toy says hi\n');
  assert.match(run(world.bin, ['modules', '--target', repo]).out, /^ {2}toy +on +a toy module$/m);
  const view = JSON.parse(run(world.bin, ['debug', 'doctor', '--target', repo]).out);
  assert.ok(view.capabilities.some((c) => c.what === 'answer toyWord' && c.state === 'answers'), 'its answer is promised and answers');
  // a verb of the row whose package is not here names the module and the missing package, in the row's own words
  const second = run(world.bin, ['second', '--target', repo]);
  assert.equal(second.code, 1);
  assert.match(second.err, /^atlasbound: package-not-installed: toy-two: module toy, second: you lose the toy verb \(/);
  // the package that brings the row gone, nothing of the module is left: no line, no verb, no name
  fs.rmSync(path.join(world.dir, 'node_modules', '@atlasbound', 'toy'), { recursive: true });
  assert.match(run(world.bin, ['toy', '--target', repo]).err, /^atlasbound: verb-unknown: toy /);
  assert.match(run(world.bin, ['second', '--target', repo]).err, /^atlasbound: verb-unknown: second /);
  assert.doesNotMatch(run(world.bin, ['help', '--all']).out, /atlasbound toy/);
  assert.doesNotMatch(run(world.bin, ['modules', '--target', repo]).out, /toy/);
  assert.ok(run(world.bin, ['setup', '--with', 'toy', '--target', repo]).err.startsWith('atlasbound: module-refused: module toy: chosen here, its add-on is not found'));
  assert.match(run(world.bin, ['setup', '--with', 'tay', '--target', repo]).err, /^atlasbound: module-refused: no module is called tay; the modules are handoff or decisionbook /);
});

test('a row that takes a name the open data holds, or does not read, is left out and doctor names the package that brought it', () => {
  const world = makeWorld({ own: true });
  writeFake(world.dir, 'thief', { manifest: { module: { ...TOY_ROW, name: 'thief', packages: ['thief', 'decisionbook'] } } });
  writeFake(world.dir, 'torn', { manifest: { module: { name: 'torn', packages: 'torn' } } });
  const repo = makeRepo();
  assert.equal(run(world.bin, ['setup', '--target', repo]).code, 1, 'wired, and an add-on was left out: said in the exit code, as a package that does not read is');
  assert.doesNotMatch(run(world.bin, ['modules', '--target', repo]).out, /thief|torn/);
  const doctor = run(world.bin, ['doctor', '--target', repo]);
  assert.equal(doctor.code, 1);
  assert.match(doctor.out, /^ {2}add-on-conflict @atlasbound\/thief: module$/m);
  assert.match(doctor.out, /^ {2}add-on-conflict @atlasbound\/torn: module$/m);
  assert.match(doctor.out, /^ {2}module decisionbook: on$/m, 'the open module it reached for is untouched');
  // cut short: one beside the cli, one inside an add-on's own folder of packages, and one in a folder npm left half done, which is no package
  const scope = path.join(world.dir, 'node_modules', '@atlasbound');
  const CUT = '{"name":"@atlasbound/x","atl';
  const cut = ['torn', path.join('holder', 'lib', '@atlasbound', 'inner'), '.torn-AbCdEfGh'].map((dir) => path.join(scope, dir, 'package.json'));
  writeFiles(scope, { 'holder/package.json': JSON.stringify({ name: '@atlasbound/holder', atlasbound: { lib: 'lib' } }) });
  cut.forEach((file) => writeFiles(path.dirname(file), { 'package.json': CUT }));
  const said = run(world.bin, ['doctor', '--target', repo]).out.split('\n').filter((line) => line.startsWith('  add-on-conflict /'));
  assert.deepEqual(said, cut.slice(0, 2).map((file) => `  add-on-conflict ${file} does not read (install that package again)`));
});

test('an add-on whose package.json is cut short is said at a hook and by update, and is on again once the package is whole', () => {
  const world = makeWorld({ own: true });
  writeFake(world.dir, 'toy', TOY);
  const repo = makeRepo();
  const chosen = () => fileJson(repo, '.atlasbound/cli/installed.json').modules;
  assert.equal(run(world.bin, ['setup', '--with', 'toy', '--target', repo], typedYes()).code, 0);
  assert.ok(chosen().includes('toy'));
  const file = path.join(world.dir, 'node_modules', '@atlasbound', 'toy', 'package.json');
  const whole = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, whole.slice(0, 60));
  const start = { session_id: 's1', cwd: repo, hook_event_name: 'SessionStart', source: 'startup' };
  const toldAt = (event, more) => `${replyJson(fire(repo, portRow(repo, event, 'Edit'), { ...start, hook_event_name: event, ...more })).systemMessage}`.includes(`${file} does not read`);
  const edit = { tool_name: 'Edit', tool_input: { file_path: path.join(repo, 'a.js'), old_string: 'a', new_string: 'b' } };
  const told = [toldAt('PreToolUse', edit), toldAt('PreToolUse', edit), toldAt('PreToolUse', { ...edit, session_id: 's2' })];
  assert.deepEqual(told, [true, false, true], 'once a session, not at every call');
  const update = run(world.bin, ['update', '--target', repo]);
  assert.deepEqual([update.code, update.out.includes(`${file} does not read`), chosen().includes('toy')], [1, true, true], update.out);
  fs.rmSync(file); // gone: no package.json to name, the record still says what the person chose
  assert.ok(run(world.bin, ['doctor', '--target', repo]).out.includes('\n  module toy: chosen here, its add-on is not found: install it again, or leave it out'));
  fs.writeFileSync(file, whole);
  assert.equal(run(world.bin, ['update', '--target', repo]).code, 0);
  assert.ok(run(world.bin, ['modules', '--target', repo]).out.includes('\n  toy           on '), 'nobody switched it off');
});

test('an add-on taken off this machine: doctor, modules off and setup --without all name the way out, and it works', () => {
  const world = makeWorld({ own: true });
  writeFake(world.dir, 'toy', TOY);
  const repo = makeRepo();
  assert.equal(run(world.bin, ['setup', '--with', 'toy', '--target', repo], typedYes()).code, 0);
  fs.rmSync(path.join(world.dir, 'node_modules', '@atlasbound', 'toy'), { recursive: true });
  const WAY = 'module toy: chosen here, its add-on is not found: install it again, or leave it out: atlasbound uninstall '
    + `(if it is not found there: "${process.execPath}" "${world.bin}" uninstall), then atlasbound setup`;
  const doctor = () => run(world.bin, ['doctor', '--target', repo]);
  assert.deepEqual([doctor().code, doctor().out.includes(`\n  ${WAY}\n`)], [1, true]);
  for (const words of [['modules', 'off', 'toy'], ['modules', 'on', 'toy'], ['setup', '--without', 'toy'], ['setup', '--only', 'decisionbook, toy']]) {
    const res = run(world.bin, [...words, '--target', repo], typedYes());
    assert.deepEqual([res.code, res.err.includes(`module-refused: ${WAY}`)], [1, true], `${words.join(' ')}: ${res.err}`);
  }
  assert.equal(run(world.bin, ['uninstall', '--target', repo]).code, 0);
  assert.equal(run(world.bin, ['setup', '--target', repo], { plain: true }).code, 0);
  assert.equal(doctor().out.includes('toy'), false);
});

test('a package verb\'s cli.verb row counts the characters sent, argv and the JSON on stdin, and the ones printed back', () => {
  const world = makeWorld({ own: true });
  writeFake(world.dir, 'toy', { manifest: { verbs: [{ words: ['toy'], call: 'echo', stdin: 0, what: 'print back the JSON on standard input' }] },
    body: '{ echo: (io, args) => ({ out: { got: args.rest[0] }, text: "toy got " + args.rest[0] + "\\n" }) }' });
  const repo = makeRepo();
  assert.equal(run(world.bin, ['setup', '--target', repo]).code, 0); // the worlds' setup names each module an add-on brings
  const json = '{"a":[1,2,3]}';
  const sizes = (argv) => {
    const said = run(world.bin, argv, { input: `${json}\n` });
    assert.equal(said.code, 0, said.err);
    return [traceRows(repo).findLast((r) => r.step === 'cli.verb').n, { inChars: `${argv.join(' ')} ${json}`.length, outChars: said.out.length }];
  };
  const [plain, plainSent] = sizes(['toy', '--target', repo]);
  assert.deepEqual(plain, plainSent);
  assert.equal(plain.outChars, `toy got ${json}\n`.length);
  const [asJson, jsonSent] = sizes(['toy', '--json', '--target', repo]);
  assert.deepEqual(asJson, jsonSent, 'with --json the characters printed are the JSON\'s');
});

test('setup --with never turns a module back on that a person switched off: only the one the person names joins those on', () => {
  const world = makeWorld({ own: true, real: ['handoff'] });
  writeFake(world.dir, 'toy', TOY);
  const repo = makeRepo();
  const onHere = () => JSON.parse(run(world.bin, ['modules', '--json', '--target', repo]).out).modules.filter((m) => m.state === 'on').map((m) => m.name);
  assert.equal(run(world.bin, ['setup', '--target', repo], { plain: true }).code, 0);
  assert.deepEqual(onHere(), ['handoff', 'decisionbook']);
  assert.equal(run(world.bin, ['modules', 'off', 'handoff', '--target', repo]).code, 0);
  for (const name of ['toy', 'handoff']) { // as an AI's shell sends it: a module off here is not its to turn on, whichever it names
    const sent = run(world.bin, ['setup', '--with', name, '--target', repo], { ai: true });
    assert.deepEqual([sent.code, sent.err.startsWith(`atlasbound: person-only: setup turns ${name} on again (found: the AI, `), onHere()],
      [1, true, ['decisionbook']], sent.err);
  }
  assert.equal(run(world.bin, ['setup', '--with', 'toy', '--target', repo], typedYes()).code, 0);
  assert.deepEqual(onHere(), ['toy', 'decisionbook'], 'the named module is on, and handoff stays off as the person left it');
  assert.doesNotMatch(JSON.stringify(readSettings(repo).hooks), /handoff\./, 'no hook row of handoff is wired again');
  assert.equal(run(world.bin, ['setup', '--with', 'handoff', '--target', repo], typedYes()).code, 0);
  assert.deepEqual(onHere(), ['toy', 'handoff', 'decisionbook'], 'named by the person, it is on again');
});
