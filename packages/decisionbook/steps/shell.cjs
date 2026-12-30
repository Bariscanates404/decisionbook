// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PreToolUse on a shell command: each file it writes meets the Edit gate's ladder, the gravest verdict stands; unplaced, or unread by
// the handler's deadline (io.deadline, the hook port's), is the person's: asked, refused where no one is asked. A folder written is
// every file under it; a glob is the folder before its first wildcard. An issue for a bug waits for the issue skill and opens only from
// a finding's built body (core/issuegate). Not a sandbox: Stop sees git.
const { text: { shell: { setBy, readBy, backIn } }, paths: { resolveFrom, nameOf, folderAfter }, host: { SHELL_TOOLS } } = require('@atlasbound/kit');
const { CONFIG, METHODS_DIR } = require('../contracts/shapes.cjs');
const { verdictBy, gravestOf } = require('../contracts/verdicts.cjs');
const { unplacedReason, unplacedOf, shellReason, gateReason } = require('../core/text/gate.cjs');
const { guardOf } = require('./host.cjs');
const { anyOverlap, folderOf, isGlob } = require('../base/glob.cjs');
const { isGuarded, causeCounts } = require('../core/gate.cjs');
const { preEdit } = require('./gate.cjs');
const { findingForbids } = require('./contractfinding.cjs');
const { unplacedOut } = require('./shell.helpers.cjs');
const { shellRead } = require('./shellread.cjs');
const { guardedPolicy } = require('./changed.cjs');
const { rawIssue } = require('../core/issuegate.cjs');
const { issuesCreatedBy } = require('../core/issuecommand.cjs');
const { skillsLoaded } = require('./skill.cjs');
const { findingsOf, findingsWaiting } = require('./bug.cjs');

const FOLDER = /(?:^|\/)\.{0,2}$/; // spelled as a folder: `.`, `..` or a final `/`
const ANY = ['**', '**/**']; // a file under a folder at one depth and at more: a plan glob that covers both covers every file under it

function globReaches(io, key, own) {
  const { config, off } = guardedPolicy(io);
  return config ? anyOverlap([...config.protect, ...config.danger, ...own], [key ? `${key}/**` : '**']) : off === 'policy-unreadable';
}

// a guarded key counts as there: a deleted file comes back; a `maybe` word that is no file names something else (a branch)
const fileThere = (io, key, { config } = guardedPolicy(io)) => key !== null
  && (io.fs.exists(key) || Boolean(config && isGuarded(config, key)));
const holdsRoot = (io, host) => io.fs.keyAt(resolveFrom(host, ANY[0])) === ANY[0]
  || `${io.root}/`.startsWith(`${host.replace(/\/+$/, '')}/`);
const rootedKey = (io, host) => io.fs.keyAt(host) ?? (holdsRoot(io, host) ? '' : null);
const isFolder = (io, key, spelled) => key === '' || (key !== null && (FOLDER.test(spelled) || io.fs.list(key) !== null));

// a written folder's hosts: a file under it at both depths and the person-only files (policy, methods, a declared guarded folder) under it;
// the repository's methods, where there are any, are sealed whether or not anything is protected, and a contract finding writes no code
function folderAt(io, session, { key, host }) {
  const methods = io.fs.list(METHODS_DIR) === null ? [] : [`${METHODS_DIR}/**`];
  const own = [CONFIG, ...methods, ...(guardOf(io) ? [`${guardOf(io).dir}/**`] : [])];
  const underOf = (files) => files.filter((file) => key === '' || file.startsWith(`${key}/`)).map((file) => resolveFrom(io.root, file));
  const hosts = [...ANY.map((rest) => resolveFrom(key === '' ? io.root : host, rest)), ...underOf(own)];
  return { folder: `${key || '.'}/`, hosts: globReaches(io, key, own) || findingForbids(io, session, `${key}/`) ? hosts : underOf(methods) };
}

/** A write's path with the folder's name typed where a glob in it, or in a folder the line moved to, leads back here (backIn's first). */
function typedPath(io, dir, path) {
  const [back] = backIn(resolveFrom(dir, path), io.root);
  return back === resolveFrom(dir, path) ? path : `${back}${FOLDER.test(path) ? '/' : ''}`;
}

function landingOf(io, session, dir, { path: written, from = [], maybe }) {
  const path = typedPath(io, dir, written);
  const spelled = isGlob(path) ? `${folderOf(path) || (path.startsWith('/') ? '' : '.')}/` : path;
  const host = resolveFrom(dir, spelled);
  const key = rootedKey(io, host);
  if (!isFolder(io, key, spelled)) return maybe && !fileThere(io, key) ? null : { hosts: [host] };
  return from.length ? { more: from.map((source) => ({ path: nameOf(source), dir: host })) } : folderAt(io, session, { key, host });
}

function folderOut(io, { folder, hosts }, said, mode) {
  if (!hosts.length) return verdictBy('write', 'gate-not-protected', { file: folder });
  const denied = said.find(({ out }) => out.verdict === 'deny');
  if (denied) return denied.out;
  if (said.every(({ out }) => out.code === 'gate-in-scope')) return said[0].out;
  return unplacedOut(io, mode, { file: folder }, (noOne, types) => unplacedReason(folder, undefined, noOne, types));
}

