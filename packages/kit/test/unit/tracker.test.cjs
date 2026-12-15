// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The port to the person's gh: one GET of an issue's or a comment's address, or of a file as a commit holds it, only on the host this
// clone's origin names; anything else is null or says why it could not be read, never a guess, and starts no gh.
const test = require('node:test');
const assert = require('node:assert/strict');
const { io: { createTracker, ghEnvOn }, paths: { childEnv } } = require('@atlasbound/kit');

const COMMENT = 'https://tracker.invalid/shop/web/issues/12#issuecomment-3';
const ORIGIN = 'https://tracker.invalid/shop/web.git';
/** A tracker over a scripted gh: `answers` by the path asked; every call is kept. `origin`: the clone's remote address, as git gives it;
 * `login`: whether that gh holds a login for the host it is asked about (`gh auth token`, kept in `logins`, apart from the reads). */
function ghScripted(answers, origin = ORIGIN, env = {}, login = true) {
  const [calls, handed, asks, logins] = [[], [], [], []];
  const proc = { run: async ({ cmd, args, env: given }) => {
    if (args[0] === 'auth') return logins.push([cmd, ...args]) && { code: login ? 0 : 1, stdout: login ? 'a-token-never-kept\n' : '' };
    calls.push([cmd, ...args]);
    handed.push(given);
    const said = answers[args.at(-1)];
    if (said?.killedBy) return { code: null, killedBy: said.killedBy, stdout: '' };
    return said === undefined ? { code: 1, stdout: '' } : { code: 0, stdout: typeof said === 'string' ? said : JSON.stringify(said) };
  } };
  return { tracker: createTracker({ proc, env, root: '/repo', git: { origin: async () => asks.push(1) && origin } }), calls, asks, handed, logins };
}

test('a comment and an issue are read at their own path of the host the address names, once each', async () => {
  const { tracker, calls } = ghScripted({
    'repos/shop/web/issues/comments/3': { body: 'Round down.', html_url: COMMENT },
    'repos/shop/web/issues/12': { body: 'The fee.', html_url: 'https://tracker.invalid/shop/web/issues/12' } });
  assert.deepEqual([await tracker.read(COMMENT), await tracker.read(COMMENT)], [{ text: 'Round down.' }, { text: 'Round down.' }]);
  assert.deepEqual(await tracker.read('https://tracker.invalid/shop/web/issues/12'), { text: 'The fee.' });
  assert.deepEqual(calls, [['gh', 'api', '--hostname', 'tracker.invalid', 'repos/shop/web/issues/comments/3'],
    ['gh', 'api', '--hostname', 'tracker.invalid', 'repos/shop/web/issues/12']]);
});

test('a git that could not name the origin once is asked again: the address is read by the next call, not refused for good', async () => {
  const origins = [() => Promise.reject(new Error('timeout')), async () => ORIGIN];
  const proc = { run: async () => ({ code: 0, stdout: JSON.stringify({ body: 'Round down.', html_url: COMMENT }) }) };
  const tracker = createTracker({ proc, env: {}, root: '/repo', git: { origin: () => origins.shift()() } });
  await assert.rejects(tracker.read(COMMENT), { message: 'timeout' });
  assert.deepEqual(await tracker.read(COMMENT), { text: 'Round down.' });
});

test('what is no address of a tracker is null; an address gh does not give, or that answers for another repository, is unread', async () => {
  const { tracker, calls } = ghScripted({ 'repos/shop/web/issues/comments/4': { body: 'x', html_url: 'https://tracker.invalid/other/repo/issues/1#issuecomment-4' },
    'repos/shop/web/issues/comments/5': 'not json' });
  for (const source of ['Slack', 'a call with Emma', 'http://tracker.invalid/shop/web/issues/12', 'docs/a.txt:3']) assert.equal(await tracker.read(source), null, source);
  assert.equal(calls.length, 0, 'nothing is asked for what is no address');
  for (const n of [3, 4, 5]) assert.deepEqual(await tracker.read(`https://tracker.invalid/shop/web/issues/12#issuecomment-${n}`), { unread: 'unreachable' }, `comment ${n}`);
});

test('an address gh does not give is unread as no-login where gh holds no login for the clone\'s host, asked once', async () => {
  const own = 'https://tracker.invalid/shop/web/issues/12';
  const { tracker, logins } = ghScripted({}, ORIGIN, {}, false);
  assert.deepEqual([await tracker.read(own), await tracker.read(COMMENT)], [{ unread: 'no-login' }, { unread: 'no-login' }]);
  assert.deepEqual(logins, [['gh', 'auth', 'token', '--hostname', 'tracker.invalid']]);
  const named = ghScripted({}, ORIGIN, { GH_HOST: 'tracker.invalid' }, false);
  assert.deepEqual(await named.tracker.read(own), { unread: 'no-login' }, 'GH_HOST names the host and no token is there: still no login');
  const other = ghScripted({}, ORIGIN, {}, false);
  assert.deepEqual([await other.tracker.read('https://elsewhere.invalid/shop/web/issues/12'), other.logins], [{ unread: 'unreachable' }, []], 'another host is asked nothing');
});

