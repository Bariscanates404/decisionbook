// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Test only: the world a real bin runs in, seen from the test. An npm registry on this machine (loopback, nothing leaves) for the update
// notice (npm_config_registry names it; `answers`: per package name its latest version, or a status it answers instead), and every row
// of the trace files under a folder (a repository, a person's home), read line by line with no product code. And the stop of a test that
// has no home of its own.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

/** registryOnThisMachine({ [package]: version | status }) -> { url, asked: the paths asked, in order, close() }. */
async function registryOnThisMachine(answers) {
  const asked = [];
  const server = http.createServer((req, res) => {
    asked.push(req.url);
    const answer = answers[decodeURIComponent(req.url.slice(1, -'/latest'.length))];
    const found = answer === undefined ? 404 : 200;
    res.statusCode = typeof answer === 'number' ? answer : found;
    res.setHeader('content-type', 'application/json');
    res.end(typeof answer === 'string' ? JSON.stringify({ name: 'package', version: answer }) : '{"error":"Not found"}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return { url: `http://127.0.0.1:${server.address().port}`, asked, close };
}

/** traceRowsIn(root) -> the rows of the trace files in root's product store, file by file. */
function traceRowsIn(root) {
  const folder = path.join(root, '.atlasbound', 'trace');
  return fs.readdirSync(folder).flatMap((name) => fs.readFileSync(path.join(folder, name), 'utf8').split('\n').filter(Boolean)
    .map((line) => JSON.parse(line)));
}

/** Stops a test file that starts the product and was not started by the runner. The product takes a person's home from the password
 * database, which only passwd-preload.cjs answers with a test's own: without it a verb would write into the home of whoever runs this. */
function ownHomeOnly() {
  const { PASSWD_HOME } = process.env;
  if (!PASSWD_HOME || os.userInfo().homedir !== PASSWD_HOME) throw new Error('these tests run only in the test runner\'s own home: kit/tools/run-tests.cjs');
}

module.exports = { ownHomeOnly, registryOnThisMachine, traceRowsIn };
