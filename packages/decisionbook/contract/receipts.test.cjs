// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A look counts only where the host saw it made, and READY waits for each source the work must look in: until it answered, or the person
// said the work goes on without it. What a receipt proves is that a call answered, no more.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { paths: { hereKey } } = require('@atlasbound/kit');
const { AFFECTS, ROOT, READING, added, readOf, refusedWith, saysYes, sentBy, stateOf, unmetOf, wire } = require('./world.cjs');
const { SOURCES, HANDBOOK, FIGMA, LOOKED, UNUSED, sourcesWorld, saysHere, toolEnds } = require('./sources-world.cjs');

const DUTY = { ...HANDBOOK, when: { paths: ['src/report/**'], prefixes: ['PAY-'] } };
/** A small fix of src/report/export.js, read in session s1, in a repository whose team named `cards`, each reached here by `ways`. */
async function roundingFix({ cards = [DUTY, FIGMA], ways = { 'payments-kb': 'mcp:acme wiki' }, said = ['Our exports round to even, please fix it.'], ...rest } = {}) {
  const io = await sourcesWorld({ cards, said, files: { 'docs/rules/refunds.md': 'x' }, ...rest });
  for (const [id, via] of Object.entries(ways)) await verbs.sourcesBind(io, { rest: [id, via] });
  await handlers.recall(readOf('src/report/export.js'), io);
  const plan = { title: 'Exports round to even', why: 'a cent is lost', kind: 'refactor', success: 'half goes to even', level: 'micro',
    records: [READING, AFFECTS, { t: 'link', rel: 'plans', to: 'file:src/report/export.js', why: 'the rounding' }] };
  const res = await verbs.create(io, { rest: [wire(plan)] });
  return { io, id: res.out.id, res };
}

test('[I-51] a look that says it answered is refused until a call of its source\'s own tool answered in the plan\'s sessions', async () => {
  const { io, id } = await roundingFix();
  const [code, message] = await refusedWith(io, id, LOOKED);
  assert.deepEqual([code, message.includes('no call of a tool of the MCP server acme wiki answered in this plan\'s sessions')], ['source-not-looked', true], message);
  await toolEnds(io, 'mcp__other__search');
  await toolEnds(io, 'mcp__acme_wiki__search', { failed: true });
  await toolEnds(io, 'mcp__acme_wiki__search', { session: 'elsewhere' });
  assert.equal((await refusedWith(io, id, LOOKED))[0], 'source-not-looked', 'another server, a call that failed, a session of other work');
  assert.equal(await refusedWith(io, id, UNUSED), null, 'one that could not be used needs no receipt');
  await toolEnds(io, 'mcp__acme_wiki__search');
  assert.equal(await refusedWith(io, id, LOOKED), null);
});

test('[I-51] a look through a command, an address, a folder or the person rests on that command, fetch, file or pasted passage', async () => {
  const doors = [['cli:jira', (io) => toolEnds(io, 'Bash', { command: 'cd docs && jira issue view PAY-12 | head' }), (io) => toolEnds(io, 'Bash', { command: 'echo jira' })],
    ['url', (io) => toolEnds(io, 'WebFetch'), (io) => toolEnds(io, 'Bash', { command: 'ls' })],
    ['folder:docs/rules', (io) => handlers.recall(readOf('docs/rules/refunds.md'), io), (io) => handlers.recall(readOf('src/payments/refund.js'), io)],
    ['person', (io) => saysHere(io, 'Here it is: half to even, per line.'), (io) => saysHere(io, 'I will paste it soon.')]];
  for (const [via, looks, other] of doors) {
    const { io, id } = await roundingFix({ ways: { 'payments-kb': via } });
    const look = { ...LOOKED, ...(via === 'person' && { ref: undefined, said: 'half to even, per line' }) };
    await other(io);
    assert.equal((await refusedWith(io, id, look))[0], 'source-not-looked', via);
    await looks(io);
    assert.equal(await refusedWith(io, id, look), null, via);
  }
  const { io, id } = await roundingFix({ ways: {} });
  assert.ok((await refusedWith(io, id, LOOKED))[1].includes('atlasbound sources bind payments-kb <mcp:'), 'nothing says how it is reached here');
});

