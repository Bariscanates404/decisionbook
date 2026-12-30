// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The e2e method (ADR I-38, I-41, I-42, I-45): end-to-end tests of a feature that exists. READY asks the feature under test and a
// non-goal, the person's own test users and roles (an oracle needing a role no user has is blocked up front), the house rules read here
// and the oracles, each from a decision or an issue line and resting on a line of code. Close waits for each test command green 3 times
// in a row (a red and a green on one tree is a flake, never a pass) and for the bug hunt's pass on the work it ships, run once per piece
// of work (a commit of the same bytes owes no new hunt): every oracle covered or said not covered, every new assertion's mutant killed,
// every house rule kept, every product finding proven live, each with what found it. Each close counts its e2e numbers.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const kit = require('@atlasbound/kit');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { keptFinding, beginUnread, added, closeAnswer, stepRows, huntAnswer, huntStops, planRecords, committedAs, unmetOf,
  editEvent, ruling, skillUse, issuedFinding, wire, runnerCaptured, RUN_SHOT } = require('./world.cjs');

const { SPEC, e2eWorld, HOUSE, SEARCH, NON_GOAL, FEATURE, USERS, O1, O2, BLOCKED, YES, searched, e2ePlan, READY_E2E, E2E_CODES, checkRan, thrice, huntTranscript, ASSERT, KEPT, e2eAnswer, built } = require('./e2e-world.cjs');

