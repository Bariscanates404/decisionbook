// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The tracker port: one GET of an issue's or a comment's address through the person's gh, only on the host this clone's origin names;
// anything else is null or says it could not be read, never a guess, and starts no gh.
const test = require('node:test');
const assert = require('node:assert/strict');
const { io: { createTracker } } = require('@atlasbound/kit');

const COMMENT = 'https://tracker.invalid/shop/web/issues/12#issuecomment-3';
const ORIGIN = 'https://tracker.invalid/shop/web.git';
/** A tracker over a scripted gh: `answers` by the path asked; every call is kept. `origin`: the clone's remote address, as git gives it. */
function ghScripted(answers, origin = ORIGIN, env = {}) {
  const calls = [];
  const handed = [];
  const proc = { run: async ({ cmd, args, env: given }) => {
    calls.push([cmd, ...args]);
    handed.push(given);
    const said = answers[args.at(-1)];
    return said === undefined ? { code: 1, stdout: '' } : { code: 0, stdout: typeof said === 'string' ? said : JSON.stringify(said) };
  } };
  const asks = [];
  return { tracker: createTracker({ proc, env, root: '/repo', git: { origin: async () => asks.push(1) && origin } }), calls, asks, handed };
}

test('a comment and an issue are read at their own path of the host the address names, once each', async () => {
  const { tracker, calls } = ghScripted({
    'repos/shop/web/issues/comments/3': { body: 'Round down.', html_url: COMMENT },
    'repos/shop/web/issues/12': { body: 'The fee.', html_url: 'https://tracker.invalid/shop/web/issues/12' } });
  assert.deepEqual(await tracker.read(COMMENT), { text: 'Round down.' });
  assert.deepEqual(await tracker.read(COMMENT), { text: 'Round down.' });
  assert.deepEqual(await tracker.read('https://tracker.invalid/shop/web/issues/12'), { text: 'The fee.' });
  assert.deepEqual(calls, [['gh', 'api', '--hostname', 'tracker.invalid', 'repos/shop/web/issues/comments/3'],
    ['gh', 'api', '--hostname', 'tracker.invalid', 'repos/shop/web/issues/12']]);
});

test('what is no address of a tracker is null; an address gh does not give, or that answers for another repository, is unread', async () => {
  const { tracker, calls } = ghScripted({ 'repos/shop/web/issues/comments/4': { body: 'x', html_url: 'https://tracker.invalid/other/repo/issues/1#issuecomment-4' },
    'repos/shop/web/issues/comments/5': 'not json' });
  for (const source of ['Slack', 'a call with Emma', 'http://tracker.invalid/shop/web/issues/12', 'docs/a.txt:3']) assert.equal(await tracker.read(source), null, source);
  assert.equal(calls.length, 0, 'nothing is asked for what is no address');
  for (const n of [3, 4, 5]) assert.deepEqual(await tracker.read(`https://tracker.invalid/shop/web/issues/12#issuecomment-${n}`), { unread: 'unreachable' }, `comment ${n}`);
});

const ISSUE = { body: 'The fee.' };
const OTHER_HOSTS = ['elsewhere.invalid', 'tracker.invalid.elsewhere.invalid', 'elsewhere-tracker.invalid', 'xtracker.invalid', 'tracker.invalid.',
  'TRACKER.invalid', 'Tracker.Invalid', '203.0.113.7', 'localhost'];
const NO_ADDRESS = ['https://tracker.invalid:8443/shop/web/issues/12', 'https://tracker.invalid@elsewhere.invalid/shop/web/issues/12',
  'https://someone:word@tracker.invalid/shop/web/issues/12', 'https://elsewhere.invalid/login?to=https://tracker.invalid/shop/web/issues/12',
  'https://tracker.invalid/shop/web/issues/12?next=https://elsewhere.invalid/a/b/issues/1', 'https://tracker.invalid/shop/web/issues/12/../../../x',
  'https://[2001:db8::7]/shop/web/issues/12', '//tracker.invalid/shop/web/issues/12',
  // an owner or a repository that is a dot step, or empty, names none
  'https://tracker.invalid/../../issues/5', 'https://tracker.invalid/./web/issues/12', 'https://tracker.invalid/shop/../issues/12',
  'https://tracker.invalid/shop/./issues/12', 'https://tracker.invalid/../web/issues/5#issuecomment-9', 'https://tracker.invalid//web/issues/12',
  'https://tracker.invalid/shop//issues/12'];

