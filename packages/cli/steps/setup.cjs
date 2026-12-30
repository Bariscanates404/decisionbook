// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// setup / update (the same idempotent door) over the one host writer: wire, ask, look; a package's failed first run is said with its code,
// never setup's failure.
const { host: { DRAFTS }, home: { HOME, homeMarked }, text: { secrets: { clipped }, lines: { counted, filled } },
  person: { personLine } } = require('@atlasbound/kit');
const { shortOf, WORDS: { setup: W, toDo: TO_DO } } = require('../contracts/codes.cjs');
const { adviceOf, hintOf, hintLeft, ignoredProbe } = require('./probes.cjs');
const { protectedLine } = require('./protect.cjs');
const { putQuestions } = require('./questions.cjs');
const { saidFailure } = require('./failure.cjs');
const { cloneOf } = require('./clone.cjs');
const { leftOut } = require('../core/modules.cjs');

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

/** Step 1, the wiring: the host's files written for the modules this choice leaves on; a file of the person's there: nothing written. */
async function wireHere({ on, flags }, io) {
  const clone = await cloneOf(io);
  const { manifests, problems } = io.packages.declared(on);
  const plan = io.host.plan(manifests, io.packages, on, Boolean(flags['team-notice']));
  return { plan, problems, ...io.host.write(plan, clone) };
}

/** Step 2, what is open is asked of the person: who they are here is kept before any work, telemetry's question comes last. */
async function askHere({ words: [verb], flags }, io) {
  const answers = await putQuestions(io, verb);
  const hint = await hintOf(io, flags, verb === 'setup');
  io.terminal.close(); // setup's last question
  return { ...answers, hint, left: [...answers.left, ...(verb === 'setup' ? await hintLeft(io, flags) : [])] };
}

/** Step 3, what a person reads of the wiring once it stands: each looked up by itself, a failed one said as its line. */
async function lookHere(io, { plan }, { asked }) {
  const failedAs = (code) => (err) => saidFailure(io, 'setup', code, err);
  const guarded = asked.length ? null : await protectedLine(io);
  const committed = await committedRows(io, Object.keys(plan.desired.servers)).catch((err) => [failedAs('committed-unread')(err)]);
  const first = await firstRun(io);
  const loose = await ignoredProbe(io, { plan }).catch((err) => ({ state: 'failed', says: failedAs('ignore-unasked')(err).trim() }));
  const moduleNext = await moduleSays(io);
  const marked = await markedHere(io).catch((err) => [failedAs('git-unasked')(err)]);
  const commit = await toCommit(io).catch((err) => [failedAs('git-unasked')(err).trim()]);
  return { guarded, committed, first, loose, moduleNext, marked, commit };
}

/** What the wiring holds: the modules, the rows and files, what runs without a prompt, what stays out of git, what a link refused. */
function wiringLines(io, on, { plan: { desired }, placed, linked }, { loose, commit, marked }) {
  const names = Object.keys(desired.servers);
  const servers = names.length ? filled(W.wiredServers, { servers: counted(names.length, W.mcpServer), names: names.join(', ') }) : '';
  const own = desired.files.length - linked.length;
  const file = placed.at(-1);
  return [modulesLine(io, on), ...namedOnly(io, on),
    filled(W.wired, { rows: desired.rows.length, servers, files: own + placed.length, commands: own, placed: placed.join(', ') }),
    filled(W.allowed, { n: desired.allow.length, mcp: names.length ? W.allowedMcp : '', drafts: DRAFTS, file }),
    desired.deny.length ? filled(W.denied, { rules: desired.deny.join(', '), file }) : null,
    loose.state === 'failed' ? filled(W.looseFailed, { says: loose.says }) : outOfGit(placed.includes(io.host.mcpFile), commit),
    ...marked, ...linked.map((key) => filled(W.linked, { key, short: shortOf('file-linked') }))];
}
/** What the wiring did with files that stood here: those of an earlier setup, the person's text of ours, the team's row. */
const changedLines = (io, { retired, restored, notice }) => [...retired.removed.map((key) => filled(W.retired, { key })),
  ...retired.kept.map((key) => filled(W.retiredKept, { key })), ...retired.held.map((key) => filled(W.retiredHeld, { key })),
  ...restored.map(([key, copy]) => filled(W.restored, { key, copy })), ...noticeRows(io, notice)];

/** setup and update: wire, ask, look, then all of it in one text. */
async function setup(args, io) {
  const wired = await wireHere(args, io);
  const said = await askHere(args, io);
  const found = await lookHere(io, wired, said);
  const { plan, problems, linked } = wired;
  const { conflicts } = io.catalog;
  const left = leftOut(problems, conflicts);
  const text = lines([filled(W.head, { verb: args.words[0], root: io.root }), said.person, ...wiringLines(io, args.on, wired, found),
    ...left.lines, ...changedLines(io, wired), ...found.committed, found.guarded, ...found.first.rows, ...said.unasked, ...said.asked,
    ...said.sources, said.hint, ...found.moduleNext, W.last]);
  const out = { root: io.root, modules: args.on, rows: plan.desired.rows.length, files: plan.desired.files.length - linked.length,
    servers: Object.keys(plan.desired.servers), linked, commit: found.commit, problems, conflicts, unasked: said.left };
  const codes = { ...(linked.length ? { 'file-linked': linked.length } : {}), ...left.codes };
  return { out, n: { rows: out.rows, files: out.files }, codes, text, exit: left.lines.length ? 1 : 0 };
}

module.exports = { setup, firstRun, moduleSays };
