// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a person at a terminal is shown beside a verb's answer: a release version read and ordered, a line's colour by its verdict, and the
// update notice over a faked home, clock and registry.
const test = require('node:test');
const assert = require('node:assert/strict');
const { versionOrder } = require('../../base/version.cjs');
const { colourOn, painted } = require('../../run/colour.cjs');
const { updateNoticeOf, registryAsk, releaseAnswered } = require('../../run/update.cjs');
const { fail } = require('../../base/errors.cjs');
const { memoryFs, fixedClock } = require('../../testing/fake-io.cjs');

const environmentOf = (vars = {}) => ({ get: (name) => vars[name] ?? null });
const RECORD = '.atlasbound/update-notice/atlasbound.json';
const NOW = '2026-12-20T09:00:00.000Z';

test('a release version orders by its numbers, a prerelease below its release; a text that is none or too long orders none', () => {
  const rows = [['0.30.2', '0.30.1', 1], ['0.30.1', '0.30.1', 0], ['0.9.40', '0.30.1', -1], ['1.0.0', '0.99.99', 1], ['0.30.10', '0.30.9', 1],
    ['0.31.0-rc.1', '0.30.1', 1], ['0.31.0-rc.1', '0.31.0', -1], ['0.31.0-rc.2', '0.31.0-rc.10', -1], ['1.0.0-alpha', '1.0.0-alpha.1', -1],
    ['1.0.0-1', '1.0.0-alpha', -1], ['1.0.0-beta', '1.0.0-alpha.9', 1], ['1.0.0-rc.1', '1.0.0-rc.1', 0],
    ['0.30', '0.30.1', null], [null, '0.30.1', null], ['0.30.1', 'unknown', null], ['0.30.01', '0.30.1', null], ['01.0.0', '1.0.0', null],
    ['1234567.0.0', '1.0.0', null], [`1.0.0-${'a'.repeat(60)}`, '1.0.0', null], ['1.0.0+build', '1.0.0', null], ['1.0.0-', '1.0.0', null],
    ['1.0.0-rc.01', '1.0.0', null], ['1.0.0-r$', '1.0.0', null]];
  rows.forEach(([version, other, order]) => assert.equal(versionOrder(version, other), order, `${version} against ${other}`));
});

test('colour is on at a terminal only, off with NO_COLOR, forced by FORCE_COLOR but 0, and never in an AI session', () => {
  const rows = [[true, {}, true], [false, {}, false], [true, { NO_COLOR: '1' }, false], [false, { FORCE_COLOR: '1' }, true],
    [true, { FORCE_COLOR: '0' }, false], [true, { FORCE_COLOR: 'false' }, false], [true, { NO_COLOR: '1', FORCE_COLOR: '1' }, true],
    [true, { CLAUDECODE: '1' }, false], [false, { CLAUDECODE: '1', FORCE_COLOR: '1' }, false]];
  rows.forEach(([tty, vars, on]) => assert.equal(colourOn({ tty, env: environmentOf(vars) }), on, `${tty} ${JSON.stringify(vars)}`));
});

test('a coloured line keeps its words: each line is wrapped alone, and with colour off or a plain tone it stays as it came', () => {
  assert.equal(painted('doctor: ok', 'ok', true), '\u001b[32mdoctor: ok\u001b[39m');
  assert.equal(painted('  home  failed\n    why', 'problem', true), '\u001b[31m  home  failed\u001b[39m\n\u001b[31m    why\u001b[39m');
  assert.equal(painted('  hooks  not measured', 'skip', true), '\u001b[33m  hooks  not measured\u001b[39m');
  assert.equal(painted('doctor: problem', 'problem', false), 'doctor: problem');
  assert.equal(painted('machine:', null, true), 'machine:');
  assert.equal(painted('a row', undefined, true), 'a row', 'a tone it does not know is plain, never a word');
});

