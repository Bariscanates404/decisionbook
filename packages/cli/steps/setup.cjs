// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup / update (the same idempotent door) / uninstall over the one host writer; a package's failed first run is said with its code, never
// setup's failure.
const { traced, errors: { fail }, paths: { nameOf }, host: { DRAFTS }, home: { HOME, homeMarked },
  text: { secrets: { clipped }, lines: { counted, filled } }, person: { personLine } } = require('@atlasbound/kit');
const { STORE } = require('../contracts/shapes.cjs');
const { shortOf, WORDS: { setup: W, manifestInvalid: MANIFEST_INVALID, toDo: TO_DO } } = require('../contracts/codes.cjs');
const { adviceOf, hintOf, ignoredProbe } = require('./probes.cjs');
const { askProtect, noticeOf } = require('./protect.cjs');
const { sourcesRows } = require('./sources.cjs');
const { saidFailure } = require('./failure.cjs');
const { typedOrRefused } = require('./person.cjs');
const { personAtSetup } = require('./whoami.cjs');
const { personStore, homeHolds } = require('../core/whoami.cjs');
const { teamFilesOf } = require('../core/host.cjs');
const { leftoversLine } = require('../core/leftovers.cjs');

const lines = (rows) => `${rows.filter(Boolean).join('\n')}\n`;
const nextStep = ({ verb, what }) => `  atlasbound ${verb.padEnd(14)} ${what}`;
const outOfGit = (mcp, files) => filled(W.outOfGit, { commit: files.length ? filled(W.toCommit, { files: files.join(', ') }) : W.noneToCommit,
  mcp: mcp ? W.outOfGitMcp : '' });

const firstLines = async (io) => (await io.answer('setupRun', { flags: {} })).map((line) => `  ${line}`).join('\n');

/** Never throws: setup's wiring is already done and stands. A package may run once at setup and say it in its own words (the answer
 * `setupRun`, its lines); with none installed there is no first run to tell. Its next steps: the cli's and each wired package's, or only
 * those of the packages `fresh` names (modules on). */
async function firstRun(io, fresh = null) {
  if (io.absent('setupRun')) {
    const off = io.absent('setupRun') === 'off' ? io.catalog.plain(io.catalog.provides.setupRun.pkg) : null; // its package's plain name
    return { rows: off ? [filled(W.offVerbs, { off: filled(W.offHere, { name: off }) })] : [] };
  }
  const said = await firstLines(io).catch((err) => saidFailure(io, 'setup', 'setup-run-failed', err));
  const todo = await adviceOf(io);
  const next = io.catalog.next.filter(({ pkg }) => (fresh ? fresh.includes(pkg) : !pkg || io.packages.wired(pkg))).map(nextStep);
  return { rows: [said, ...(todo.length ? [TO_DO, ...todo.map((line) => `  ${line}`)] : []), W.next, ...next] };
}

/** What a module turned on says of its own next step (the answer `setupSays`, its lines); none where no module here has one. */
const moduleSays = (io) => Promise.resolve().then(async () => (await io.answer('setupSays') ?? []).map((line) => `  ${line}`))
  .catch((err) => [saidFailure(io, 'setup', 'setup-run-failed', err)]);

/** The plan gate's question (the answer `protect`); a missing one is doctor's row: setup says it once and goes on. */
function protectRows(io) {
  if (!io.absent('protect')) {
    return traced(io, 'protect', askProtect)({}, { run: io.run }).then((res) => res.out)
      .catch((err) => [saidFailure(io, 'setup', 'protect-refused', err)]);
  }
  const off = io.absent('protect') === 'off' ? io.catalog.plain(io.catalog.provides.protect.pkg) : null;
  return Promise.resolve([filled(W.protectRow, { why: off ? filled(W.offHere, { name: off }) : W.noProtect })]);
}

