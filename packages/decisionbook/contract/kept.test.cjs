// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// DecisionBook hears a promise in the prompt it is handed, with no prompt journal. It keeps only the
// matched statement on this machine, says the contract in that prompt's answer, and links a promise decided in the plan's own call.
const test = require('node:test');
const assert = require('node:assert/strict');
const decisionbook = require('@atlasbound/decisionbook');
const { READING, bookWorld, testWrite, readOf, asMode, ruling, textOf, lastN, recordsFor, planRecords, begin, added } = require('./world.cjs');
const CAP = { kept: 20 }; // black box: the published cap (contracts/promise.json)
// the store is in this repository's home folder, the one the public entry names (homeStores), never in the repository
const STORE = `${decisionbook.homeStores({ root: '/fake' })[0]}/promises.jsonl`;

const { handlers, verbs } = decisionbook;
const FILES = { 'lib/x/index.js': 'module.exports = { a, b }\n', 'lib/x/inner.js': 'x\n', 'lib/y.js': 'y\n' };
const STATEMENT = "const { a, b } = require('./lib/x')";
const PROMPT = `Please build the widget pipeline, Melbourne quarterly. Callers use: ${STATEMENT} and nothing else, zanzibar.`;
const CONTRACT = "promise (made in prompt:s1): `const { a, b } = require('./lib/x')`. A test imports only that: lib/x/index.js gives a, b; "
  + "the other files of lib/x/ are this code's own, never promised";
const prompted = (prompt, session = 's1') => ({ hook_event_name: 'UserPromptSubmit', session_id: session, prompt });
const keptRows = (io) => (io.home.readText(STORE) || '').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const noJournal = (over = {}) => bookWorld({ files: FILES, heard: null, ...over });

test('with no prompt journal, a prompt holding an import statement gets the contract in its own answer', async () => {
  const io = noJournal();
  const said = await handlers.prompt(prompted(PROMPT), io);
  assert.equal(said.say.find((s) => s.key === 'decisionbook.promise').text, CONTRACT, 'the answer to the prompt that made it');
  const n = lastN(io, 'decisionbook.prompt');
  assert.deepEqual([n.kept, n.promises, n.promise], [1, 1, 1], 'the prompt row counts what it kept and said');
  assert.equal(textOf(await handlers.recall(readOf('test/x.test.js'), io)).split('\n')[0], CONTRACT, 'a later read of a test file');
  const whole = await handlers.preEdit(asMode(testWrite('test/x.test.js', "const a = require('../lib/x')\n"), 'default'), io);
  assert.deepEqual(ruling(whole), ['ask', 'promise-unkept']);
  assert.match(whole.reason, /test\/x\.test\.js:1 `const a = require\('\.\.\/lib\/x'\)` .*\(in prompt:s1\)/);
  await handlers.postEdit({ ...testWrite('test/x.test.js', "const a = require('../lib/x')\n"), hook_event_name: 'PostToolUse' }, io); // the person's yes: it ran
  assert.deepEqual(ruling(await handlers.preEdit(asMode(testWrite('test/x.test.js', "const a = require('../lib/x')\n"), 'default'), io)), ['allow', 'gate-off'], 'after a yes');
});

test('the kept row holds the matched statement, the module, the names, the session and the time: no other word of the prompt', async () => {
  const io = noJournal();
  await handlers.prompt(prompted(PROMPT), io);
  const rows = keptRows(io);
  assert.deepEqual(rows.map((r) => Object.keys(r)), [['v', 'statement', 'module', 'names', 'session', 'at']], 'its home version and these fields, nothing else');
  assert.deepEqual(rows.map((r) => [r.statement, r.module, r.names, r.session]), [[STATEMENT, './lib/x', ['a', 'b'], 's1']]);
  assert.ok(Number.isFinite(Date.parse(rows[0].at)));
  const stored = io.home.readText(STORE);
  const others = PROMPT.replace(STATEMENT, ' ').split(/\W+/).filter((w) => w.length > 2);
  assert.deepEqual(others.filter((w) => stored.includes(w)), [], 'not one other word of the prompt');
  await handlers.prompt(prompted(`Again: ${STATEMENT}`, 's2'), io);
  assert.equal(keptRows(io).length, 1, 'the same statement is kept once, where it was first said');
  await handlers.prompt(prompted('Please make the export faster, it times out on big reports.'), io);
  assert.equal(keptRows(io).length, 1, 'a prompt with no statement keeps nothing');
});

