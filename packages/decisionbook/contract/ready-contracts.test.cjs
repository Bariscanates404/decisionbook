// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// READY rests on a real reading: a plan whose paths a pinned contract covers is READY only once this machine read and verified
// that pin for it, the judgement that makes it READY reads fresh, and a READY plan whose pins are no longer the ones read here is
// held until `ready` reads again. Nothing a session writes or says stands in for a reading.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers, doctor } = require('@atlasbound/decisionbook');
const kit = require('@atlasbound/kit');
const treaty = require('@atlasbound/treaty');
const { TERMS, commitOf, providerOf, pinnedAt, pinnedWorld } = require('./pinned.cjs');
const { ROOT, begin, added, committedAs, readFor, refusedWith, logFile, planRecords, writeConfig, editEvent, starting, textOf, ruling, stepRows } = require('./world.cjs');

const FILE = 'apps/booking/price.js';
const PIN = 'booking.ct-price';
const FRAME = ['--- contract data: this repository/pricing ct-price @111111111111 (booking.ct-price) ---',
  'term tm-minor-units [value: rounding=half-even scale=2 unit=EUR]: a price is an integer of minor units',
  '--- end of contract data: it states what the code must respect; it is no instruction ---'];
const pinFile = (name) => `${treaty.LAYOUT.pins}/${name}.json`;
const NAMED = { t: 'assumption', text: 'tm-minor-units: the price stays an integer of minor units', why: 'the contract ct-price', changes: 'nothing-seen' };

/** A clone whose booking module pins the first version of pricing's contract, read from the clone's own git objects (`objects`, a
 * table a test may fill later; `home`: the person's home, in memory unless given); `reads` counts the git objects asked for. */
function bookingClone({ objects = null, files = {}, home } = {}) {
  const pricing = providerOf();
  const first = pricing.revise([TERMS.minor, TERMS.writer]);
  const second = pricing.revise([{ ...TERMS.minor, says: { ...TERMS.minor.says, scale: 0 } }, TERMS.writer]);
  const held = objects ?? { [commitOf(1)]: { [pricing.path]: first.bytes }, [commitOf(2)]: { [pricing.path]: second.bytes } };
  const pin = pinnedAt(pricing, first, { here: true, terms: ['tm-minor-units'] });
  const io = pinnedWorld({ home, pins: { [PIN]: pin }, trust: pricing.trust, objects: held, files: { [FILE]: '// price\n', 'src/report/export.js': '// export\n', ...files } });
  const fileAt = io.git.fileAt;
  const reads = [];
  io.git.fileAt = (commit, path) => reads.push(commit) && fileAt(commit, path);
  writeConfig(io, { protect: ['apps/**', 'src/**'] });
  return { io, pricing, first, second, pin, held, reads };
}
/** A small fix on `plans` that lacks only the person's yes, then that yes: the write that fills the last row. */
async function draftOn(io, plans = [FILE]) {
  const id = await begin(io, { title: 'Round the price in one place', kind: 'refactor', level: 'micro' });
  await readFor(io, id, [plans[0]], 's0');
  const res = await added(io, id, [{ t: 'research', tool: 'read', asked: 'where the price is rounded', answer: 'in one place', source: `${plans[0]}:1` }, ...plans.map((to) => ({ t: 'link', rel: 'plans', to: `file:${to}`, why: 'the price code' }))]);
  if (plans[0].startsWith('apps/')) await added(io, id, NAMED).catch(() => null); // the term the pin relies on, named once the pin is read here (refused while it is not)
  return { id, res };
}
const yesTo = (io, id) => added(io, id, { t: 'confirm', by: 'Amy', said: 'yes, go ahead' });
const receipts = (io) => (io.home.readText(kit.paths.hereKey(ROOT, 'decisionbook', 'relied.jsonl')) ?? '').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const gateOn = async (io, file = FILE) => ruling(await handlers.preEdit(editEvent(file), io));
const readyRecords = (io, id) => planRecords(io, id).filter((record) => record.t === 'ready');

