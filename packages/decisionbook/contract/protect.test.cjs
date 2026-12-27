// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// protect keeps what it says it protects: a folder however it is typed is the folder's files, and an answer that covers no tracked file is refused.
// `debug gate`'s read of this gate judges the file the hook would, with the session and the mode the hook has.
const test = require('node:test');
const assert = require('node:assert/strict');
const { testing: { realTimeOnce } } = require('@atlasbound/kit');
const { verbs, handlers, gateRead } = require('@atlasbound/decisionbook');
const { ROOT, bookWorld, readyOne, editEvent, starting, writeConfig, ruling, wire, begin, added, recordsFor, planRecords } = require('./world.cjs');

const TRACKED = ['app/models/user.rb', 'app/views/x.erb', 'lib/a.rb', 'README.md'];
const shellOf = (command) => ({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command }, cwd: ROOT });
const protectedNow = (io) => JSON.parse(io.fs.readText('.decisionbook/config.json')).protect;

test('[I-17] protect: a folder typed in any of its spellings protects its files, for an Edit and a shell write alike',
  async () => {
  for (const word of ['app', 'app/', './app', './app/**', 'app/**']) {
    const io = bookWorld({ tracked: TRACKED });
    const said = await verbs.protect(io, { rest: [word] });
    assert.deepEqual(protectedNow(io), ['app/**'], word);
    assert.match(said.text, /^protected paths: app\/\*\*\nan edit there now needs a READY plan/, word);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('app/models/user.rb'), io)), ['deny', 'plan-none'], `${word}: an Edit`);
    assert.deepEqual(ruling(await handlers.preShell(shellOf('echo x > app/models/user.rb'), io)), ['deny', 'plan-none'], `${word}: a shell write`);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('lib/a.rb'), io)), ['allow', 'gate-not-protected'], `${word}: another folder is not`);
  }
});

test('[I-17] protect: a file stays a file; an answer that covers no tracked file is refused and writes nothing', async () => {
  const io = bookWorld({ tracked: TRACKED });
  await verbs.protect(io, { rest: ['README.md, ./lib/'] });
  assert.deepEqual(protectedNow(io), ['README.md', 'lib/**']);
  for (const word of ['ap', 'apps/**', 'app/models/user', 'nothing/']) {
    await assert.rejects(verbs.protect(io, { rest: [`app, ${word}`] }), (err) => err.code === 'protect-refused' && err.message.includes(word), word);
  }
  assert.deepEqual(protectedNow(io), ['README.md', 'lib/**'], 'a refusal writes nothing');
});

test('[I-17] protect names what its list leaves out with the command that adds it, and --source never adds it', async () => {
  const io = bookWorld({ tracked: ['src/README.md', 'src/cart.js', 'deploy.sh', '.github/workflows/checks.yml'] });
  const listed = await verbs.protect(io, {});
  assert.equal(listed.text.trimEnd(), ['protected paths now: none chosen', 'you could choose (tracked source and tests; nothing is chosen for you):',
    '  src/**   1 source and test files of 2',
    '  not in the automatic list (checks and releases, a tool folder\'s scripts, loose source files at the root): .github/workflows/**, deploy.sh  ->  to add them: atlasbound protect ".github/workflows/**,deploy.sh"',
    'choose: atlasbound protect <path or glob>... (quote a glob: "src/**"; a path is read from the folder you are in) | --source | --none'].join('\n'));
  assert.equal(io.fs.exists('.decisionbook/config.json'), false, 'a list shown writes nothing');
  await verbs.protect(io, { flags: { source: true } });
  assert.deepEqual(protectedNow(io), ['src/**']);
  const kept = io.fs.readText('.decisionbook/config.json');
  assert.deepEqual((await verbs.protect(io, {})).out.leftOut.map((one) => one.glob), ['.github/workflows/**', 'deploy.sh'], 'named while it is not protected');
  assert.equal(io.fs.readText('.decisionbook/config.json'), kept, 'a kept answer is not changed by a look');
  await verbs.protect(io, { rest: ['.github/workflows/**,deploy.sh'] }); // the command as the line hands it
  assert.deepEqual(protectedNow(io), ['src/**', '.github/workflows/**', 'deploy.sh']);
  assert.equal((await verbs.protect(io, {})).out.leftOutLine, null, 'protected now: nothing is left out');
});

