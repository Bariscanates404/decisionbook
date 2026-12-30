// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A plan closed with its record in no commit yet is ONE state: whatever holds an edit in it names a step that lifts it. Each shape that once
// hung, by hand; then random walks of real verbs, each held edit wayTaken by the way its own text names until the edit passes.
const test = require('node:test');
const assert = require('node:assert/strict');
const kit = require('@atlasbound/kit');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { begin, added, committedAs, readFor, logFile, writeConfig, editEvent, starting, textOf, readyOne, recordsFor, bookWorld, closeAnswer, ruling, leavesOthers } = require('./world.cjs');
const { TERMS, commitOf, providerOf, pinnedAt, pinnedWorld } = require('./pinned.cjs');

const YES = { t: 'confirm', by: 'Amy', said: 'yes, go ahead' };
const FILES = ['src/a.js', 'src/b.js', 'src/c.js', 'src/auth/x.js', 'apps/booking/p.js'];
const PIN = '.treaty/pins/booking.ct-price.json';
/** A clone whose apps/booking is under a pinned contract, with a small fix of src/a.js and src/b.js closed on its commit, the record in none. */
async function closedFix({ isClosed = true } = {}) {
  const pricing = providerOf();
  const [first, second] = [pricing.revise([TERMS.minor, TERMS.writer]), pricing.revise([{ ...TERMS.minor, says: { ...TERMS.minor.says, scale: 0 } }, TERMS.writer])];
  const pinAt = (version, n) => JSON.stringify(pinnedAt(pricing, version, { here: true, commit: commitOf(n), terms: ['tm-minor-units'] }));
  const io = pinnedWorld({ pins: { 'booking.ct-price': pinAt(first, 1) }, trust: pricing.trust, files: Object.fromEntries(FILES.map((file) => [file, 'x\n'])),
    objects: { [commitOf(1)]: { [pricing.path]: first.bytes }, [commitOf(2)]: { [pricing.path]: second.bytes } } });
  writeConfig(io, { protect: ['src/**', 'apps/**'] });
  await handlers.start(starting('s1'), io);
  const id = await fixReady(io, ['src/a.js', 'src/b.js']);
  if (isClosed) await closeNow(io, id, 'src/a.js');
  return { io, id, movePin: () => io.fs.writeAtomic(PIN, pinAt(second, 2)) };
}
let commits = 0;
async function closeNow(io, id, file) {
  commits += 1;
  committedAs(io, `c${commits}`, `v${commits}\n`, file);
  const said = await closeAnswer(io, id);
  if (!said) io.state.changed = [...new Set([...io.state.changed, logFile(id)])];
  return said;
}
/** A small fix of `files` made READY by the person at their terminal: its id. */
async function fixReady(io, files, title = 'Rename the helper') {
  const id = await begin(io, { title, kind: 'refactor', level: 'micro' });
  await readFor(io, id, files, 's0');
  await added(io, id, [{ t: 'research', tool: 'read', asked: 'where', answer: 'here', source: `${files[0]}:1` }, ...files.map((file) => ({ t: 'link', rel: 'plans', to: `file:${file}`, why: 'the code' }))]);
  await finish(io, id);
  return id;
}
/** What a draft or a grown plan still lacks, filled as `ready` asks for it, then the person's yes: { ready }. */
async function finish(io, id) {
  const { out } = await verbs.ready(io, { rest: [id] });
  if (out.ready || !out.level) return out;
  const { out: shown } = await verbs.show(io, { rest: [id], flags: { full: true } });
  const missing = out.unmet.map((row) => row.id);
  const named = { t: 'assumption', text: 'tm-minor-units: stays as it is', why: 'the contract ct-price', changes: 'nothing-seen' };
  const lacks = [...(missing.some((row) => !['confirm', 'contracts'].includes(row)) ? recordsFor(out.level.level, [], `.w${id.slice(-4)}`).filter((r) => r.t !== 'confirm').map((r) => (r.t === 'research' ? { ...r, source: `${shown.plan[0]}:1` } : r)) : []),
    ...shown.plan.map((file) => ({ t: 'item', kind: 'no-fork', file, text: 'read whole and nothing in it is open' })), ...(missing.includes('contracts') ? [named] : [])];
  await readFor(io, id, shown.plan, 's0');
  for (const record of lacks) await added(io, id, record).catch(() => null);
  await leavesOthers(io, id); // a decision of another plan on its files stays as it is
  await added(io, id, YES).catch(() => null);
  return (await verbs.ready(io, { rest: [id] })).out;
}

