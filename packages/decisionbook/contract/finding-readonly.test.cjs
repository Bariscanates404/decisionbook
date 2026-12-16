// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A session that loaded the contracts skill writes contract cards alone: what the two gates answer in it, beside what they answer a
// session (`other`) that never loaded it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { testing: { memoryFs } } = require('@atlasbound/kit');
const { handlers } = require('@atlasbound/decisionbook');
const { ROOT, bookWorld, begin, editEvent, ruling, skillUse, writeConfig } = require('./world.cjs');

const CARD = 'contracts/cart/read.card.json';
const DRAFT = '.atlasbound/drafts/read.card.json';
const REFUSED = ['deny', 'contract-finding-code'];

/** A world whose session s1 is finding, and each session's answers from the gates. */
async function readOnlyWorld(over = {}) {
  const io = bookWorld({ files: { 'cart/server.js': 'x\n', 'web/app.js': 'y\n', [CARD]: '{}\n' }, ...over });
  await skillUse(io, 'decisionbook-contracts');
  const at = (session) => ({
    edit: (file, tool) => handlers.preEdit({ ...editEvent(file, tool), session_id: session }, io),
    shell: (command) => handlers.preShell({ hook_event_name: 'PreToolUse', session_id: session, tool_name: 'Bash', tool_input: { command }, cwd: ROOT }, io),
  });
  return { io, finds: at('s1'), other: at('other') };
}

test('while finding, each write the gates read on a file outside the cards and the drafts is refused, and the file named', async () => {
  const { io, finds, other } = await readOnlyWorld();
  for (const tool of ['Edit', 'Write']) assert.deepEqual(ruling(await finds.edit('cart/server.js', tool)), REFUSED, tool);
  const notebook = { ...editEvent('x', 'NotebookEdit'), tool_input: { notebook_path: `${ROOT}/cart/n.ipynb` } };
  assert.deepEqual(ruling(await handlers.preEdit(notebook, io)), REFUSED);
  for (const [command, file] of [["sed -i '' s/x/y/ cart/server.js", 'cart/server.js'], ['echo x >> cart/server.js', 'cart/server.js'], ['rm cart/server.js', 'cart/server.js'],
    ['mv cart/server.js contracts/server.js', 'cart/server.js'], [`echo x > ${CARD} && echo x > new.js`, 'new.js'], ['rm -rf cart', 'cart/**'], ['rm -rf .', '**']]) {
    const said = await finds.shell(command);
    assert.deepEqual([...ruling(said), said.reason.startsWith(`DecisionBook gate: contract-finding-code: ${file}: `)], [...REFUSED, true], command);
  }
  for (const file of [CARD, DRAFT, '../beside.txt']) assert.deepEqual(await finds.edit(file, 'Write'), await other.edit(file, 'Write'), file);
  for (const command of ['git log -3', 'cat cart/server.js', `echo {} > ${CARD}`, `echo {} > ${DRAFT}`, 'rm -rf contracts/cart', 'echo x > ../beside.txt']) {
    assert.deepEqual(await finds.shell(command), await other.shell(command), command);
  }
});

test('a finding only adds to the gate: a refusal keeps its own cause, an ask becomes a refusal, and a plan opened ends it', async () => {
  const { io, finds, other } = await readOnlyWorld();
  writeConfig(io, { protect: ['cart/**'] });
  const [policy, plain] = ['.decisionbook/config.json', 'web/app.js'];
  assert.deepEqual([ruling(await finds.edit('cart/server.js')), ruling(await finds.shell('rm -rf cart'))], [['deny', 'plan-none'], ['deny', 'plan-none']]);
  assert.deepEqual([ruling(await other.edit(policy, 'Write')), ruling(await finds.edit(policy, 'Write'))], [['ask', 'policy-narrowed'], REFUSED]);
  assert.deepEqual([ruling(await other.edit(plain)), ruling(await finds.edit(plain))], [['allow', 'gate-not-protected'], REFUSED]);
  io.session = 's1'; // the session the host runs the verb in
  await begin(io);
  assert.deepEqual(ruling(await finds.edit(plain)), ['allow', 'gate-not-protected']);
});

test('where the session\'s rows do not read, the gate answers an edit as it does outside a finding', async () => {
  const home = memoryFs();
  const { finds, other } = await readOnlyWorld({ home });
  assert.deepEqual(ruling(await finds.edit('web/app.js')), REFUSED);
  home.readText = () => { throw Object.assign(new Error('EACCES'), { code: 'io-read-failed' }); };
  assert.deepEqual(await finds.edit('web/app.js'), await other.edit('web/app.js'));
});