test('[I-38] the e2e intake: the feature, a non-goal, the person\'s own users, the house rules read here, grounded oracles', async () => {
  const io = e2eWorld();
  const id = await e2ePlan(io, []);
  assert.deepEqual((await unmetOf(io, id)).filter((code) => code.startsWith('ready-e2e')), E2E_CODES, 'an e2e plan asks each');
  for (const record of FEATURE) await added(io, id, record);
  await searched(io);
  await added(io, id, HOUSE[0]);
  const house = (await verbs.ready(io, { rest: [id] })).out.unmet.find((u) => u.code === 'ready-e2e-house');
  assert.deepEqual(house.houseNeeded, ['locator'], 'runner and locator at least, each read from a file of this repository');
  await added(io, id, HOUSE[1]);
  await added(io, id, { ...O1, rests: 'src/cart/total.js' });
  const oracles = (await verbs.ready(io, { rest: [id] })).out.unmet.find((u) => u.code === 'ready-e2e-oracles');
  assert.deepEqual(oracles.ungrounded, ['O1'], 'an oracle names the file:line of the code it rests on');
  assert.deepEqual((await unmetOf(io, id)).filter((code) => code.startsWith('ready-e2e')), ['ready-e2e-users', 'ready-e2e-oracles']);
  const sound = e2eWorld();
  const ready = await e2ePlan(sound, READY_E2E);
  assert.deepEqual(await unmetOf(sound, ready), []);
  assert.match((await verbs.ready(sound, { rest: [ready] })).text, /method: e2e \(the policy's default\)/u);
  // the person picks it for a plan where the policy names another method
  const picked = e2eWorld({ default: 'standard' });
  const mine = await e2ePlan(picked, [{ t: 'decision', key: 'plan.method', value: 'e2e', why: 'end-to-end tests of the cart', whose: 'person' }]);
  assert.ok((await unmetOf(picked, mine)).includes('ready-e2e-house'), 'the person\'s own pick of e2e asks its intake');
});

test('[I-38] a search really run is a row of its own kind, from find and show file: alike, never a plan read', async () => {
  const io = e2eWorld({ default: 'e2e' });
  const rowsOf = () => io.home.readText(kit.paths.hereKey(io.root, 'decisionbook', `recall-${kit.hash.sha256('s1').slice(0, 16)}.jsonl`))
    .trim().split('\n').map((line) => JSON.parse(line));
  io.session = 's1';
  await verbs.show(io, { rest: ['file:src/cart/total.js'] });
  assert.deepEqual(rowsOf().map((row) => [row.t, row.id, row.door]), [['searched', undefined, undefined]], 'show file: is a search');
  await verbs.find(io, { rest: ['12', 'cart', 'total'] });
  assert.equal(rowsOf().filter((row) => row.t === 'searched').length, 1, 'one receipt a session');
  assert.deepEqual(rowsOf().filter((row) => row.t === 'read'), [], 'no read row holds a word in the place of a plan\'s id');
  io.session = undefined;
});

test('[I-38] the feature\'s own plan is always searched for: one found is read before READY; none found, the search is shown', async () => {
  const io = e2eWorld();
  const feature = await beginUnread(io, { level: 'normal', title: 'Cart total' }); // the feature's own plan, here
  const id = await e2ePlan(io, [...HOUSE, NON_GOAL, ...USERS, O1, { ...O2, ...BLOCKED },
    { t: 'decision', key: 'e2e.feature', value: `plan:${feature}`, why: 'the feature\'s own plan', whose: 'assumed' }]);
  const unread = (await verbs.ready(io, { rest: [id] })).out.unmet.find((u) => u.code === 'ready-e2e-feature');
  assert.equal(unread?.feature, 'unread', 'a plan of the feature named and never read: refused');
  io.session = 's1';
  await verbs.show(io, { rest: [id] });
  io.session = undefined;
  await added(io, id, { t: 'decision', key: 'e2e.feature', value: `plan:${id}`, why: 'this plan itself', whose: 'assumed' });
  assert.equal((await verbs.ready(io, { rest: [id] })).out.unmet.find((u) => u.code === 'ready-e2e-feature')?.feature, 'unread',
    'the plan\'s own id names no feature, shown or not');
  await added(io, id, { t: 'decision', key: 'e2e.feature', value: `plan:${feature}`, why: 'the feature\'s own plan', whose: 'assumed' });
  io.session = 's1';
  await verbs.show(io, { rest: [feature] });
  io.session = undefined;
  await added(io, id, YES);
  assert.deepEqual(await unmetOf(io, id), [], 'read whole in the plan\'s session: READY');
  const none = e2eWorld();
  const bare = await e2ePlan(none, [...HOUSE, NON_GOAL, ...USERS, O1, { ...O2, ...BLOCKED }, FEATURE[1], YES]);
  const unsearched = (await verbs.ready(none, { rest: [bare] })).out.unmet.find((u) => u.code === 'ready-e2e-feature');
  assert.equal(unsearched?.feature, 'unsearched', 'none named, and no search shown: refused');
  await added(none, bare, SEARCH);
  assert.equal((await verbs.ready(none, { rest: [bare] })).out.unmet.find((u) => u.code === 'ready-e2e-feature')?.feature, 'unsearched',
    'a search the AI only wrote down, never run here: refused');
  await searched(none);
  assert.deepEqual(await unmetOf(none, bare), [], 'the search run and its empty result recorded: READY, the work goes on from the code');
});

test('[I-38] users and roles are asked at once: an oracle needing a role no test user has is blocked up front, with its reason', async () => {
  const io = e2eWorld();
  const id = await e2ePlan(io, [...HOUSE, ...FEATURE, O1, O2, YES]);
  assert.ok((await unmetOf(io, id)).includes('ready-e2e-users'), 'no answer of the person on users and roles: not READY');
  for (const record of USERS) await added(io, id, record);
  const users = (await verbs.ready(io, { rest: [id] })).out.unmet.find((u) => u.code === 'ready-e2e-users');
  assert.deepEqual(users.blockedNeeded, ['O2 (admin)'], 'the admin oracle needs a user no one has, and says no reason it is blocked');
  const blocked = e2eWorld();
  const ready = await e2ePlan(blocked, READY_E2E);
  assert.deepEqual(await unmetOf(blocked, ready), [], 'blocked up front with its reason: READY');
  const shortWhy = e2eWorld();
  const short = await e2ePlan(shortWhy, [...HOUSE, ...FEATURE, ...USERS, O1, { ...O2, blocked: 'no admin' }, YES]);
  assert.ok((await unmetOf(shortWhy, short)).includes('ready-e2e-users'), 'a reason of a word or two is no reason');
});

test('[I-41] green 3 times in a row on the work it ships; a red and a green on one tree is a flake, never a pass', async () => {
  const { io, id } = await built();
  assert.match((await closeAnswer(io, id))[1], /npm run e2e \(green 3 times in a row on this work: 0 so far\)/u);
  await checkRan(io);
  await checkRan(io);
  assert.match((await closeAnswer(io, id))[1], /npm run e2e \(green 3 times in a row on this work: 2 so far\)/u);
  await checkRan(io, false);
  await thrice(io);
  const flaked = await closeAnswer(io, id);
  assert.equal(flaked[0], 'close-unproven');
  assert.match(flaked[1], /npm run e2e: it went red and green on this work, a flake: a finding, never a pass/u);
  committedAs(io, 'c2', 'test.cart.waits\n', SPEC); // the flaky test fixed: a new tree
  await checkRan(io);
  assert.match((await closeAnswer(io, id))[1], /1 so far/u);
  await checkRan(io);
  await checkRan(io);
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed', 'proven: the hunt is what close waits for next');
});

test('[I-42] the hunt judges the tests: each oracle covered or said not, a mutant per assertion, each house rule read', async () => {
  const { io, id } = await built();
  await thrice(io);
  const bare = await huntStops(io, huntAnswer());
  assert.equal(bare.verdict, 'deny', 'an e2e plan runs its hunt on a small plan too, and holds its answer to the tests');
  assert.match(bare.reason, /oracle O1: no ASSERT line covers it and no ORACLE line says it is not covered and why/u);
  assert.match(bare.reason, /no HOUSE line for the house rule runner/u);
  assert.match(bare.reason, /VERDICT PASS, and no IMPORTANT reproduced finding stands; the end-to-end part asks a fix/u);
  assert.equal((await huntStops(io, huntAnswer(), { stop_hook_active: true })).code, 'review-fix', 'kept as it reads: a fix, never a pass');
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed');
  // a survived mutant is a vacuous assertion; a broken house rule a fix too
  assert.equal((await huntStops(io, e2eAnswer([ASSERT('survived'), ...KEPT], { verdict: 'FIX' }))).code, 'review-fix');
  assert.equal((await huntStops(io, e2eAnswer([ASSERT(), KEPT[0], `HOUSE: locator | broken | ${SPEC}:4`], { verdict: 'FIX' }))).code, 'review-fix');
  // an assertion of an oracle blocked up front, or of none, is no answer of the plan
  const stray = await huntStops(io, e2eAnswer([ASSERT('killed', 'O2'), ...KEPT]));
  assert.match(stray.reason, /line \d+ ASSERT: an oracle of the plan: O1/u);
  // the step's two rounds asked for fixes: the person decides it now (no agent's pass counts)
  assert.match((await closeAnswer(io, id))[1], /its 2 rounds asked for fixes; the person decides/u);
});

const UNCOVERED = 'ORACLE: O1 | not-covered | the total needs a seeded price list no fixture makes';

test('[I-42] a hunt whose answer covers no oracle with an assertion is no pass: the close needs the person\'s own decision', async () => {
  const { io, id } = await built();
  await thrice(io);
  assert.equal((await huntStops(io, e2eAnswer([UNCOVERED, ...KEPT]))).code, 'review-pass', 'the answer holds its form and is kept as it reads');
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').at(-1).hunt.e2e, { assertions: 0, covered: 0, uncovered: 1,
    blocked: 1, killed: 0, survived: 0, equivalent: 0, kept: 2, broken: 0 });
  const [code, words] = await closeAnswer(io, id);
  assert.equal(code, 'close-unreviewed');
  assert.match(words, /1 bug-hunt by agent \(its agent passed, but no ASSERT line covers an oracle: the new tests assert nothing, so no agent's pass counts; the person decides, in their own words as a decision of key review\.person: that the work ships with no oracle asserted and why, or which oracle to assert first\)$/u);
  await huntStops(io, e2eAnswer([UNCOVERED, ...KEPT]));
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed', 'a second run of the agent settles nothing');
  const said = 'ship it with no oracle asserted: the price list comes next sprint';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: said }, io);
  io.session = 's1';
  await added(io, id, { t: 'decision', key: 'review.person', value: 'ships unasserted', why: 'the person decided it', whose: 'person', said });
  assert.equal(await closeAnswer(io, id), null, 'their own words settle it');
});