const edits = (io, file, more = {}) => handlers.preEdit({ ...editEvent(file), permission_mode: 'default', tool_use_id: `t-${file}`, ...more }, io);
/** The person says yes to an edit outside the plan: the file joins it. */
const joins = async (io, file) => { assert.equal((await edits(io, file)).code, 'plan-outside'); await handlers.postEdit({ ...editEvent(file), tool_use_id: `t-${file}`, hook_event_name: 'PostToolUse' }, io); };
/** The records a text hands, each written out in it. */
const handedIn = (text) => text.split('{"t":').slice(1).map((part) => JSON.parse(`{"t":${part.slice(0, part.indexOf('}') + 1)}`));
/** Follow the way each denial of an edit of `file` names (by session `as`, in permission mode `mode`), word for word, until it passes: the codes met;
 * `stuck` where eight steps did not lift it. */
async function wayTaken(io, file, { as = 's1', mode = 'default' } = {}) {
  const met = [];
  for (let step = 0; step < 8; step += 1) {
    const said = await edits(io, file, { session_id: as, permission_mode: mode });
    if (said.verdict === 'allow') return met;
    met.push(said.code);
    const reason = said.reason ?? '';
    const isUnasked = reason.includes('What works in this mode: ');
    assert.equal(isUnasked, said.verdict === 'deny' && ['plan-outside', 'plan-out-of-scope', 'plan-not-here'].includes(said.code), `${mode}: ${reason}`);
    const records = (io.fs.list('.decisionbook') ?? []).map((name) => `.decisionbook/${name}`).filter((key) => reason.includes(`git add ${key}`));
    if (records.length) io.state.changed = io.state.changed.filter((key) => !records.includes(key)); // the one commit it prints
    else if (reason.includes('run atlasbound decisionbook ready')) {
      if (!(await verbs.ready(io, { rest: [said.plan] })).out.ready) await finish(io, said.plan); // it prints each row the plan lacks
    } else if (isUnasked) { // no one is asked in this mode: the file planned, shown, and the yes they type recorded, as its text hands them
      for (const record of handedIn(reason.slice(reason.indexOf('What works in this mode: ')))) await added(io, said.plan, record.t === 'confirm' ? YES : record);
    } else if (said.code === 'plan-other-task') { // a new of its own, on that plan's files too, in the session that has the task
      const own = { title: `Task of ${as} on ${file}`, why: 'its own', success: 'it shows', kind: 'refactor', level: 'micro', records: [{ t: 'research', tool: 'read', asked: 'where', answer: 'here', source: `${file}:1` }, { t: 'link', rel: 'plans', to: `file:${file}`, why: 'the code' }] };
      const { out } = await verbs.create({ ...io, session: as }, { rest: [JSON.stringify(own)] });
      await finish(io, out.id);
    } else if (said.code === 'plan-outside') await handlers.postEdit({ ...editEvent(file), session_id: as, tool_use_id: `t-${file}`, hook_event_name: 'PostToolUse' }, io);
    else if (['plan-draft-here', 'plan-outgrown'].includes(said.code)) await finish(io, said.plan);
    else if (said.code === 'plan-none') await fixReady(io, [file], `More of ${file}`);
    else return [...met, 'stuck', reason];
  }
  return [...met, 'stuck'];
}

test('a file let into a small fix already closed: the held edit names the commit of its record, and that lifts it', async () => {
  for (const [file, more] of [['src/c.js', 'a third file'], ['src/auth/x.js', 'a risk area'], ['apps/booking/p.js', 'a file under a pinned contract']]) {
    const { io, id } = await closedFix();
    assert.deepEqual(ruling(await edits(io, 'src/a.js')), ['allow', 'gate-in-scope'], 'the work goes on under it');
    await joins(io, file);
    const held = await edits(io, 'src/a.js');
    assert.equal(held.verdict, 'deny', more);
    assert.ok(held.reason.includes(`git add ${logFile(id)}`) && !held.reason.includes('decisionbook ready'), held.reason);
    const start = textOf(await handlers.session(starting('s2'), io));
    assert.ok(start.includes(`git add ${logFile(id)}`) && start.includes('covers no more work') && !start.includes('No plan on this branch'), start);
    assert.equal(start.split(`git add ${logFile(id)}`).length, 2, 'the one commit is said once');
    assert.ok(!(await wayTaken(io, 'src/a.js')).includes('stuck'), more);
  }
  const { io, id } = await closedFix({ isClosed: false });
  await joins(io, 'src/c.js');
  assert.ok((await edits(io, 'src/a.js')).reason.includes('decisionbook ready'), 'near miss: a plan not closed is made READY again');
  assert.deepEqual([(await finish(io, id)).ready, ruling(await edits(io, 'src/a.js'))], [true, ['allow', 'gate-in-scope']]);
});

