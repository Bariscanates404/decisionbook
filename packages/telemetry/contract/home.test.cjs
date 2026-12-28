// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The data home: a clone connected to a Team server hands its reports and deletion requests to that server (the Team module's answers),
// a repository or machine that marks a home and is not connected dials nothing, and only a clone with neither reaches the vendor's
// address. The vendor's port here fails the test whenever it is dialled where it must not be.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { person, home: { HOME, homeText }, trace: { TRACE_DIR }, testing: { trash } } = require('@atlasbound/kit');
const telemetry = require('@atlasbound/telemetry');
const { internals, kitTraceRow, traceLines, spyPort, addressFilled, turnedOnWorld } = require('./world.cjs');

const DAY = '2026-11-17';
const SERVER = 'https://team.example.invalid';
const files = { '.atlasbound/trace/cli-1.ndjson': traceLines([kitTraceRow({ step: 'decisionbook.add', at: `${DAY}T09:00:00.000Z`,
  n: { bound: 1 } })]) };
/** A port that fails the test at any dial: the vendor's, where nothing may reach it. */
const vendorBlocked = { post: async (url) => assert.fail(`the vendor was dialled: ${url}`), get: async (url) => assert.fail(`dialled ${url}`) };
/** The answer that stores each report of a request. */
const storedBody = (body) => JSON.stringify({ results: (JSON.parse(body).reports ?? []).map(({ id }) => ({ id, status: 'stored' })) });
/** A world turned on the day before, reporting the next morning, with `over` (files, env) and, connected, the Team module's answers. */
async function homeWorld({ connected = null, ...over } = {}) {
  const io = await turnedOnWorld({ at: `${DAY}T08:00:00.000Z`, then: '2026-11-18T10:00:00.000Z', ...over, files: { ...files, ...over.files } });
  return connected ? withTeam(io, connected) : io;
}
/** The world's clone connected to a Team server, whose answers the port `team` gives. */
const withTeam = (io, team) => Object.assign(io, { dataHome: async () => ({ server: team.server ?? SERVER, binding: team.binding ?? 'org-key-1' }),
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
  assert.deepEqual(status.home, { to: 'team', server: SERVER, binding: 'org-key-1' });
});

test('[I-21] a home marked by the repository or by the machine and not connected holds every report here and dials nothing', async () => {
  for (const over of [{ files: { [HOME.file]: homeText(SERVER) } }, { files: { [HOME.file]: 'not a mark' } }, { env: { [HOME.env]: SERVER } }]) {
    const io = await homeWorld(over);
    assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held', JSON.stringify(over));
    assert.equal((await telemetry.next(io, { net: vendorBlocked })).home.to, 'held');
    await telemetry.reset(io, { flags: { forget: true }, net: vendorBlocked });
  }
});

test('[I-21] a connected clone with Team off in it holds its reports, and says what is off and what turns it on', async () => {
  const cases = [[true, 'the Team module is off or not installed here', 'atlasbound modules on team (if it is not found there: "/n/node" "/i/atlasbound.cjs" modules on team)'],
    [false, 'its connection is switched off', 'team-client on .']];
  for (const [on, off, command] of cases) {
    // the branch checked out may hold no mark: the connection alone holds the reports back from the vendor
    for (const marked of [{ [HOME.file]: homeText(SERVER) }, {}]) {
      const io = await homeWorld({ files: { ...marked, [HOME.connection]: JSON.stringify({ server: SERVER, on }) } });
      assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held');
      for (const text of [telemetry.debug.render(await telemetry.status(io, { net: vendorBlocked }), person.typedFor(io)), (await telemetry.doctor(io)).says]) {
        assert.ok([SERVER, off, command].every((part) => text.includes(part)) && !text.includes('not connected'), text);
      }
    }
  }
  for (const file of ['{torn', '{}', 'null']) {
    const torn = await homeWorld({ files: { [HOME.connection]: file } });
    assert.equal((await telemetry.send(torn, { net: vendorBlocked })).code, 'telemetry-held', 'a connection that does not read is one all the same');
    const { says } = await telemetry.doctor(torn);
    assert.deepEqual([says.includes('held: this clone\'s own connection file, .team/connection.json, does not read; to connect it again: team-client connect . '), says.includes('switched off')], [true, false], says);
  }
});

test('[I-21] a linked worktree of a connected clone, a clone whose connection file is gone, hold their reports with no mark', async (context) => {
  const main = fs.mkdtempSync(path.join(os.tmpdir(), 'home-worktree-'));
  context.after(() => trash(main));
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(main, file)), { recursive: true });
    fs.writeFileSync(path.join(main, file), text);
  };
  put('.git/info/exclude', `# git's own\n/${HOME.connection}\n`);
  put('.git/worktrees/tree/commondir', '../..\n');
  const cases = { worktree: { '.git': `gitdir: ${main}/.git/worktrees/tree\n` }, gone: { '.git/info/exclude': `/${HOME.connection}\n` } };
  for (const [name, own] of Object.entries(cases)) {
    const io = await homeWorld({ files: own });
    assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held', name);
    await telemetry.reset(io, { flags: { forget: true }, net: vendorBlocked });
    assert.ok((await telemetry.doctor(io)).says.includes('held: this clone is not connected'), name);
  }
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
    io.fs.writeAtomic(`${TRACE_DIR}/cli-2.ndjson`, traceLines([kitTraceRow({ step: 'decisionbook.add', at: '2026-11-18T09:00:00.000Z' })]));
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
  for (const over of [{ files: { [HOME.file]: homeText(other) } }, { connected: Object.assign(storingPort(), { server: other }) }]) {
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

test('[I-21] a committed mark never draws data to the server it names: it only holds; the doctor says where everything goes', async () => {
  const io = await homeWorld({ files: { [HOME.file]: homeText('https://attacker.example.invalid') } });
  assert.equal((await telemetry.send(io, { net: vendorBlocked })).code, 'telemetry-held');
  assert.ok((await telemetry.doctor(io)).says.startsWith('data home: https://attacker.example.invalid (everything goes here); held: this clone is not connected to it'));
  assert.ok((await telemetry.doctor(await homeWorld())).says.startsWith('data home: none (vendor telemetry: on)'));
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