test('[I-42] one oracle covered by an assertion is a pass the close takes, with no decision of the person', async () => {
  const { io, id } = await built();
  await thrice(io);
  assert.equal((await huntStops(io, e2eAnswer([ASSERT(), ...KEPT]))).code, 'review-pass');
  assert.equal(await closeAnswer(io, id), null);
});

test('[I-42] a finding kept by the bug verbs with its evidence leaves the tree its hunt is kept on as it was', async () => {
  const io = e2eWorld({ default: 'e2e' }, { 'total.png': PNG, 'cart.log': 'GET /cart 200: the total field holds 10 where the two items cost 5 and 7\n' });
  const id = await e2ePlan(io, [KNOWN, ...READY_E2E]);
  huntTranscript(io);
  specShipped(io, 'c1', 'test(\'the total has two decimals\', async () => {})');
  await thrice(io);
  assert.equal((await huntStops(io, e2eAnswer([ASSERT(), ...KEPT, `HOUSE: known-failure | kept | ${SPEC}:2`]))).code, 'review-pass');
  const treeOf = () => planRecords(io, id).filter((r) => r.t === 'review').at(-1).tree;
  const before = treeOf();
  // the hunt's lead keeps its finding the product's way: the record in the plan's own file, each file in its evidence folder
  const { bug } = (await verbs.bugAdd(io, { rest: [id, wire(WRONG)] })).out;
  await verbs.bugEvidence(io, { rest: [bug], flags: { file: 'total.png', kind: 'screen', step: '1' } });
  await verbs.bugEvidence(io, { rest: [bug], flags: { file: 'cart.log', kind: 'in-app' } });
  await verbs.bugVerify(io, { rest: [bug], flags: { result: 'reproduced', how: 'browser' } });
  await runnerCaptured(io, bug, ['total.png']); // the screenshot counts as the screen runner's own run took it
  const folder = `.decisionbook/evidence/${id}/${bug}`;
  const written = [`.decisionbook/${id}.jsonl`, `${folder}/total.png`, `${folder}/cart.log`];
  assert.deepEqual(written.map((file) => io.fs.exists(file)), [true, true, true], 'the verbs wrote inside the repository');
  Object.assign(io.state, { changed: written, untracked: written.slice(1) }); // as git status shows them now
  const kept = await huntStops(io, wrongTotal(bug, 'FIX'));
  assert.equal(kept.code, 'review-fix', 'an answer that says TREE: untouched after the verbs is kept, never refused for its tree');
  assert.equal(treeOf(), before, 'the tree the review is kept on is the tree before the records were written');
  const changed = await huntStops(io, wrongTotal(bug, 'FIX').replace('TREE: untouched', 'TREE: changed'));
  assert.match(changed.reason, /TREE is changed: the hunt leaves the work's files untouched; the plan's own record and its evidence folder, written by the bug verbs alone, are not the work tree, so TREE: untouched is true after them/u);
});