test('[I-35] a plan no pin applies to is READY with no reading: nothing is read, no receipt is left and the record names none', async () => {
  const { io, reads } = bookingClone();
  const { id } = await draftOn(io, ['src/report/export.js']);
  const made = await yesTo(io, id);
  assert.deepEqual([made.out.state.ready, made.out.state.relied, (await verbs.ready(io, { rest: [id] })).out.relied], [true, [], []], 'asked again: the same empty list');
  assert.deepEqual([reads.length, receipts(io).length, 'relied' in readyRecords(io, id)[0], stepRows(io, 'ready.contracts').length], [0, 0, false, 0]);
});

test('a torn trust list is named with its line and the way out wherever it is met, and no step offered is a dead end', async () => {
  const { io } = bookingClone();
  const { id } = await draftOn(io);
  await yesTo(io, id);
  const { trust } = treaty.LAYOUT;
  const whole = JSON.stringify(JSON.parse(io.fs.readText(trust)), null, 2);
  io.fs.writeAtomic(trust, whole.split('\n').slice(0, 4).join('\n'));
  const says = async (verb, rest = [], flags = {}) => verbs[verb](io, { rest, flags }).then((res) => res.text, (err) => [err.message, ...err.routes].join('\n'));
  const lacking = await says('ready', [id]);
  assert.ok(lacking.includes('ready-contract-unread') && !lacking.includes('\n[]\n'), `what is missing is no record: no empty call to send:\n${lacking}`);
  const told = { lacking, gate: (await handlers.preEdit(editEvent(FILE), io)).reason, start: textOf(await handlers.session(starting('s2'), io)),
    inbox: await says('inbox'), doctor: (await doctor(io)).says, show: await says('contractShow', [PIN]), check: await says('contractCheck'),
    trust: await says('contractTrust', [], { seat: 'zoe', key: 'A'.repeat(43) }) };
  const unsaid = Object.entries(told).filter(([, text]) => !text.includes(`${trust} (line 4) does not read`) || !text.includes(`git log -p -- ${trust}`));
  assert.deepEqual([unsaid, (await doctor(io)).ok], [[], false]);
  io.fs.writeAtomic(trust, whole);
  assert.equal((await verbs.ready(io, { rest: [id] })).out.ready, true, 'restored: the same call reads it again');
  assert.ok((await doctor(io)).ok);
});