test('[I-51] a receipt holds a tool\'s name and whether it answered, once; where no source is named nothing is kept', async () => {
  const kept = (io) => io.home.list(hereKey(ROOT, 'decisionbook')).filter((name) => name.startsWith('recall-'))
    .flatMap((name) => io.home.readText(hereKey(ROOT, 'decisionbook', name)).trim().split('\n').map((line) => JSON.parse(line))).filter((row) => row.t === 'called');
  const { io } = await roundingFix({ ways: { 'payments-kb': 'cli:jira' } });
  for (const command of ['jira issue view PAY-12 --token abc', 'jira me', 'gh issue list']) await toolEnds(io, 'Bash', { command });
  await toolEnds(io, 'mcp__acme_wiki__search', { failed: true });
  assert.deepEqual(kept(io).map(({ v, at, ...row }) => [Boolean(v && at), row]), [[true, { t: 'called', tool: 'cli:jira', ok: true }], [true, { t: 'called', tool: 'mcp__acme_wiki__search', ok: false }]]);
  const { io: bare } = await roundingFix({ cards: [], ways: {} });
  await toolEnds(bare, 'mcp__acme_wiki__search');
  assert.deepEqual(kept(bare), []);
});

test('[I-51] a plan is not READY until each source its files must look in was looked in; the reply hands the look to fill in', async () => {
  const { io, id, res } = await roundingFix();
  assert.equal(stateOf(res), 'ready-source,ready-no-confirm');
  assert.ok(res.text.includes('\n  payments-kb (Payments handbook): not looked in; here: through the MCP server acme wiki\n'), res.text);
  assert.deepEqual(sentBy(res.text, `add ${id}`)[0], { t: 'research', tool: 'source', source: 'payments-kb', state: '', asked: '', answer: '', ref: '' });
  await toolEnds(io, 'mcp__acme_wiki__search');
  assert.equal(stateOf(await added(io, id, LOOKED)), 'ready-no-confirm', 'the other source is no must here');
  assert.equal(stateOf(await saysYes(io, id)), 'READY');
});

test('[I-51] a source that could not be used holds READY until the person leaves it out in words, never by their yes', async () => {
  const { io, id } = await roundingFix();
  const res = await added(io, id, UNUSED);
  assert.equal(stateOf(res), 'ready-source,ready-no-confirm');
  const ready = await verbs.ready(io, { rest: [id] });
  assert.ok(ready.text.includes('\n  payments-kb (Payments handbook): could not be used (login-needed); the person has not said that this work goes on without it\n'), ready.text);
  assert.deepEqual(sentBy(ready.text, `add ${id}`)[0], { t: 'skip', source: 'payments-kb', said: '' });
  const yes = 'Yes, go ahead with this plan as it is.';
  await saysHere(io, yes);
  const both = await added(io, id, [{ t: 'skip', source: 'payments-kb', said: yes }, { t: 'confirm', by: '', said: yes }]);
  assert.equal(stateOf(both), 'ready-source', 'the words of the yes leave no source out');
  await saysHere(io, 'Go on without the handbook, the wiki is down.');
  assert.equal(stateOf(await added(io, id, { t: 'skip', source: 'payments-kb', said: 'Go on without the handbook' })), 'READY');
});

test('[I-51] the sources a plan must look in follow its files as it grows and its message\'s ids, and never open a frozen plan', async () => {
  const { io, id, res } = await roundingFix({ cards: [{ ...DUTY, when: { paths: ['src/payments/**'] } }], ways: {} });
  assert.equal(stateOf(res), 'ready-no-confirm');
  const grown = await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/payments/refund.js', why: 'the same rounding' });
  assert.ok(stateOf(grown).includes('ready-source'), 'a file of the payments joined it');
  assert.equal(stateOf((await roundingFix({ cards: [{ ...DUTY, when: { prefixes: ['PAY-'] } }], said: ['Please do PAY-12, the rounding.'] })).res), 'ready-source,ready-no-confirm');
  const other = await roundingFix({ cards: [FIGMA], ways: {} });
  assert.equal(stateOf(await saysYes(other.io, other.id)), 'READY');
  other.io.fs.writeAtomic(SOURCES, JSON.stringify({ schema: 'decisionbook-sources/1', sources: [{ by: 'Emma', at: '2026-11-01T09:00:00.000Z', ...DUTY }] }));
  assert.deepEqual(await unmetOf(other.io, other.id), [], 'a source named after READY opens no frozen plan');
});

test('[I-51] a plan with no source it must look in counts no row of it; a sources file that does not read holds READY', async () => {
  const rowsAsked = async (cards) => (await roundingFix({ cards, ways: {} })).res.out.state.rows.asked;
  const bare = await rowsAsked([]);
  assert.deepEqual([await rowsAsked([FIGMA]), await rowsAsked([DUTY])], [bare, bare + 1]);
  const { io, id } = await roundingFix({ cards: [], ways: {} });
  io.fs.writeAtomic(SOURCES, '{');
  const ready = await verbs.ready(io, { rest: [id] });
  assert.deepEqual(ready.out.unmet.map((row) => row.code), ['sources-unreadable', 'ready-no-confirm']);
  assert.ok(ready.text.includes(`${SOURCES}: not valid JSON`), ready.text);
});
