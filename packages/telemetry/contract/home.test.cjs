// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The data home: a clone connected to a Team server hands its reports and deletion requests to that server (the Team module's answers),
// a repository or machine that marks a home and is not connected dials nothing, and only a clone with neither reaches the vendor's
// address. The vendor's port here fails the test whenever it is dialled where it must not be.
const test = require('node:test');
const assert = require('node:assert/strict');
const { person, home: { HOME, homeText }, trace: { TRACE_DIR } } = require('@atlasbound/kit');
const telemetry = require('@atlasbound/telemetry');
const { internals, kitTraceRow, traceLines, spyPort, addressFilled, telemetryWorld, turnedOnWorld } = require('./world.cjs');

const DAY = '2026-11-17';
const SERVER = 'https://team.example.invalid';
const CONNECTED = { '.git/info/exclude': `/${HOME.connection}\n` }; // what connect leaves in git's exclude file: a connection with no such line was brought
const linkedTo = (over) => ({ [HOME.connection]: JSON.stringify({ server: SERVER, on: true, ...over }) });
const files = { '.atlasbound/trace/cli-1.ndjson': traceLines([kitTraceRow({ step: 'decisionbook.add', at: `${DAY}T09:00:00.000Z`,
  n: { bound: 1 } })]) };
/** A port that fails the test at any dial: the vendor's, where nothing may reach it. */
const vendorBlocked = { post: async (url) => assert.fail(`the vendor was dialled: ${url}`), get: async (url) => assert.fail(`dialled ${url}`) };
/** The answer that stores each report of a request. */
const storedBody = (body) => JSON.stringify({ results: (JSON.parse(body).reports ?? []).map(({ id }) => ({ id, status: 'stored' })) });
/** A world turned on the day before, reporting the next morning, with `over` (files, env) and, connected, the Team module's answers. */
async function homeWorld({ connected = null, ...over } = {}) {
  return turnedOnWorld({ at: `${DAY}T08:00:00.000Z`, then: '2026-11-18T10:00:00.000Z', connect: (io) => (connected ? withTeam(io, connected) : io), ...over,
    files: { ...files, ...over.files } });
}
/** The world's clone connected to a Team server, whose answers the port `team` gives. */
const withTeam = (io, team) => Object.assign(io, { dataHome: async () => ({ server: team.server ?? SERVER, binding: team.binding ?? 'org-key-1', keepDays: team.keepDays ?? 180 }),
  dataHomePost: ({ kind, body }) => team.post(kind, body) });
/** The period as a release that noted no home left it, once it had sent. */
function homesUnnoted({ home }) {
  const period = JSON.parse(home.readText(internals.PATHS.period));
  home.writeAtomic(internals.PATHS.period, JSON.stringify({ ...period, homes: undefined }));
}

test.beforeEach(() => addressFilled());

test('[I-21] a connected clone hands its reports and its deletion request to its Team server; the vendor is never dialled', async () => {
  const team = storingPort();
  const io = await homeWorld({ connected: team });
  const sent = await telemetry.send(io, { net: vendorBlocked });
  assert.deepEqual([sent.code, team.calls.map(({ url }) => url)], ['telemetry-sent', ['reports']]);
  assert.equal(JSON.parse(team.calls[0].body).reports[0].day, DAY);
  await telemetry.reset(io, { flags: { forget: true }, net: vendorBlocked });
  assert.deepEqual(team.calls.map(({ url }) => url), ['reports', 'forget']);
  const status = await telemetry.status(io, { net: vendorBlocked });
  assert.deepEqual(status.home, { to: 'team', server: SERVER, binding: 'org-key-1', keepDays: 180 });
});

test('[I-21] a home marked by the repository or by the machine and not connected holds every report here and dials nothing', async () => {
  for (const over of [{ files: { [HOME.file]: homeText(SERVER) } }, { files: { [HOME.file]: 'not a mark' } }, { env: { [HOME.env]: SERVER } },
    { files: linkedTo() }, { files: linkedTo({ on: false }) }, { files: { [HOME.connection]: '{torn' } }]) {
    const io = await homeWorld(over);
    assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held', JSON.stringify(over));
    assert.equal((await telemetry.next(io, { net: vendorBlocked })).home.to, 'held');
    await telemetry.reset(io, { flags: { forget: true }, net: vendorBlocked });
  }
});