/** What a commit brought that setup did not write, in plain words; only a tracked file: a row this machine's person allowed is theirs. */
async function committedRows(io, servers) {
  const tracked = await io.git.tracked(io.host.committable);
  const grants = io.host.grants(tracked).map((row) => `    ${clipped(row, 200)}`);
  return [...(grants.length ? [filled(W.committed, { short: shortOf('settings-committed') }), ...grants] : []), ...(servers.length && tracked.includes(io.host.mcpFile) ? [`  ${shortOf('mcp-tracked')}`] : [])];
}

/** What setup did with the team's row, said once: a clone the team set up (`joined`) is wired for this machine only. */
function noticeRows(io, { was, joined, put }) {
  const file = io.host.noticeFile;
  return [joined ? filled(W.joined, { file }) : null,
    put ? filled(was === 'older' ? W.noticeOlder : W.noticePut, { file }) : null, !put && was === 'older' ? filled(W.noticeStale, { file }) : null,
    !put && was === 'none' ? filled(W.noticeAbsent, { file }) : null, was === 'unread' ? filled(W.noticeUnread, { file }) : null];
}

/** The host files git holds exactly as committed: what came with git stays as it came; git unasked, every one stays. */
async function fromGitOf(io, notes) {
  const keys = io.host.hostFiles;
  const [tracked, status] = await Promise.all([io.git.tracked(keys), io.git.statusZ()]).catch((err) => {
    notes.push(saidFailure(io, 'uninstall', 'git-unasked', err));
    return [keys, []];
  });
  return tracked.filter((key) => !status.some((row) => row.key === key));
}

/** The modules this choice leaves on and off, and each module with a package not installed, naming those packages. */
function modulesLine(io, on) {
  const { modules } = io.catalog.modules;
  const lacking = modules.map((m) => ({ name: m.name, gone: m.packages.filter((name) => !io.packages.has(name)) }))
    .filter(({ gone }) => gone.length);
  const none = new Set(lacking.filter(({ name, gone }) => gone.length === modules.find((m) => m.name === name).packages.length)
    .map(({ name }) => name));
  const off = modules.map((m) => m.name).filter((name) => !on.includes(name) && !none.has(name));
  const missing = lacking.map(({ name, gone }) => `${name} (${gone.join(', ')})`);
  return filled(W.modules, { on: on.filter((name) => !none.has(name)).join(', '), off: off.length ? filled(W.modulesOff, { names: off.join(', ') }) : '',
    missing: missing.length ? filled(W.modulesMissing, { names: missing.join(', ') }) : '' });
}

/** Each module wired only when named (`optIn`) that is installed here and left off: the one command that wires it. */
const namedOnly = (io, on) => io.catalog.modules.modules.filter((m) => m.optIn && !on.includes(m.name) && m.packages.some(io.packages.has))
  .map((m) => personLine(io, W.namedOnly, `setup --with ${m.name}`, { name: m.name, under: true }));

/** What git says of this clone before a verb writes: `tracked`, of the install record and the files it lists, those git holds (none is
 * ever taken back; the record is only ever this machine's, so one git holds is another machine's, committed: nothing it lists is
 * trusted, and the verb stops before it asks, records or writes); `exclude`, where git keeps this checkout's own ignore file. */
async function cloneOf(io) {
  const tracked = await io.git.tracked(io.host.stateFiles());
  if (tracked.includes(io.host.stateFile)) throw fail('state-tracked', io.host.stateFile);
  return { tracked, exclude: await io.git.gitPath(io.host.excludeFile) };
}

/** A connected clone's data home mark written, unless one is here or on the branch a colleague clones: beside that, git refuses a pull.
 * -> what a person is told while git holds none of it, ignored or not. */
async function markedHere(io) {
  if (!io.fs.exists(HOME.file) && (await io.git.fileAt('origin/HEAD', HOME.file)).missing) homeMarked(io.fs);
  return io.fs.exists(HOME.file) && !(await io.git.tracked([HOME.file])).length ? [`  ${HOME.commit}`] : [];
}