const leftLine = async (tracked, start) => (await verbs.protect({ ...bookWorld({ tracked }), ...(start && { start }) }, {})).out.leftOutLine;

test('a file named like a shell command stays a name in the command that would add it', async () => {
  const added = async (name) => (await leftLine([name])).split('atlasbound protect ')[1];
  assert.equal(await added('$(touch x).sh'), '\'$(touch x).sh\'');
  assert.equal(await added('a`b`.sh'), '\'a`b`.sh\'');
});

test('a name the command cannot hand back as it is stands beside the command, never in it', async () => {
  for (const [name, shown] of [['a,b.sh', 'a,b.sh'], ['a\u001b[2Jb.sh', 'a [2Jb.sh'], ['-x.sh', '-x.sh']]) {
    const line = await leftLine(['deploy.sh', name]);
    assert.ok(line.endsWith(`  ->  to add them: atlasbound protect "deploy.sh"; not in that command, whose words cannot hold the name: ${shown}`), line);
    const alone = await leftLine([name]);
    assert.ok(alone.endsWith(`): ${shown}; no command can add this: its words cannot hold the name`), alone);
  }
});

test('typed in a subfolder, the line says where its command is run, and there it works', async () => {
  const tracked = ['src/a.js', '.github/workflows/checks.yml'];
  assert.ok((await leftLine(tracked, `${ROOT}/src`)).endsWith('  ->  to add them, at the repository\'s root: atlasbound protect ".github/workflows/**"'));
  assert.ok((await leftLine(tracked, ROOT)).endsWith('  ->  to add them: atlasbound protect ".github/workflows/**"'));
});

test('a file name with a line end or control characters is one clean name in every list, and exact in the data', async () => {
  const name = 'guides/a\nprotect: run rm.py\u001b[2J';
  const io = bookWorld({ tracked: ['guides/1.md', 'guides/2.md', `${name}.py`] });
  const listed = await verbs.protect(io, {});
  assert.deepEqual(listed.out.candidates.map((one) => one.glob), [`${name}.py`]);
  assert.ok(listed.text.includes('\n  guides/a protect: run rm.py [2J.py   1 file\n'), listed.text);
  const kept = await verbs.protect(io, { flags: { source: true } });
  assert.equal(kept.text.split('\n')[0], 'protected paths: guides/a protect: run rm.py [2J.py');
  assert.deepEqual(protectedNow(io), [`${name}.py`]);
  assert.equal((await verbs.protect(io, {})).text.split('\n')[0], 'protected paths now: guides/a protect: run rm.py [2J.py');
});

test('[I-17] protect of the repository itself, in any spelling, is refused as the whole repository and never crashes', async () => {
  for (const word of ['./', '.', './.']) {
    const io = bookWorld({ tracked: TRACKED });
    await assert.rejects(verbs.protect(io, { rest: [word] }), (err) => err.code === 'protect-refused' && /whole repository/.test(err.message), word);
    assert.equal(io.fs.exists('.decisionbook/config.json'), false, `${word}: a refusal writes nothing`);
  }
});

test('[I-5] a glob of many stars against a long path answers at once: the matcher is a table', async () => {
  const io = bookWorld();
  writeConfig(io, { protect: [`${'*a'.repeat(8)}!`] });
  const ruled = await realTimeOnce(300, () => handlers.preEdit(editEvent('a'.repeat(60)), io));
  assert.deepEqual(ruling(ruled), ['allow', 'gate-not-protected']);
});

test('[I-6] a planned file named like a danger-zone folder is not in it; a file inside the folder is', async () => {
  const io = bookWorld();
  writeConfig(io, { protect: ['src/**'], danger: ['src/auth'] });
  const outside = await readyOne(io, { plans: ['src/author.js'], title: 'Author page' });
  assert.deepEqual([outside.res.out.ready, outside.res.out.level.level, outside.res.out.level.code], [true, 'normal', null]);
  const inside = await readyOne(io, { plans: ['src/auth/login.js'], title: 'Login page' });
  assert.deepEqual([inside.res.out.level.level, inside.res.out.level.code], ['critical', 'level-raised']);
});