test('[I-21] a connected clone with Team off in it holds its reports, and says what is off and what turns it on', async () => {
  const cases = [[true, 'the Team module is off or not installed here', 'atlasbound modules on team (if it is not found there: "/n/node" "/i/atlasbound.cjs" modules on team)'],
    [false, 'its connection is switched off', '(team-client on . turns it on)']];
  for (const [on, off, command] of cases) {
    // the branch checked out may hold no mark: the connection alone holds the reports back from the vendor
    for (const marked of [{ [HOME.file]: homeText(SERVER) }, {}]) {
      const io = await homeWorld({ files: { ...marked, ...CONNECTED, ...linkedTo({ on }) } });
      assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held');
      for (const text of [telemetry.debug.render(await telemetry.status(io, { net: vendorBlocked }), person.typedFor(io)), (await telemetry.doctor(io)).says]) {
        assert.ok([SERVER, off, command].every((part) => text.includes(part)) && !text.includes('not connected'), text);
      }
    }
  }
  for (const file of ['{torn', '{}', 'null']) {
    const torn = await homeWorld({ files: { ...CONNECTED, [HOME.connection]: file } });
    assert.equal((await telemetry.send(torn, { net: vendorBlocked })).code, 'telemetry-held', 'a connection that does not read is one all the same');
    const { says } = await telemetry.doctor(torn);
    assert.deepEqual([says.includes('held: this clone\'s own connection file, .team/connection.json, does not read; to connect it again: team-client connect . '), says.includes('switched off')], [true, false], says);
  }
});

test('[I-21] a linked worktree of a connected clone, a clone whose connection file is gone, hold their reports with no mark', async () => {
  const outside = { '/main/.git/info/exclude': `# git's own\n/${HOME.connection}\n`, '/main/.git/worktrees/tree/commondir': '../..\n' };
  const cases = { worktree: { '.git': 'gitdir: /main/.git/worktrees/tree\n' }, gone: { '.git/info/exclude': `/${HOME.connection}\n` } };
  for (const [name, own] of Object.entries(cases)) {
    const io = await homeWorld({ files: own, outside });
    assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held', name);
    await telemetry.reset(io, { flags: { forget: true }, net: vendorBlocked });
    assert.ok((await telemetry.doctor(io)).says.includes('held: this clone is not connected'), name);
  }
});

test('[I-21] a notice covers one data home: another repository sends nothing before its own is shown, once, and then goes on', async () => {
  const was = { ...internals.WIRE };
  Object.assign(internals.WIRE, { unchosen: 'on' });
  const world = (home, at, team = null) => {
    const io = telemetryWorld({ at, files, home });
    return team ? withTeam(io, { post: async () => ({ status: 200, retryAfterS: null, text: '{"results":[]}' }) }) : io;
  };
  const kept = (io) => Object.fromEntries(io.home.store);
  try {
    const first = world({}, `${DAY}T08:00:00.000Z`, 'team');
    const told = (await telemetry.notice(first, {})).line;
    assert.ok(told.includes(`goes to: your Team server ${SERVER}, this repository's data home and no other place, `) && !told.includes('never to AtlasBound'), told);
    const other = world(kept(first), `${DAY}T10:00:00.000Z`);
    assert.equal((await telemetry.due(other, { net: vendorBlocked })).code, 'telemetry-off', 'nobody told this person of the other place');
    assert.ok((await telemetry.doctor(other)).says.includes('OFF for cli'));
    const { line } = await telemetry.notice(other, {});
    assert.ok(line.includes('goes to: AtlasBound (https://telemetry.example/v1/reports)'), line);
    assert.deepEqual([(await telemetry.notice(other, {})).line, (await telemetry.notice(world(kept(other), `${DAY}T11:00:00.000Z`, 'team'), {})).line], [null, null], 'each once');
    const { states } = await telemetry.status(world(kept(other), '2026-11-18T10:00:00.000Z', 'team'), {});
    assert.deepEqual(states.map((state) => [state.on, state.since]), Array(3).fill([true, `${DAY}T08:00:00.000Z`]), 'the first home counts from its own notice still');
    const vendor = spyPort();
    assert.equal((await telemetry.due(world(kept(other), '2026-11-19T10:00:00.000Z'), { net: vendor })).code, 'telemetry-nothing', 'no day before its notice');
  } finally {
    Object.assign(internals.WIRE, was);
  }
});