async function judgedAt(io, event, place, seen) {
  const said = [];
  const hosts = place.folder ? place.hosts : place.hosts.filter((file) => !seen.has(file)); // a file once a command, a folder each time
  if (!place.folder) hosts.forEach((file) => seen.add(file));
  for (const host of hosts) {
    const write = { tool_name: 'Write', tool_input: { file_path: host, content: '' }, permission_mode: event.permission_mode };
    said.push(await preEdit({ ...write, session_id: event.session_id }, io, { dry: place.dry }));
  }
  const outs = place.folder ? [folderOut(io, place, said, event.permission_mode)] : said.map(({ out }) => out).filter((out) => out.file);
  return { outs, n: Object.assign({}, ...said.map(({ n }) => n)) };
}

// a copy's landing may be a folder not there yet: it is judged, and never joins the plan as a file
const isDry = (keeps, place, { copied }) => !keeps.writes || Boolean(place.folder || copied);
// the folder a write is placed from, or null: no one can tell (its cds lead to no folder that is there, or the time is up); a copied
// file's is the folder it lands in, there or not yet
const folderOfWrite = (io, event, { dir, cd, guarded }, past) => (past() ? null
  : dir ?? folderAfter(cd, event.cwd || io.root, { past, isFolder: io.fs.isFolder, guarded }));
async function judgedAll(io, event, read, { past, keeps }) {
  const got = { judged: [], told: {}, folders: 0, unread: read.unread, lost: read.lost };
  const targets = [...read.writes];
  const seen = new Set();
  for (let i = 0; i < targets.length && !got.unread; i += 1) {
    const dir = folderOfWrite(io, event, targets[i], past);
    if (dir === null) got[past() ? 'unread' : 'lost'] = true;
    const place = dir === null ? null : landingOf(io, event.session_id, dir, targets[i]);
    if (place && place.more) targets.push(...place.more.map((one) => ({ ...one, copied: true })));
    else if (place) {
      const { outs, n } = await judgedAt(io, event, { ...place, dry: isDry(keeps, place, targets[i]) }, seen);
      got.judged.push(...outs);
      got.folders += Number(Boolean(place.folder));
      Object.assign(got.told, n);
    }
  }
  return got;
}

function gravest(judged) {
  const worst = gravestOf(judged);
  if (!worst) return verdictBy('write', 'shell-no-write');
  if (worst.verdict === 'allow') return verdictBy('write', 'shell-allowed');
  return worst.file ? { ...worst, reason: shellReason(worst.reason, worst.file) } : worst;
}

// the files of this repository a command names, where its `cd`s leave it: the reads it receipts (at PreToolUse, before it runs); a
// word the disk refuses to place (a coded fs error) is no receipt, never the judgement's failure
function fileAt(io, dir, word) {
  try {
    const key = io.fs.keyAt(resolveFrom(dir, word));
    return key && io.fs.exists(key) && io.fs.list(key) === null ? key : null;
  } catch (err) {
    if (!err || !err.code) throw err;
    return null;
  }
}
// each word looked up while the time lasts: past it, the rest is no receipt (a read receipt is no verdict; the writes ask as unread)
function filesNamed(io, read, cwd, past) {
  const files = [];
  for (const { word, cd } of read) {
    if (past()) break;
    const dir = folderAfter(cd, cwd, { past, isFolder: io.fs.isFolder });
    const key = dir === null ? null : fileAt(io, dir, word);
    if (key) files.push(key);
  }
  return files;
}

/** The verdict on a shell command; `keeps`: what is kept of it (steps/shellkeeps). */
async function shellJudged(event, io, keeps) {
  const { past } = io.deadline; // by then the step answers with what it read: a slow command is asked, never passed by the host's kill
  const command = String((event.tool_input || {}).command ?? '');
  const cwd = event.cwd || io.root;
  const lang = SHELL_TOOLS[event.tool_name];
  keeps.call(io, event.session_id);
  const read = shellRead(io, event, past);
  const known = () => new Set(findingsOf(io).found.map(({ bug }) => bug.id));
  const waiting = issuesCreatedBy(read.commands).length ? await findingsWaiting(io) : [];
  const issue = rawIssue(read.commands, { loaded: skillsLoaded(io, event.session_id), known, waiting });
  if (issue?.code) return { out: verdictBy('write', issue.code, { reason: issue.reason }), code: issue.code, n: {} }; // G4, before
  keeps.reads(io, event.session_id, filesNamed(io, readBy(command, { lang }), cwd, past), event.tool_name);
  // the host's variables say which session and project a verb acts for: a command that sets one would act as another
  const posed = setBy(read, io.hostEnv ?? []).join(', ');
  if (!posed) return laddered(event, io, read, { past, keeps });
  const out = verdictBy('write', 'shell-host-env', { reason: gateReason({ code: 'shell-host-env', file: posed }) });
  return { out, code: out.code, n: { writes: read.writes.length } };
}

async function laddered(event, io, read, { past, keeps }) {
  const got = await judgedAll(io, event, read, { past, keeps });
  const { judged, told, folders, unread, lost } = got;
  const asking = (read.unplaced || unread || lost) && guardedPolicy(io).off !== 'gate-off';
  const unplaced = asking ? [unplacedOut(io, event.permission_mode, {}, (noOne, types) => unplacedOf(read, got, noOne, types))] : [];
  const out = gravest([...judged, ...unplaced]);
  const n = { writes: read.writes.length, judged: judged.length, unplaced: Number(read.unplaced), ...(folders ? { folders } : {}),
    ...(unread ? { unread: 1 } : {}), ...(lost ? { lost: 1 } : {}) };
  return { out, code: out.code, n: { ...n, ...told }, codes: causeCounts(out) }; // every cause of a held plan, as the Edit gate's
}

module.exports = { shellJudged };