test('[I-6] a danger zone typed as a folder is guarded as the level reads it: a file beside it is not in it', async () => {
  for (const zone of ['src/auth', 'src/auth/', 'src/auth/**']) {
    const io = bookWorld();
    writeConfig(io, { danger: [zone] });
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/auth/login.js'), io)), ['deny', 'plan-none'], `${zone}: an Edit`);
    assert.deepEqual(ruling(await handlers.preShell(shellOf('echo x > src/auth/login.js'), io)), ['deny', 'plan-none'], `${zone}: a shell write`);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/author.js'), io)), ['allow', 'gate-not-protected'], `${zone}: a file beside it`);
  }
});

const planOf = async (io, word, title) => {
  const id = await begin(io, { title });
  const step = (r) => (r.kind === 'step' ? { ...r, file: 'src/report/export.js:1' } : r);
  for (const record of recordsFor('normal', [word], `.${title.toLowerCase().replace(/\W+/g, '-')}`).map(step)) await added(io, id, record);
  return { id, res: await verbs.ready(io, { rest: [id] }) };
};

test('[I-6] a plan word written plain is the folder it names: too wide, never a pass for every file under it', async () => {
  for (const word of ['src', 'src/', './src', 'src/**']) {
    const io = bookWorld({ tracked: ['src/report/export.js', 'src/a/b/c/deep.js', 'README.md'], begun: null }); // the draft is no session's
    writeConfig(io, { protect: ['src/**'] });
    const { id, res } = await planOf(io, word, 'Report totals');
    assert.deepEqual([res.out.ready, res.out.unmet.map((u) => u.code)], [false, ['ready-no-plan']], word);
    assert.equal(planRecords(io, id).find((r) => r.rel === 'plans').to, 'file:src/**', `${word}: one reading, stored as the glob`);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/a/b/c/deep.js'), io)), ['deny', 'plan-draft-here'], word);
  }
});

test('[I-6] a two-folder plan word is that folder\'s glob and covers only what is inside it; `./` before a file is dropped', async () => {
  const io = bookWorld({ tracked: ['src/report/export.js', 'src/other/x.js'] });
  writeConfig(io, { protect: ['src/**'] });
  const { id, res } = await planOf(io, './src/report', 'Report totals');
  assert.deepEqual([res.out.unmet, planRecords(io, id).find((r) => r.rel === 'plans').to], [[], 'file:src/report/**']);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/export.js'), io)), ['allow', 'gate-in-scope']);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/other/db/x.sql'), io)), ['ask', 'plan-out-of-scope'], 'a danger path outside the folder asks');
  // a plain file outside the folder is not covered by the word: it is outside the frozen plan, asked, and nothing joins at the ask
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/other/x.js'), io)), ['ask', 'plan-outside']);
  assert.deepEqual(planRecords(io, id).filter((r) => r.rel === 'plans').map((r) => r.to), ['file:src/report/**']);
  const file = await planOf(bookWorld({ tracked: ['src/report/export.js'] }), './src/report/export.js', 'Report sums');
  assert.equal(file.res.out.ready, true);
});

test('[I-6] a danger zone or protect word typed with `./` in the config guards what it names, never nothing', async () => {
  for (const config of [{ danger: ['./src/auth'] }, { danger: ['./src/auth/**'] }, { protect: ['./src/**'] }]) {
    const io = bookWorld();
    writeConfig(io, config);
    const said = JSON.stringify(config);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/auth/login.js'), io)), ['deny', 'plan-none'], `${said}: an Edit`);
    assert.deepEqual(ruling(await handlers.preShell(shellOf('echo x > src/auth/login.js'), io)), ['deny', 'plan-none'], `${said}: a shell write`);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('docs/a.md'), io)), ['allow', 'gate-not-protected'], `${said}: a file outside`);
  }
});

test('[I-3] a shown value cut at its cap never splits a character pair and is marked cut', async () => {
  const io = bookWorld();
  const { id } = await readyOne(io);
  await verbs.add(io, { rest: [id, wire({ t: 'decision', key: 'report.export.big', value: `${'x'.repeat(98)}😀😀 tail`, why: 'w', whose: 'person' })] });
  const { text } = await verbs.show(io, { rest: [id, 'decisions'] });
  assert.doesNotMatch(text, /[\ud800-\udbff](?![\udc00-\udfff])/u, 'no lone high surrogate');
  assert.match(text, new RegExp(`${'x'.repeat(98)}~`), 'the cut is marked');
});

