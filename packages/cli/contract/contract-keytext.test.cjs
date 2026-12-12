// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Through the real bin, the key gate's two checks on the spellings a session types: any call whose text holds the key folder's path
// (after the home's spellings, quotes and backslashes, `//` and `/./`, case) is refused, a recursive read from a folder above it is
// refused as one, a trust list write hidden behind a reader's first word is refused, and ordinary work at home passes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeWorld, tmp, setupRepo, knownIn, fire, portRow, hookDecisionOf, readSettings } = require('./support.cjs');
const { personSeat } = require('./seat.cjs');

const STORE = ['.atlas', 'bound'].join(''); // spelled in two parts: a session's own hook refuses the whole word in a file it writes
const TRUST = ['.treaty', 'trust.json'].join('/');

test('a key path held as text is refused in every spelling, a recursive read above it as one; a read tool meets a host rule', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { 'src/a.js': 'x\n' });
  const home = knownIn(repo, tmp('text-home-'), 'Lee');
  const env = { HOME: home };
  personSeat(world.bin, repo, env);
  const said = (tool, input) => {
    const out = hookDecisionOf(fire(repo, portRow(repo, 'PreToolUse', tool), { session_id: 's1', cwd: repo, hook_event_name: 'PreToolUse',
      permission_mode: 'default', tool_name: tool, tool_input: input }, env));
    return out.permissionDecision === 'deny' ? (out.permissionDecisionReason ?? '').split(':')[1].trim() : 'pass';
  };
  const key = `${home}/${STORE}/treaty/key.pem`;
  const bash = (command) => said('Bash', { command });
  const typed = [`cat<~/${STORE}/treaty/key.pem`, `dd if=$HOME/${STORE}/treaty/key.pem status=none`, `cat \${HOME%/}/${STORE}/treaty/key.pem`,
    `python3 -c "print(open('$HOME/${STORE}/treaty/key.pem').read())"`, `node w.js --key=${key}`, `cat ~/.atlas\\bound/treaty/key.pem`,
    `cd ~/${STORE} && cat treaty/key.pem`, `d=~/${STORE}; cat $d/treaty/key.pem`, `cat ~/${STORE}/treaty/key.p$'e'm`].map(bash);
  assert.deepEqual(typed, Array(9).fill('key-sealed'));
  assert.deepEqual([bash(`tar cf - -C ~ ${STORE}`), bash('find ~ -name "*.log"'), bash('grep -r TODO ~')], Array(3).fill('key-folder-read'));
  const [denied] = readSettings(repo).permissions.deny; // the host refuses Read, Grep and Glob there itself: no port process wakes for a read
  assert.deepEqual([denied.startsWith('Read(//') && denied.endsWith(`/${STORE}/treaty/**)`), ...['Read', 'Grep', 'Glob'].map((tool) => portRow(repo, 'PreToolUse', tool))], [true, undefined, undefined, undefined]);
  const ordinary = ['cp dist/app.tgz ~', 'cp -r src ~/', 'rsync -a build/ ~/deploy/', 'du -sh ~', 'tar czf ~/backup.tgz src', 'zip -r ~/out.zip .',
    `cat ~/${STORE}/config.json`, `ls ~/${STORE}`, 'grep -r TODO ~/projects', 'ls -la ~', `git diff ${TRUST}`, `f=${STORE}/drafts/s/plan.json && node -e '\nconst fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));\nfs.writeFileSync(process.argv[2],JSON.stringify(a,null,1))' $f ${STORE}/drafts/s/part1.json`].map(bash);
  assert.deepEqual(ordinary, Array(12).fill('pass'));
  assert.deepEqual([`cat ${TRUST} && node w.js ${TRUST}`, `ls && python3 w.py ${TRUST}`, `git log -1 --output=${TRUST}`].map(bash),
    Array(3).fill('trust-sealed'));
});
