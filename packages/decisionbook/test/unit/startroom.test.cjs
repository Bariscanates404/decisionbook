// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a session's start leaves out where its room is short: never the plan's head, and never an open item in silence.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startText } = require('../../core/text/start.cjs');
const { openLines, NONE } = require('../../core/text/open.cjs');
const { readWeb } = require('../../steps/store.cjs');
const { READING, bookWorld, begin, added } = require('../../contract/world.cjs');

test('a start in a short room keeps the plan\'s head and its open item whole; an item over half the room is pointed at', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  const read = Array.from({ length: 12 }, (_, i) => ({ ...READING, asked: `part ${i} of the export`,
    answer: `part ${i} holds ${'a row of the report and what stands around it, '.repeat(3)}` }));
  const id = await begin(io, { level: 'micro', records: [...read, { t: 'link', rel: 'plans', to: 'file:src/report/export.js', why: 'the export' }] });
  await added(io, id, { t: 'confirm', by: 'Amy', said: 'yes, go ahead' });
  const view = readWeb(io).views.find((one) => one.id === id);
  assert.equal(view.state, 'ready');
  const items = { ...NONE, lost: [{ plan: 'p-lost', key: 'footer', value: 'grey', now: 'navy', by: 'Bob', files: ['src/page.js'], ref: 'p-new/footer' }] };
  const [item] = openLines(items);
  const said = (max) => startText(view, 'feat/export', { max, items }).split('\n');
  const whole = said(1e6);
  const room = Buffer.byteLength(whole.join('\n')) - 1000;
  const short = said(room);
  assert.ok(short.length < whole.length && Buffer.byteLength(short.join('\n')) <= room, short.join('\n'));
  assert.deepEqual([short[0], short.includes(item)], [whole[0], true], 'its findings give way, the head and the item do not');
  const tight = said(Buffer.byteLength(item) * 2 - 2);
  assert.deepEqual([tight[0], tight.includes(item), tight.at(-1)], [whole[0], false, '+1 more: atlasbound decisionbook inbox --json'], tight.join('\n'));
});