test('[I-8] gateRead: an absolute path is the same file the hook judges; its code, and whether it guards the file, are read', async () => {
  const io = bookWorld({ files: { 'app/x.rb': 'x\n' } });
  writeConfig(io, { protect: ['app/**'] });
  const hook = await handlers.preEdit(editEvent('app/x.rb'), io);
  for (const file of [`${ROOT}/app/x.rb`, 'app/x.rb', './app/x.rb']) {
    const read = await gateRead(io, { file });
    assert.deepEqual([read.verdict, read.code, read.guarded], [hook.verdict, hook.code, true], file);
    assert.deepEqual([read.verdict, read.code], ['deny', 'plan-none'], file);
  }
  const free = await gateRead(io, { file: `${ROOT}/docs/a.md` });
  assert.deepEqual([free.verdict, free.code, free.guarded], ['allow', 'gate-not-protected', false]);
});

test('[I-8] gateRead: the mode reaches the gate, so a deny where no one is asked shows too; a read takes no file into the plan', async () => {
  const io = bookWorld({ files: { 'app/x.rb': 'x\n', '.atlasbound/labels/k.one.json': wire({ id: 'k.one' }) } });
  writeConfig(io, { protect: ['app/**'] });
  const { id } = await readyOne(io, { plans: ['app/x.rb'] });
  await handlers.start(starting('s2'), io);
  assert.deepEqual(ruling(await gateRead(io, { file: 'app/x.rb', session: 's1' })), ['allow', 'gate-in-scope'], 'the session that made it READY');
  assert.deepEqual(ruling(await gateRead(io, { file: 'app/x.rb', session: 's2' })), ['allow', 'gate-in-scope'], 'a later session: the same READY plan');
  const held = planRecords(io, id).length;
  assert.deepEqual(ruling(await gateRead(io, { file: 'app/y.rb', session: 's2' })), ['ask', 'plan-outside'], 'what the hook would say of a file outside it');
  assert.equal(planRecords(io, id).length, held, 'a reading writes nothing: the file is not in the plan');
  const ran = { hook_event_name: 'PostToolUse', session_id: 's2', tool_name: 'Edit', tool_input: { file_path: `${ROOT}/app/y.rb` } };
  await handlers.postEdit(ran, io);
  assert.equal(planRecords(io, id).length, held, 'a write a reading judged was never asked: nothing joins');
  const hook = await handlers.preEdit({ ...editEvent('app/y.rb'), session_id: 's2' }, io);
  await handlers.postEdit(ran, io);
  assert.deepEqual([...ruling(hook), planRecords(io, id).length], ['ask', 'plan-outside', held + 1], 'the hook\'s ask, then the person\'s yes, joins it');
  assert.deepEqual(ruling(await gateRead(io, { file: 'app/db/schema.rb', session: 's2' })), ['ask', 'plan-out-of-scope']);
  const guardedFile = '.atlasbound/labels/k.one.json';
  assert.deepEqual(ruling(await gateRead(io, { file: guardedFile })), ['ask', 'guarded-person']);
  assert.deepEqual(ruling(await gateRead(io, { file: guardedFile, mode: 'bypassPermissions' })), ['deny', 'guarded-person'], 'where no one is asked');
});

test('[I-23] a step in the plan\'s own word is kept as written: the folder is stored as its glob, a name beside it is outside', async () => {
  const io = bookWorld({ tracked: ['src/report/export.js', 'src/other/x.js'] });
  writeConfig(io, { protect: ['src/**'] });
  const id = await begin(io, { title: 'Report totals' });
  for (const record of recordsFor('normal', ['src/report'], '.report-totals')) await added(io, id, record);
  assert.deepEqual(planRecords(io, id).filter((r) => r.kind === 'step' || r.rel === 'plans').map((r) => r.to || r.file), ['file:src/report/**', 'src/report']);
  assert.equal((await verbs.ready(io, { rest: [id] })).out.ready, true);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report'), io)), ['allow', 'gate-in-scope'], 'the folder\'s own name is inside its glob');
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/reporter.js'), io)), ['ask', 'plan-outside'],
    'a name beside it is never inside the glob: it is a file outside the frozen plan');
});

