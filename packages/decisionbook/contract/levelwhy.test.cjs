// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// a new judged above the level it proposed says why on its first line, in the gate's own words from the function that decides
// the level (core/level); the level comes from the planned paths alone, so a plan's or a prompt's words raise nothing, and a level
// that runs as proposed says what keeps it there.
const test = require('node:test');
const assert = require('node:assert/strict');
const decisionbook = require('@atlasbound/decisionbook');
const { READING, bookWorld, writeConfig, wire, starting, planRecords, LEVEL_KEPT } = require('./world.cjs');

const { verbs } = decisionbook;
const FILES = { 'lib/sched/index.js': 'x\n', 'lib/sched/parse.js': 'y\n', 'lib/sched/run.js': 'r\n', 'lib/pay/charge.js': 'c\n',
  'lib/billing/charge.js': 'b\n', 'src/billing/charge.js': 'b\n', 'src/pricing/quote.ts': 'q\n', 'src/utils/round.js': 'u\n', 'lib/sched/README.md': 'd\n' };
const SMALL_FORM = 'A small fix instead ("level":"micro","kind":"refactor") where nothing anyone sees, pays or loses changes, as in a rename; it needs only: research, plan, impact, confirm';
const SEEN = 'a change someone may see, pay for or lose by (its "kind" is not "refactor")';
const head = { title: 'Workers in the scheduler', why: 'runs compete', success: 'workers limit runs', kind: 'refactor' };
const plans = (...to) => [READING, ...to.map((file) => ({ t: 'link', rel: 'plans', to: `file:${file}`, why: 'the workers' }))];
const firstLine = async (io, level, records) => (await verbs.create(io, { rest: [wire({ ...head, level, records })] })).text.split('\n');

test('a new judged above its proposed level says the reason first, in the gate\'s words, before the fill-in add', async () => {
  const io = bookWorld({ files: FILES });
  writeConfig(io, { protect: ['lib/**'], danger: ['lib/pay/**'] });
  const three = await firstLine(io, 'micro', plans('lib/sched/index.js', 'lib/sched/parse.js', 'lib/sched/run.js'));
  assert.equal(three[0], 'level: normal work (proposed small fix: not a small fix: it runs as normal work: more than 2 source files (3))');
  assert.ok(three.findIndex((l) => l.startsWith('then run: atlasbound decisionbook add ')) > 0, 'the add comes after the reason');
  const glob = await firstLine(io, 'micro', plans('lib/sched/**'));
  assert.equal(glob[0], 'level: normal work (proposed small fix: not a small fix: it runs as normal work: a glob (lib/sched/**))');
  const seen = (await verbs.create(io, { rest: [wire({ ...head, kind: 'bug', level: 'micro', records: plans('lib/sched/parse.js') })] })).text.split('\n');
  assert.equal(seen[0], `level: normal work (proposed small fix: not a small fix: it runs as normal work: ${SEEN})`);
  const zone = await firstLine(io, 'normal', plans('lib/pay/charge.js'));
  assert.equal(zone[0], 'level: critical work (proposed normal work: the level runs higher than proposed: code decides, going up is free: a danger zone '
    + '(lib/pay/charge.js))');
  const kept = await firstLine(io, 'micro', plans('lib/sched/parse.js'));
  assert.ok(!kept[0].startsWith('level: '), 'a new judged at its own level says no reason');
});

test('the pack of a prompt naming no file is laid out as normal work and says the one kind of work a small fix is', async () => {
  const io = bookWorld({ files: FILES });
  writeConfig(io, { protect: ['lib/**'] });
  const [none, words, small] = (await verbs.pack(io, { rest: ['tenants', 'and', 'quotas'] })).text.split('\n');
  assert.equal(none, 'no record here: no earlier plan relates to this work', 'an area no earlier plan holds says so');
  assert.ok(words.startsWith('this task runs as normal work (the prompt names no file, so the plan is laid out for several files); READY there needs: '), words);
  assert.equal(small, SMALL_FORM);
  const risky = (await verbs.pack(io, { rest: ['a', 'payment', 'webhook'] })).text.split('\n').slice(1); // after no record here
  assert.equal(risky[0], words, 'a prompt\'s words raise nothing: the same layout as any prompt that names no file');
  assert.ok(risky[1].startsWith('A small fix instead'), 'and the small form beside it');
  const levelFor = async (file) => (await verbs.pack(io, { rest: [file] })).text.split('\n').find((l) => l.startsWith('this task runs as'));
  assert.ok((await levelFor('lib/sched/README.md')).startsWith('this task runs as small fix (from its files, as the gate decides); '), 'a doc alone');
  assert.ok((await levelFor('lib/billing/charge.js')).startsWith('this task runs as critical work (from its files, as the gate decides: '
    + 'a risk area in a planned path (billing: lib/billing/charge.js)); '), 'a file the prompt names raises it, with the path that does');
});