test('the registry is the public one or npm\'s own setting, asked by the package name; only a 200 naming a version answers', () => {
  assert.deepEqual(registryAsk('@scope/tool', environmentOf()), { url: 'https://registry.npmjs.org/@scope%2ftool/latest', timeoutMs: 1500 });
  assert.equal(registryAsk('tool', environmentOf({ NPM_CONFIG_REGISTRY: 'https://npm.example.test/' })).url, 'https://npm.example.test/tool/latest');
  assert.throws(() => registryAsk('tool', environmentOf({ npm_config_registry: 'no url' })), { code: 'config-invalid' });
  assert.equal(releaseAnswered(200, { name: 'atlasbound', version: '0.30.2' }), '0.30.2');
  const refused = [[404, { error: 'Not found' }, 'http 404'], [200, { version: '0.31' }, 'no version in the answer'], [200, null, 'no version in the answer'],
    [200, '<html>', 'no version in the answer']];
  refused.forEach(([status, value, detail]) => assert.throws(() => releaseAnswered(status, value), { code: 'registry-unanswered', detail }));
});

/** The notice of a person at a terminal (`tty`, `vars`) with `home` and a registry that answers `latest` or fails; -> what it said and
 * how often the registry was asked. */
async function noticeWith({ home = memoryFs(), latest = '0.30.2', tty = true, vars = {}, at = NOW, installed = '0.30.1', held, dataHome } = {}) {
  const asked = [];
  const latestRelease = async (name) => {
    asked.push(name);
    if (latest instanceof Error) throw latest;
    return latest;
  };
  const said = await updateNoticeOf({ tty, env: environmentOf(vars), home: () => home, clock: fixedClock(at), latestRelease, dataHome },
    { name: 'atlasbound', installed, packages: ['atlasbound'], held });
  return { ...said, asked, home };
}

test('a newer release is said, its answer kept in the home, and the registry is asked once a day however many verbs run', async () => {
  const first = await noticeWith();
  assert.deepEqual([first.line !== null, first.code, first.asked], [true, null, ['atlasbound']]);
  assert.deepEqual(JSON.parse(first.home.readText(RECORD)), { schema: 'update-notice/1', name: 'atlasbound', askedAt: NOW, latest: '0.30.2',
    unanswered: null });
  const later = await noticeWith({ home: first.home, latest: '9.9.9', at: '2026-12-21T08:59:00.000Z' });
  assert.deepEqual([later.line, later.asked], [first.line, []], 'within the day the kept answer speaks');
  const nextDay = await noticeWith({ home: first.home, latest: '0.30.3', at: '2026-12-21T09:00:00.000Z' });
  assert.deepEqual([nextDay.asked.length, nextDay.line?.includes('0.30.3')], [1, true], 'a day after the last answer it is asked again');
  const back = await noticeWith({ home: nextDay.home, at: '2026-12-21T08:00:00.000Z' });
  assert.equal(back.asked.length, 1, 'an answer from a later time than now (the clock went back) is asked again');
});

test('the notice names the newer release and how to update; a latest that is no version is told nothing', async () => {
  assert.equal((await noticeWith()).line, 'A newer AtlasBound is out: 0.30.2 (you have 0.30.1). Update: npm install -g atlasbound@0.30.2');
  assert.equal((await noticeWith({ latest: '0.30.02' })).line, null);
});

test('an install as new as the latest, or newer, is told nothing, and its answer is still kept', async () => {
  for (const installed of ['0.30.2', '0.31.0']) {
    const said = await noticeWith({ installed });
    assert.deepEqual([said.line, said.asked.length, JSON.parse(said.home.readText(RECORD)).latest], [null, 1, '0.30.2'], installed);
  }
});

test('a registry that does not answer fails nothing: no line, its code, the last answer kept, and no new ask that day', async () => {
  const down = await noticeWith({ latest: fail('registry-unanswered', 'TimeoutError') });
  assert.deepEqual([down.line, down.code, JSON.parse(down.home.readText(RECORD)).latest], [null, 'registry-unanswered', null]);
  assert.deepEqual((await noticeWith({ home: down.home, at: '2026-12-20T10:00:00.000Z' })).asked, [], 'asked again a day later, not now');
  const known = await noticeWith();
  const again = await noticeWith({ home: known.home, latest: fail('registry-unanswered', 'http 503'), at: '2026-12-21T10:00:00.000Z' });
  assert.deepEqual([again.code, again.line?.includes('0.30.2')], ['registry-unanswered', true], 'the latest known before still speaks');
});