test('[I-21] a yes covers one data home: setup asks again where the reports go elsewhere, and a typed on says where', async () => {
  const world = (home, team = null) => (team ? withTeam(telemetryWorld({ home }), { post: assert.fail }) : telemetryWorld({ home }));
  const first = world({}, 'team');
  const asked = [];
  const ask = async (question) => asked.push(question) && 'y';
  await telemetry.hint(first, { ask, isSetup: true });
  const other = world(Object.fromEntries(first.home.store));
  assert.deepEqual((await telemetry.status(other, {})).states.map(({ code }) => code), Array(3).fill('telemetry-home-untold'));
  await telemetry.hint(other, { ask, isSetup: true });
  assert.deepEqual([asked.length, asked[0].includes(SERVER), asked[1].includes('goes to: AtlasBound (')], [2, true, true]);
  assert.ok((await telemetry.status(other, {})).states.every((state) => state.on));
  const typed = [];
  await telemetry.optIn(world({}, 'team'), { rest: [], ask: async (info) => typed.push(info) > 0 });
  assert.ok(typed[0].includes(`goes to: your Team server ${SERVER}, `), typed[0]);
  const third = world(Object.fromEntries(first.home.store));
  await telemetry.optIn(third, { rest: ['db'], ask: async (info) => typed.push(info) > 0 });
  assert.ok(['For: cli (', ' db (', ' handoff ('].every((name) => typed[1].includes(name)), 'on already for the first place, they come on for this one too');
});

test('[I-21] how long a Team server keeps the reports is the number its own module answers', async () => {
  const io = withTeam(telemetryWorld({}), { keepDays: 45, post: assert.fail });
  const asked = [];
  await telemetry.hint(io, { ask: async (question) => asked.push(question) && 'n' });
  assert.ok(asked[0].includes('Your Team server deletes each report after 45 days, unless its administrator set another number. '), asked[0]);
});

test('[I-21] with no Team connection and no mark the reports go to the vendor\'s address, as before', async () => {
  const vendor = spyPort();
  const io = await homeWorld();
  assert.equal((await telemetry.send(io, { net: vendor })).code, 'telemetry-sent');
  assert.deepEqual(vendor.calls.map(({ url }) => url), ['https://telemetry.example/v1/reports']);
});

test('[I-21] a deletion waits for the server that holds the reports: another clone of the machine hands it to nobody else', async () => {
  const team = storingPort();
  const clone = await homeWorld({ connected: team });
  await telemetry.send(clone, { net: vendorBlocked });
  const away = { ...clone, dataHomePost: async () => ({ status: 503, text: '' }) };
  assert.equal((await telemetry.reset(away, { flags: { forget: true }, net: vendorBlocked })).code, 'forget-pending');
  const beside = await homeWorld();
  beside.home = clone.home; // one person's home, a second repository with no Team server
  const vendor = storingPort();
  await telemetry.send(beside, { net: vendor });
  assert.deepEqual(vendor.calls.filter(({ url }) => url.endsWith('/forget')), []);
  clone.clock.set('2026-11-20T10:00:00.000Z');
  await telemetry.send(clone, { net: vendorBlocked });
  assert.deepEqual(team.calls.map(({ url }) => url), ['reports', 'forget']);
});

