// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What `protect` offers of a repository's tracked files (core/protect): the narrowest folders that hold its code, and by name what
// matters and is not offered.
const test = require('node:test');
const assert = require('node:assert/strict');
const { candidatesOf } = require('../../core/protect.cjs');
const { globCovers } = require('../../base/glob.cjs');

const globs = (files) => candidatesOf(files).candidates.map((one) => one.glob);
const left = (files, held) => candidatesOf(files, held).leftOut.map((one) => one.glob);
const SHOP = ['src/README.md', 'src/cart.js', 'src/api/orders.js', 'src/api/users.js', 'index.js', 'deploy.sh', 'Jenkinsfile', 'docker-compose.yml', 'nginx/site.conf',
  '.claude/rules/style.md', '.claude/rules/naming.md', '.claude/commands/review.md', '.claude/workflows/nightly.js', '.github/workflows/checks.yml',
  '.circleci/config.yml', 'guides/intro.md', 'guides/setup.md', 'guides/faq.md', 'guides/tools/build-index.py', 'ci/stages/build.groovy', 'ci/stages/release.groovy',
  'notes/checkout-test/manual.md', 'notes/checkout-test/requirements.md', 'tests/README.md', 'tests/cart.test.js', 'tests/orders.test.js', 'tests/input.txt',
  'tests/fixtures/users.json', 'package.json', 'README.md'];

test('a whole repository: the folders of its code with how many files each covers, and by name what is left out', () => {
  const { candidates, leftOut } = candidatesOf(SHOP);
  assert.deepEqual(candidates.map(({ glob, files, total }) => [glob, files, total]),
    [['ci/**', 2, 2], ['guides/tools/**', 1, 1], ['index.js', 1, 1], ['src/**', 3, 4], ['tests/**', 3, 5]]);
  assert.deepEqual(leftOut, [{ glob: '.circleci/**', why: 'pipeline' }, { glob: '.claude/workflows/**', why: 'tool' }, { glob: '.github/workflows/**', why: 'pipeline' },
    { glob: 'deploy.sh', why: 'root' }, { glob: 'docker-compose.yml', why: 'pipeline' }, { glob: 'Jenkinsfile', why: 'pipeline' }, { glob: 'nginx/**', why: 'pipeline' }]);
});

test('a few scripts do not offer a tool\'s own folder: the folder that holds them is named as left out', () => {
  const files = ['.claude/rules/style.md', '.claude/rules/naming.md', '.claude/workflows/nightly.js', 'src/cart.js'];
  assert.deepEqual([globs(files), left(files)], [['src/**'], ['.claude/workflows/**']]);
  assert.deepEqual(left(['.tool/run.js', '.tool/lib/a.js', '.tool/lib/deep/b.js']), ['.tool/lib/**', '.tool/run.js'],
    'a script beside the tool\'s settings is named alone, and a folder inside a named one is not named again');
});

test('where prose outnumbers code only the folder or the file that holds the code is offered', () => {
  assert.deepEqual(globs(['guides/intro.md', 'guides/setup.md', 'guides/faq.md', 'guides/tools/build-index.py']), ['guides/tools/**']);
  assert.deepEqual(globs(['guides/intro.md', 'guides/setup.md', 'guides/faq.md', 'guides/build.py', 'guides/build.test.js']), ['guides/build.py', 'guides/build.test.js']);
  assert.deepEqual(globs(['guides/a/1.md', 'guides/a/2.md', 'guides/a/x/run.py', 'guides/b/3.md']), ['guides/a/x/**'], 'split again inside a folder of prose');
  assert.deepEqual(globs(['guides/intro.md', 'guides/build.py']), ['guides/**'], 'as much code as prose is no folder of prose');
});

