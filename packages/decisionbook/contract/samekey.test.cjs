// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Two plans of one copy and one key: a person's decision a plan writes under a key another plan's standing person line holds, on files
// that meet, with another value, is refused until it names that line (replaced or kept), so the write never makes the conflict that
// only a merge may make. Another matter takes a key of its own and passes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs } = require('@atlasbound/decisionbook');
const { bookWorld, writeConfig, begin, added, readFor } = require('./world.cjs');

const FILE = 'src/stock.js';
const KEY = 'plan.assumptions';
const stockAsk = (decides = KEY) => ({ t: 'question', q: 'Q1', text: 'Do the assumptions hold?', decides, whyNotCode: 'intent',
  proposal: 'as written', blocking: true });
const laterAsk = () => stockAsk('refund.release'); // a later plan asks of its own matter; its answer about the old key is the slip
const assumptionSaid = (value, words, more = {}) => ({ t: 'decision', key: KEY, value, why: 'their words', whose: 'person', said: words,
  answers: 'Q1', effect: [`file:${FILE}`], ...more });
const stockPlan = async (io, title, records) => {
  const id = await begin(io, { title, level: 'micro' });
  await readFor(io, id, [FILE], 's0');
  await added(io, id, [{ t: 'research', tool: 'read', asked: 'stock', answer: 'reserve on payment', source: `${FILE}:1` },
    { t: 'link', rel: 'plans', to: `file:${FILE}`, why: 'the stock' }, ...records]);
  return id;
};
const writeRefusal = (promise) => promise.then(() => null, (err) => err.message);

test('a person\'s decision under a key another plan\'s person line holds, with another value, names that line or is refused', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n' }, branch: 'main' });
  writeConfig(io, { protect: ['src/**'] });
  const first = await stockPlan(io, 'Reserve stock at payment', [stockAsk(),
    assumptionSaid('Stock is reserved when the payment completes', 'Yes, at payment.'), { t: 'confirm', by: 'Amy', said: 'yes' }]);
  const ref = `${first}/${KEY}`;
  const second = await stockPlan(io, 'Release stock on refund', [laterAsk()]);
  const unnamed = await writeRefusal(added(io, second, assumptionSaid('Your assumptions are fine', 'Your assumptions are fine.')));
  assert.ok(unnamed && unnamed.startsWith('decision-unnamed: nothing written:') && unnamed.includes(ref), unnamed);
  assert.ok(unnamed.includes('another matter than that decision takes a key of its own'), unnamed);
  const changed = { ...assumptionSaid('Reserved at payment, released on refund', 'Change it.'), supersedes: [ref] };
  assert.equal(await writeRefusal(added(io, second, changed)), null);
  await added(io, second, { t: 'confirm', by: 'Amy', said: 'yes' }); // READY: its line holds now
  assert.ok(!(await verbs.show(io, { rest: [second, 'decisions'] })).text.includes('CONFLICT'));
  const third = await stockPlan(io, 'Count stock nightly', [stockAsk('stock.count')]);
  assert.equal(await writeRefusal(added(io, third, assumptionSaid('Reserved at payment, released on refund', 'Same as now.'))), null, 'the same value');
});

test('another matter under a key of its own passes, and keeping the other plan\'s line passes with its value', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n' }, branch: 'main' });
  writeConfig(io, { protect: ['src/**'] });
  const first = await stockPlan(io, 'Reserve stock at payment', [stockAsk(), assumptionSaid('Reserved at payment', 'Yes.'),
    { t: 'confirm', by: 'Amy', said: 'yes' }]);
  const second = await stockPlan(io, 'Release stock on refund', [laterAsk()]);
  assert.equal(await writeRefusal(added(io, second, { ...assumptionSaid('Released on a whole refund', 'Yes.'), key: 'refund.release' })), null);
  const third = await stockPlan(io, 'Count stock nightly', [stockAsk('stock.count')]);
  assert.equal(await writeRefusal(added(io, third, { ...assumptionSaid('Reserved at payment', 'Keep it.'), keeps: [`${first}/${KEY}`] })), null);
});