test('a schema file inside a closed plan of normal work: the held edit names the commit of its record, and that lifts it', async () => {
  const io = bookWorld({ files: { 'src/report/a.js': 'a\n' } });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  const schema = 'src/report/db/schema.sql';
  const open = await edits(io, schema);
  assert.deepEqual([...ruling(open), open.reason.includes('decisionbook ready')], ['deny', 'plan-not-critical', true], 'near miss: a plan not closed is made READY again');
  assert.equal(await closeNow(io, id, 'src/report/a.js'), null);
  const held = await edits(io, schema);
  assert.deepEqual([...ruling(held), held.reason.includes(`git add ${logFile(id)}`), held.reason.includes('decisionbook ready')], ['deny', 'plan-not-critical', true, false], held.reason);
  assert.ok(!(await wayTaken(io, schema)).includes('stuck'));
});

test('a pin that moves under a closed plan: held with the commit as its way; the draft of new work on its files goes first', async () => {
  const { io, id, movePin } = await closedFix();
  await joins(io, 'apps/booking/p.js');
  movePin();
  assert.ok((await edits(io, 'apps/booking/p.js')).reason.includes(`git add ${logFile(id)}`));
  const next = await begin(io, { title: 'Round the price', kind: 'refactor', level: 'micro' });
  await added(io, next, { t: 'link', rel: 'plans', to: 'file:src/a.js', why: 'the code' });
  const held = await edits(io, 'src/a.js');
  assert.deepEqual([held.code, held.plan], ['plan-draft-here', next], 'a draft begun since names the file: its own edit waits for its own yes');
  assert.ok(!(await wayTaken(io, 'src/a.js')).includes('stuck'));
});

test('beside a newer READY plan a closed one stays closed, but for more work of its own, which a second close records', async () => {
  const proven = `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'proven', title: 'Proven', extends: 'standard', done: { proof: 'checks' } })}\n`;
  const io = bookWorld({ files: { 'src/cart/a.js': 'a\n', 'src/pay/b.js': 'a\n', '.decisionbook/methods/proven.json': proven } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'proven' } });
  await handlers.start(starting('s1'), io);
  const ran = () => handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' } }, io);
  io.git.commits = async (base) => io.state.commits.slice(io.state.commits.findIndex((c) => c.sha === base) + 1); // one line, oldest first
  const one = (await readyOne(io, { plans: ['src/cart/**'], title: 'Cart code' })).id;
  committedAs(io, 'a1', 'b\n', 'src/cart/a.js');
  io.state.head = 'a1';
  await ran();
  await verbs.close(io, { rest: [one] });
  io.state.changed = [logFile(one)];
  await readyOne(io, { plans: ['src/pay/**'], title: 'Pay code' });
  committedAs(io, 'p1', 'c\n', 'src/pay/b.js');
  for (const said of [await verbs.close(io, { rest: [one] }), await verbs.ready(io, { rest: [one] })]) {
    assert.deepEqual([said.out.code, said.text.includes(`git add ${logFile(one)}`)], ['plan-close-done', true], said.text);
  }
  assert.ok((await verbs.show(io, { rest: [one] })).text.includes(`is closed and no commit holds its record yet: the next step is that one commit`));
  committedAs(io, 'a2', 'c\n', 'src/cart/a.js');
  const [code, said] = await closeAnswer(io, one);
  assert.deepEqual([code, said.includes('the close before it stands: '), said.includes(`git add ${logFile(one)}`)], ['close-unproven', true, true], said);
  await ran();
  assert.deepEqual((await verbs.close(io, { rest: [one] })).out.own.map((c) => c.sha), ['a1', 'a2'], 'the later commit is in the record too');
  const parked = bookWorld({ files: { 'src/cart/a.js': 'a\n', 'src/pay/b.js': 'a\n', '.decisionbook/methods/proven.json': proven } });
  writeConfig(parked, { protect: ['src/**'], method: { default: 'proven' } });
  const older = (await readyOne(parked, { plans: ['src/cart/**'], title: 'Cart code' })).id;
  await readyOne(parked, { plans: ['src/pay/**'], title: 'Pay code' });
  committedAs(parked, 'a1', 'b\n', 'src/cart/a.js');
  assert.equal((await closeAnswer(parked, older))[0], 'close-unproven');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' } }, parked);
  assert.equal(await closeAnswer(parked, older), null, 'a parked plan\'s run counts for its own close');
});

