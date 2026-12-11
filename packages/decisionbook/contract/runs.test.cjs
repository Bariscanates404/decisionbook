// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a run of a method leaves in the trace (ADR I-45): the flow rows name a built-in by its id and a company's own method as
// method-custom with the closed words of its blocks, never its id, title or about; the tokens the plan's sessions spent are counts kept
// at each turn's end, its planning apart from its building, and the close says it is done.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handlers } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, writeConfig, stepRows, closeAnswer, keptFinding, committedAs } = require('./world.cjs');
const { SPEC, HOME: E2E_HOME, e2eWorld, e2ePlan, READY_E2E, thrice, ASSERT, KEPT, e2eAnswer } = require('./e2e-world.cjs');

const HOME = '/home/amy';
const OWN = `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'acme-payments-tdd', title: 'Acme payments TDD', extends: 'standard',
  about: 'The Acme payments team works so.', tests: { mode: 'written' }, done: { proof: 'none', also: ['npm run lint'] } })}\n`;
const turn = (at, input) => JSON.stringify({ type: 'assistant', timestamp: at, message: { model: 'claude-sonnet-5-5',
  usage: { input_tokens: input, output_tokens: 10, cache_read_input_tokens: 100, cache_creation_input_tokens: 1 }, content: [] } });

test('[I-45] a run leaves its method as closed words and its tokens as counts; a company\'s method name never', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', '.decisionbook/methods/acme.json': OWN } });
  io.env = { userHome: () => HOME };
  writeConfig(io, { protect: ['src/**'], method: { default: 'acme-payments-tdd' } });
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  io.home.writeAtomic('t/s1.jsonl', `${[turn('2026-11-02T07:00:00.000Z', 1000), turn('2026-11-02T07:01:00.000Z', 500)].join('\n')}\n`);
  const stop = { hook_event_name: 'Stop', session_id: 's1', transcript_path: `${HOME}/t/s1.jsonl` };
  await handlers.stop(stop, io);
  await handlers.stop(stop, io); // the same rows again: counted once
  io.fs.writeAtomic('src/report/export.js', 'b\n');
  io.state.commits = [{ sha: 'c1', subject: 'Report export is slow', body: '', files: ['src/report/export.js'], after: 'h0' }];
  assert.equal(await closeAnswer(io, id), null);
  const [ready, closed] = stepRows(io, 'plan.flow');
  assert.deepEqual(Object.keys(ready.codes).sort(), ['block-carry-shapes', 'block-carry-task', 'block-done-also', 'block-tests-written',
    'flow-ready', 'method-custom'], 'the closed words of its blocks, and nothing else');
  assert.deepEqual([closed.n.in, closed.n.out, closed.n.cache_read, closed.n.cache_write, closed.n.done], [1500, 20, 200, 2, 1]);
  assert.doesNotMatch(io.fs.readText('.atlasbound/trace/r1.ndjson'), /acme|Acme/u, 'no word of the method\'s own name or text');
});

// a transcript row of `model` whose usage is `usage` (input, output, cache read, cache write, the hour-kept writes), `extra` its other
// usage words; `side` marks a review agent's own row
const usageRow = (at, model, [input, output, read, write, hour], { side = false, ...extra } = {}) => JSON.stringify({ type: 'assistant', timestamp: at,
  ...(side && { isSidechain: true, agentId: 'a1' }), message: { model, content: [], usage: { input_tokens: input, output_tokens: output,
    cache_read_input_tokens: read, cache_creation_input_tokens: write, cache_creation: { ephemeral_1h_input_tokens: hour }, ...extra } } });
const builtWorld = async (rows, review) => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' } });
  io.env = { userHome: () => HOME };
  writeConfig(io, { protect: ['src/**'], method: { default: 'standard' } });
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  io.home.writeAtomic('t/s1.jsonl', `${rows.join('\n')}\n`);
  await handlers.stop({ hook_event_name: 'Stop', session_id: 's1', transcript_path: `${HOME}/t/s1.jsonl` }, io);
  io.home.writeAtomic('t/agent-a1.jsonl', `${review.join('\n')}\n`);
  await handlers.reviewStop({ hook_event_name: 'SubagentStop', session_id: 's1', agent_type: 'decisionbook-review',
    agent_transcript_path: `${HOME}/t/agent-a1.jsonl`, last_assistant_message: 'VERDICT: PASS' }, io);
  io.fs.writeAtomic('src/report/export.js', 'b\n');
  // the work and the plan's own record in one commit, as a person commits them: only the work's lines count
  io.state.commits = [{ sha: 'c1', subject: 'Report export is slow', body: '', files: ['src/report/export.js', `.decisionbook/${id}.jsonl`],
    lines: { 'src/report/export.js': [12, 3], [`.decisionbook/${id}.jsonl`]: [17, 0] }, after: 'h0' }];
  assert.equal(await closeAnswer(io, id), null);
  return stepRows(io, 'plan.flow').at(-1).n;
};

