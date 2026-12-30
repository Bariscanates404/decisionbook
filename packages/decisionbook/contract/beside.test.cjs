// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// An add-on that holds other people's plans is asked which open ones touch the files of a plan (`plansBeside`, package.json `needs`), once
// the plan is written: its lines are shown as they are, and with no such add-on nothing is asked or said.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, reader } = require('@atlasbound/decisionbook');
const { READING, bookWorld } = require('./world.cjs');

const NOTICE = 'Add-on: another open plan touches these files.';
const linkTo = (file) => ({ t: 'link', rel: 'plans', to: `file:${file}`, why: 'the rule' });
const planOn = (title, file) => ({ rest: [JSON.stringify({ title, why: 'the shop asks', success: 'a rule holds', kind: 'refactor', level: 'micro',
  records: [READING, linkTo(file)] })] });

test('a write that first names a file asks once what other open plans touch it, after the plan is stored, and shows the answer', async () => {
  const io = bookWorld({ files: { 'src/a.js': 'a\n', 'src/b.js': 'b\n' } });
  const alone = (await verbs.create(io, planOn('Alone', 'src/a.js'))).out;
  assert.deepEqual(alone.beside, []);
  const asked = [];
  const begun = [];
  const told = { ...io, plansBeside: async () => {
    begun.push(asked.length);
    return async ({ plan, ...rest }) => {
      asked.push({ ...rest, stored: io.fs.exists(`${reader.dir}/${plan}.jsonl`) });
      return [NOTICE];
    };
  } };
  const { out, text } = await verbs.create(told, planOn('Beside', 'src/a.js'));
  assert.ok(out.code === 'plan-created' && text.split('\n').includes(NOTICE), text);
  const add = async (...records) => (await verbs.add(told, { rest: [out.id, JSON.stringify(records)] })).text.includes(NOTICE);
  assert.deepEqual([await add({ t: 'note', text: 'no file' }), await add(linkTo('src/b.js'))], [false, true]);
  assert.deepEqual(asked, [['src/a.js', [alone.id]], ['src/b.js', [alone.id, out.id]]].map(([file, open]) => ({ files: [file], open, ended: [], stored: true })));
  assert.deepEqual(begun, [0, 1], 'begun only by a write that names a file');
  assert.deepEqual((await verbs.create({ ...io, plansBeside: async () => null }, planOn('Off', 'src/a.js'))).out.beside, []);
});
