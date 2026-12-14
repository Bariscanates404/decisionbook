// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The files a confirmation covers by the runner a bound command starts with, after any NAME=value words and `env`: its own config
// at the root (.npmrc, GNUmakefile) and the conftest.py files up the test's path, every name the table lists whether there or not (one
// absent is signed as absent); and the one-liners that cannot fail, warned.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boundFilesOf, cannotFail } = require('../../core/contractconfirm.cjs');

test('a runner\'s own config and the files it reads up the test\'s path are covered, behind NAME=value and env', () => {
  assert.deepEqual(boundFilesOf({ file: 'test/x.test.js', command: 'NODE_ENV=test npm test -- test/x.test.js' }),
    ['test/x.test.js', 'package.json', '.npmrc', 'package-lock.json', 'npm-shrinkwrap.json']);
  assert.deepEqual(boundFilesOf({ file: 'tests/unit/a_test.py', command: 'env CI=1 pytest tests/unit/a_test.py' }),
    ['tests/unit/a_test.py', 'pyproject.toml', 'setup.cfg', 'pytest.ini', 'tox.ini', 'conftest.py', 'tests/unit/conftest.py', 'tests/conftest.py']);
  assert.deepEqual(boundFilesOf({ file: 't/a.test.js', command: 'env -i -u HOME -C . CI=1 node t/a.test.js' }).slice(0, 2), ['t/a.test.js', 'package.json']);
  assert.deepEqual(boundFilesOf({ file: 'x.mk', command: 'make -s x.mk' }), ['x.mk', 'GNUmakefile', 'makefile', 'Makefile']);
  assert.deepEqual(boundFilesOf({ file: 't.sh', command: 'uv run t.sh' }), ['t.sh'], 'a runner not listed: the person names its files');
});

test('a one-liner that runs no file, and the old leads and endings, are warned; a runner is not', () => {
  assert.deepEqual(['env -i CI=1 true test/x.js', 'env -u CI node --test test/x.js'].map((command) => cannotFail(command)), [true, false], 'env\'s own options are no runner');
  assert.deepEqual(['node -e 0 test/x.js', 'python3 -c pass test/x.py', 'X=1 true test/x.js', 'node --test test/x.js || true',
    'node --test test/x.js', 'NODE_ENV=test npm test -- test/x.js'].map((command) => cannotFail(command)), [true, true, true, true, false, false]);
});