test('[I-45] a run\'s cost at list price with its review\'s, and its commits\' lines; a turn with no price: cost unmeasured', async () => {
  // opus 5.5: 100k in x $4 + 20k out x $20 + 1M cache reads x $0.20 + 50k hour-kept writes x $8 = $1.40; the review agent on sonnet 5.5: $0.03
  const closed = await builtWorld([usageRow('2026-11-02T07:00:00.000Z', 'claude-opus-5-5', [100000, 20000, 1000000, 50000, 50000])],
    [usageRow('2026-11-02T08:00:00.000Z', 'claude-sonnet-5-5', [10000, 1000, 0, 0, 0], { side: true })]);
  assert.deepEqual([closed.cents, closed.in, closed.out, closed.added, closed.removed], [143, 110000, 21000, 12, 3]);
  const unpriced = await builtWorld([usageRow('2026-11-02T07:00:00.000Z', 'claude-opus-5-5', [100000, 20000, 0, 0, 0]),
    usageRow('2026-11-02T07:01:00.000Z', 'claude-sonnet-5-5', [1000, 10, 0, 0, 0], { speed: 'fast' })], []);
  assert.deepEqual([unpriced.cents, unpriced.in], [undefined, 101000], 'a fast turn of a model with no fast price: not measured, never 0');
});

test('[I-45] a review agent\'s run leaves its numbers by its step; the close sums the plan\'s review runs by its method', async () => {
  // a company's own method that writes end-to-end tests: the e2e method's blocks under its own id, its bug hunt among them
  const hunted = { schema: 'decisionbook-method/1', id: 'hunted', title: 'Hunted', extends: 'e2e' };
  const io = e2eWorld({ default: 'hunted' }, { '.decisionbook/methods/hunted.json': `${JSON.stringify(hunted)}\n` });
  const id = await e2ePlan(io, READY_E2E);
  committedAs(io, 'c1', 'test.cart\n', SPEC);
  await thrice(io);
  const hunt = async (file, at, message) => {
    const row = JSON.parse(usageRow(at, 'claude-sonnet-5-5', [10000, 1000, 0, 0, 0], { side: true }));
    row.message.content = [{ type: 'tool_use', name: 'Skill', input: { skill: 'decisionbook-hunt' } }]; // the hunt's skill, loaded
    io.home.writeAtomic(`t/${file}`, `${JSON.stringify(row)}\n`);
    await handlers.reviewStop({ hook_event_name: 'SubagentStop', session_id: 's1', agent_type: 'decisionbook-bug-hunt',
      agent_transcript_path: `${E2E_HOME}/t/${file}`, last_assistant_message: message }, io);
  };
  // each finding is its plan's bug record: an answer naming none is refused and leaves no run of the step
  const [crash, kept] = [await keptFinding(io, id), await keptFinding(io, id, 'The export keeps a leading blank')];
  await hunt('agent-h1.jsonl', '2026-11-02T05:50:00.000Z', e2eAnswer([ASSERT(), ...KEPT], { lenses: { edges: 2 }, findings: [
    `IMPORTANT | product-bug | crash | src/report/export.js:1 | cli:node bin/report.js export | "" -> TypeError | node -e x => TypeError browser-none ${crash} | edges | reproduced`,
    `MINOR | product-bug | wrong-result | src/report/export.js:1 | from:src/report/run.js:4 | " a" -> "a" kept | not run browser-none ${kept} | edges | blocked: no second account in this world`] }));
  await hunt('agent-h2.jsonl', '2026-11-02T05:55:00.000Z', e2eAnswer([ASSERT(), ...KEPT]));
  // sonnet 5.5: 10k in x $2 + 1k out x $10 = $0.03 a run
  assert.deepEqual(stepRows(io, 'decisionbook.review').map(({ codes, n }) => [Object.keys(codes).filter((c) => c.startsWith('step-')),
    n.passed, n.important, n.minor, n.round, n.seconds, n.in, n.out, n.cents]),
  [[['step-bug-hunt'], 0, 1, 1, 1, 600, 10000, 1000, 3], [['step-bug-hunt'], 1, 0, 0, 2, 300, 10000, 1000, 3]]);
  assert.equal(await closeAnswer(io, id), null);
  const closed = stepRows(io, 'plan.flow').at(-1);
  assert.deepEqual([closed.n.reviews, closed.n.review_passes, closed.n.findings_important, closed.n.findings_minor, closed.n.review_cents,
    Object.keys(closed.codes).filter((c) => c.startsWith('method-') || c === 'block-review-bug-hunt').sort()],
  [2, 1, 1, 1, 6, ['block-review-bug-hunt', 'method-custom']]);
});