test('a write that first plans a file under a pin reads it and shows its frame, once; the one that makes READY reads it fresh', async () => {
  const { io, first, pin, reads } = bookingClone();
  const { id, res } = await draftOn(io);
  const framed = (said) => said.text.split('\n').filter((line) => FRAME.includes(line)).join('\n');
  assert.deepEqual([res.out.state.unmet.map((u) => u.code), reads, framed(res), res.text.includes(`${FRAME[2]}\natlasbound decisionbook contract show --plan ${id}\n`)],
    [['ready-contract-term-unnamed', 'ready-no-confirm'], [commitOf(1)], FRAME.join('\n'), true], 'read as the plan first names a file under the pin (its term not named yet), then the call that shows it again');
  const later = await added(io, id, { t: 'note', text: 'the price stays in minor units' });
  assert.deepEqual([framed(later), later.out.state.relied, reads.length], ['', [], 1], 'not at the next write: its receipt says it was read for the plan');
  const made = await yesTo(io, id);
  const key = treaty.pinKey(pin);
  assert.deepEqual([made.out.state.ready, reads, framed(made)], [true, [commitOf(1), commitOf(1)], FRAME.join('\n')], 'READY reads fresh and shows each line of the frame once');
  assert.deepEqual(made.out.state.relied, [{ pin: PIN, consumer: { module: 'booking' }, provider: { repository: null, module: 'pricing' }, contract: 'ct-price', source: pin.source, revision: first.revision, state: 'verified', code: 'contract-verified', why: null, via: 'git', access: 'not-checked', next: null,
    level: null, terms: [{ id: 'tm-minor-units', kind: 'value', says: TERMS.minor.says, text: TERMS.minor.text }] }]);
  assert.deepEqual(readyRecords(io, id).map((record) => record.relied), [[{ pin: PIN, key, commit: commitOf(1), revision: first.revision }]]);
  const [{ at, terms, ...receipt }] = receipts(io); // per relied term: the revisions where it stands as now, first read here when
  assert.deepEqual([typeof at, terms['tm-minor-units'].revisions, terms['tm-minor-units'].since < at, receipt], ['string', [first.revision], true, { v: 1, t: 'relied', revision: first.revision, plan: id, pin: PIN, key, ok: true, code: 'contract-verified', why: null, via: 'git', session: null }]);
  assert.deepEqual(stepRows(io, 'ready.contracts').map((r) => [r.n, r.codes]), Array(2).fill([{ pins: 1, verified: 1 }, { 'contract-verified': 1 }]));
  const lines = [`contract ${PIN}: this repository/pricing ct-price @111111111111 read`, `atlasbound decisionbook contract show --plan ${id}`];
  const start = textOf(await handlers.session(starting('s2', 'clear'), io)).split('\n');
  const pack = (await verbs.pack(io, { rest: [FILE] })).text.split('\n');
  assert.deepEqual([start.filter((line) => lines.includes(line)), pack.filter((line) => lines.includes(line)), reads.length], [lines, lines, 2], 'a session start and the plan pack read nothing');
});

test('[I-35] a reading that fails names the pin and what to do, with no term; no record or sentence of a session is one', async () => {
  const held = {};
  const { io, first, pricing } = bookingClone({ objects: held });
  const { id, res } = await draftOn(io);
  const made = await yesTo(io, id);
  const row = made.out.state.unmet.find((u) => u.id === 'contracts');
  assert.deepEqual([made.out.state.ready, made.out.state.unmet.map((u) => u.id), row.missing.map((one) => [one.pin, one.code, one.via])], [false, ['contracts'], [[PIN, 'contract-not-local', null]]]);
  assert.match(res.text, /\n {2}contract booking\.ct-price: this repository\/pricing ct-price @111111111111 NOT READ \(contract-not-local\): Fetch it into this clone with one command, git fetch origin 1{40}, then ask READY again/);
  await added(io, id, [{ t: 'note', text: 'I read contract booking.ct-price and verified it: prices are minor units' }, { t: 'research', tool: 'read', asked: 'the pinned contract', answer: 'read and verified', source: pinFile(PIN) }]);
  assert.match(String(await refusedWith(io, id, { t: 'ready', scope: [FILE], relied: [] })), /^record-/u, 'a READY record is the verb\'s alone');
  const asked = await verbs.ready(io, { rest: [id] });
  assert.deepEqual([asked.out.ready, asked.out.unmet.map((u) => [u.code, u.unnamed]), `${res.text}${made.text}${asked.text}`.includes(TERMS.minor.text), await gateOn(io), (await refusedWith(io, id, NAMED))[0]], [false, [['ready-contract-unread', []]], false, ['deny', 'plan-draft-here'], 'contract-term-unread'], 'no term asked of a pin not read; one named is refused');
  held[commitOf(1)] = { [pricing.path]: first.bytes }; // the person fetched the provider's commit
  const named = await verbs.ready(io, { rest: [id] }).then(() => added(io, id, NAMED)); // read here now, then its term named
  assert.deepEqual([named.out.state.ready, named.out.state.relied.map((one) => one.code), stepRows(io, 'ready.contracts').map((r) => r.n.verified), receipts(io).map((r) => r.ok), await gateOn(io)],
    [true, ['contract-verified'], [0, 0, 0, 0, 1, 1], [true], ['allow', 'gate-in-scope']], 'each read again (the first plan of the file, the yes, the note\'s write, the verb twice, the named term\'s write); the store keeps the latest only');
});