test('[I-21] an id that reported to two servers is deleted at both, each asked from a clone of its own', async () => {
  const team = storingPort();
  const clone = await homeWorld({ connected: team });
  const beside = await homeWorld();
  beside.home = clone.home;
  await telemetry.hint(beside, { ask: async () => 'y' }); // told of the second place too
  beside.fs.writeAtomic(`${TRACE_DIR}/cli-2.ndjson`, traceLines([kitTraceRow({ step: 'decisionbook.add', at: '2026-11-18T11:00:00.000Z' })]));
  beside.clock.set('2026-11-19T10:00:00.000Z');
  const vendor = storingPort();
  await telemetry.send(clone, { net: vendorBlocked });
  await telemetry.send(beside, { net: vendor });
  assert.equal((await telemetry.reset(clone, { flags: { forget: true }, net: vendorBlocked })).code, 'forget-pending');
  assert.equal((await telemetry.reset(beside, { flags: { forget: true }, net: vendor })).code, 'forget-done');
  const asked = [team, vendor].map(({ calls }) => calls.filter(({ url }) => url.endsWith('forget')).map(({ body }) => body));
  assert.deepEqual([asked[0].length, asked[0]], [1, asked[1]]);
});

test('[I-21] a deletion kept by an earlier release, with no server named, leaves only from the clone that sent the reports', async () => {
  const vendor = storingPort();
  const clone = await homeWorld();
  await telemetry.send(clone, { net: vendor });
  homesUnnoted(clone);
  const beside = await homeWorld();
  beside.home = clone.home;
  await telemetry.reset(beside, { net: vendorBlocked }); // that period ends first, and is kept as a past one
  assert.equal((await telemetry.reset(beside, { flags: { forget: true }, net: vendorBlocked })).code, 'forget-pending');
  assert.equal((await telemetry.reset(clone, { flags: { forget: true }, net: vendor })).code, 'forget-done');
});

test('[I-21] what a release before homes sent to AtlasBound is asked of it alone, never said deleted by a Team server', async () => {
  const cases = { 'connected since': [[], async () => {}], 'connected and sent since': [['reports', 'forget'], async (io) => {
    await telemetry.hint(io, { ask: async () => 'y' }); // told of the second place too
    io.fs.writeAtomic(`${TRACE_DIR}/cli-2.ndjson`, traceLines([kitTraceRow({ step: 'decisionbook.add', at: '2026-11-18T11:00:00.000Z' })]));
    io.clock.set('2026-11-19T10:00:00.000Z');
    await telemetry.send(io, { net: vendorBlocked });
  }], 'bound by a release that noted no home': [['forget'], async (io) => io.fs.writeAtomic(internals.PATHS.home, '{"binding":"org-key-1"}')] };
  for (const [name, [asked, since]] of Object.entries(cases)) {
    const [team, vendor] = [storingPort(), storingPort()];
    const clone = await homeWorld();
    await telemetry.send(clone, { net: vendor });
    homesUnnoted(clone);
    await since(withTeam(clone, team));
    assert.equal((await telemetry.reset(clone, { flags: { forget: true }, net: vendorBlocked })).code, 'forget-pending', name);
    assert.deepEqual(team.calls.map(({ url }) => url), asked, name);
    const beside = await homeWorld();
    beside.home = clone.home; // a clone of the same person with no Team server
    assert.equal((await telemetry.reset(beside, { flags: { forget: true }, net: vendor })).code, 'forget-done', name);
    assert.equal(vendor.calls.filter(({ url }) => url.endsWith('/forget')).length, 1, name);
  }
});

/** A port that stores every report, and takes a forget. */
const storingPort = () => spyPort((body) => ({ status: 200, retryAfterS: null, text: storedBody(body) }));