test('the clone\'s own host, and whether the person\'s gh is set for it: GH_HOST names it, or gh holds a login', async () => {
  const hostWith = async (origin, env, login) => { const { tracker, logins, calls } = ghScripted({}, origin, env, login); return [await tracker.host(), logins.length, calls.length]; };
  assert.deepEqual(await hostWith('git@Git.Corp.invalid:shop/web.git', {}, true), [{ host: 'git.corp.invalid', served: 'git.corp.invalid' }, 1, 0]);
  assert.deepEqual(await hostWith('git@git.corp.invalid:shop/web.git', {}, false), [{ host: 'git.corp.invalid', served: null }, 1, 0]);
  assert.deepEqual(await hostWith('git@git.corp.invalid:shop/web.git', { GH_HOST: 'Git.Corp.invalid' }, false), [{ host: 'git.corp.invalid', served: 'git.corp.invalid' }, 0, 0]);
  assert.deepEqual(await hostWith('git@git.corp.invalid:shop/web.git', { GH_HOST: 'elsewhere.invalid', GH_ENTERPRISE_TOKEN: 'a-token' }, false), [{ host: 'git.corp.invalid', served: null }, 1, 0]);
  assert.deepEqual(await hostWith('/srv/git/shop.git', {}, true), [{ host: null, served: null }, 0, 0], 'a clone with no origin on a host has none');
});

test('gh is handed the company\'s certificate authority and proxy as the person\'s shell names them', () => {
  const shell = { SSL_CERT_FILE: '/etc/ca.pem', SSL_CERT_DIR: '/etc/ca', NODE_EXTRA_CA_CERTS: '/etc/ca.pem', HTTPS_PROXY: 'http://proxy:3128', HTTP_PROXY: 'http://proxy:3128',
    NO_PROXY: 'localhost', https_proxy: 'http://proxy:3128', http_proxy: 'http://proxy:3128', no_proxy: 'localhost', AWS_SECRET_ACCESS_KEY: 'never' };
  const handed = childEnv({ pick: (keys) => Object.fromEntries(keys.filter((key) => key in shell).map((key) => [key, shell[key]])), realOf: () => null }, ghEnvOn('linux'), '/repo');
  assert.deepEqual(Object.keys(handed).filter((key) => key !== 'PATH').sort(), Object.keys(shell).filter((key) => key !== 'AWS_SECRET_ACCESS_KEY').sort());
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
    for (const host of ['tracker.invalid', '203.0.113.7', 'srv', 'git']) assert.deepEqual(await tracker.read(`https://${host}/shop/web/issues/12`), { unread: 'unreachable' }, `${origin} ${host}`);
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
  for (const host of [{}, { GH_HOST: '' }, { GH_HOST: 'elsewhere.invalid' }, { GH_HOST: 'tracker.invalid.elsewhere.invalid' }]) assert.deepEqual(await handedWith(host), ['GH_TOKEN', 'GITHUB_TOKEN'], `GH_HOST ${host.GH_HOST}`);
  for (const host of ['tracker.invalid', 'Tracker.Invalid']) assert.deepEqual(await handedWith({ GH_HOST: host }), Object.keys(tokens).filter((key) => key !== 'PATH').sort());
});

test('[I-53] on Windows gh is also handed its login folder, state, home and SystemRoot, and still no secret or other variable', () => {
  const was = 'PATH HOME GH_TOKEN GITHUB_TOKEN GH_ENTERPRISE_TOKEN GITHUB_ENTERPRISE_TOKEN GH_HOST GH_CONFIG_DIR XDG_CONFIG_HOME SSL_CERT_FILE SSL_CERT_DIR NODE_EXTRA_CA_CERTS HTTPS_PROXY HTTP_PROXY NO_PROXY https_proxy http_proxy no_proxy'.split(' ');
  const shell = Object.fromEntries([...was, ...'APPDATA LOCALAPPDATA USERPROFILE SystemRoot ANTHROPIC_API_KEY AWS_SECRET_ACCESS_KEY ATLASBOUND_SECRET ComSpec PATHEXT TEMP TMP NODE_OPTIONS'.split(' ')].map((key) => [key, `C:\\${key}`]));
  const handed = childEnv({ pick: (keys) => Object.fromEntries(keys.filter((key) => key in shell).map((key) => [key, shell[key]])), realOf: () => null }, ghEnvOn('win32'), 'C:\\repo');
  assert.deepEqual([Object.keys(handed).sort(), ghEnvOn('darwin'), ghEnvOn('linux')], [[...was, 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'SystemRoot'].sort(), was, was]);
});