test('[I-42] an ASSERT and a HOUSE row take the file:line a FINDING row takes: a drive before the name, a space in it', async () => {
  const { io } = await built();
  await thrice(io);
  const rows = [ASSERT().replace(`${SPEC}:4`, 'C:/work/shop/e2e/cart total.spec.ts:4'), 'HOUSE: runner | kept | e2e/my cart.spec.ts:1', KEPT[1]];
  assert.equal((await huntStops(io, e2eAnswer(rows))).code, 'review-pass');
});

test('[I-42] every product finding of an e2e plan is proven live, wherever it is; each names what found it, from a fixed list', async () => {
  const { io, id } = await built();
  await thrice(io);
  const kept = await keptFinding(io, id);
  const row = (by, proof = `npx e2e cart => total 0 ${kept}`) => `FINDING: IMPORTANT | product-bug | wrong-result | src/cart/total.js:1 | http:GET /cart | `
    + `two items -> total 0 | ${proof} | ${by} | reproduced`;
  const blind = await huntStops(io, e2eAnswer([row('code-reading'), ASSERT(), ...KEPT], { verdict: 'FIX' }));
  assert.equal(blind.verdict, 'deny');
  assert.match(blind.reason, /a product finding of end-to-end tests names its browser screenshot "shot:<path>" in its proof, or "browser-none"/u);
  const guessed = await huntStops(io, e2eAnswer([row('hunch', `npx e2e cart => total 0 browser-none ${kept}`), ASSERT(), ...KEPT], { verdict: 'FIX' }));
  assert.match(guessed.reason, /a found-by of: [^\n]*research, code-reading, live-run, mutant, lens, control-run/u);
  // a finding the writing found is no lens's candidate: the LENS counts stand as they are
  const live = await huntStops(io, e2eAnswer([row('live-run', `npx e2e cart => total 0 shot:/tmp/s/1.png ${kept}`), ASSERT(), ...KEPT], { verdict: 'FIX' }));
  assert.equal(live.code, 'review-fix');
  assert.equal(stepRows(io, 'decisionbook.review').at(-1).codes['found-live-run'], 1);
});

test('[I-42] lenses, refuter and final pass run once per piece of work: a commit of the same bytes owes no new hunt', async () => {
  const { io, id } = await built();
  await thrice(io);
  assert.equal((await huntStops(io, e2eAnswer([ASSERT(), ...KEPT]))).code, 'review-pass');
  committedAs(io, 'c2', 'test.cart\n', SPEC); // the same bytes, committed again
  assert.equal(await closeAnswer(io, id), null, 'the pass on the work stands across a commit of it');
  const again = await built();
  await thrice(again.io);
  await huntStops(again.io, e2eAnswer([ASSERT(), ...KEPT]));
  committedAs(again.io, 'c2', 'test.cart.more\n', SPEC); // new work: the final head moved
  await thrice(again.io);
  assert.equal((await closeAnswer(again.io, again.id))[0], 'close-unreviewed', 'the hunt runs on the final head');
});