test('more than three loose code files in a folder of prose are one row per ending, which holds a later file too', () => {
  const prose = Array.from({ length: 9 }, (_, i) => `notes/${i}.md`);
  const three = ['notes/a.py', 'notes/b.py', 'notes/c.js'];
  assert.deepEqual(globs([...prose, ...three]), ['notes/a.py', 'notes/b.py', 'notes/c.js'], 'up to three stay named one by one');
  const { candidates } = candidatesOf([...prose, ...three, 'notes/c.test.js', 'notes/jest.config.js', 'notes/deep/d.py', 'notes/deep/e.md']);
  assert.deepEqual(candidates, [{ glob: 'notes/*.js', files: 2, testFiles: 1, total: 3 }, { glob: 'notes/*.py', files: 2, testFiles: 0, total: 2 },
    { glob: 'notes/deep/**', files: 1, testFiles: 0, total: 2 }]);
  assert.deepEqual([globCovers('notes/*.py', 'notes/new.py'), globCovers('notes/*.py', 'notes/deep/d.py')], [true, false], 'the folder\'s own files, a new one too, no deeper one');
  assert.deepEqual(globs([...prose.map((key) => `x/tests/${key}`), ...['a', 'b', 'c', 'd'].map((name) => `x/tests/notes/${name}`)]),
    ['a', 'b', 'c', 'd'].map((name) => `x/tests/notes/${name}`), 'a file with no ending has no row to share');
});

test('a source folder with one README stays whole', () => {
  assert.deepEqual(globs(['src/README.md', 'src/cart.js', 'src/api/orders.js']), ['src/**']);
});

test('what runs the checks, the releases and the servers, and a loose script at the root, are named and never chosen', () => {
  const files = ['src/cart.js', '.github/workflows/checks.yml', '.circleci/config.yml', 'Jenkinsfile', 'docker-compose.yml', 'nginx/site.conf', 'deploy.sh'];
  assert.deepEqual(globs(files), ['src/**']);
  assert.deepEqual(new Set(left(files)), new Set(['.github/workflows/**', '.circleci/**', 'Jenkinsfile', 'docker-compose.yml', 'nginx/**', 'deploy.sh']));
  const more = ['.gitlab-ci.yml', '.travis.yml', 'azure-pipelines.yml', 'Dockerfile', 'Dockerfile.dev', 'compose.prod.yaml', 'infra/docker-compose-dev.yml', 'infra/nginx/site.conf',
    '.github/actions/setup/action.yml'];
  assert.deepEqual(new Set(left(more)), new Set([...more.slice(0, 7), 'infra/nginx/**', '.github/actions/**']));
});

test('the scripts of the tool folders whose files are settings are named too, their settings never', () => {
  assert.deepEqual(left(['.github/scripts/deploy.sh', '.github/scripts/lib/a.js', '.github/ISSUE_TEMPLATE/bug.yml', '.github/dependabot.yml', '.github/CONTRIBUTING.md',
    '.husky/pre-commit', '.vscode/run.js', '.vscode/settings.json', '.devcontainer/on-create.sh', '.devcontainer/devcontainer.json', '.gitlab/ci/build.sh',
    '.gitlab/issue_templates/bug.md', '.clj-kondo/hooks/fire.clj', '.editorconfig']),
  ['.devcontainer/on-create.sh', '.github/scripts/**', '.gitlab/ci/**', '.husky/**', '.vscode/run.js']);
  assert.deepEqual(left(['.github/actions/setup/index.js', '.github/actions/setup/action.yml']), ['.github/actions/**'], 'an action is named by its folder, its code with it');
  assert.deepEqual(left(['Makefile', 'cloudbuild.yaml', 'infra/cloudbuild.prod.yml', 'src/Makefile', 'src/a.js']), ['cloudbuild.yaml', 'infra/cloudbuild.prod.yml', 'Makefile']);
});

test('what is no part of the project\'s own pipeline is not named: an example, a fixture, prose, a covered file', () => {
  const files = ['src/Dockerfile', 'src/cart.js', 'examples/shop/docker-compose.yml', 'docs/Dockerfile', 'tests/fixtures/Jenkinsfile', 'nginx/README.md', 'src/compose.js',
    'composer.json', 'compose.md', 'vendor/x/Dockerfile'];
  assert.deepEqual(left(files), []);
});

test('nothing left out, nothing said', () => {
  assert.deepEqual(left(['src/cart.js', 'README.md']), []);
  assert.deepEqual(left(['deploy.sh', 'src/a.js', '.github/workflows/a.yml'], ['deploy.sh', '.github/**']), [], 'a path protected already is not left out');
});

test('a folder of Groovy build steps is offered as code', () => {
  assert.deepEqual(globs(['ci/stages/build.groovy']), ['ci/**']);
});

test('a row says how many files its glob covers', () => {
  const [row] = candidatesOf(['tests/cart.test.js', 'tests/fixtures/users.json', 'tests/fixtures/orders.json']).candidates;
  assert.deepEqual([row.files, row.testFiles, row.total], [1, 1, 3]);
});