/** The files of setup's that git shows as new or changed: the host's (never one git ignores), the policy of a store the team commits and
 * the data home mark. */
async function toCommit(io) {
  const policies = io.packages.installed().manifests.map((m) => m.teamStore).filter(Boolean).map((store) => `${store}/config.json`);
  const ours = [...io.host.hostFiles, ...policies, HOME.file];
  return (await io.git.statusZ()).map((row) => row.key).filter((key) => ours.includes(key)).sort();
}

async function setup(args, io) {
  const clone = await cloneOf(io);
  const { manifests, problems } = io.packages.declared(args.on);
  const plan = io.host.plan(manifests, io.packages, args.on, Boolean(args.flags['team-notice']));
  const { linked, retired, restored, placed, notice: team } = io.host.write(plan, clone); // a file of the person's there: nothing written
  const person = await personAtSetup(io); // who the person is here, kept before any work
  const hint = await hintOf(io, args.flags, args.words[0] === 'setup');
  const asked = await protectRows(io);
  const notice = asked.length ? null : await noticeOf(io);
  const sources = await sourcesRows(io);
  io.terminal.close(); // setup's last question
  const committed = await committedRows(io, Object.keys(plan.desired.servers)).catch((err) => [saidFailure(io, 'setup', 'committed-unread', err)]);
  const first = await firstRun(io);
  const loose = await ignoredProbe(io, { plan }).catch((err) => ({ state: 'failed', says: saidFailure(io, 'setup', 'ignore-unasked', err).trim() }));
  const moduleNext = await moduleSays(io);
  const verb = args.words[0];
  const marked = await markedHere(io).catch((err) => [saidFailure(io, 'setup', 'git-unasked', err)]);
  const commit = await toCommit(io).catch((err) => [saidFailure(io, 'setup', 'git-unasked', err).trim()]);
  const out = { root: io.root, modules: args.on, rows: plan.desired.rows.length,
    files: plan.desired.files.length - linked.length, servers: Object.keys(plan.desired.servers), linked, commit,
    problems };
  const servers = out.servers.length
    ? filled(W.wiredServers, { servers: counted(out.servers.length, W.mcpServer), names: out.servers.join(', ') }) : '';
  const text = lines([filled(W.head, { verb, root: io.root }), person, modulesLine(io, args.on),
    ...namedOnly(io, args.on),
    filled(W.wired, { rows: out.rows, servers, files: out.files + placed.length, commands: out.files, placed: placed.join(', ') }),
    filled(W.allowed, { n: plan.desired.allow.length, mcp: out.servers.length ? W.allowedMcp : '', drafts: DRAFTS, file: placed.at(-1) }),
    plan.desired.deny.length ? filled(W.denied, { rules: plan.desired.deny.join(', '), file: placed.at(-1) }) : null,
    loose.state === 'failed' ? filled(W.looseFailed, { says: loose.says }) : outOfGit(placed.includes(io.host.mcpFile), commit),
    ...marked,
    ...linked.map((key) => filled(W.linked, { key, short: shortOf('file-linked') })),
    ...problems.map((name) => filled(MANIFEST_INVALID, { name })), ...retired.removed.map((key) => filled(W.retired, { key })),
    ...retired.kept.map((key) => filled(W.retiredKept, { key })), ...retired.held.map((key) => filled(W.retiredHeld, { key })),
    ...restored.map(([key, copy]) => filled(W.restored, { key, copy })),
    ...noticeRows(io, team), ...committed, notice, ...first.rows, ...asked, ...sources,
    hint, ...moduleNext, W.last]);
  const codes = { ...(linked.length ? { 'file-linked': linked.length } : {}), ...(problems.length ? { 'manifest-invalid': problems.length } : {}) };
  return { out, n: { rows: out.rows, files: out.files }, codes, text, exit: problems.length ? 1 : 0 };
}