test('the kept rows are capped by data, the oldest goes; a statement the secret reader would clip is never kept nor said', async () => {
  const io = noJournal();
  for (let i = 0; i <= CAP.kept; i += 1) await handlers.prompt(prompted(`Callers use const { f${i} } = require('./lib/y') from now on.`), io);
  const rows = keptRows(io);
  assert.equal(rows.length, CAP.kept);
  assert.deepEqual([rows[0].names, rows.at(-1).names], [['f1'], [`f${CAP.kept}`]], 'the oldest went');
  const secret = noJournal();
  const said = await handlers.prompt(prompted("Wire it: const { password = 'hunter2secret' } = require('./lib/x') please."), secret);
  assert.equal(secret.home.readText(STORE), null, 'nothing kept');
  assert.equal((said.say || []).some((s) => s.key === 'decisionbook.promise'), false, 'nothing said');
  assert.equal(lastN(secret, 'decisionbook.prompt').secret, 1, 'the row counts what it dropped');
});

test('with the journal, an old journaled prompt and a new typed one for the same module are one promise, from where first seen', async () => {
  const old = { id: 'h0.1', at: '2026-11-01T09:00:00.000Z', text: "Callers use const { a } = require('./lib/x') only." };
  const io = bookWorld({ files: FILES, heard: [old] });
  await handlers.prompt(prompted(PROMPT), io);
  const { out } = await decisionbook.debug.decisionbook(io, {});
  assert.deepEqual(out.promises.map((p) => [p.file, p.names, p.text, p.from]), [['lib/x/index.js', ['a', 'b'], STATEMENT, 'prompt:s1']]);
  const same = bookWorld({ files: FILES, heard: [{ ...old, text: `Callers use ${STATEMENT} only.` }] });
  await handlers.prompt(prompted(PROMPT), same);
  assert.deepEqual((await decisionbook.debug.decisionbook(same, {})).out.promises.map((p) => [p.text, p.from]), [[STATEMENT, 'heard:h0.1']], 'first seen in the journal');
});

test('debug decisionbook reads the own store with no journal and says the journal is not installed', async () => {
  const io = noJournal();
  await handlers.prompt(prompted(PROMPT), io);
  const { text } = await decisionbook.debug.decisionbook(io, {});
  assert.match(text, /^promise lib\/x\/index\.js gives a, b: `const \{ a, b \} = require\('\.\/lib\/x'\)` \(in prompt:s1\)$/m);
  assert.match(text, /^prompt journal: not installed$/m);
  assert.doesNotMatch((await decisionbook.debug.decisionbook(bookWorld({ files: FILES, heard: [] }), {})).text, /prompt journal/);
});

