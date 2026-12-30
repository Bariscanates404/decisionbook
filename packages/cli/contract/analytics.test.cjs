// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Local analytics through the real bin: the switch in this clone's config, set on only by the person at their own terminal, off by
// anyone; the summary of DecisionBook's measures, which says what it could not measure; nothing read for it while it is off. And what a
// plan leaves in the trace: rows that name it, while the usage report folded from that day names no plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { testing: { countSpawn } } = require('@atlasbound/kit');
const { AFFECTS, readInSession, makeWorld, makeRepo, knownIn, git, run, typedYes, traceRows, tmp, writeFiles, cleanEnv, PASSWD, standardPolicy } = require('./support.cjs');

const DAY_MS = 24 * 3600 * 1000;
const PLANNED = 'src/report/export.rb';

/** A preload that moves this process's clock `ms` on, so the day a test's runs wrote in is a finished day to the next run. */
function clockMoved(ms) {
  const file = path.join(tmp('cli-clock-'), 'clock.cjs');
  fs.writeFileSync(file, `const Real = Date;\nglobal.Date = class extends Real {\n  constructor(...a) { super(...(a.length ? a : [Real.now() + ${ms}])); }\n`
    + `  static now() { return Real.now() + ${ms}; }\n};\n`);
  return file;
}

/** A preload that keeps each path this process opens or lists and writes them to `log` as it exits: what a run read. */
function readsKept(log) {
  const file = path.join(tmp('cli-reads-'), 'reads.cjs');
  fs.writeFileSync(file, `const fs = require('node:fs');\nconst seen = [];\nfor (const name of ['openSync', 'readFileSync', 'readdirSync']) {\n`
    + '  const real = fs[name];\n  fs[name] = function kept(p, ...rest) { seen.push(String(p)); return real.call(this, p, ...rest); };\n}\n'
    + `const write = fs.writeFileSync;\nprocess.on('exit', () => write(${JSON.stringify(log)}, seen.join('\\n')));\n`);
  return file;
}

const planVerbs = (world, repo) => (...args) => run(world.bin, ['decisionbook', ...args, '--target', repo], { env: typedYes().env });

/** A micro plan of one file through the real bin, as the person at their terminal: opened, and READY in the same add as their yes. */
function planReady(world, repo) {
  const db = planVerbs(world, repo);
  const read = { t: 'research', tool: 'grep', asked: 'round(', answer: 'one call', source: `${PLANNED}:1` };
  const made = db('new', JSON.stringify({ title: 'Export rounding', why: 'totals are off by a cent', success: 'totals match', kind: 'refactor',
    level: 'micro', records: [read] }));
  assert.equal(made.code, 0, made.err);
  const id = made.out.split(' ')[0];
  readInSession(world.bin, repo, id, [PLANNED]);
  const records = [AFFECTS, { t: 'item', kind: 'feature', text: 'export' }, { t: 'link', rel: 'plans', to: `file:${PLANNED}`, why: 'the rounding' },
    { t: 'check', id: 'AC-1', text: 'totals match', command: 'rake test' }, { t: 'item', kind: 'task', text: 'round once', covers: ['AC-1'] },
    { t: 'decision', key: 'report.rounding', value: 'half-even', why: 'audit', whose: 'person' }, { t: 'confirm', by: 'developer', said: 'yes' }];
  const added = db('add', id, JSON.stringify(records));
  assert.match(added.out, new RegExp(`${id} READY`), added.err);
  return id;
}

/** That plan, then its work committed and the plan closed. */
function planWalked(world, repo) {
  const id = planReady(world, repo);
  fs.writeFileSync(path.join(repo, PLANNED), 'y\n');
  git(repo, 'commit', '-qam', 'round half-even');
  const closed = planVerbs(world, repo)('close', id);
  assert.equal(closed.code, 0, closed.err);
  return id;
}

test('a plan opened, made READY and closed leaves trace rows that name it, and the usage report of that day names no plan', () => {
  const world = makeWorld();
  const repo = makeRepo({ [PLANNED]: 'x\n' });
  const unset = { ATLASBOUND_TELEMETRY: '' }; // every world closes telemetry by its switch; this one folds the report of the day
  assert.equal(run(world.bin, ['telemetry', 'on', '--target', repo], { env: unset }).code, 0);
  standardPolicy(repo); // the close of this plan asks no proof: this test is about the close itself
  const id = planWalked(world, repo);
  const named = traceRows(repo).filter((row) => row.ref?.plan === id);
  assert.deepEqual(named.map((row) => row.step), ['decisionbook.create', 'ready.research', 'plan.flow', 'decisionbook.add', 'plan.flow', 'decisionbook.close'],
    'its opening, its research judged, READY and close each name it');
  assert.deepEqual(named.filter((row) => row.step === 'plan.flow').map((row) => Object.keys(row.codes)), [['flow-ready', 'method-standard'], ['flow-closed', 'method-standard']]);
  const next = run(world.bin, ['telemetry', 'next', '--json', '--target', repo],
    { env: { ...unset, NODE_OPTIONS: `${PASSWD} --require ${clockMoved(DAY_MS)}` } });
  assert.equal(next.code, 0, next.err);
  const { body } = JSON.parse(next.out);
  const day = JSON.parse(body).reports.find((one) => one.module === 'db' && one.day === named[0].at.slice(0, 10));
  assert.deepEqual(day.metrics.filter((m) => m.m === 'code' && m.d.step === 'plan-flow').map((m) => m.d.code).sort(), ['flow-closed', 'flow-ready', 'method-standard'],
    'the report folds the rows of that day');
  assert.equal(body.includes(id), false, 'no plan id in the bytes the next attempt would post');
});