// the requests that ran as a small fix, unasked, because no list held the file's name: `sepet` is a cart, `kargo` a delivery
test('in one file, whatever it is named, a changed amount is laid out and run as normal work, a rename as a small fix', async () => {
  for (const file of ['src/pricing/quote.ts', 'src/sepet.js', 'src/kargo.js']) {
    const io = bookWorld({ files: { ...FILES, [file]: 'q\n' } });
    writeConfig(io, { protect: ['src/**'] });
    const [level, small] = (await verbs.pack(io, { rest: [file] })).text.split('\n').filter((l) => l.startsWith('this task runs as') || l.startsWith('A small fix'));
    assert.ok(level.startsWith(`this task runs as normal work (from its files, as the gate decides: ${SEEN}); READY there needs: success, `), level);
    assert.equal(small, SMALL_FORM);
    const unmetOf = async (title, kind) => (await verbs.create(io, { rest: [wire({ title, why: 'asked', kind, level: 'micro', records: plans(file) })] }))
      .out.state.unmet.map((row) => row.code);
    assert.deepEqual(await unmetOf('Rename the function', 'refactor'), ['ready-research', 'ready-impact', 'ready-no-confirm']);
    const asked = await unmetOf('Free delivery from 750', 'feature');
    assert.deepEqual(['ready-no-command', 'ready-answers'].filter((code) => !asked.includes(code)), [], 'a check that runs, and each open rule asked or settled');
  }
});

test('a level a soft signal raised says so in every full reply, with the person\'s way to lower it; a danger zone has none', async () => {
  const io = bookWorld({ files: FILES });
  writeConfig(io, { protect: ['lib/**'], danger: ['lib/pay/**'] });
  const risky = { ...head, level: 'micro', records: plans('lib/billing/charge.js') };
  const made = await verbs.create(io, { rest: [wire(risky)] });
  const raised = 'level: critical work (proposed small fix: the level runs higher than proposed: code decides, going up is free: a risk area in a planned '
    + 'path (billing: lib/billing/charge.js)); only the person lowers it: where they say it is not that risky, record {"t":"waiver","reason":"<why it is not that risky>","by":"",'
    + '"said":"<their own words, copied from their message>"}';
  assert.equal(made.text.split('\n')[0], raised, 'the new says why and how');
  assert.equal((await verbs.ready(io, { rest: [made.out.id] })).text.split('\n')[0], raised, 'and so does ready, each time it is asked');
  const waived = await verbs.add(io, { rest: [made.out.id, wire({ t: 'waiver', reason: 'one constant, no payment code', by: 'Amy' })] });
  assert.ok(!waived.text.includes('level: critical work'), `their waiver lowered it: ${waived.text}`);
  const zone = await verbs.create(io, { rest: [wire({ ...head, level: 'normal', records: plans('lib/pay/charge.js') })] });
  assert.ok(!zone.text.includes('only the person lowers it'), 'a danger zone is never waived, so no waiver is offered');
});

test('one file gives one level and one reason whatever a plan says of itself, and a plan\'s words alone raise nothing', async () => {
  const io = bookWorld({ files: FILES });
  writeConfig(io, { protect: ['src/**'] });
  const levelOf = async (prose, file) => (await verbs.show(io, { rest: [(await verbs.create(io, { rest: [wire({ ...prose, kind: 'feature', level: 'normal',
    records: plans(file) })] })).out.id] })).text.split('\n').find((line) => line.startsWith('level: '));
  const proses = [{ title: 'One quote for an order', why: 'pricing owns the quote that billing and payment read', success: 'one total' },
    { title: 'A fee on late orders', why: 'some shops add a fee', success: 'the fee shows' },
    { title: 'Vouchers', why: 'shops hand out vouchers', success: 'a voucher lowers the total' }];
  const levels = [];
  for (const prose of proses) levels.push(await levelOf(prose, 'src/billing/charge.js'));
  assert.ok(levels[0].startsWith('level: critical work (proposed normal work: the level runs higher than proposed: code decides, going up is free: '
    + 'a risk area in a planned path (billing: src/billing/charge.js))'), levels[0]);
  assert.deepEqual(levels, [levels[0], levels[0], levels[0]], 'the same file: the same level, for the same reason');
  assert.equal(await levelOf({ title: 'Pricing rounding', why: 'the billing and payment totals round', success: 'pricing rounds down' }, 'src/utils/round.js'),
    LEVEL_KEPT, 'no path raises it: it runs as proposed, and says what keeps it there');
});

