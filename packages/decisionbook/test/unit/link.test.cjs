// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The links an issue carries, from the origin URL: every form git writes a remote in, a user and a token never kept, a host that is
// neither GitHub nor GitLab read as none, and each link's path encoded part by part.
const test = require('node:test');
const assert = require('node:assert/strict');
const { originOf, hostLink } = require('../../core/link.cjs');

const SHOP_WEB = 'https://github.com/example-org/shop';
const SHA = '0123456789abcdef0123456789abcdef01234567';

// [the origin URL as git holds it, what originOf reads]
const ORIGIN_FORMS = [
  ['https://github.com/example-org/shop.git', { kind: 'github', base: SHOP_WEB }],
  ['https://github.com/example-org/shop', { kind: 'github', base: SHOP_WEB }],
  ['https://github.com/example-org/shop.git/', { kind: 'github', base: SHOP_WEB }],
  ['https://someone:ghp_exampletoken0000@github.com/example-org/shop.git', { kind: 'github', base: SHOP_WEB }],
  ['https://x-access-token@github.com/example-org/shop.git', { kind: 'github', base: SHOP_WEB }],
  ['git@github.com:example-org/shop.git', { kind: 'github', base: SHOP_WEB }],
  ['ssh://git@github.com/example-org/shop.git', { kind: 'github', base: SHOP_WEB }],
  ['https://gitlab.com/group/sub/shop.git', { kind: 'gitlab', base: 'https://gitlab.com/group/sub/shop' }],
  ['git@gitlab.com:group/sub/shop.git', { kind: 'gitlab', base: 'https://gitlab.com/group/sub/shop' }],
  ['https://deploy:glpat-exampletoken00@gitlab.example.com:8443/group/shop.git',
    { kind: 'gitlab', base: 'https://gitlab.example.com:8443/group/shop' }],
  ['https://github.example.com/team/shop.git', null], // the word in a name makes no GitHub
  ['ssh://git@ssh.github.com:443/example-org/shop.git', null],
  ['https://notgithub.com/example-org/shop.git', null],
  ['https://bitbucket.org/example-org/shop.git', null],
  ['git@code.example.com:example-org/shop.git', null],
  ['/srv/git/shop.git', null],
  ['file:///srv/git/shop.git', null],
  ['https://github.com/shop', null],
  ['', null],
  [null, null],
];

test('an origin of GitHub or GitLab in every form git writes reads as the web address of the repository; any other is none', () => {
  for (const [url, read] of ORIGIN_FORMS) assert.deepEqual(originOf(url, null), read, String(url));
});

test('a company\'s GitHub is known by the host the person\'s gh is set for, whatever its name; without it it is none', () => {
  const read = { kind: 'github', base: 'https://git.corp.example/team/shop' };
  for (const url of ['git@git.corp.example:team/shop.git', 'https://Git.Corp.example/team/shop.git', 'ssh://git@git.corp.example:2222/team/shop.git']) {
    assert.deepEqual([originOf(url, 'git.corp.example'), originOf(url, null), originOf(url, 'github.corp.example')], [read, null, null], url);
  }
  assert.deepEqual(originOf('https://acme.ghe.com/team/shop', 'acme.ghe.com'), { kind: 'github', base: 'https://acme.ghe.com/team/shop' });
  assert.deepEqual(originOf('https://github.com/example-org/shop.git', 'git.corp.example'), { kind: 'github', base: SHOP_WEB }, 'github.com is GitHub whatever gh is set for');
});

test('no link built from an origin keeps the user or the token its URL held', () => {
  const tokens = /ghp_|glpat-|someone|deploy|x-access-token/;
  for (const [url] of ORIGIN_FORMS.filter(([, read]) => read)) {
    const origin = originOf(url);
    for (const what of ['evidence', 'commit', 'branch', 'line']) {
      assert.doesNotMatch(hostLink(origin, what, { at: SHA, path: 'e2e/evidence/bug-1/shot.png', line: 3 }), tokens, `${url} ${what}`);
    }
  }
});

test('GitHub links an evidence file raw at its commit, a commit, a branch and a file line; GitLab its own paths for the same', () => {
  const github = originOf('git@github.com:example-org/shop.git');
  const gitlab = originOf('https://gitlab.com/group/sub/shop.git');
  const file = { at: SHA, path: 'e2e/evidence/bug-1/shot.png' };
  assert.deepEqual(['evidence', 'commit', 'branch', 'line'].map((what) => hostLink(github, what, { ...file, line: 12 })), [
    `${SHOP_WEB}/blob/${SHA}/e2e/evidence/bug-1/shot.png?raw=true`, `${SHOP_WEB}/commit/${SHA}`, `${SHOP_WEB}/tree/${SHA}`,
    `${SHOP_WEB}/blob/${SHA}/e2e/evidence/bug-1/shot.png#L12`]);
  const base = 'https://gitlab.com/group/sub/shop';
  assert.deepEqual(['evidence', 'commit', 'branch', 'line'].map((what) => hostLink(gitlab, what, { ...file, line: 12 })), [
    `${base}/-/raw/${SHA}/e2e/evidence/bug-1/shot.png`, `${base}/-/commit/${SHA}`, `${base}/-/tree/${SHA}`,
    `${base}/-/blob/${SHA}/e2e/evidence/bug-1/shot.png#L12`]);
});

test('each part of a link path is URI-encoded and its slashes kept: a branch with a slash, a file name with a space or a hash', () => {
  const github = originOf('https://github.com/example-org/shop.git');
  assert.equal(hostLink(github, 'branch', { at: 'feat/cart total' }), `${SHOP_WEB}/tree/feat/cart%20total`);
  assert.equal(hostLink(github, 'evidence', { at: SHA, path: 'e2e/evidence/bug 2/step #1.png' }),
    `${SHOP_WEB}/blob/${SHA}/e2e/evidence/bug%202/step%20%231.png?raw=true`);
  assert.equal(hostLink(github, 'line', { at: SHA, path: 'src/çarpım.js', line: 7 }), `${SHOP_WEB}/blob/${SHA}/src/%C3%A7arp%C4%B1m.js#L7`);
});