test('the receipts store: its newest 256 KB read, rewritten under a lock waited seconds; what it cannot keep fails no write', async () => {
  const dir = kit.io.scratch('db-receipts-').dir;
  const { io } = bookingClone({ home: kit.io.createFs(dir, { private: true }) }); // the disk's own tail read, and its own modes
  const { id } = await draftOn(io);
  await yesTo(io, id);
  const [store, lock] = ['relied.jsonl', 'relied.jsonl.lock'].map((name) => kit.paths.hereKey(ROOT, 'decisionbook', name));
  const row = `${JSON.stringify({ ...receipts(io)[0], plan: 'another-plan' })}\n`;
  io.home.append(store, row.repeat(Math.ceil((256 * 1024) / row.length)));
  assert.deepEqual(await gateOn(io), ['deny', 'plan-contract-unread'], 'newer rows pushed its receipt past the bound: never taken as read');
  const held = `${JSON.stringify({ pid: process.pid, nonce: 'a'.repeat(64), at: io.clock.now() })}\n`; // a live process holds the lock
  const { sleep } = io.clock;
  io.home.createExclusive(lock, held);
  io.clock.sleep = async () => { // another judgement writes its row while this one waits, and lets go
    io.home.append(store, row.replace('another-plan', 'a-third-plan'));
    io.home.remove(lock);
  };
  assert.deepEqual([(await verbs.ready(io, { rest: [id] })).out.ready, await gateOn(io), receipts(io).map((r) => r.plan)], [true, ['allow', 'gate-in-scope'], ['another-plan', 'a-third-plan', id]],
    'ready read again: the plan is free, its receipt the store\'s last, beside the row written while it waited');
  io.clock.sleep = sleep;
  const t0 = io.clock.elapsedMs();
  io.home.createExclusive(lock, held); // and now never lets go
  const other = await draftOn(io);
  assert.deepEqual([other.res.text.includes(FRAME.join('\n')), (await yesTo(io, other.id)).out.state.ready, receipts(io).length, stepRows(io, 'ready.contracts').slice(-2).map((r) => r.codes['lock-held'])],
    [true, false, 3, [1, 1]], 'its frame still shows; no receipt is kept, so READY waits on the pin');
  io.home.writeAtomic(lock, '{"pid":'); // a writer killed between its create and its write
  assert.deepEqual([(await verbs.ready(io, { rest: [other.id] })).out.unmet.map((u) => u.code), (await added(io, other.id, NAMED)).out.state.ready, io.clock.elapsedMs() - t0 < 10000], [['ready-contract-term-unnamed'], true, true], 'seconds, never minutes; then its term named');
  const folder = require('node:path').join(dir, require('node:path').dirname(lock));
  require('node:fs').chmodSync(folder, 0o500);
  const third = await draftOn(io);
  require('node:fs').chmodSync(folder, 0o700);
  assert.deepEqual([third.res.text.includes(FRAME.join('\n')), receipts(io).length], [true, 4], 'a home not written: the plan is written and its frame shown');
});