test('[I-21] the machine\'s home is a lock: a repository mark or a connection naming another server sends nothing anywhere', async () => {
  const other = 'https://elsewhere.example.invalid';
  for (const over of [{ files: { [HOME.file]: homeText(other) } }, { files: linkedTo({ server: other }) }, { connected: Object.assign(storingPort(), { server: other }) }]) {
    const io = await homeWorld({ env: { [HOME.env]: SERVER }, ...over });
    assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'data-home-conflict');
    const doctor = await telemetry.doctor(io);
    const both = `data home: conflict: ATLASBOUND_DATA_HOME on this machine names ${SERVER}, this repository ${other}; nothing goes anywhere until they agree. `
      + `If ${SERVER} is the right one: team-client connect . --setup <the code Team shows there under Settings, Machines>. If ${other} is: set ATLASBOUND_DATA_HOME to it, or unset it`;
    assert.ok(!doctor.ok && doctor.says.startsWith(`${both}; telemetry: `), doctor.says);
    assert.ok(telemetry.debug.render(await telemetry.status(io, {})).split('\n').includes(both), 'telemetry status says the same');
    assert.deepEqual(over.connected?.calls ?? [], []);
  }
});

const HELD_HERE = `held here: a data home (${SERVER}) is set for this repository or machine; this clone is not connected to it (Team shows the connect line under Settings, Machines). `
  + 'Nothing of this repository leaves this machine; its reports wait here (14 days) and go to that data home alone, once this clone is connected to it';
const OTHER = 'https://elsewhere.example.invalid';
// [what is set, the doctor's first words, the line of where that status and setup say]
const TARGETS = {
  'nothing is set': [{}, 'data home: none (vendor telemetry: on, to telemetry.example); ', 'goes to: AtlasBound (https://telemetry.example/v1/reports), at most once'],
  'the machine names a company\'s server, the clone is not connected': [{ env: { [HOME.env]: SERVER } }, `data home: ${SERVER} (everything goes here); held: this clone is not connected to it `, HELD_HERE],
  'the repository is marked, the clone is not connected': [{ files: { [HOME.file]: homeText(SERVER) } }, `data home: ${SERVER} (everything goes here); held: this clone is not connected to it `, HELD_HERE],
  'a commit brought a connection file, the clone never connected': [{ files: linkedTo() }, `data home: ${SERVER} (everything goes here); held: this clone is not connected to it `, HELD_HERE],
  'the clone is connected': [{ connected: true }, `data home: ${SERVER} (everything goes here); telemetry: ON`, `goes to: your Team server ${SERVER}, `],
  'two servers are named': [{ env: { [HOME.env]: SERVER }, files: { [HOME.file]: homeText(OTHER) } }, `data home: conflict: ATLASBOUND_DATA_HOME on this machine names ${SERVER}, this repository ${OTHER}; `,
    `data home: conflict: ATLASBOUND_DATA_HOME on this machine names ${SERVER}, this repository ${OTHER}; nothing goes anywhere until they agree. `],
};
test('[I-21] setup\'s notice, later line and question name the target the doctor and status name, and whether it is held', async (context) => {
  const was = internals.WIRE.unchosen;
  context.after(() => Object.assign(internals.WIRE, { unchosen: was }));
  for (const [name, [{ connected, ...over }, doctorSays, where]] of Object.entries(TARGETS)) {
    const clone = () => (connected ? withTeam(telemetryWorld(over), storingPort()) : telemetryWorld(over));
    const told = async (io, text) => {
      const line = text.split('\n')[1].trim();
      assert.ok(line.startsWith(where), `${name}: ${text}`);
      assert.ok(telemetry.debug.render(await telemetry.status(io, {}), person.typedFor(io)).split('\n').includes(line), `${name}: status says the same line`);
      assert.equal(text.includes('telemetry.example'), name === 'nothing is set', 'AtlasBound\'s address stands only where the reports go there');
    };
    Object.assign(internals.WIRE, { unchosen: 'on' });
    const io = clone();
    for (const time of ['the notice', 'a later setup']) await told(io, (await telemetry.hint(io, { isSetup: true, ask: async () => assert.fail(time) })).line);
    assert.ok((await telemetry.doctor(io)).says.startsWith(doctorSays), `${name}: ${(await telemetry.doctor(io)).says}`);
    Object.assign(internals.WIRE, { unchosen: 'ask' });
    const undecided = clone(); // nobody chose: the question names the same place, before anything is on
    await telemetry.hint(undecided, { isSetup: true, ask: async (question) => told(undecided, question).then(() => null) });
    assert.ok((await telemetry.doctor(undecided)).says.includes('telemetry: OFF for cli, db (decisionbook), handoff (nobody chose)'), name);
  }
});