/** a store's owner says whether it stays; a sibling's spareStores never takes a store another package keeps (its published records). */
async function storesOf(io) {
  const notes = [];
  const all = await Promise.all(io.packages.names.filter((name) => io.packages.has(name))
    .map((name) => Promise.resolve().then(() => [io.packages.load(name), io.packages.ioFor(name)])
      .then(([entry, own]) => ({ name, free: entry.spareStores?.(own) ?? [], home: entry.homeStores?.(own) ?? [],
        kept: entry.keptStores ?? {} }))
      .catch((err) => {
        notes.push(saidFailure(io, 'uninstall', 'package-unread', err));
        return { name, free: [], home: [], kept: {} };
      })));
  const keptElsewhere = (name, key) => all.some((one) => one.name !== name && Object.keys(one.kept).some((path) => key === path || key.startsWith(`${path}/`)));
  return { free: all.flatMap((one) => one.free.filter((key) => !keptElsewhere(one.name, key))),
    absent: io.packages.names.filter((name) => !io.packages.has(name)), notes,
    words: all.flatMap((one) => one.home), home: [...all.flatMap((one) => one.home), personStore(io.root)],
    kept: Object.assign({}, ...all.map((one) => one.kept)) };
}

/** The history a team commits (DecisionBook's), by the store each installed manifest names as `teamStore`, its module on or off: git
 * tracks some of it, the team's, never taken; none, a store like ours. */
async function bookStoreOf(io) {
  const named = io.packages.installed().manifests.map((m) => m.teamStore).filter(Boolean);
  const here = named.filter((store) => io.fs.list(store) !== null);
  const tracked = here.length ? await io.git.tracked(here) : [];
  const team = here.filter((store) => tracked.some((key) => key === store || key.startsWith(`${store}/`)));
  return { team, stores: here.filter((store) => !team.includes(store)), notes: [] };
}

/** Each package names its own store and why it stays (`keptStores`); a folder of ours no installed package names is a missing package's, or
 * a stranger's. */
const whyKept = ({ kept, absent }, key) => Object.entries(kept).find(([path]) => path === key || path.startsWith(`${key}/`))?.[1]
  ?? (key.startsWith(STORE) ? shortOf(absent.includes(nameOf(key)) ? 'store-absent' : 'store-foreign') : null);
function keptLine(io, asked, key) {
  const why = whyKept(asked, key);
  if (why) return filled(W.keptStore, { key, why, unignored: key.startsWith(STORE) ? W.unignored : '' });
  return key.startsWith('~/') ? filled(W.keptHome, { key, holds: W[homeHolds(io.root, key.slice(2))] }) : filled(W.keptYours, { key });
}

/** The last line under what stays: the one command that takes it, in both its forms; none where nothing it would take stays. */
const removeKeptLine = (io, kept) => (kept.length ? [personLine(io, W.removeKept, 'uninstall --purge', { under: true })] : []);

/** What a plain uninstall does here, said before the person types the phrase from the host's own plan (uninstallPlan), so words and act
 * agree: what goes, and what stays, what a purge would take (`purge`: purgeNamed) among it. `books`: every plan store, the team's too. */
function plainSaid(io, { files, lines: ours, linesHeld, folders, team }, { books, purge }) {
  const beyond = [...purge.here, ...purge.strangers];
  const each = (words, keys) => (keys.length ? [filled(words, { n: keys.length, files: keys.join(', ') })] : []);
  const goes = [...each(W.goesFiles, files.removed), ...each(W.goesLines, ours), ...(folders.length ? [folders.join(', ')] : [])];
  const stays = [...books.map((key) => filled(W.keepsBook, { key })), ...each(W.keepsHeld, files.held), ...each(W.keepsLines, linesHeld),
    ...each(W.keepsYours, files.kept), ...each(W.keepsTeam, team), ...beyond.filter((key) => !books.includes(key)),
    ...purge.list.home.map((key) => filled(W.keepsHome, { key, holds: W[homeHolds(io.root, key)] }))];
  return filled(W.plain, { goes: goes.join('; ') || W.goesNothing, stays: stays.join('; ') || W.keepsNothing });
}

