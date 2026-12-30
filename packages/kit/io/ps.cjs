// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE machine's process table, read: every process, this process's ancestors, and who called it; null where the system does not answer.
const childProcess = require('node:child_process');
const { createFs } = require('./fs.cjs');
const { thrownCode } = require('../base/errors.cjs');
const { DEFAULTS } = require('./proc.cjs');

// the machine's processes as `pid ppid state terminal group command line`, by the system's own `ps` (a fixed PATH: never the caller's,
// which a session could plant; on Linux /proc where it does not answer), else null (no listing could be had). Windows has no `ps`: there
// the Windows folder's own PowerShell (a fixed path, no profile) asks WMI through .NET calls alone (no cmdlet, so no module a planted
// folder could shadow) for `pid TAB parent TAB start (ms) TAB name TAB command line`; its start is slow, so it has the longer wait.
const PS = Object.freeze({ cmd: 'ps', args: ['-axo', 'pid=,ppid=,stat=,tty=,pgid=,args='], env: { PATH: '/bin:/usr/bin' }, waitMs: 3000 });
const WMI = ['$ErrorActionPreference = "Stop"; [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)',
  '$null = [Reflection.Assembly]::LoadWithPartialName("System.Management")',
  '$q = "SELECT ProcessId, ParentProcessId, CreationDate, Name, CommandLine FROM Win32_Process"',
  'foreach ($p in [Management.ManagementObjectSearcher]::new($q).Get()) {',
  '  $ms = 0; $made = $p["CreationDate"]',
  '  if ($made) { $ms = [DateTimeOffset]::new([Management.ManagementDateTimeConverter]::ToDateTime($made)).ToUnixTimeMilliseconds() }',
  '  $line = "{0}`t{1}`t{2}`t{3}`t{4}" -f $p["ProcessId"], $p["ParentProcessId"], $ms,',
  '    ($p["Name"] -replace "\\s", " "), ($p["CommandLine"] -replace "[\\t\\r\\n]", " ")',
  '  [Console]::Out.WriteLine($line) }'].join('\n');
const WIN_PS = Object.freeze({ cmd: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', waitMs: 8000,
  args: ['-NoProfile', '-NonInteractive', '-NoLogo', '-EncodedCommand', Buffer.from(WMI, 'utf16le').toString('base64')],
  env: { SystemRoot: 'C:\\Windows', windir: 'C:\\Windows', PATH: 'C:\\Windows\\System32' } });
const LEADS = 's'; // in a process's state: it leads a session (what a terminal starts first)
const FRONT = '+'; // in it too: its group is the one the terminal listens to
const NO_TERMINAL = ['?', '??', '-']; // how Linux, macOS and BSD say that a process has none
const ROOT = 1; // a machine's init; in a container the program it was started with: a person's shell, a shim above that shell, an AI host
function systemList(platform) { // the system's own listing, or null where it does not answer
  const { cmd, args, env, waitMs: timeout } = platform === 'win32' ? WIN_PS : PS;
  const listed = childProcess.spawnSync(cmd, args, { encoding: 'utf8', env, timeout, maxBuffer: DEFAULTS.capBytes, windowsHide: true });
  return listed.status === 0 ? listed.stdout : null;
}
const posixRows = (listing) => listing.split('\n').map((row) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\d+)(?:\s+(.*))?$/.exec(row)).filter(Boolean)
  .map(([, pid, parent, state, terminal, group, line = '']) => ({ pid: Number(pid), parent: Number(parent), leads: state.includes(LEADS),
    front: state.includes(FRONT), terminal, group: Number(group), line: line.trim(), words: line.trim() ? line.trim().split(/\s+/) : [] }));
const windowsRows = (listing) => listing.split(/\r?\n/).map((row) => row.split('\t')).filter((cols) => cols.length >= 5 && /^\d+$/.test(cols[0]))
  .map(([pid, parent, start, name, ...line]) => ({ pid: Number(pid), parent: Number(parent), start: Number(start), name, line: line.join(' ') }));

/** Every process of this machine -> [{ pid, line: its command line as the system holds it ('' where it may not be read) }]; null where
 * the system's own listing does not answer (Linux's /proc reader walks this process's parents alone, so it is no answer here). */
const running = (listing = systemList(process.platform), platform = process.platform) => (listing === null ? null
  : (platform === 'win32' ? windowsRows : posixRows)(listing).map(({ pid, line }) => ({ pid, line })));

/** A file of the process `pid` in Linux's /proc; null: no such process, or not this user's to read. */
function procText(pid, name, at = createFs('/proc')) {
  const read = [];
  thrownCode(() => read.push(at.readText(`${pid}/${name}`))); // a refused /proc file is no text: the walk it leaves short is null
  return read[0] ?? null;
}
const procWords = (pid) => (procText(pid, 'cmdline') ?? '').split('\0').filter(Boolean);
/** Linux with no `ps` that answers (a slim image, BusyBox's): its rows read from /proc for this process and its parents, its terminal by
 * number, a process with no command line as its name; up to the first that does not read. */
