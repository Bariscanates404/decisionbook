// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A look in a source the team named is a record of the plan: what it answered, or that it could not be used, which the person hears in
// the same breath as the questions; the work goes on without it only on their own word for that source.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs } = require('@atlasbound/decisionbook');
const { PERSON, begin, added, refusedWith, planRecords, saysYes, stateOf, wire } = require('./world.cjs');
const { HANDBOOK, FIGMA, LOOKED, UNUSED, sourcesWorld, saysHere, toolEnds } = require('./sources-world.cjs');

const CARDS = [{ ...HANDBOOK, setup: 'ask Emma for a Confluence seat' }, FIGMA];
/** A plan of session s1 in a repository that names two sources. */
async function namedPlan(over = {}) {
  const io = await sourcesWorld({ cards: CARDS, said: ['Make our refunds round half to even.'], ...over });
  await verbs.sourcesBind(io, { rest: ['payments-kb', 'mcp:acme wiki'] });
  await toolEnds(io, 'mcp__acme_wiki__search');
  return { io, id: await begin(io, { level: 'micro' }) };
}
const lastRecord = (io, id) => ({ ...planRecords(io, id).at(-1), at: undefined });

test('[I-51] a look that answered is kept with its item, shown, and handed to the next session; it is no reading of the code', async () => {
  const { io, id } = await namedPlan();
  await added(io, id, { ...LOOKED, settles: 'refund.rounding' });
  assert.deepEqual(lastRecord(io, id), { ...LOOKED, settles: 'refund.rounding', at: undefined });
  assert.ok((await verbs.show(io, { rest: [id, 'sources'] })).text.includes('\nsource payments-kb found: how a refund rounds -> half to even, per line (https://acme.example/wiki/refunds#rounding)\n'));
  assert.ok((await verbs.show(io, { rest: [id, 'research'] })).out.research.every((row) => row.tool !== 'source'));
  await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/report/export.js', why: 'the rounding' });
  assert.equal(stateOf(await saysYes(io, id)), 'READY');
  assert.ok((await verbs.resume(io, { rest: [] })).text.includes('\n- half to even, per line (payments-kb, https://acme.example/wiki/refunds#rounding)\n'));
  io.state.branch = 'other';
  const alone = await verbs.create(io, { rest: [wire({ title: 'Refunds round', why: 'a cent', kind: 'refactor', level: 'micro', records: [LOOKED] })] }).then(() => null, (err) => err.code);
  assert.equal(alone, 'research-first', 'a plan still begins with what was read here');
});

test('[I-51] a look that lacks what its state says, names no source of the team or settles on a doubt is refused', async () => {
  const { io, id } = await namedPlan();
  const rows = [[{ ref: undefined }, 'look-short', 'payments-kb, state found: ref missing'], [{ state: 'empty', answer: undefined }, 'look-short', 'state empty: answer missing'],
    [{ state: 'denied' }, 'look-short', 'state denied: observed missing'], [{ state: 'seen' }, 'record-invalid', 'Look.state is not one of found, empty, stale, conflict, login-needed'],
    [{ source: 'old-wiki' }, 'source-unknown', 'old-wiki (here: payments-kb, checkout-design)'], [{ state: 'stale', settles: 'refund.rounding' }, 'look-unsettled', 'ask the person with what each says']];
  for (const [over, code, says] of rows) {
    const [refused, message] = await refusedWith(io, id, { ...LOOKED, ...over });
    assert.equal(refused, code, message);
    assert.ok(message.includes(says), message);
  }
  assert.equal(await refusedWith(io, id, { ...LOOKED, state: 'empty', ref: undefined }), null, 'nothing found cites no item');
});

test('[I-51] a source that could not be used hands the AI the sentence for the person, with the way to get access', async () => {
  const { io, id } = await namedPlan();
  const { text } = await added(io, id, [UNUSED, { ...UNUSED, source: 'checkout-design', state: 'not-set-up', observed: 'no Figma tool here' }]);
  assert.ok(text.includes('\nSay this to the person, in their language, in the message where you ask your questions, never hidden in a list: "I could not use Payments handbook in this research: '
    + 'I am not logged in there, or the login ran out. Can you log in again, or renew its token? For access: ask Emma for a Confluence seat. Say \'try again\' once it works, or tell me to go on without it."\n'), text);
  assert.ok(text.includes('"I could not use Checkout screens in this research: it is not set up on this machine. Can you set it up here? Say \'try again\' once it works'), text);
  assert.ok((await verbs.show(io, { rest: [id, 'sources'] })).text.includes('\nsource payments-kb login-needed: 401 from the wiki\n'));
});

test('[I-51] the work goes on without a source on the person\'s own word for it, typed after they could hear of it', async () => {
  const { io, id } = await namedPlan({ said: ['Go on without the handbook if it is down.'] });
  const skip = (said) => ({ t: 'skip', source: 'payments-kb', by: '', said });
  const code = async (record) => (await refusedWith(io, id, record))?.[0] ?? null;
  assert.equal(await code(skip('Go on without the handbook if it is down.')), 'skip-unasked', 'nothing says it could not be used');
  await added(io, id, UNUSED);
  assert.equal(await code(skip('Go on without the handbook if it is down.')), 'skip-not-said', 'typed before the record');
  await saysHere(io, 'Yes, go ahead.');
  assert.equal(await code(skip('Yes, go ahead.')), 'skip-not-said', 'a yes says nothing of the source');
  assert.equal(await code(skip('The handbook is not needed.')), 'skip-not-said', 'words they never typed');
  await saysHere(io, 'The wiki is down today. Go on without it.');
  assert.equal(stateOf(await added(io, id, skip('go on without it'))).includes('skip'), false);
  assert.deepEqual(lastRecord(io, id), { t: 'skip', source: 'payments-kb', by: PERSON, said: 'Go on without it.', at: undefined });
  assert.ok((await verbs.show(io, { rest: [id, 'sources'] })).text.includes('\nsource payments-kb left out by Amy: "Go on without it."\n'));
});
