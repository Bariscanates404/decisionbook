// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The world of an end-to-end plan, for the tests of the e2e method and of its bug hunt (contract/e2e.test.cjs, bughunt.test.cjs): a
// repository with a runner, a spec and both placed skills, a policy that names e2e, the intake that makes such a plan READY, and a
// hunt's answer with the e2e rows that make it sound.
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { bookWorld, begin, added, readFor, writeConfig, huntAnswer, committedAs } = require('./world.cjs');

const SPEC = 'e2e/cart.spec.ts';
const HOME = '/home/ana';
const FILES = { [SPEC]: 'test.todo\n', 'playwright.config.ts': 'testDir e2e\n', 'e2e/login.spec.ts': 'getByTestId login\n',
  'src/cart/total.js': 'total\n', '.claude/skills/decisionbook-e2e/SKILL.md': '# e2e\n', '.claude/skills/decisionbook-hunt/SKILL.md': '# hunt\n' };
const e2eWorld = (method = { default: 'e2e' }, more = {}) => {
  const io = bookWorld({ files: { ...FILES, ...more } });
  io.env = { userHome: () => HOME };
  writeConfig(io, { protect: ['e2e/**', 'src/**'], method });
  return io;
};
const HOUSE = [{ t: 'research', tool: 'read', asked: 'how the tests run', answer: 'one runner, specs under e2e/', source: 'playwright.config.ts:1',
  settles: 'house.runner' }, { t: 'research', tool: 'read', asked: 'how a spec finds an element', answer: 'by its test id',
  source: 'e2e/login.spec.ts:1', settles: 'house.locator' }];
const SEARCH = { t: 'research', tool: 'run', command: 'atlasbound decisionbook find 12 cart total', observed: 'no plan found' };
const NON_GOAL = { t: 'item', kind: 'non-goal', text: 'checkout stays out of these tests' };
const FEATURE = [SEARCH, { t: 'decision', key: 'e2e.feature', value: 'issue:#12 h0..c9', why: 'the cart total shipped there', whose: 'assumed' },
  NON_GOAL];
const USERS = [{ t: 'question', q: 'Q1', text: 'which test users exist for the roles the oracles need?', decides: 'e2e.users',
  whyNotCode: 'test users live outside the code', proposal: 'a viewer', blocking: true },
{ t: 'decision', key: 'e2e.users', value: 'viewer: the seeded viewer', why: 'their answer', whose: 'person', answers: 'Q1', effect: ['check:O1'] }];
const O1 = { t: 'check', id: 'O1', text: 'a viewer sees the cart total', how: 'e2e', from: 'issue:#12', rests: 'src/cart/total.js:1', user: 'viewer',
  command: 'npm run e2e' };
const O2 = { t: 'check', id: 'O2', text: 'an admin edits the total', how: 'e2e', from: 'issue:#12', rests: 'src/cart/total.js:1', user: 'admin' };
const BLOCKED = { blocked: 'no test user of role admin exists here' };
const YES = { t: 'confirm', by: 'Amy', said: 'yes, go ahead' };

// an e2e plan of the spec alone (normal work: an e2e folder is an entry path), its house files read in its session; `records` its intake
// the search for the feature's plan, really run in the plan's session (its receipt is the verb's own)
const searched = async (io) => { io.session = 's1'; await verbs.find(io, { rest: ['12', 'cart', 'total'] }); io.session = undefined; };
async function e2ePlan(io, records) {
  const id = await begin(io, { level: 'normal', title: 'Cart total end-to-end tests' });
  if (records.includes(SEARCH)) await searched(io);
  await readFor(io, id, ['playwright.config.ts', 'e2e/login.spec.ts']);
  await added(io, id, { t: 'link', rel: 'plans', to: `file:${SPEC}`, why: 'the new spec' });
  for (const record of records) await added(io, id, record);
  return id;
}
const READY_E2E = [...HOUSE, ...FEATURE, ...USERS, O1, { ...O2, ...BLOCKED }, YES];
const E2E_CODES = ['ready-e2e-feature', 'ready-e2e-users', 'ready-e2e-house', 'ready-e2e-oracles'];
const checkRan = (io, green = true, command = 'npm run e2e') => handlers.check({ hook_event_name: green ? 'PostToolUse' : 'PostToolUseFailure',
  session_id: 's1', tool_name: 'Bash', tool_input: { command } }, io);
const thrice = async (io) => { for (let i = 0; i < 3; i += 1) await checkRan(io); };
const huntTranscript = (io) => io.home.writeAtomic('t/agent-h1.jsonl', `${JSON.stringify({ type: 'assistant', isSidechain: true, agentId: 'h1',
  timestamp: '2026-11-02T08:00:00.000Z', effort: 'high', message: { model: 'claude-opus-5-5',
    content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'decisionbook-hunt' } }] } })}\n`);
const ASSERT = (mutant = 'killed', oracle = 'O1') => `ASSERT: ${SPEC}:4 | ${oracle} | src/cart/total.js:1 total+1 | ${mutant}`;
const KEPT = [`HOUSE: runner | kept | ${SPEC}:1`, `HOUSE: locator | kept | ${SPEC}:4`];
// a hunt's answer with the e2e rows after it (huntAnswer's own rows: every base lens and stage, the tree, the verdict)
const e2eAnswer = (rows, more = {}) => `${huntAnswer(more)}\n${rows.join('\n')}`;
// a READY e2e plan with its spec committed, the hunt's skill loaded in the agent's run
async function built() {
  const io = e2eWorld();
  const id = await e2ePlan(io, READY_E2E);
  committedAs(io, 'c1', 'test.cart\n', SPEC);
  huntTranscript(io);
  return { io, id };
}

module.exports = { SPEC, HOME, FILES, e2eWorld, HOUSE, SEARCH, NON_GOAL, FEATURE, USERS, O1, O2, BLOCKED, YES, searched, e2ePlan, READY_E2E, E2E_CODES, checkRan, thrice, huntTranscript, ASSERT, KEPT, e2eAnswer, built };