test('[I-21] a committed mark never draws data to the server it names: it only holds; the doctor says where everything goes', async () => {
  const io = await homeWorld({ files: { [HOME.file]: homeText('https://attacker.example.invalid') } });
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held');
  assert.ok((await telemetry.doctor(io)).says.startsWith('data home: https://attacker.example.invalid (everything goes here); held: this clone is not connected to it'));
  assert.ok((await telemetry.doctor(await homeWorld())).says.startsWith('data home: none (vendor telemetry: on, to telemetry.example)'));
});

test('[I-21] a queue is bound to its first organisation: connected to another, what waited is dropped, never replayed', async () => {
  const team = storingPort();
  const io = await homeWorld({ connected: team });
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-sent');
  io.fs.writeAtomic(`${TRACE_DIR}/cli-2.ndjson`, traceLines([kitTraceRow({ step: 'decisionbook.add', at: '2026-11-18T09:00:00.000Z' })]));
  io.clock.set('2026-11-19T10:00:00.000Z');
  assert.equal((await telemetry.next(io, {})).home.to, 'team');
  team.binding = 'org-key-2';
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-nothing');
  assert.equal(team.calls.length, 1, 'the report made for the first organisation went nowhere else');
});

const rowsAt = (...times) => traceLines(times.map((at) => kitTraceRow({ step: 'decisionbook.add', at })));
/** A world whose person turned on every module with AtlasBound's address and, told of it too, `SERVER`; `env`: this process's variables. */
async function twoPlaces({ connected = null } = {}) {
  const env = {};
  const io = telemetryWorld({ at: `${DAY}T08:00:00.000Z`, env, files: { [`${TRACE_DIR}/cli-1.ndjson`]: rowsAt(`${DAY}T07:00:00.000Z`) } });
  await telemetry.optIn(io, { ask: async () => true });
  env[HOME.env] = SERVER;
  await telemetry.optIn(connected ? withTeam(io, connected) : io, { ask: async () => true });
  return { io, env, count: (name, ...times) => io.fs.writeAtomic(`${TRACE_DIR}/${name}.ndjson`, rowsAt(...times)) };
}
const daysIn = (calls) => calls.flatMap(({ body }) => JSON.parse(body).reports.map(({ day }) => day));

test('[I-21] a report made while a home held it goes to no other: the mark gone, it waits for its own place and expires', async () => {
  const { io, env, count } = await twoPlaces();
  count('cli-2', `${DAY}T09:00:00.000Z`);
  io.clock.set('2026-11-18T10:00:00.000Z');
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held');
  count('cli-3', '2026-11-18T10:30:00.000Z'); // counted under the mark, no report of it yet
  delete env[HOME.env];
  io.clock.set('2026-11-18T11:00:00.000Z');
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-nothing', 'the next command without the mark');
  count('cli-4', '2026-11-18T12:00:00.000Z');
  io.clock.set('2026-11-19T10:00:00.000Z');
  const vendor = spyPort();
  await telemetry.send(io, { net: vendor });
  const steps = JSON.parse(vendor.calls[0].body).reports[0].metrics.filter((row) => row.m === 'step');
  assert.deepEqual([daysIn(vendor.calls), steps.map((row) => row.n ?? row.v)], [['2026-11-18'], steps.map(() => 1)], 'the day the mark went: what was counted after it alone');
  assert.equal((await telemetry.history(io, {})).reports.filter((one) => one.home === SERVER && one.state === 'prepared').length, 1, 'the held one waits');
  // back under its own home and connected, it goes there; past its days it expires
  const team = storingPort();
  env[HOME.env] = SERVER;
  withTeam(io, team);
  io.clock.set('2026-11-20T10:00:00.000Z');
  await telemetry.send(io, { net: vendorBlocked });
  assert.deepEqual(daysIn(team.calls), [DAY]);
});