test('[I-45] an e2e close counts its tests, assertions, oracles, mutants, flakes and findings by class and by what found them', async () => {
  const { io, id } = await built();
  await checkRan(io, false);
  await thrice(io); // a flake on this tree
  committedAs(io, 'c2', 'test.cart.fixed\n', SPEC);
  await thrice(io);
  const finding = `FINDING: MINOR | test-note | test-gap | ${SPEC}:4 | none | empty cart -> no assertion | npx e2e cart => passes ${await keptFinding(io, id)} | mutant | reproduced`;
  await huntStops(io, e2eAnswer([finding, ASSERT(), ASSERT('equivalent'), ...KEPT]));
  assert.equal(await closeAnswer(io, id), null);
  const row = stepRows(io, 'plan.flow').at(-1);
  assert.deepEqual(Object.fromEntries(Object.entries(row.n).filter(([key]) => key.startsWith('e2e_'))), { e2e_tests: 1, e2e_flakes: 1,
    e2e_oracles_blocked: 1, e2e_assertions: 2, e2e_oracles_covered: 1, e2e_oracles_uncovered: 0, e2e_mutants_killed: 1, e2e_mutants: 2 });
  assert.deepEqual([row.codes['method-e2e'], row.codes['e2e-class-test-note'], row.codes['e2e-by-mutant']], [1, 1, 1]);
  const descriptor = JSON.parse(fs.readFileSync(path.join(path.dirname(require.resolve('@atlasbound/decisionbook')), 'contracts/telemetry.json'), 'utf8'));
  assert.ok(descriptor.by.method.includes('e2e'));
  for (const key of Object.keys(row.n).filter((one) => one.startsWith('e2e_'))) {
    assert.deepEqual([descriptor.metrics[key]?.n, descriptor.metrics[key]?.by], [key, 'method'], key);
  }
  for (const code of Object.keys(row.codes).filter((one) => one.startsWith('e2e-'))) assert.ok(descriptor.codes.includes(code), code);
});

// a test kept red on a real product bug (ADR I-41): the house's mark as the intake read it, a screen finding with its two files
const KNOWN = { t: 'research', tool: 'read', asked: 'how a known failure is marked here', answer: 'the runner\'s own `test.fixme(` or `test.todo` with the finding in its title',
  source: 'e2e/login.spec.ts:1', settles: 'house.known-failure' };
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000, 7)]);
const WRONG = { title: 'The cart total shows 10 where the items add up to 12', class: 'product-bug', found_by: 'live-run', surface: 'screen',
  steps: [{ text: 'Open the cart', evidence: ['total.png'] }], expected: 'The total says 12', actual: 'The total says 10' };
const GREEN = 'test(\'a viewer sees the cart total\', async () => {})';
// the spec as the work ships it: its green test, then `line`; the diff git would print of it
const specShipped = (io, sha, line) => {
  committedAs(io, sha, `${GREEN}\n${line}\n`, SPEC);
  io.state.diff = [`diff --git a/${SPEC} b/${SPEC}`, `--- a/${SPEC}`, `+++ b/${SPEC}`, '@@ -1 +1,2 @@', '-test.todo', `+${GREEN}`, `+${line}`].join('\n');
};
const wrongTotal = (bug, verdict, ended = 'reproduced') => e2eAnswer([ASSERT(), ...KEPT, `HOUSE: known-failure | kept | ${SPEC}:2`], { verdict,
  findings: [`IMPORTANT | product-bug | wrong-result | src/cart/total.js:1 | http:GET /cart | 5 and 7 -> 10 | curl /cart => 10 browser-none bug:${bug} | live-run | ${ended}`] });
async function redWorld(rule = [KNOWN]) {
  const io = e2eWorld({ default: 'e2e' }, { 'total.png': PNG, 'cart.log': 'GET /cart 200: the total field holds 10 where the two items cost 5 and 7\n' });
  const id = await e2ePlan(io, [...rule, ...READY_E2E]);
  huntTranscript(io);
  const { bug } = (await verbs.bugAdd(io, { rest: [id, wire(WRONG)] })).out;
  return { io, id, bug };
}

test('[I-41] a test kept red on a real product bug counts only as a known failure of an issued finding: then the plan closes', async () => {
  const { io, id, bug } = await redWorld();
  await verbs.bugEvidence(io, { rest: [bug], flags: { file: 'total.png', kind: 'screen', step: '1' } });
  await verbs.bugEvidence(io, { rest: [bug], flags: { file: 'cart.log', kind: 'in-app' } });
  await verbs.bugVerify(io, { rest: [bug], flags: { result: 'reproduced', how: 'browser' } });
  await runnerCaptured(io, bug, ['total.png']);
  specShipped(io, 'c1', `test.fixme('${bug}: the total adds every item', async () => {})`);
  await thrice(io); // the runner counts the marked test as a known failure: the command is green
  assert.equal((await huntStops(io, wrongTotal(bug, 'FIX'))).code, 'review-fix', 'reproduced and not issued: the hunt still asks its fix');
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed');
  issuedFinding(io, id, bug);
  const fixSaid = await huntStops(io, wrongTotal(bug, 'FIX'));
  assert.match(fixSaid.reason, /VERDICT FIX, and no IMPORTANT reproduced finding stands/u, 'issued: the product\'s fix is no work of this plan');
  assert.equal((await huntStops(io, wrongTotal(bug, 'PASS'), { stop_hook_active: true })).code, 'review-pass');
  const shot = `.decisionbook/evidence/${id}/${bug}/total.png`;
  io.fs.writeAtomic(shot, Buffer.concat([PNG, Buffer.from('x')]));
  assert.match((await closeAnswer(io, id))[1], new RegExp(`:2: ${bug} does not hold its evidence as kept \\(total\\.png: changed`, 'u'), 'issued, and its evidence no longer as kept');
  io.fs.writeAtomic(shot, RUN_SHOT);
  assert.equal(await closeAnswer(io, id), null, 'three green runs, the hunt\'s pass, the finding issued, its test marked the house\'s way');
  assert.equal(planRecords(io, id).at(-1).t, 'closed');
});