test('no terminal, an AI session, CI or an opt-out asks nothing and writes nothing', async () => {
  const quiet = [{ tty: false }, { vars: { CLAUDECODE: '1' } }, { vars: { AI_AGENT: 'x' } }, { vars: { CI: 'true' } },
    { vars: { NO_UPDATE_NOTIFIER: '1' } }, { vars: { ATLASBOUND_NO_UPDATE_NOTICE: '1' } }];
  for (const where of quiet) {
    const said = await noticeWith(where);
    assert.deepEqual([said.line, said.asked, said.home.readText(RECORD)], [null, [], null], JSON.stringify(where));
  }
});

test('a kept record that does not read is asked again over, its code said; a home that cannot be written fails no verb', async () => {
  const broken = await noticeWith({ home: memoryFs({ [RECORD]: '{"schema": "upd' }) });
  assert.deepEqual([broken.code, broken.asked.length, JSON.parse(broken.home.readText(RECORD)).latest], ['json-invalid', 1, '0.30.2']);
  const other = await noticeWith({ home: memoryFs({ [RECORD]: '{"schema": "update-notice/0"}' }) });
  assert.equal(other.code, 'shape-invalid');
  const shut = { ...memoryFs(), writeAtomic: () => {
    throw fail('io-write-failed', RECORD);
  } };
  assert.deepEqual(await updateNoticeOf({ tty: true, env: environmentOf(), home: () => shut, clock: fixedClock(NOW), latestRelease: async () => '0.30.2' },
    { name: 'atlasbound', installed: '0.30.1', packages: ['atlasbound'] }), { line: null, code: 'io-write-failed' });
});

test('a release held for the install is said instead of the latest; one release held never asks the registry', async () => {
  const team = (mode, version, outside) => ({ by: 'team', mode, version, outside, install: `npm install -g atlasbound@${version}`,
    said: 'From 2027-01-05 00:00 UTC it cannot send.' });
  const rows = [
    [team('stable', '0.31.0', true), 'Your team stays on AtlasBound 0.31.0 (this computer has 0.30.1). From 2027-01-05 00:00 UTC it cannot ' +
      'send. Install: npm install -g atlasbound@0.31.0', []],
    [team('stable', '0.30.1', false), null, []],
    [team('least', '0.30.5', true), 'Your team needs AtlasBound 0.30.5 or newer (this computer has 0.30.1). From 2027-01-05 00:00 UTC it ' +
      'cannot send. Install: npm install -g atlasbound@0.30.5', []],
    [team('least', '0.30.1', false), 'A newer AtlasBound is out: 0.30.2 (you have 0.30.1). Update: npm install -g atlasbound@0.30.2', ['atlasbound']],
    [{ by: 'repository', mode: 'stable', version: '0.30.0', outside: true, install: 'npm install -g atlasbound@0.30.0', said: '' },
      'This repository stays on AtlasBound 0.30.0 (you have 0.30.1). Install: npm install -g atlasbound@0.30.0', []],
    [{ by: 'team', mode: 'newest', version: null, outside: false, install: 'x', said: '' }, 'A newer AtlasBound is out: 0.30.2 (you have ' +
      '0.30.1). Update: npm install -g atlasbound@0.30.2', ['atlasbound']],
  ];
  for (const [held, line, asked] of rows) {
    const said = await noticeWith({ held });
    assert.deepEqual([said.line, said.asked], [line, asked], JSON.stringify(held));
  }
  assert.deepEqual((await noticeWith({ held: rows[0][0], vars: { CLAUDECODE: '1' } })).line, null, 'an AI session is told nothing');
});

test('a company\'s data home asks no registry outside, and asks the company\'s own mirror where npm\'s setting names one', async () => {
  const quiet = await noticeWith({ dataHome: true });
  assert.deepEqual([quiet.line, quiet.asked], [null, []]);
  const mirror = await noticeWith({ dataHome: true, vars: { npm_config_registry: 'https://npm.example.invalid' } });
  assert.deepEqual(mirror.asked, ['atlasbound']);
});