function procRows() {
  const rows = [];
  for (let pid = process.pid; pid >= ROOT && rows.length < 256;) {
    const stat = procText(pid, 'stat');
    if (!stat) return rows;
    const [, parent, group, session, terminal, front] = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    const name = stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')'));
    const words = procWords(pid);
    rows.push({ pid, parent: Number(parent), leads: Number(session) === pid, front: front === group, terminal: terminal === '0' ? '?' : terminal,
      group: Number(group), words: words.length ? words : [name] });
    pid = Number(parent);
  }
  return rows;
}

// What the kernel alone says of a process on macOS, read by the system's interpreter at a fixed path with a fixed program (never the
// caller's PATH or script), on the one platform it was measured on. The numbers are that platform's: the kernel call (202, name
// 1.49.<pid>) that hands a process's arguments; the local-socket level (0) with its peer-pid option (2).
const KERNEL = Object.freeze({ platform: 'darwin', cmd: '/usr/bin/perl', path: '/bin:/usr/bin', waitMs: 3000, words: [
  'sub words { my $mib = pack("i3", 1, 49, $_[0]); my $buf = "\\0" x 1048576; my $size = pack("Q", 1048576);',
  '  return () if syscall(202, $mib, 3, $buf, $size, 0, 0) != 0; my $argc = unpack("i", $buf);',
  // the program's own path, filled up to eight bytes, then its words: the first may be empty
  '  my $held = substr($buf, 4, unpack("Q", $size) - 4); my $tail = substr($held, 8 * int((length(unpack("Z*", $held)) + 8) / 8));',
  '  return map { s/[\\t\\n]/ /gr } grep { defined } (split(/\\0/, $tail, -1))[0 .. $argc - 1]; }'].join('\n') });
const kernelSays = (code, args, stdio) => childProcess.spawnSync(KERNEL.cmd, ['-e', `${KERNEL.words}\n${code}`, ...args.map(String)],
  { stdio, encoding: 'utf8', env: { PATH: KERNEL.path }, timeout: KERNEL.waitMs, windowsHide: true });
const WORDS = 'print join("\\t", $_, words($_)), "\\n" for @ARGV;';
/** The command words of the processes `pids` as the kernel holds them, by pid: a listing's line does not say where a word with a space in
 * it ends. One that cannot be read is not in it. */
function wordsHeld(pids, platform) {
  if (platform === 'linux') return new Map(pids.map((pid) => [pid, procWords(pid)]).filter(([, words]) => words.length));
  const read = platform === KERNEL.platform ? kernelSays(WORDS, pids, ['ignore', 'pipe', 'ignore']) : { status: null };
  return new Map((read.status === 0 ? read.stdout : '').split('\n').map((line) => line.split('\t')).filter((row) => row.length > 1)
    .map(([pid, ...words]) => [Number(pid), words]));
}

// who holds the other end of this process's standard output (handed on, nothing is written to it), then its parent's command words
const PEER = ['my $o = getsockopt(STDOUT, 0, 2); my $n = getpeername(STDOUT);',
  'print STDERR join("\\t", defined $o ? unpack("i", $o) : "-", defined $n && unpack("x2 Z*", $n) eq "" ? "pair" : "-", words($ARGV[0]));'].join('\n');

/** Who called this process, as the kernel says -> { platform, parent: this process's parent, read: whether it could be read here
 * (another platform, no answer: false, which a reader must never take as "the host called"), words: the command words of the parent;
 * on macOS peer: the pid at the other end of standard output (null: it is no connected socket), and pair: that socket is one end of a
 * pair, bound to no path; on Linux stream: standard output is a pipe or a socket, no file and no terminal }. */
function callerOf() {
  const here = { platform: process.platform, parent: process.ppid };
  if (here.platform === 'linux') {
    const words = procWords(here.parent);
    return { ...here, read: words.length > 0, stream: typeof process.stdout.ref === 'function' && !process.stdout.isTTY, words };
  }
  if (here.platform !== KERNEL.platform) return { ...here, read: false };
  const read = kernelSays(PEER, [here.parent], ['ignore', 'inherit', 'pipe']);
  if (read.status !== 0 || typeof read.stderr !== 'string') return { ...here, read: false };
  const [peer, name, ...words] = read.stderr.split('\t');
  return { ...here, read: true, peer: /^\d+$/.test(peer) ? Number(peer) : null, pair: name === 'pair', words };
}

/** The rows of this process's ancestors, nearest first, up to the one whose parent is no process of this machine (0); null where one is not
 * in `rows` (by pid), comes twice, or stands past `levels` under the root. */