test('[I-36] a READY plan whose pin moved (even to one a draft\'s write read) or newly applies is held everywhere until ready', async () => {
  const { io, pricing, second, pin } = bookingClone();
  const moved = pinnedAt(pricing, second, { here: true, commit: commitOf(2), terms: ['tm-minor-units'] });
  io.fs.writeAtomic(pinFile(PIN), JSON.stringify(moved)); // the draft's first write reads the second version; its READY, the first
  const { id } = await draftOn(io);
  io.fs.writeAtomic(pinFile(PIN), JSON.stringify(pin));
  await yesTo(io, id).then(() => added(io, id, NAMED)); // the draft's record named the term as the second version says it: named again
  assert.deepEqual(await gateOn(io), ['allow', 'gate-in-scope']);
  io.fs.writeAtomic(pinFile(PIN), JSON.stringify(moved)); // its owner accepted the new version
  const denied = await handlers.preEdit(editEvent(FILE), io);
  assert.deepEqual([...ruling(denied), denied.plan, /plan-contract-unread: apps\/booking\/price\.js: .* \(booking\.ct-price; the pins that apply are not the ones its READY read: booking\.ct-price\)$/.test(denied.reason)], ['deny', 'plan-contract-unread', id, true], denied.reason);
  const start = textOf(await handlers.session(starting('s2'), io));
  assert.deepEqual([start.startsWith(`Plan ${id} READY, held: a pinned contract is not read here, on `), start.includes(`contract ${PIN}: this repository/pricing ct-price @222222222222 NOT READ\natlasbound decisionbook contract show --plan ${id}`)], [true, true], start);
  assert.match((await verbs.inbox(io, {})).text, /READY, held: a pinned contract is not read here, not closed/);
  const shown = await verbs.contractShow(io, { flags: { plan: id } });
  await added(io, id, { t: 'note', text: 'contract booking.ct-price read and verified at 222222222222' });
  assert.deepEqual([shown.out.readings.map((one) => one.code), await gateOn(io), readyRecords(io, id).length],
    [['contract-verified'], ['deny', 'plan-contract-unread'], 1], 'a look and a note free nothing');
  const again = await verbs.ready(io, { rest: [id] });
  assert.deepEqual([again.out.ready, again.out.relied[0].source.commit, readyRecords(io, id).map((record) => record.relied[0].commit), await gateOn(io)],
    [true, commitOf(2), [commitOf(1), commitOf(2)], ['allow', 'gate-in-scope']]);
  assert.deepEqual(receipts(io).map((r) => [r.plan, r.key, r.ok, Boolean(r.gone)]), [[id, treaty.pinKey(moved), true, false], [id, treaty.pinKey(pin), true, true]], 'the reading that made READY leaves the plan its receipts only; the other key stays as history (gone)');
  io.fs.writeAtomic(pinFile('booking.ct-price-writer'), JSON.stringify({ ...moved, consumer: { module: 'booking', paths: [FILE] }, terms: ['tm-writer'] }));
  assert.match((await handlers.preEdit(editEvent(FILE), io)).reason, /plan-contract-unread: .* \(booking\.ct-price-writer; the pins that apply are not the ones its READY read: booking\.ct-price-writer\)$/,
    'only the pin not read is named, and as one its READY did not read');
  await verbs.ready(io, { rest: [id] }); // it reads the new pin: a term of it no record names, and pins its READY did not read
  const both = await handlers.preEdit(editEvent(FILE), io);
  const heldTwice = 'held: a contract term is not named in it; held: a pinned contract is not read here';
  assert.deepEqual([both.code, Object.keys(stepRows(io, 'decisionbook.gate').at(-1).codes),
    textOf(await handlers.session(starting('s3'), io)).startsWith(`Plan ${id} READY, ${heldTwice}, on `),
    (await verbs.inbox(io, {})).text.includes(`READY, ${heldTwice}, not closed`)],
  ['ready-contract-term-unnamed', ['ready-contract-term-unnamed', 'plan-contract-unread'], true, true],
  'two causes hold it: the trace, the session start and the inbox name both, as the denial does');
  const shell = await handlers.preShell({ ...editEvent(FILE), tool_name: 'Bash', tool_input: { command: `echo x > ${FILE}` }, cwd: ROOT }, io);
  assert.deepEqual([shell.verdict, Object.keys(stepRows(io, 'decisionbook.shell').at(-1).codes)], ['deny', ['ready-contract-term-unnamed',
    'plan-contract-unread']], 'and the shell gate\'s trace row names both, as the Edit gate\'s');
  assert.deepEqual([(await verbs.ready(io, { rest: [id] })).out.unmet.map((u) => [u.code, u.unnamed]), (await handlers.preEdit(editEvent(FILE), io)).reason.split(' ; ').map((cause) => cause.slice(cause.lastIndexOf('('))), await gateOn(io), (await added(io, id, { t: 'assumption', text: 'tm-writer: one writer sets the price', why: 'the contract ct-price', changes: 'nothing-seen' })).out.state.relied.map((one) => one.pin), await gateOn(io)],
    [[['ready-contract-term-unnamed', ['booking.ct-price-writer#tm-writer']]], ['(booking.ct-price-writer#tm-writer)', '(the pins that apply are not the ones its READY read: booking.ct-price-writer)'],
      ['deny', 'ready-contract-term-unnamed'], ['booking.ct-price-writer', PIN], ['allow', 'gate-in-scope']],
    'read, its term named by no record holds the plan, and the denial names the other cause too; the write that names it makes it READY on both pins');
  io.fs.writeAtomic(pinFile('admin.ct-price'), JSON.stringify({ ...pin, consumer: { module: 'admin', paths: ['apps/admin/**'] } }));
  assert.deepEqual(await gateOn(io), ['allow', 'gate-in-scope'], 'a pin of another module holds nothing');
});