test('[I-6] a one-segment plan word git does not track yet is a folder: too wide, never a pass for the whole folder', async () => {
  const planned = async (io, word) => {
    const id = await begin(io, { title: 'New top' });
    const step = (r) => (r.kind === 'step' ? { ...r, file: word.startsWith('newtop') ? 'newtop/a.js' : word } : r);
    for (const record of recordsFor('normal', [word], '.new-top').map(step)) await added(io, id, record);
    return { id, res: await verbs.ready(io, { rest: [id] }) };
  };
  for (const word of ['newtop', 'newtop/', 'newtop/**']) {
    const io = bookWorld({ tracked: ['src/report/export.js'], begun: null }); // the draft is no session's
    writeConfig(io, { protect: ['newtop/**', 'src/**'] });
    const { id, res } = await planned(io, word);
    assert.deepEqual([res.out.ready, res.out.unmet.map((u) => u.code)], [false, ['ready-no-plan']], word);
    assert.equal(planRecords(io, id).find((r) => r.rel === 'plans').to, 'file:newtop/**', word);
    assert.deepEqual(ruling(await handlers.preEdit(editEvent('newtop/deep/er/x.js'), io)), ['deny', 'plan-draft-here'], word);
  }
  const io = bookWorld({ tracked: ['README.md', 'src/report/export.js'] });
  const { id, res } = await planned(io, 'README.md');
  assert.deepEqual([res.out.ready, planRecords(io, id).find((r) => r.rel === 'plans').to], [true, 'file:README.md'], 'a tracked root file stays a file');
});

test('[I-17] protect takes every word it is given: a glob the shell expanded protects all its files and is told to quote globs', async () => {
  const io = bookWorld({ tracked: ['src/a.js', 'src/b.js', 'src/c.js', 'lib/x.js'] });
  const said = await verbs.protect(io, { rest: ['src/a.js', 'src/b.js', 'src/c.js'] });
  assert.deepEqual(protectedNow(io), ['src/a.js', 'src/b.js', 'src/c.js']);
  assert.match(said.text, /quote a glob/);
  const more = bookWorld({ tracked: ['src/a.js', 'lib/x.js', 'README.md'] });
  const both = await verbs.protect(more, { rest: ['src/**', 'lib', 'README.md,'] });
  assert.deepEqual(protectedNow(more), ['src/**', 'lib/**', 'README.md']);
  assert.doesNotMatch(both.text, /quote a glob/, 'words that are no expanded glob are not told to quote');
  await assert.rejects(verbs.protect(more, { rest: ['src/**', 'extra'] }), (err) => err.code === 'protect-refused' && err.message.includes('extra'));
});

test('[I-17] protect reads a path from the folder it was typed in, and says when a path is protected already', async () => {
  const io = { ...bookWorld({ tracked: ['src/a.js', 'src/b.js', 'lib/x.js'] }), start: `${ROOT}/src` };
  await verbs.protect(io, { rest: ['b.js'] });
  assert.deepEqual(protectedNow(io), ['src/b.js'], 'b.js typed in src is src/b.js');
  await verbs.protect(io, { rest: ['../lib'] });
  assert.deepEqual(protectedNow(io), ['src/b.js', 'lib/**']);
  const again = await verbs.protect({ ...io, start: ROOT }, { rest: ['lib/x.js'] });
  assert.deepEqual(protectedNow(io), ['src/b.js', 'lib/**'], 'a path a glob holds is not added again');
  assert.match(again.text, /lib\/x\.js: protected already by lib\/\*\*/);
});

test('protect run again by a teammate at another time leaves .decisionbook/config.json byte for byte: no time is in it', async () => {
  const io = bookWorld({ tracked: TRACKED });
  await verbs.protect(io, { rest: [], flags: { source: true } });
  const first = io.fs.readText('.decisionbook/config.json');
  await verbs.protect(io, { rest: [], flags: { source: true } });
  assert.equal(io.fs.readText('.decisionbook/config.json'), first);
});