/** what a purge deletes beyond a plain uninstall, said before the person types the phrase, so the words and the act agree: a store a
 * package declares or DecisionBook's own by its name, a folder no installed package names (missing or a stranger's) as other files.
 * -> { list: the host's one list of it, here: the named stores of this repository, strangers: the words for the other files } */
function purgeNamed(io, { stores, kept, home, free, team }) {
  const list = io.host.purgeList({ free, stores, home, team });
  const declared = (key) => stores.includes(key) || Object.keys(kept).some((path) => path === key || path.startsWith(`${key}/`));
  const strangers = list.here.every(declared) ? [] : [filled(W.otherFiles, { store: STORE })];
  return { list, here: list.here.filter(declared), strangers };
}

/** What stands above the phrase: a purge's list, or what a plain uninstall takes and leaves here. */
function uninstallAsks(io, purging, { asked, own, purge, fromGit, clone }) {
  if (!purging) return plainSaid(io, io.host.uninstallPlan({ ...asked, fromGit, clone }), { books: [...own.stores, ...own.team], purge });
  const named = [...purge.here, ...purge.list.home.map((key) => `~/${key}`), ...purge.strangers];
  return filled(W.purge, { named: named.join(', ') || W.purgeNothing });
}

/** Not traced around: its last act removes the trace store, so a record after it would put a file back. The one record comes first.
 * A grave act: nothing goes until the person typed its phrase (`args.ask`, the cli's one question of it); any other answer removes
 * nothing at all. */
async function uninstall(args, io) {
  if (io.configRefused) throw io.configRefused; // it takes the config away too: a refused one is named first, nothing removed
  const clone = await cloneOf(io);
  const own = await bookStoreOf(io);
  const asked = { ...await storesOf(io), team: teamFilesOf(io.packages.installed().manifests) };
  const beyond = purgeNamed(io, { ...asked, stores: own.stores });
  const fromGit = await fromGitOf(io, own.notes);
  await typedOrRefused(args.ask, uninstallAsks(io, args.flags.purge, { asked, own, purge: beyond, fromGit, clone }));
  const purge = args.flags.purge ? beyond.list : null;
  io.trace.record({ run: io.run, step: 'uninstall', ok: true, ref: { purge: Boolean(purge) } });
  const { kept, team: ours, removed, tookFrom, fromGit: held, byGit } = await io.host.unwrite({ purge, free: asked.free, home: asked.home,
    stores: own.stores, team: asked.team, fromGit, clone });
  const team = [...ours, ...own.team];
  const left = (io.home && io.home.list(STORE)) || []; // what really stays, by its name, read after the removal
  const wordsIn = asked.words.map((key) => key.split('/')[1]); // the folders of the home that hold a person's words, any repository's
  const machine = left.length ? [leftoversLine('machine', { store: STORE, names: left.sort().join(', '),
    words: left.some((name) => wordsIn.includes(name)) ? leftoversLine('words') : '', part: leftoversLine(purge ? 'partGone' : 'part') })] : [];
  const text = lines([filled(W.uninstallHead, { root: io.root }), ...removed.map((key) => filled(W.removed, { key })),
    ...tookFrom.map((key) => filled(W.tookLines, { key })), ...kept.map((key) => keptLine(io, asked, key)),
    ...team.map((key) => filled(W.team, { key })), ...byGit.map((key) => filled(W.keptGit, { key })),
    ...held.map((key) => filled(key === io.host.noticeFile ? W.noticeKept : W.fromGit, { key })),
    ...machine, ...(purge ? [] : removeKeptLine(io, [...beyond.list.here, ...beyond.list.home])), ...own.notes, ...asked.notes, W.program]);
  return { out: { root: io.root, kept, team, removed, tookFrom }, text };
}

module.exports = { setup, uninstall, firstRun, moduleSays, cloneOf, removeKeptLine };