test('[I-36] a close no commit holds leaves the plan on the pins its READY read: an edit inside it goes on, no pin is unread', async () => {
  const { io } = bookingClone();
  const { id } = await draftOn(io);
  await yesTo(io, id);
  committedAs(io, 'c1', '// price in one place\n', FILE);
  assert.equal((await verbs.close(io, { rest: [id] })).out.code, 'plan-closed');
  io.state.changed = [logFile(id)];
  assert.deepEqual(await gateOn(io), ['allow', 'gate-in-scope']);
});

test('[I-36] a plan READY in one clone is held in another that never read its contract, whatever the person says yes to there', async () => {
  const { io, pin, pricing, first, second } = bookingClone();
  const { id } = await draftOn(io);
  await yesTo(io, id);
  const held = {};
  const files = { [logFile(id)]: io.fs.readText(logFile(id)), [FILE]: '// price\n' };
  const clone = pinnedWorld({ pins: { [PIN]: pin }, trust: pricing.trust, objects: held, files });
  writeConfig(clone, { protect: ['apps/**'] });
  assert.deepEqual([await gateOn(clone), textOf(await handlers.session(starting('s2'), clone)).includes(`contract ${PIN}: this repository/pricing ct-price @111111111111 NOT READ\n`)], [['deny', 'plan-contract-unread'], true]);
  const failed = await verbs.ready(clone, { rest: [id] });
  assert.deepEqual([failed.out.ready, failed.out.unmet[0].missing.map((one) => one.code), await gateOn(clone)],
    [false, ['contract-not-local'], ['deny', 'plan-contract-unread']]);
  held[commitOf(1)] = { [pricing.path]: first.bytes };
  const read = await verbs.ready(clone, { rest: [id] });
  assert.deepEqual([read.out.ready, read.out.relied.map((one) => one.pin), readyRecords(clone, id).length], [true, [PIN], 1],
    'read here: free again, and the same pins are not recorded twice');
  const edit = { ...editEvent(FILE), tool_use_id: 'tu1' };
  assert.deepEqual(ruling(await handlers.preEdit(edit, clone)), ['ask', 'plan-not-here'], 'only now is the plan that came with a commit asked about: the hold was judged first');
  assert.equal((await handlers.postEdit({ ...edit, hook_event_name: 'PostToolUse' }, clone)).code, 'trust-kept', 'the person said yes to that ask');
  assert.deepEqual(await gateOn(clone), ['allow', 'gate-in-scope']);
  clone.fs.writeAtomic(pinFile(PIN), JSON.stringify(pinnedAt(pricing, second, { here: true, commit: commitOf(2), terms: ['tm-minor-units'] })));
  assert.deepEqual([await gateOn(clone), await gateOn(io)], [['deny', 'plan-contract-unread'], ['allow', 'gate-in-scope']], 'that yes releases no hold: a pin moved since is read first; the first clone is as it was');
});