test('[I-41] every other red still blocks: a mark for a finding not issued, a mark naming none, a finding with no house mark', async () => {
  const { io, id, bug } = await redWorld();
  await verbs.bugVerify(io, { rest: [bug], flags: { result: 'not-run', how: 'browser', why: 'the seeded viewer cannot sign in on this machine' } });
  const blocked = (why = 'blocked: the seeded viewer cannot sign in') => wrongTotal(bug, 'PASS', why);
  const closing = async (sha, line) => { specShipped(io, sha, line); await thrice(io); await huntStops(io, blocked()); return closeAnswer(io, id); };
  const unissued = await closing('c1', `test.fixme('${bug}: the total adds every item', async () => {})`);
  assert.equal(unissued[0], 'close-known-failure');
  assert.match(unissued[1], new RegExp(`${SPEC.replace('.', '\\.')}:2: ${bug} is blocked, not issued: a test stays red only for a finding of this plan`, 'u'));
  assert.match((await closing('c2', 'test.fixme(\'the total adds every item\', async () => {})'))[1], /:2 marks a known failure \(test\.fixme\(\) and names no finding/u);
  assert.match((await closing('c3', `// ${bug}: the total adds every item`))[1], /:2 names bug-[0-9a-f]{5} on a line with no mark of the house/u);
  // a test skipped the runner's own way, in a spelling the rule does not hold: a mark all the same, never a silent pass
  assert.match((await closing('c5', 'test.skip(\'the total adds every item\', async () => {})'))[1], /:2 marks a known failure \(test\.skip\(\) and names no finding/u);
  const bare = await redWorld([]); // no known-failure rule read at all: the skipped test is held the same
  await verbs.bugVerify(bare.io, { rest: [bare.bug], flags: { result: 'not-run', how: 'browser', why: 'the seeded viewer cannot sign in on this machine' } });
  specShipped(bare.io, 'c1', 'test.skip(\'the total adds every item\', async () => {})');
  await thrice(bare.io);
  await huntStops(bare.io, e2eAnswer([ASSERT(), ...KEPT], { verdict: 'PASS', findings: [`IMPORTANT | product-bug | wrong-result | src/cart/total.js:1 | http:GET /cart | 5 and 7 -> 10 | curl /cart => 10 browser-none bug:${bare.bug} | live-run | blocked: the seeded viewer cannot sign in`] }));
  assert.equal((await closeAnswer(bare.io, bare.id))[0], 'close-known-failure', 'no rule read: a skipped test still blocks');
  assert.equal(await closing('c4', 'test(\'the total adds every item\', async () => {})'), null,
    'no test kept red: nothing to tie (the marked line the work took out is no line of it)');
});

// an end-to-end plan whose one finding is blocked: `closing(line)` ships the spec with `line` as its new test line, runs the checks
// and the hunt's pass on that tree and asks the close -> null where it closed, else [code, words]
async function redCloser(rule) {
  const { io, id, bug } = await redWorld(rule);
  await verbs.bugVerify(io, { rest: [bug], flags: { result: 'not-run', how: 'browser', why: 'the seeded viewer cannot sign in on this machine' } });
  const pass = wrongTotal(bug, 'PASS', 'blocked: the seeded viewer cannot sign in');
  let shipped = 0;
  const closing = async (line) => {
    specShipped(io, `c${shipped += 1}`, line);
    await thrice(io);
    await huntStops(io, pass);
    return closeAnswer(io, id);
  };
  return { bug, closing };
}

test('[I-41] a test that fails on purpose in its body is no test kept red: assert.fail, expect.fail, t.fail, done.fail', async () => {
  for (const line of ['  assert.fail(\'the cart must refuse an empty basket\');', '    await expect.fail(\'unreachable\');',
    '  t.fail(\'the total was read before the page loaded\');', '  promise.catch((err) => done.fail(err));']) {
    const { closing } = await redCloser();
    assert.equal(await closing(line), null, line);
  }
});

test('[I-41] a word of the runner on anything but a test object, or a key outside a test call, is no mark', async () => {
  for (const line of ['const item = { todo: \'buy milk\', skip: false };', '  await form.skip(2); queue.todo(\'later\'); obj.xit(1);']) {
    const { closing } = await redCloser();
    assert.equal(await closing(line), null, line);
  }
});

test('[I-41] each of the runner\'s own marks is read as the runner\'s call or option and still blocks with no finding named', async () => {
  const { closing } = await redCloser();
  const marks = [['test.skip(\'the total adds every item\', async () => {})', 'test.skip('], ['test.describe.fixme(\'totals\', () => {})', 'test.describe.fixme('],
    ['it.todo(\'adds every item\')', 'it.todo('], ['test.fail(\'the total adds every item\', async () => {})', 'test.fail('],
    ['describe.skip.each([1, 2])(\'totals\', () => {})', 'describe.skip.each('], ['test.skip`the total adds every item`', 'test.skip`'],
    ['xit(\'adds every item\', () => {})', 'xit('], ['test(\'the total\', { skip: true }, async () => {})', 'skip:'],
    ['it(\'the total\', { timeout: 5, todo: \'later\' }, () => {})', 'todo:'], ['  @Disabled("until the cart is fixed")', '@Disabled'],
    ['@pytest.mark.xfail(reason="cart")', 'mark.xfail'], ['  this.skip();', 'this.skip']];
  for (const [line, mark] of marks) {
    const [code, words] = await closing(line);
    assert.equal(code, 'close-known-failure', line);
    assert.ok(words.includes(`:2 marks a known failure (${mark}) and names no finding`), `${line}: ${words}`);
  }
});

test('[I-41] a conditional skip is still a mark and still needs its finding', async () => {
  const { closing } = await redCloser();
  const [code, words] = await closing('  test.skip(browserName === \'webkit\', \'the date picker is Chromium-only\');');
  assert.deepEqual([code, /:2 marks a known failure \(test\.skip\(\) and names no finding/u.test(words)], ['close-known-failure', true]);
});

test('[I-41] a skipped test below an added line that begins with two pluses is still seen: the diff is read by its counts', async () => {
  const { io, id, bug } = await redWorld();
  await verbs.bugVerify(io, { rest: [bug], flags: { result: 'not-run', how: 'browser', why: 'the seeded viewer cannot sign in on this machine' } });
  const skipped = 'test.skip(\'the total adds every item\', async () => {})';
  committedAs(io, 'c1', `${GREEN}\n++ visits;\n${skipped}\n`, SPEC);
  io.state.diff = [`diff --git a/${SPEC} b/${SPEC}`, `--- a/${SPEC}`, `+++ b/${SPEC}`, '@@ -1 +1,3 @@', '-test.todo', `+${GREEN}`, '+++ visits;',
    `+${skipped}`].join('\n');
  await thrice(io);
  await huntStops(io, wrongTotal(bug, 'PASS', 'blocked: the seeded viewer cannot sign in'));
  const closed = await closeAnswer(io, id);
  assert.equal(closed?.[0], 'close-known-failure');
  assert.ok(closed[1].includes(`${SPEC}:3 marks a known failure (test.skip() and names no finding`), closed[1]);
});

test('[I-41] the house\'s own mark is matched as whole tokens: the same letters inside a longer name are no mark', async () => {
  const house = { ...KNOWN, answer: 'this house marks a known failure with `known(` before the test' };
  const longer = await redCloser([house]);
  assert.equal(await longer.closing('  unknown(\'cart\'); wellknown(1);'), null, 'known( inside unknown( is not the house\'s mark');
  const marked = await redCloser([house]);
  assert.match((await marked.closing('known(\'the total adds every item\');'))[1], /:2 marks a known failure \(known\(\) and names no finding/u);
  const named = await redCloser([house]);
  assert.match((await named.closing(`  unknown('${named.bug}');`))[1], /:2 names bug-[0-9a-f]{5} on a line with no mark of the house \(known\(, test\.skip\(/u);
});

// the rows of an e2e answer as answers really write them: one more line each after the hunt's own (FIX said, the tree untouched)
const wrongTotalRow = (proof) => `IMPORTANT | product-bug | wrong-result | src/cart/total.js:1 | http:GET /cart | 5 and 7 -> 10 | ${proof} | live-run | reproduced`;
const fixWith = (lines) => huntAnswer({ verdict: 'FIX' }).replace('TREE:', `${lines.join('\n')}\nTREE:`);
const reviewsOf = (io, id) => planRecords(io, id).filter((r) => r.t === 'review');

test('[I-42] an e2e answer\'s rows behind a list mark, in bold or in backticks are read: no finding is lost to a pass', async () => {
  const { io, id } = await built();
  await thrice(io);
  const written = (kept) => fixWith([`- FINDING: ${wrongTotalRow(`curl /cart => 10 browser-none${kept}`)}`, `**ASSERT:** ${ASSERT().slice('ASSERT: '.length)}`,
    `- HOUSE: runner | kept | ${SPEC}:1`, `1. \`HOUSE: locator | kept | ${SPEC}:4\``]);
  assert.equal((await huntStops(io, written(''))).code, 'finding-unrecorded', 'the row is read, so it is held to its record');
  assert.equal(reviewsOf(io, id).length, 0, 'and nothing is kept as a pass');
  assert.equal((await huntStops(io, written(` ${await keptFinding(io, id)}`))).code, 'review-fix');
  const [kept] = reviewsOf(io, id);
  assert.deepEqual([kept.verdict, kept.hunt.findings.length, kept.hunt.e2e.assertions, kept.hunt.e2e.covered, kept.hunt.e2e.kept], ['fix', 1, 1, 1, 2],
    'the finding, the assertion and both house rows, each behind its mark');
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed');
});

test('[I-42] a | inside a field of an e2e answer never makes a finding a pass: said once, kept as a fix; written \\| it reads', async () => {
  const { io, id } = await built();
  await thrice(io);
  const bug = await keptFinding(io, id);
  const bare = fixWith([`FINDING: ${wrongTotalRow(`curl /cart | jq .total => 10 browser-none ${bug}`)}`, ASSERT(), ...KEPT]);
  const first = await huntStops(io, bare);
  assert.equal(first.verdict, 'deny');
  assert.match(first.reason, /FINDING: 9 fields \(this row has 10: a "\|" inside a field splits it, write it "\\\|"\)/u);
  assert.equal((await huntStops(io, bare, { stop_hook_active: true })).code, 'review-fix', 'the same answer again: the IMPORTANT finding is never dropped into a pass');
  assert.deepEqual(reviewsOf(io, id).map((r) => [r.verdict, r.hunt.findings.length, r.hunt.unverified]), [['fix', 0, 1]]);
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed');
  // written \| the row reads whole: the finding with its proof, and an ASSERT row whose mutant's change holds a pipe
  const read = fixWith([`FINDING: ${wrongTotalRow(`curl /cart \\| jq .total => 10 browser-none ${bug}`)}`,
    `ASSERT: ${SPEC}:4 | O1 | src/cart/total.js:1 total \\|\\| 0 | killed`, ...KEPT]);
  assert.equal((await huntStops(io, read)).code, 'review-fix');
  const last = reviewsOf(io, id).at(-1);
  assert.deepEqual([last.hunt.findings.length, last.hunt.findings[0].bug, last.hunt.unverified, last.hunt.e2e.covered], [1, bug.slice('bug:'.length), 0, 1]);
  // an ASSERT row split by a bare | is no assertion: its oracle is uncovered, said, and the answer is no pass
  const split = e2eAnswer([`ASSERT: ${SPEC}:4 | O1 | src/cart/total.js:1 total || 0 | killed`, ...KEPT]);
  const refused = await huntStops(io, split);
  assert.equal(refused.verdict, 'deny');
  assert.match(refused.reason, /ASSERT: 4 fields[\s\S]*oracle O1: no ASSERT line covers it/u);
  assert.equal((await huntStops(io, split, { stop_hook_active: true })).code, 'review-fix');
});

test('[I-38] the skill decisionbook-e2e: placed as a skill no agent is named, its build waits for it, its words generic', async () => {
  const root = path.dirname(require.resolve('@atlasbound/decisionbook'));
  const rows = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).atlasbound.commands;
  const row = rows.find((one) => one.dest === '.claude/skills/decisionbook-e2e/SKILL.md');
  assert.deepEqual([row?.src, row?.kind], ['commands/e2e-skill.md', 'skill']);
  assert.ok(!rows.some((one) => one.kind === 'agent' && path.basename(one.dest, '.md') === 'decisionbook-e2e'), 'no agent of its name');
  const text = fs.readFileSync(path.join(root, row.src), 'utf8');
  assert.match(text, /^---\nname: decisionbook-e2e\n/u);
  for (const rule of [/house rules/u, /locator strategy/u, /fixed sleep/u, /One behaviour per test/u, /makes the data it needs and cleans it/u,
    /Users come from the intake/u, /Never heal a test over a product that disagrees with an oracle/u]) assert.match(text, rule);
  assert.doesNotMatch(text, /https?:\/\/|\/decisionbook\b|\b[a-z0-9-]+\.(com|io|net|org)\b/u, 'no address, no command a person types to come in');
  // its build waits for the skill: the first edit inside the plan is refused until the session loaded it
  const { io } = await built();
  assert.deepEqual(ruling(await handlers.preEdit(editEvent(SPEC), io)), ['deny', 'method-skill-unloaded']);
  await skillUse(io, 'decisionbook-e2e');
  await skillUse(io, 'decisionbook-hunt');
  assert.equal(ruling(await handlers.preEdit(editEvent(SPEC), io))[0], 'allow');
});