const FILE = { host: 'tracker.invalid', owner: 'shop', repo: 'core', commit: 'c0ffee'.padEnd(40, '0'), path: 'docs/contracts/ct price.jsonl'.replace(' ', '_') };
const ASKED = `repos/shop/core/contents/docs/contracts/ct_price.jsonl?ref=${FILE.commit}`;
const LINK = `https://tracker.invalid/shop/core/blob/${FILE.commit}/${FILE.path}`;
const BYTES = Buffer.concat([Buffer.from('{"signed":1}\n'), Buffer.from([0xff, 0x00])]);
const fileAnswer = (change = {}) => ({ type: 'file', encoding: 'base64', content: `${BYTES.toString('base64').slice(0, 8)}\n${BYTES.toString('base64').slice(8)}\n`, html_url: LINK,
  download_url: 'https://raw.tracker.invalid/shop/core/x', git_url: 'https://tracker.invalid/api/git/blobs/1', ...change });

test('a file is read as its commit holds it by one GET of the contents path, its bytes exact, once, and no other link is asked', async () => {
  const { tracker, calls } = ghScripted({ [ASKED]: fileAnswer() });
  assert.deepEqual(await tracker.file(FILE), { bytes: BYTES });
  assert.deepEqual(await tracker.file({ ...FILE, digest: 'sha256:x', note: 'a field the port does not read' }), { bytes: BYTES });
  assert.deepEqual(calls, [['gh', 'api', '--hostname', 'tracker.invalid', ASKED]]);
});

test('a file on another host than the clone\'s, or whose address is not in its forms, starts no gh and says host', async () => {
  const { tracker, calls } = ghScripted({ [ASKED]: fileAnswer() });
  const bad = [...OTHER_HOSTS.map((host) => ({ host })), { host: 'tracker.invalid:8443' }, { host: 'someone@tracker.invalid' }, { owner: '..' }, { repo: 'core/../x' },
    { commit: 'c0ffee0' }, { commit: 'HEAD' }, { path: '../ct.jsonl' }, { path: 'docs/ct.jsonl?ref=main' }, { path: LINK }, { path: 'docs/ct.md' }, { path: undefined }];
  for (const change of bad) assert.deepEqual(await tracker.file({ ...FILE, ...change }), { unread: 'host' }, JSON.stringify(change));
  assert.deepEqual(calls, []);
  const none = ghScripted({ [ASKED]: fileAnswer() }, null);
  assert.deepEqual([await none.tracker.file(FILE), none.calls], [{ unread: 'host' }, []], 'a clone with no origin has no host');
});

test('a file the host does not hand over is unreachable: no gh, a refusal, a timeout, an answer that is no JSON object', async () => {
  for (const said of [undefined, { killedBy: 'timeout' }, 'Not Found', '[{"type":"file"}]', 'null']) {
    const { tracker, calls } = ghScripted({ [ASKED]: said });
    assert.deepEqual([await tracker.file(FILE), calls.length], [{ unread: 'unreachable' }, 1], String(said));
  }
});

test('an answer that names another address than the one asked, or no file, is moved; a file handed with no content too large', async () => {
  const other = [`https://tracker.invalid/shop/moved/blob/${FILE.commit}/${FILE.path}`, `https://tracker.invalid/other/core/blob/${FILE.commit}/${FILE.path}`,
    `https://tracker.invalid/shop/core/blob/main/${FILE.path}`, `https://tracker.invalid/shop/core/blob/${'d'.repeat(40)}/${FILE.path}`,
    `https://tracker.invalid/shop/core/blob/${FILE.commit}/docs/other.jsonl`, `https://elsewhere.invalid/shop/core/blob/${FILE.commit}/${FILE.path}`, undefined];
  const answers = [...other.map((html_url) => fileAnswer({ html_url })), fileAnswer({ type: 'dir' }), fileAnswer({ type: 'symlink' }), fileAnswer({ encoding: 'utf-8' }), fileAnswer({ content: 7 })];
  for (const answer of answers) {
    const { tracker } = ghScripted({ [ASKED]: answer });
    assert.deepEqual(await tracker.file(FILE), { unread: 'moved' }, JSON.stringify(answer).slice(0, 160));
  }
  const { tracker } = ghScripted({ [ASKED]: fileAnswer({ encoding: 'none', content: '' }) });
  assert.deepEqual(await tracker.file(FILE), { unread: 'too-large' });
});

test('a file read hands gh the same variables as an issue read: an enterprise token only where GH_HOST names the clone\'s host', async () => {
  const tokens = { GH_TOKEN: 'one', GH_ENTERPRISE_TOKEN: 'three', GITHUB_ENTERPRISE_TOKEN: 'four', PATH: '/bin' };
  const handedWith = async (host) => {
    const { tracker, handed } = ghScripted({ [ASKED]: fileAnswer() }, ORIGIN, { ...tokens, ...host });
    await tracker.file(FILE);
    return Object.keys(handed[0]).filter((key) => key.endsWith('TOKEN')).sort();
  };
  assert.deepEqual(await handedWith({ GH_HOST: 'elsewhere.invalid' }), ['GH_TOKEN']);
  assert.deepEqual(await handedWith({ GH_HOST: 'Tracker.Invalid' }), ['GH_ENTERPRISE_TOKEN', 'GH_TOKEN', 'GITHUB_ENTERPRISE_TOKEN']);
});