test('gh is started only for the host this clone\'s origin names: a look-alike, another case or an IP address starts none', async () => {
  const { tracker, calls, asks } = ghScripted({ 'repos/shop/web/issues/12': ISSUE });
  for (const host of OTHER_HOSTS) assert.deepEqual(await tracker.read(`https://${host}/shop/web/issues/12`), { unread: 'unreachable' }, host);
  for (const address of NO_ADDRESS) assert.equal(await tracker.read(address), null, address);
  assert.deepEqual([calls, asks.length], [[], 1], 'no gh for any of them, and git was asked for the origin once');
});

test('the origin names its host as git writes it, with a user, a port or over ssh; a path, a number or no remote names none', async () => {
  const own = 'https://tracker.invalid/shop/web/issues/12';
  for (const origin of ['https://someone:word@tracker.invalid:8443/shop/web.git', 'ssh://git@tracker.invalid:22/shop/web.git', 'git@tracker.invalid:shop/web.git',
    'git@Tracker.Invalid:shop/web.git', 'git://tracker.invalid/shop/web']) {
    const { tracker, calls } = ghScripted({ 'repos/shop/web/issues/12': { ...ISSUE, html_url: own } }, origin);
    assert.deepEqual([await tracker.read(own), calls.length], [{ text: 'The fee.' }, 1], origin);
  }
  for (const origin of [null, '', '/srv/git/web.git', '../web.git', 'file:///srv/git/web.git', 'web.bundle', 'https://203.0.113.7/shop/web.git', 'git@203.0.113.7:shop/web.git',
    'someone@tracker.invalid/dir', 'git@tracker.invalid/shop/web.git']) { // a folder named like a login is a path
    const { tracker, calls } = ghScripted({ 'repos/shop/web/issues/12': { ...ISSUE, html_url: own } }, origin);
    for (const host of ['tracker.invalid', '203.0.113.7', 'srv', 'git']) {
      assert.deepEqual(await tracker.read(`https://${host}/shop/web/issues/12`), { unread: 'unreachable' }, `${origin} ${host}`);
    }
    assert.equal(calls.length, 0, `no tracker is this clone\'s where its origin is ${origin}`);
  }
});

test('no variable of the environment names a host gh is asked about: GH_HOST beside another origin starts no gh', async () => {
  const { tracker, calls } = ghScripted({ 'repos/shop/web/issues/12': ISSUE }, ORIGIN, { GH_HOST: 'elsewhere.invalid', GH_ENTERPRISE_TOKEN: 'a-token' });
  assert.deepEqual([await tracker.read('https://elsewhere.invalid/shop/web/issues/12'), calls], [{ unread: 'unreachable' }, []]);
});

test('an enterprise token reaches gh only where the person\'s own GH_HOST names the clone\'s host; other tokens are gh\'s', async () => {
  const own = 'https://tracker.invalid/shop/web/issues/12';
  const tokens = { GH_TOKEN: 'one', GITHUB_TOKEN: 'two', GH_ENTERPRISE_TOKEN: 'three', GITHUB_ENTERPRISE_TOKEN: 'four', PATH: '/bin' };
  const handedWith = async (host) => {
    const { tracker, handed } = ghScripted({ 'repos/shop/web/issues/12': { ...ISSUE, html_url: own } }, ORIGIN, { ...tokens, ...host });
    assert.deepEqual(await tracker.read(own), { text: 'The fee.' });
    return Object.keys(handed[0]).filter((key) => key.endsWith('TOKEN')).sort();
  };
  for (const host of [{}, { GH_HOST: '' }, { GH_HOST: 'elsewhere.invalid' }, { GH_HOST: 'tracker.invalid.elsewhere.invalid' }]) {
    assert.deepEqual(await handedWith(host), ['GH_TOKEN', 'GITHUB_TOKEN'], `GH_HOST ${host.GH_HOST}`);
  }
  for (const host of ['tracker.invalid', 'Tracker.Invalid']) assert.deepEqual(await handedWith({ GH_HOST: host }), Object.keys(tokens).filter((key) => key !== 'PATH').sort());
});