test('a promise decided in the same call as the plan link is linked in that call', async () => {
  const io = noJournal(); // a whole plan with its yes is a person's own call, outside a session
  const decision = { t: 'decision', key: 'api.x', value: STATEMENT, why: 'the task promised it', whose: 'person' };
  const res = await verbs.create(io, { rest: [JSON.stringify({ title: 'Unit tests for x', why: 'w', success: 's', kind: 'refactor', level: 'micro',
    records: [decision, ...recordsFor('micro', ['test/x.test.js'])] })] });
  assert.deepEqual(planRecords(io, res.out.id).filter((r) => r.rel === 'promise').map((r) => [r.to, r.source]), [['file:lib/x/index.js', 'decision:api.x']]);
  assert.match(res.text.split('\n')[0], /^promise, the person's words in decision:api\.x: /);
});

test('the kept statements live in this repository\'s home folder, never in the repository; debug decisionbook says where', async () => {
  const io = noJournal();
  const before = [...io.fs.store.keys()];
  await handlers.prompt(prompted(PROMPT), io);
  const ours = [...io.fs.store.keys()].filter((key) => !before.includes(key) && !key.startsWith('.atlasbound/trace/'));
  assert.deepEqual(ours, [], 'the prompt wrote nothing into the repository but the trace');
  assert.equal(keptRows(io).length, 1, 'kept in the home');
  const { out, text } = await decisionbook.debug.decisionbook(io, {});
  assert.deepEqual(out.kept, { at: `~/${STORE}`, rows: 1 });
  assert.match(text, new RegExp(`^statements kept from prompts: 1 in ~/${STORE.replace(/[.]/g, '\\.')}, your home, never in the repository$`, 'm'));
  const homeless = Object.assign(noJournal(), { home: null });
  await handlers.prompt(prompted(PROMPT), homeless);
  assert.deepEqual([...homeless.fs.store.keys()].filter((key) => !key.startsWith('.atlasbound/trace/')), Object.keys(FILES), 'no home: nothing kept anywhere');
  assert.match((await decisionbook.debug.decisionbook(homeless, {})).text, /^statements kept from prompts: none, no home folder here$/m);
});

// a statement whose module sits at the repository's root, or is a package or a node builtin: the folder beside it is the root itself
const ROOTED = { ...FILES, 'calc.js': 'module.exports = { add }\n', 'src/shipping.js': 's\n' };
const LIVE = [ // the person's messages of the live 0.27.0 test, as typed, and what each holds: [what, message, statements kept]
  ['a node builtin', "Just say ok, do nothing else. Later we add this line:\nconst test = require('node:test');", 1],
  ['two files of the root', "Just say ok, do nothing else. Later we add these lines:\nconst a = require('./a'); const b = require('./b');", 2],
  ['a test file\'s header', "Write the test:\nconst test = require('node:test'); const assert = require('node:assert');\nconst { shippingCost } = require('../src/shipping');", 3],
  ['a package and a scoped one', "Use this:\nimport React from 'react'\nimport { render } from '@testing-library/react'", 2],
];
const PLAN = { title: 'Free shipping from 50', why: 'w', success: 's', kind: 'refactor', level: 'micro', records: [READING] };
/** What the live test saw refused from then on, in that repository: a file's read and a new plan. */
async function goesOn(io, what) {
  assert.equal((await handlers.recall(readOf('src/shipping.js', 's2'), io)).code, 'recall-none', `${what}: a later read`);
  assert.match((await verbs.create(io, { rest: [JSON.stringify(PLAN)] })).out.id, /free-shipping-from-50/, `${what}: a new plan starts`);
}
for (const [what, prompt, statements] of LIVE) {
  test(`a prompt holding ${what} is answered and kept, and the repository goes on: a read, a new plan`, async () => {
    for (const heard of [null, [{ id: 'h1.1', at: '2026-11-10T09:00:00.000Z', text: prompt }]]) {
      const io = bookWorld({ files: ROOTED, heard });
      const said = await handlers.prompt(prompted(prompt), io);
      assert.equal((said.say || []).some((s) => s.key === 'decisionbook.promise'), false, 'it promises no file of this repository: none said');
      assert.equal(lastN(io, 'decisionbook.prompt').kept, statements, 'each statement is kept');
      await goesOn(io, what);
    }
  });
}

test('a statement naming a file of the repository\'s root is its promise: by the file, by its stem, with no ./', async () => {
  for (const word of ['./calc', './calc.js', 'calc']) {
    const io = bookWorld({ files: ROOTED, heard: null });
    const said = await handlers.prompt(prompted(`Callers use const { add } = require('${word}') only.`), io);
    assert.match(said.say.find((s) => s.key === 'decisionbook.promise').text, /^promise \(made in prompt:s1\): .* A test imports only that: calc\.js gives add$/, word);
    const whole = await handlers.preEdit(asMode(testWrite('calc.test.js', "const add = require('./calc')\n"), 'default'), io);
    assert.deepEqual(ruling(whole), ['ask', 'promise-unkept'], `${word}: a test of the root binding it whole is asked`);
    assert.match(whole.reason, /calc\.test\.js:1 `const add = require\('\.\/calc'\)` binds calc\.js whole/);
  }
});

test('what an older version left of such a prompt is read, and the repository goes on: its kept row, the journal, a decision', async () => {
  const kept = bookWorld({ files: ROOTED, heard: null }); // the row of the live repository, as 0.26.1 wrote it
  kept.home.writeAtomic(STORE, `${JSON.stringify({ v: 1, statement: "const test = require('node:test')", module: 'node:test', names: ['test'],
    session: 'probe-live-bis-d', at: '2026-12-10T08:12:16.863Z' })}\n`);
  await goesOn(kept, 'the kept row');
  assert.equal((await decisionbook.debug.decisionbook(kept, {})).out.kept.rows, 1, 'the row stays: a statement that promises no file here');
  await goesOn(bookWorld({ files: ROOTED, heard: [{ id: 'h0.1', at: '2026-12-10T08:12:16.411Z', text: LIVE[0][1] }] }), 'the journaled message');
  const planned = bookWorld({ files: ROOTED, heard: null });
  await added(planned, await begin(planned), { t: 'decision', key: 'api.root', value: LIVE[1][1].split('\n')[1], why: 'the task said it', whose: 'person' });
  await goesOn(planned, 'a plan\'s decision');
});

const SECRET = "const { password = 'hunter2secret' } = require('./lib/x')";
const traceText = (io) => io.fs.readText('.atlasbound/trace/r1.ndjson') || '';
/** One reader screens every source: no promise, no contract on a test file's read, no word of it in any trace row. */
async function screened(io, source) {
  const { out } = await decisionbook.debug.decisionbook(io, {});
  assert.deepEqual(out.promises, [], `${source}: not shown`);
  const read = await handlers.recall(readOf('test/x.test.js'), io);
  assert.equal((read.say || []).some((s) => s.key === 'decisionbook.promise'), false, `${source}: not said on a read`);
  assert.doesNotMatch(traceText(io), /hunter2secret/, `${source}: no trace row carries it`);
}

test('a secret-looking statement from each of the three sources is not shown, said or linked, and no trace row carries it', async () => {
  const kept = noJournal();
  kept.home.writeAtomic(STORE, `${JSON.stringify({ statement: SECRET, module: './lib/x', names: ['password'], session: 'old', at: '2026-11-01T09:00:00.000Z' })}\n`);
  await screened(kept, 'the kept store (an older version wrote it)');
  await screened(bookWorld({ files: FILES, heard: [{ id: 'h0.1', at: '2026-11-01T09:00:00.000Z', text: `Wire it: ${SECRET} please.` }] }), 'the journal');
  const planned = noJournal();
  const decision = { t: 'decision', key: 'api.x', value: SECRET, why: 'the task promised it', whose: 'person' };
  const asked = { title: 'Unit tests for x', why: 'w', success: 's', kind: 'refactor', level: 'micro' };
  await assert.rejects(verbs.create(planned, { rest: [JSON.stringify({ ...asked, records: [decision] })] }), (err) => err.code === 'record-secret',
    'new refuses it at the door');
  const res = await verbs.create(planned, { rest: [JSON.stringify({ ...asked, records: recordsFor('micro', ['test/x.test.js']) })] });
  // a record an older version (or a teammate's commit) holds: the read screen still keeps it out
  planned.fs.append(`.decisionbook/${res.out.id}.jsonl`, `${JSON.stringify({ ...decision, head: 'h0', at: '2026-11-02T06:00:00.900Z' })}\n`);
  assert.deepEqual(planRecords(planned, res.out.id).filter((r) => r.rel === 'promise'), [], 'a plan record: not linked');
  await screened(planned, 'a plan record an older version wrote');
});

test('a prompt\'s answer carries only the promise that prompt names; the others come when their files are read', async () => {
  const three = { ...FILES, 'lib/z/index.js': 'module.exports = { z }\n' };
  const old = [{ id: 'h0.1', at: '2026-11-01T09:00:00.000Z', text: "Use const { y } = require('./lib/y') there." },
    { id: 'h0.2', at: '2026-11-01T09:01:00.000Z', text: "Use const { z } = require('./lib/z') there." }];
  const io = bookWorld({ files: three, heard: old });
  const said = await handlers.prompt(prompted(PROMPT), io);
  assert.equal((await decisionbook.debug.decisionbook(io, {})).out.promises.length, 3, 'three promises here');
  assert.deepEqual(said.say.find((s) => s.key === 'decisionbook.promise').text.split('\n'), [CONTRACT], 'one promise line: this prompt\'s');
  assert.equal(textOf(await handlers.recall(readOf('test/x.test.js'), io)).split('\n').filter((l) => l.startsWith('promise ')).length, 3, 'a test file\'s read shows all three');
  const unresolved = await handlers.prompt(prompted("Callers use const { q } = require('./lib/nowhere') too."), io);
  assert.equal((unresolved.say || []).some((s) => s.key === 'decisionbook.promise'), false, 'a statement naming no file here repeats no older promise');
});

test('debug decisionbook says why no journal is read, as the root says it: off by choice or not installed', async () => {
  assert.match((await decisionbook.debug.decisionbook(bookWorld({ files: FILES, journalOff: true }), {})).text, /^prompt journal: off here \(by choice\)$/m);
  assert.match((await decisionbook.debug.decisionbook(noJournal(), {})).text, /^prompt journal: not installed$/m);
});

test('new and add refuse a record holding a secret, naming the field and its place; the secret is in no reply and no trace row', async () => {
  const KEY = ['sk', 'ant', 'api03', 'Zq9vQ2mXr7Lw4Tn8Bd1Hc6Kp3Yf5Gj0Ns'].join('-');
  const io = bookWorld({ files: FILES });
  const id = (await verbs.create(io, { rest: [JSON.stringify({ title: 'Export keys', why: 'w', success: 's', kind: 'refactor', level: 'micro', records: [READING] })] })).out.id;
  const before = io.fs.readText(`.decisionbook/${id}.jsonl`);
  const add = (records) => verbs.add(io, { rest: [id, JSON.stringify(records)] }).then(() => null, (err) => [err.code, err.message]);
  const planted = [
    [[{ t: 'note', text: 'fine' }, { t: 'decision', key: 'api.key', value: `use ${KEY} for staging`, why: 'w', whose: 'person' }], 'record 2 of 2: value'],
    [[{ t: 'research', tool: 'grep', asked: 'which key', answer: `the key is ${KEY}` }], 'record 1 of 1: answer'],
    [[{ t: 'confirm', by: 'ana', said: `yes, with ${KEY}` }], 'record 1 of 1: said'],
  ];
  for (const [records, where] of planted) {
    const refused = await add(records);
    assert.deepEqual([refused[0], refused[1].endsWith(where), refused[1].includes(KEY)], ['record-secret', true, false], `${where}: named, never echoed`);
  }
  assert.equal(io.fs.readText(`.decisionbook/${id}.jsonl`), before, 'none of any batch was written');
  const fresh = await verbs.create(io, { rest: [JSON.stringify({ title: 'Other', why: 'w', success: 's', kind: 'refactor', level: 'micro',
    records: [{ t: 'decision', key: 'k.k', value: KEY, why: 'w', whose: 'person' }] })] }).then(() => null, (err) => [err.code, err.message]);
  assert.deepEqual([fresh[0], /record 1 of 1: value$/.test(fresh[1])], ['record-secret', true]);
  assert.equal((io.fs.list('.decisionbook') || []).length, 1, 'new with a secret starts no plan');
  assert.doesNotMatch(traceText(io), /sk-ant-api03/, 'no trace row carries it');
  assert.equal(await add([{ t: 'decision', key: 'api.key', value: 'kept in the STAGING_KEY variable', why: 'w', whose: 'person' }]), null, 'a name of where it lives is fine');
});

// a disk that refuses to say what a name holds (a folder this user cannot open, a link loop, a name it does not take), as kit's port
// refuses it: every read of `locked` or `loop`, or of a name holding a NUL
const { errors: { fail: refusal } } = require('@atlasbound/kit');
function refusingDisk(io) {
  const { fs } = io;
  const guard = (read) => (key, ...more) => {
    if (/^(locked|loop)(\/|$)|\0/u.test(key)) throw refusal('io-read-failed', `${key}: EACCES`);
    return read(key, ...more);
  };
  return Object.assign(io, { fs: { ...fs, list: guard(fs.list), exists: guard(fs.exists), readText: guard(fs.readText) } });
}
const REFUSED = ["import data from 'locked'", "const x = require('./locked/x')", "const y = require('loop/a/b')", "const z = require('./a\0b')"];

test('a module word the disk refuses to read names no file here: the prompt is answered, kept, and the repository goes on', async () => {
  for (const statement of REFUSED) {
    const io = refusingDisk(bookWorld({ files: ROOTED, heard: null }));
    const said = await handlers.prompt(prompted(`Just say ok. Later we add:\n${statement}`), io);
    assert.equal((said.say || []).some((s) => s.key === 'decisionbook.promise'), false, statement);
    assert.equal(lastN(io, 'decisionbook.prompt').kept, 1, statement);
    await goesOn(io, statement);
  }
  const left = refusingDisk(bookWorld({ files: ROOTED, heard: [{ id: 'h0.1', at: '2026-12-10T08:12:16.411Z', text: REFUSED[1] }] }));
  left.home.writeAtomic(STORE, `${JSON.stringify({ v: 1, statement: REFUSED[1], module: './locked/x', names: ['x'], session: 'old', at: '2026-12-10T08:12:16.863Z' })}\n`);
  await goesOn(left, 'what an older version kept of such a statement, in its store and in the journal');
});