test('the seams of a plan on a pinned contract: its terms while its close is in no commit, the pin after; a lost start is said', async () => {
  const { io } = await closedFix();
  io.state.changed = []; // the first fix is done and committed
  const id = await fixReady(io, ['apps/booking/p.js'], 'Round the price');
  const contractOf = async () => (({ from, seams, mandatory }) => [from, seams.find((one) => one.seam === 'contract').hits, ['causal-contract', 'blast-radius'].every((lens) => mandatory.includes(lens))])(
    (await verbs.seams(io, { rest: [id] })).out);
  await closeNow(io, id, 'apps/booking/p.js');
  assert.deepEqual(await contractOf(), ['work', ['booking.ct-price#tm-minor-units'], true]);
  io.state.changed = [];
  assert.deepEqual(await contractOf(), ['work', ['booking.ct-price'], true], 'closed for good: what its READY says it rested on');
  Object.assign(io.git, { commits: async () => null, changedSince: async () => null }); // the port's answer for a start this clone lacks
  assert.deepEqual(await contractOf(), ['lost', ['booking.ct-price'], true]);
  const said = (await verbs.seams(io, { rest: [id] })).text;
  assert.ok(said.includes('the commit it began at is not in this clone') && !said.includes('no work yet'), said);
});

/** A seeded choice, the same walk each time. */
function walkOf(seed) {
  let state = kit.hash.sha256(`ways ${seed}`);
  const next = () => { state = kit.hash.sha256(state); return Number.parseInt(state.slice(0, 8), 16) / 2 ** 32; };
  return { pick: (list) => list[Math.floor(next() * list.length)], chance: (p) => next() < p };
}
test('random walks: every held edit is lifted by the way its text names, in each permission mode, by a second task too', async () => {
  const seen = new Set();
  for (let seed = 0; seed < Number(process.env.WALKS ?? 40); seed += 1) {
    const { pick, chance } = walkOf(seed);
    const { io, id, movePin } = await closedFix({ isClosed: chance(0.8) });
    const ids = [id];
    const file = () => pick(FILES);
    const steps = [async () => { const at = file(); if ((await edits(io, at)).code === 'plan-outside') await joins(io, at); },
      () => closeNow(io, pick(ids), file()), () => verbs.ready(io, { rest: [pick(ids)] }), () => movePin(), () => { io.state.changed = []; },
      () => writeConfig(io, { protect: ['src/**', 'apps/**'], ...(chance(0.6) && { method: { default: pick(['standard', 'critical', 'gone']) } }) }),
      async () => ids.push(await begin(io, { title: `Work ${ids.length}`, kind: 'refactor', level: 'micro', records: [{ t: 'link', rel: 'plans', to: `file:${file()}`, why: 'the code' }] })),
      async () => ids.push(await fixReady(io, [file()], `Fix ${ids.length}`)), () => added(io, pick(ids), YES), () => added(io, pick(ids), { t: 'aside', by: 'Amy', said: 'set it aside' })];
    for (let i = 0; i < 6; i += 1) await Promise.resolve().then(pick(steps)).catch((err) => assert.ok(err.code, err.stack));
    writeConfig(io, { protect: ['src/**', 'apps/**'], ...(chance(0.5) && { method: { default: 'standard' } }) }); // a policy that names no method at all is another file's hold
    const how = { mode: pick(['default', 'dontAsk', 'bypassPermissions', 'auto']), as: pick(['s1', 's2']) };
    if (how.as === 's2') { // a later session, with a task of its own
      await handlers.start(starting('s2'), io);
      await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's2', prompt: 'Add a header line to the export of the report, with a test' }, io);
    }
    for (const at of FILES) {
      const met = await wayTaken(io, at, how);
      assert.ok(!met.includes('stuck'), `walk ${seed}, ${at}, ${how.as} in ${how.mode}: ${met.join(' > ')}`);
      met.forEach((code) => seen.add(`${code}${how.mode === 'default' ? '' : ' unasked'}`));
    }
  }
  const met = ['plan-none', 'plan-draft-here', 'plan-outside', 'plan-outside unasked', 'plan-method-moved', 'plan-other-task', 'plan-other-task unasked'];
  assert.ok(met.every((code) => seen.has(code)), [...seen].join(', '));
});