test('[I-21] a process under the mark notes its place at every call: what it counts beside one without it goes nowhere else', async () => {
  const { io, env, count } = await twoPlaces();
  delete env[HOME.env];
  io.clock.set(`${DAY}T10:00:00.000Z`);
  await telemetry.send(io, { net: vendorBlocked }); // another session, without the mark
  env[HOME.env] = SERVER;
  io.clock.set(`${DAY}T11:00:00.000Z`);
  assert.deepEqual(await telemetry.placed(io), { name: SERVER });
  count('hooks-1', `${DAY}T11:00:00.000Z`);
  delete env[HOME.env];
  io.clock.set('2026-11-19T10:00:00.000Z');
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-nothing');
});

test('[I-21] a repository\'s mark that another branch lacks re-routes nothing: what was counted under it goes to no other', async () => {
  const { io } = await twoPlaces();
  const mark = homeText(SERVER);
  const bare = telemetryWorld({ at: `${DAY}T10:00:00.000Z`, files: { [HOME.file]: mark }, home: Object.fromEntries(io.home.store) });
  await telemetry.placed(bare);
  bare.fs.writeAtomic(`${TRACE_DIR}/hooks-1.ndjson`, rowsAt(`${DAY}T10:30:00.000Z`));
  bare.fs.remove(HOME.file);
  bare.clock.set('2026-11-18T10:00:00.000Z');
  assert.equal((await telemetry.send(bare, { net: vendorBlocked })).code, 'telemetry-nothing');
  const plain = telemetryWorld({ at: `${DAY}T10:00:00.000Z`, home: Object.fromEntries(io.home.store) });
  await telemetry.placed(plain);
  assert.deepEqual([...plain.fs.store.keys()].filter((key) => key.endsWith('place.json')), [], 'one that only ever had AtlasBound\'s keeps no record');
});

test('[I-21] days held for a home are said once when the clone is connected, with how many, before the first of them leaves', async () => {
  const { io, count } = await twoPlaces();
  count('cli-2', `${DAY}T09:00:00.000Z`);
  io.clock.set('2026-11-18T10:00:00.000Z');
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held');
  const team = storingPort();
  withTeam(io, team);
  io.clock.set('2026-11-19T10:00:00.000Z');
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-nothing', 'nobody was told yet that they go');
  const { line } = await telemetry.notice(io, {});
  assert.equal(line, `AtlasBound telemetry: this clone is connected now, so the usage reports of 1 day that were held here go to its data home, ${SERVER}, and to no other place. `
    + 'What leaves: atlasbound telemetry next \u00b7 Stop: atlasbound telemetry off');
  assert.equal((await telemetry.notice(io, {})).line, null, 'once');
  io.clock.set('2026-11-20T10:00:00.000Z');
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-sent');
  assert.deepEqual(daysIn(team.calls), [DAY], 'no second yes');
});

test('[I-21] a Team module that does not say how long its server keeps a report hands it none, and that is said by name', async () => {
  const team = storingPort();
  const io = await homeWorld({ connected: team });
  io.dataHome = async () => ({ server: SERVER, binding: 'org-key-1' });
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held');
  const texts = [telemetry.debug.render(await telemetry.status(io, {})), (await telemetry.notice(io, {})).line ?? ''];
  assert.ok(texts[0].includes('its Team module does not say how long that server keeps a report: update DecisionBook Team') && !texts.join('').includes('undefined'), texts[0]);
  assert.deepEqual(team.calls, []);
});

test('[I-21] a typed on names every module that sends to that place after it, those the beta turns on there with it too', async (context) => {
  const was = internals.WIRE.unchosen;
  context.after(() => Object.assign(internals.WIRE, { unchosen: was }));
  Object.assign(internals.WIRE, { unchosen: 'on' });
  const first = telemetryWorld({});
  await telemetry.notice(first, {}); // shown for AtlasBound's address
  const io = withTeam(telemetryWorld({ home: Object.fromEntries(first.home.store) }), { post: assert.fail });
  const typed = [];
  await telemetry.optIn(io, { rest: ['db'], ask: async (info) => typed.push(info) > 0 });
  const on = (await telemetry.status(io, {})).states.filter((state) => state.on).map(({ space }) => space.ns);
  assert.deepEqual(on, ['cli', 'db', 'handoff']);
  assert.ok(on.every((ns) => typed[0].includes(` ${ns} (`)), typed[0]);
});