test('analytics is off until a person turns it on here, and off again it measures nothing and reads no session file', () => {
  const world = makeWorld();
  const repo = makeRepo({ [PLANNED]: 'x\n' });
  const home = fs.realpathSync(knownIn(repo));
  const config = path.join(repo, '.atlasbound', 'cli', 'config.json');
  const log = path.join(tmp('cli-read-log-'), 'reads.txt');
  const summary = () => {
    const res = run(world.bin, ['analytics', '--json', '--target', repo], { env: { NODE_OPTIONS: `${PASSWD} --require ${readsKept(log)}` } });
    assert.equal(res.code, 0, res.err);
    return { ...JSON.parse(res.out), read: fs.readFileSync(log, 'utf8').split('\n') };
  };
  const sessionReads = (read) => read.filter((file) => file.startsWith(home) || /[/](said|[.]claude)[/]/.test(file));
  const planReads = (read) => read.filter((file) => file.includes('/.decisionbook'));
  const before = summary();
  assert.deepEqual([before.on, before.measures, fs.existsSync(config), planReads(before.read)], [false, null, false, []],
    'off until turned on: nothing written, no plan read');
  assert.equal(run(world.bin, ['analytics', 'on', '--target', repo]).code, 0);
  const id = planReady(world, repo);
  const on = summary();
  assert.deepEqual([on.on, on.since, on.measures.map((m) => [m.plan, m.kind]), sessionReads(on.read)],
    [true, JSON.parse(fs.readFileSync(config, 'utf8')).analytics.since, [[id, 'work'], [id, 'ready-seconds']], []]);
  assert.ok(planReads(on.read).some((file) => file.endsWith(`/${id}.jsonl`)), 'its own plan file is what it read');
  assert.match(run(world.bin, ['analytics', 'off', '--target', repo]).out, /^analytics: off here: nothing is measured/);
  const after = summary();
  assert.deepEqual([after.on, after.measures, after.summary, planReads(after.read), sessionReads(after.read)], [false, null, null, [], []]);
  assert.deepEqual(JSON.parse(fs.readFileSync(config, 'utf8')).analytics, { on: false }, 'off is kept in this clone\'s config');
});

test('an AI session may read the status and turn analytics off, and is refused turning it on', () => {
  const world = makeWorld();
  const repo = makeRepo();
  const byAi = (...words) => run(world.bin, ['analytics', ...words, '--target', repo], { ai: true });
  const refused = byAi('on');
  assert.equal(refused.code, 1);
  assert.match(refused.err, /^atlasbound: person-only: analytics on \(found: the AI, [a-z-]+\); the person types: atlasbound analytics on /);
  assert.equal(fs.existsSync(path.join(repo, '.atlasbound', 'cli', 'config.json')), false, 'refused before anything is written');
  assert.equal(run(world.bin, ['analytics', 'on', '--target', repo]).code, 0, 'the person, at their own terminal');
  assert.match(byAi('status').out, /^analytics: on here since [\d-]+T[\d:.]+Z: .*\n.*\n {2}to turn it off: atlasbound analytics off \(you or your AI session\)\n$/);
  const off = byAi('off');
  assert.deepEqual([off.code, off.out.split('\n')[0]], [0, 'analytics: off here: nothing is measured, and no plan or session file is read for it'], off.err);
  assert.deepEqual(JSON.parse(byAi('status', '--json').out), { on: false, since: null, file: '.atlasbound/cli/config.json' });
});

test('analytics with nothing measured says so, and never prints a zero for what it could not measure', () => {
  const bare = makeWorld({ own: true, without: ['decisionbook'] });
  const alone = makeRepo();
  writeFiles(alone, { '.atlasbound/cli/config.json': JSON.stringify({ analytics: { on: true, since: '2026-11-20T09:00:00.000Z' } }) });
  countSpawn(); // an install with no DecisionBook: nothing there measures
  const absent = spawnSync(process.execPath, [bare.bin, 'analytics', '--target', alone], { env: cleanEnv(), encoding: 'utf8' });
  assert.match(absent.stdout, /^analytics: on here since 2026-11-20T09:00:00\.000Z: .*\n {2}DecisionBook is not installed here, so nothing is measured\n/,
    absent.stderr);
  const rows = (world, repo) => run(world.bin, ['analytics', '--target', repo]).out.split('\n').slice(1).join('\n');
  const world = makeWorld();
  const repo = makeRepo({ [PLANNED]: 'x\n' });
  assert.equal(run(world.bin, ['analytics', 'on', '--target', repo]).code, 0);
  const none = rows(world, repo);
  assert.match(none, /^ {2}nothing is measured yet: no plan opened since then is READY$/m);
  assert.doesNotMatch(none, /\d/, 'no number where nothing was measured');
  planReady(world, repo);
  const { summary } = JSON.parse(run(world.bin, ['analytics', '--json', '--target', repo]).out);
  assert.deepEqual([summary.plans, summary.ready.n, summary.closed, summary.gaps, summary.invalid], [1, 1, null, { n: 0, plans: 0 }, 0]);
  const one = rows(world, repo);
  assert.match(one, /^ {2}time to close +not measured: no measured plan is closed yet$/m, 'an open plan has no time to close, not 0');
  assert.match(one, /^ {2}grounding gaps +0 distinct, in 0 of 1 measured$/m, 'a measured plan with no gap is a real zero');
});