function chainUp(levels, rows) {
  const chain = [];
  for (let at = process.ppid; at !== 0; at = chain.at(-1).parent) {
    const row = rows.get(at);
    if (!row || chain.includes(row) || (at > ROOT && chain.length === levels)) return null;
    chain.push(row);
  }
  return chain;
}
// whether the root may have been given what stands under it by a parent that ended: a shell gives each command it starts a group of its
// own, and the terminal (`front`) to the one typed last
function mayBeLeft(chain, own) {
  const { group, pid } = chain.at(-2) ?? own;
  return chain.at(-1)?.pid === ROOT && !(own.front && group === pid);
}
function posixWalk(levels, listed) {
  const rows = new Map(listed.map((row) => [row.pid, row]));
  const chain = chainUp(levels, rows);
  if (!chain) return null;
  const own = rows.get(process.pid) ?? { terminal: null };
  // another session's leader (a machine's init, a service manager this process was left to) leads another terminal, or none
  const first = chain.findIndex((row) => row.leads && row.terminal === own.terminal && !NO_TERMINAL.includes(row.terminal));
  const above = first === -1 ? null : first;
  return { chain, leader: own.leads ? -1 : above, adopted: mayBeLeft(chain, own) };
}

// A Windows command line as Windows' own reader splits it: the program up to its closing quote or a space; then 2n backslashes before a
// quote are n and the quote opens or closes (marked U+E000), 2n+1 are n and a quote (U+E001); other backslashes are themselves.
function argvOf(line) {
  const head = /^\s*(?:"([^"]*)"?|(\S*))/.exec(line);
  const quote = (all, slashes) => `${'\\'.repeat(slashes.length >> 1)}${slashes.length % 2 ? '\uE001' : '\uE000'}`;
  const marked = line.slice(head[0].length).replace(/(\\*)"/g, quote);
  const words = marked.match(/(?:[^\s\uE000]|\uE000[^\uE000]*\uE000?)+/g) ?? [];
  return [head[1] ?? head[2], ...words.map((word) => word.replace(/\uE000/g, '').replace(/\uE001/g, '"'))];
}

// One spelling for the words a reader compares: `/` for `\`, and the program (or the script it was handed) in lower case with no `.exe`,
// as Windows names files; a command line the reader may not read is the program's name and `(unread)`, which no reader takes as a shell's.
const windowsWords = (name, line) => (line.trim() ? argvOf(line) : [name, '(unread)']).map((word, i) => (i < 2
  ? word.replace(/\\/g, '/').toLowerCase().replace(/\.exe$/, '') : word.replace(/\\/g, '/')));

// Windows: parents by id, nearest first, up to an id no process holds any more or one a later process took (it started after its child);
// no session leader exists there (`sessions: false`), the chain's reader finds the terminal's side; null also with no row of its own.
function windowsWalk(levels, listing) {
  const rows = new Map(windowsRows(listing).map((row) => [row.pid, { ...row, words: windowsWords(row.name, row.line) }]));
  if (!rows.has(process.pid) || !rows.has(process.ppid)) return null;
  const chain = [];
  let child = rows.get(process.pid);
  for (let at = process.ppid; at > 0 && rows.get(at)?.start <= child.start; at = child.parent) {
    if (chain.length === levels) return null;
    child = rows.get(at);
    chain.push(child.words);
  }
  return { chain, leader: null, sessions: false };
}

// a listing's rows; with none, Linux's own of /proc
const rowsListed = (listed, hasProc) => (listed === null ? (hasProc && procRows()) || [] : posixRows(listed));
// a walk's ancestors by their command words, the kernel's where they can be had
function kernelWorded(walk, platform) {
  const held = wordsHeld(walk.chain.map(({ pid }) => pid), platform);
  const listed = walk.chain.filter(({ pid }) => !held.has(pid)).length;
  return { ...walk, chain: walk.chain.map(({ pid, words }) => held.get(pid) ?? words), ...(listed ? { listed } : {}) };
}

/** This process's ancestors, nearest first, the root last, and who leads its terminal's session -> { chain: [[word, ...], ...] their
 * command words, leader: the place in `chain` of the session leader on this process's own terminal, -1 where this process is one itself,
 * null where none is seen, adopted: the root may have been given this process, or what stands between, by a parent that ended, listed: of
 * how many the kernel's own words could not be had, so theirs are the listing's, cut at every space (absent: none) }; null
 * where the walk cannot be done whole: no listing, a parent that is not in it (the root too), or more than `levels` ancestors under the
 * root. The caller must never read null as "nobody above". `platform`: win32 is read by windowsWalk. */
function ancestry(levels, listing, platform = process.platform) {
  const isLive = listing === undefined;
  const listed = isLive ? systemList(platform) : listing;
  if (platform === 'win32') return listed === null ? null : windowsWalk(levels, listed);
  const walk = posixWalk(levels, rowsListed(listed, isLive && platform === 'linux'));
  return walk && isLive ? kernelWorded(walk, platform) : walk && { ...walk, chain: walk.chain.map(({ words }) => words) };
}

module.exports = { ancestry, callerOf, running };