test('a risk area is a folder or a file of a planned path named so, whole; a word inside a name, a test or a doc is none', async () => {
  const io = bookWorld({ files: FILES });
  const signalsFor = async (...files) => (await verbs.create(io, { rest: [wire({ ...head, level: 'normal', records: plans(...files) })] })).out.state.level.signals;
  const AREA = 'a risk area in a planned path';
  assert.deepEqual(await signalsFor('app/auth/Token.rb', 'lib/Billing.js', 'src/payments/**'),
    [`${AREA} (auth: app/auth/Token.rb)`, `${AREA} (billing: lib/Billing.js)`, `${AREA} (payments: src/payments/**)`]);
  assert.deepEqual(await signalsFor('app/models/LoginSession.rb', 'lib/session-store.js', 'src/orders/price-label.ts', '.github/workflows/test.yml',
    'src/ci.ts', 'lib/authors.js'), [], 'a word inside a name, a session list, a price label, a workflow: none');
  assert.deepEqual(await signalsFor('test/auth/login.test.js', 'docs/billing.md'), [], 'a test or a doc names what it covers: no risk area');
});

test('the repository\'s own risk list decides in place of the built-in one, and the level line says that it did', async () => {
  const io = bookWorld({ files: FILES });
  writeConfig(io, { protect: ['src/**', 'lib/**'], risk: ['Pricing'] });
  const lineFor = async (level, file) => (await verbs.show(io, { rest: [(await verbs.create(io, { rest: [wire({ ...head, level,
    records: plans(file) })] })).out.id] })).text.split('\n').find((line) => line.startsWith('level: '));
  assert.ok((await lineFor('normal', 'src/pricing/quote.ts')).startsWith('level: critical work (proposed normal work: the level runs higher than proposed: '
    + 'code decides, going up is free: a risk area in a planned path (pricing: src/pricing/quote.ts, named in this repository\'s `risk` list)); '
    + 'only the person lowers it'), 'an area the repository names raises it, said as the repository\'s');
  assert.equal(await lineFor('normal', 'lib/billing/charge.js'), `${LEVEL_KEPT.slice(0, -1)}; this repository's \`risk\` list (.decisionbook/config.json) `
    + 'leaves out billing: lib/billing/charge.js)', 'a built-in area it leaves out raises nothing, and the line says what was left out');
  assert.equal(await lineFor('normal', 'src/utils/round.js'), LEVEL_KEPT, 'a path in no area says nothing of the list');
  writeConfig(io, { protect: ['src/**', 'lib/**'], risk: [] });
  assert.ok((await lineFor('micro', 'lib/billing/charge.js')).startsWith('level: small fix (as proposed: '), 'an empty list: no risk area here');
  writeConfig(io, { protect: ['src/**', 'lib/**'], risk: 'pricing' });
  assert.equal((await decisionbook.handlers.session(starting('s2'), io)).code, 'policy-unreadable', 'a list that does not read is never read as none');
});

const RISKY = 'This is risky, treat it as critical work.';
/** A plan of normal work on the shop's basket in session s1, and what `add`, `say` and the policy file answer. */
async function basketWorld(config = {}) {
  const io = bookWorld({ files: { 'src/basket-view/list.js': 'a\n', 'src/basket-view/list.test.js': 'a\n' } });
  writeConfig(io, { protect: ['src/**'], ...config });
  io.session = 's1';
  const say = (prompt) => decisionbook.handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
  await say('Show the basket as a list.');
  const plan = async (title) => (await verbs.create(io, { rest: [wire({ ...head, title, level: 'normal', records: plans('src/basket-view/list.js', 'src/basket-view/list.test.js') })] })).out.id;
  const id = await plan('Basket list');
  const add = (record, to = id) => verbs.add(io, { rest: [to, wire(record)] });
  return { io, id, say, plan, add, risk: () => JSON.parse(io.fs.readText('.decisionbook/config.json')).risk };
}
const raised = { t: 'decision', key: 'plan.level', value: 'critical', why: 'their word', whose: 'person', said: RISKY };
const areaAnswer = (value, said) => ({ t: 'decision', key: 'risk-area.basket-view', value, why: 'their answer', whose: 'person', said });
const ASKED = 'Ask them once, with your next message and in their language: "From now on, should every change in "basket-view" count as risky?';