test('[I-21] a no to setup\'s question holds for the place it was put for: the first place stays as the person left it', async () => {
  const clone = (home, team) => (team ? withTeam(telemetryWorld({ home }), { post: assert.fail }) : telemetryWorld({ home }));
  const codes = async (io) => [...new Set((await telemetry.status(io, {})).states.map(({ code }) => code))];
  const first = clone({}, false);
  await telemetry.hint(first, { ask: async () => 'y' });
  const second = clone(Object.fromEntries(first.home.store), true);
  await telemetry.hint(second, { ask: async () => 'n' });
  await telemetry.hint(second, { ask: async () => assert.fail('a no is asked once') });
  const kept = Object.fromEntries(second.home.store);
  assert.deepEqual([await codes(clone(kept, false)), await codes(clone(kept, true))], [['telemetry-on'], ['telemetry-off']]);
  await telemetry.optIn(second, { ask: async () => true });
  assert.deepEqual(await codes(clone(Object.fromEntries(second.home.store), true)), ['telemetry-on'], 'a typed on takes the no back');
  await telemetry.optOut(second, {});
  assert.deepEqual(await codes(clone(Object.fromEntries(second.home.store), false)), ['telemetry-off'], 'a typed off is every place\'s');
});

test('[I-21] only a place a person said yes to, or was shown, counts as told, and it counts from that moment', async (context) => {
  const was = internals.WIRE.unchosen;
  context.after(() => Object.assign(internals.WIRE, { unchosen: was }));
  const toldIn = (io) => Object.keys(JSON.parse(io.home.readText(internals.PATHS.consent)).told);
  const team = (home, at) => withTeam(telemetryWorld({ at, home }), { post: assert.fail });
  const first = telemetryWorld({ at: `${DAY}T08:00:00.000Z` });
  await telemetry.optIn(first, { ask: async () => true });
  const kept = Object.fromEntries(first.home.store);
  const later = team(kept, `${DAY}T11:00:00.000Z`);
  await telemetry.optOut(later, { rest: ['db'] });
  assert.deepEqual(toldIn(later), ['vendor'], 'an off tells of no place');
  const refused = team(kept, `${DAY}T11:00:00.000Z`);
  await telemetry.hint(refused, { ask: async () => 'n' });
  assert.deepEqual(toldIn(refused), ['vendor'], 'nor does a no');
  const agreed = team(kept, `${DAY}T11:00:00.000Z`);
  await telemetry.hint(agreed, { ask: async () => 'y' });
  assert.deepEqual((await telemetry.status(agreed, {})).states.map(({ since }) => since), Array(3).fill(`${DAY}T11:00:00.000Z`), 'the days before the word of this place are not its');
  // two homes that disagree are a place of their own: what is said there is no word of either
  const env = { [HOME.env]: SERVER };
  const conflict = telemetryWorld({ env, files: { [HOME.file]: homeText(OTHER) } });
  await telemetry.optIn(conflict, { ask: async () => true });
  const settled = telemetryWorld({ env, home: Object.fromEntries(conflict.home.store) });
  assert.deepEqual((await telemetry.status(settled, {})).states.map(({ code }) => code), Array(3).fill('telemetry-home-untold'));
  // the notice names no module the person turned off
  Object.assign(internals.WIRE, { unchosen: 'on' });
  const off = telemetryWorld({});
  await telemetry.optOut(off, { rest: ['db'] });
  const { line } = await telemetry.notice(off, {});
  assert.ok(line.includes('For: cli (') && line.includes(', handoff (') && !line.includes(' db ('), line);
});