test('the person raises a plan to critical work in their own words, and is asked once whether its area is risky from now on', async () => {
  const w = await basketWorld();
  await w.say(RISKY);
  const told = await w.add(raised);
  assert.ok(told.text.includes(ASKED) && told.text.includes('"key":"risk-area.basket-view","value":"risky"'), told.text);
  assert.ok((await verbs.show(w.io, { rest: [w.id] })).text.includes('\nlevel: critical work (the person raised it in their own words)'));
  assert.ok(!(await w.add({ t: 'note', text: 'read' })).text.includes(ASKED), 'asked once');
  await w.say('Yes, always.');
  const kept = await w.add(areaAnswer('risky', 'Yes, always.'));
  assert.deepEqual([w.risk().slice(-2), kept.text.includes('basket-view: a risk area of this repository from now on')], [['built-in', 'basket-view'], true], kept.text);
  const decided = planRecords(w.io, w.id).at(-1);
  assert.deepEqual([decided.by, decided.said, typeof decided.at], ['Amy', 'Yes, always.', 'string'], 'who and when');
  const next = await w.plan('Basket colours');
  const line = (await verbs.show(w.io, { rest: [next] })).text.split('\n').find((one) => one.startsWith('level: '));
  assert.ok(line.includes('a risk area in a planned path (basket-view: src/basket-view/list.js, named in this repository\'s `risk` list)'), line);
  const paid = await verbs.create(w.io, { rest: [wire({ ...head, title: 'Refunds', level: 'normal', records: plans('src/refund.js') })] });
  assert.deepEqual([paid.out.state.level.level, paid.out.state.level.signals], ['critical', ['a risk area in a planned path (refund: src/refund.js)']], 'the built-in areas stay in force beside it, and are not said to be its own');
});

// the built-in areas of release 0.33.3, which reads the names of a `risk` list alone: `built-in` is one more folder name to it
const NAMES_0333 = ['auth', 'authn', 'authz', 'authentication', 'authorization', 'login', 'password', 'passwords', 'permission', 'permissions', 'billing', 'payment', 'payments',
  'payout', 'payouts', 'refund', 'refunds', 'invoice', 'invoices', 'subscription', 'subscriptions', 'checkout', 'kyc'];
test('the risk list an answer writes keeps every built-in area risky for a teammate whose release reads its names alone', async () => {
  for (const [config, end] of [[{}, ['built-in', 'basket-view']], [{ risk: ['built-in', 'pricing'] }, ['built-in', 'pricing', 'basket-view']], [{ risk: ['pricing'] }, null]]) {
    const w = await basketWorld(config);
    await w.say(RISKY);
    await w.add(raised);
    await w.say('Yes, always.');
    await w.add(areaAnswer('risky', 'Yes, always.'));
    if (end) assert.deepEqual([NAMES_0333.filter((name) => !w.risk().includes(name)), w.risk().slice(-end.length), new Set(w.risk()).size], [[], end, w.risk().length]);
    else assert.deepEqual(w.risk(), ['pricing', 'basket-view'], 'a list with no mark is the whole list, as the person wrote it');
    const paid = await verbs.create(w.io, { rest: [wire({ ...head, title: 'Payout file', level: 'normal', records: plans('src/payout-file.js') })] });
    assert.equal(paid.out.state.level.level, end ? 'critical' : 'normal', 'a word inside a name counts as before');
  }
});

test('an AI session never gives that answer: words the person did not type are refused, its own decision makes nothing risky', async () => {
  const w = await basketWorld();
  await w.say(RISKY);
  await w.add(raised);
  const refused = (record) => w.add(record).then(() => null, (err) => err.code);
  assert.equal(await refused(areaAnswer('risky', 'Yes, always.')), 'said-not-theirs');
  await w.say('Yes, always.');
  assert.deepEqual([await refused({ ...areaAnswer('risky', 'Yes, always.'), key: 'risk-area.billing' }), await refused(areaAnswer('yes', 'Yes, always.'))], ['record-invalid', 'record-invalid'], 'no area of this plan; no such answer');
  await w.add({ ...areaAnswer('risky'), whose: 'assumed', said: undefined });
  assert.equal(w.risk(), undefined);
  // a no is kept too, so the area is not asked about again; an area in force already is not asked about at all
  await w.say('No, only this time.');
  await w.add(areaAnswer('ordinary', 'No, only this time.'));
  const again = await w.plan('Basket colours');
  await w.say(RISKY);
  assert.deepEqual([(await w.add(raised, again)).text.includes('From now on, should every change'), w.risk()], [false, undefined]);
  const own = await basketWorld({ risk: ['basket-view'] });
  await own.say(RISKY);
  assert.ok(!(await own.add(raised)).text.includes('From now on, should every change'));
});
