// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE: the host configuration we want, merged into and taken back out of what a repository has; a person's own row, env key, server and
// ignore line stay theirs.
const { text: { lines: { linesOf } }, person: { runs } } = require('@atlasbound/kit');
const { portRows } = require('./hooks.cjs');

const PORT_TAIL = '/bin/atlasbound.cjs" hook ';
const textOf = (value) => `${JSON.stringify(value, null, 2)}\n`;
/** `value` as JSON written as the person's file stands now (`text`): its indent, line ends, byte order mark and last newline. */
function textLike(text, value) {
  if (!text?.includes('"')) return textOf(value);
  const next = text.split('\n').slice(1).find((line) => line.trim()) ?? ''; // a file of one line has no indent
  const indent = next.slice(0, next.length - next.trimStart().length);
  const made = `${JSON.stringify(value, null, indent)}${text.endsWith('\n') ? '\n' : ''}`;
  return (text.startsWith('\u{feff}') ? '\u{feff}' : '') + (text.includes('\r\n') ? made.replaceAll('\n', '\r\n') : made);
}

/** Every server a package (`pkg`) declares: its name, the arguments of this bin that start it, its tools that only read. */
const serversOf = (manifests) => manifests.filter((m) => m.mcp).flatMap(({ name: pkg, mcp: { servers, free = [] } }) => servers
  .map(({ name, args, tools }) => ({ pkg, name, args, free: tools.filter((tool) => free.includes(tool)) })));
/** The command files a wired set places, each with its package: a row naming `with` only beside that package, one naming `without` only
 * while that package is not wired. */
function placedCommands(manifests) {
  const wired = (name) => manifests.some((m) => m.name === name);
  return manifests.flatMap((m) => (m.commands || []).filter((c) => (!c.with || wired(c.with)) && !(c.without && wired(c.without)))
    .map((c) => ({ ...c, pkg: m.name })));
}

/** Whether `path` is `folder` or lies under it. */
const liesIn = (path, folder) => path === folder || path.startsWith(`${folder}/`);
/** The paths in the product's store a team commits, as these manifests declare them (`teamFiles`). */
const teamFilesOf = (manifests) => [...new Set(manifests.flatMap((m) => m.teamFiles ?? []))];

/** Each hook row `exec`s the one port with this machine's node; where that node is gone (a Node switch, its version removed) with the
 * node on PATH, unless that one lies in the project (`$d` its real folder: a relative PATH entry or the repository's own bin never
 * runs); only with no such node or the bin gone it prints one line and exits 0 (shell builtins only), so no row blocks the shell that
 * runs the fix. The row is POSIX sh: on Windows the host runs it in Git Bash. */
const pathNode = (projectEnv) => `n="$(command -v node)" && d="$(cd -P "\${n%/*}" 2>/dev/null && pwd -P)" && r="$(cd -P "\${${projectEnv}:-.}" `
  + '&& pwd -P)" && case "$d/" in "$r"/*) false ;; /*) true ;; *) false ;; esac';
function desiredOf({ host, bin, node, manifests }) {
  const rows = portRows(manifests).map(({ event, matcher, timeout }) => {
    const exec = `${runs(node, bin)} hook ${event}`;
    const moved = `elif [ -f "${bin}" ] && ${pathNode(host.projectEnv)}; then exec "$d/\${n##*/}" "${bin}" hook ${event}`;
    const pkgs = manifests.filter((m) => m.hooks?.some((hook) => hook.event === event)).map((m) => m.name);
    return { event, matcher, timeout, runs: exec, pkgs,
      command: `if [ -x "${node}" ] && [ -f "${bin}" ]; then exec ${exec}; ${moved}; else echo '${host.rowGone}'; fi` };
  });
  const servers = Object.fromEntries(serversOf(manifests).map((server) => [server.name, { command: node, args: [bin, ...server.args] }]));
  const files = placedCommands(manifests).map((c) => ({ key: c.dest, pkg: c.pkg, src: c.src }));
  const served = Object.keys(servers).length ? [host.mcp] : []; // a server entry names this machine's paths; none: the repository's file
  const team = teamFilesOf(manifests).map((key) => `!${key}`);
  // the committed block holds what every machine of the team ignores; this machine's own files (its commands, a server entry naming its
  // paths) go to its clone's own ignore file, so a teammate with other packages leaves the committed one as git brought it
  const serverPkgs = Object.fromEntries(serversOf(manifests).map((server) => [server.name, server.pkg]));
  return { rows, servers, serverPkgs, files, ignore: [...host.ignoreEntries, ...team], exclude: [...served, ...files.map((c) => c.key)] };
}

/** `/private` is macOS's real spelling of `/tmp` and `/var`, so both spellings are one directory. */
function isUnsafeRoot(host, root, envDirs) {
  const spelled = (dir) => dir.replace(/\/+$/, '').replace(/^\/private\//, '/');
  return [...host.unsafeRoots.paths, ...envDirs.filter(Boolean)].map(spelled).includes(spelled(root));
}

/** Every hook command of a settings file. */
const hookLines = (settings) => Object.values(settings.hooks || {}).flat().flatMap((row) => row?.hooks || [])
  .map((h) => String(h?.command));
const portCommands = (settings, event = '') => hookLines(settings).filter((command) => command.includes(`${PORT_TAIL}${event}`));

const ownPort = (desired, event) => desired.rows.find((row) => row.command.includes(`${PORT_TAIL}${event}`))?.command ?? null;

/** The hooks with ours out: a row or an event goes only where ours were all it held; one of the person's that runs nothing stays. */
function withoutOurs(hooks, ours = (command) => command.includes(PORT_TAIL)) {
  const isOurs = (h) => ours(String(h?.command));
  const left = (row) => (row?.hooks?.some?.(isOurs) ? { ...row, hooks: row.hooks.filter((h) => !isOurs(h)) } : row);
  return Object.fromEntries(Object.entries(hooks || {}).flatMap(([event, held]) => {
    const rows = [].concat(held);
    const kept = rows.map(left).filter((row, i) => row === rows[i] || row.hooks.length);
    return kept.length || !rows.length ? [[event, kept]] : [];
  }));
}

function withoutRows(settings, ours) {
  const hooks = withoutOurs(settings.hooks, ours);
  const out = { ...settings, hooks };
  if (!Object.keys(hooks).length) delete out.hooks;
  return Object.keys(out).length ? out : null;
}

/** The file keeps its own key order, so a second setup writes the same bytes. */
function withRows(settings, desired) {
  const hooks = { ...(withoutRows(settings) || {}).hooks };
  desired.rows.forEach(({ event, matcher, command, timeout }) => {
    hooks[event] = [...[].concat(hooks[event] ?? []), { ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command, timeout }] }];
  });
  return { ...settings, hooks };
}

const withServers = (mcp, servers) => ({ ...mcp, mcpServers: { ...mcp.mcpServers, ...servers } });

function withoutServers(mcp, names) {
  const left = Object.fromEntries(Object.entries(mcp.mcpServers || {}).filter(([name]) => !names.includes(name)));
  const out = { ...mcp, mcpServers: left };
  if (!Object.keys(left).length) delete out.mcpServers;
  return Object.keys(out).length ? out : null;
}

/** `notice`: the team's row (noticeOf), ours like the port's. */
function grantsOf(settings, notice) {
  const { allow = [], defaultMode } = settings.permissions || {};
  const env = Object.keys(settings.env || {}).map((key) => `env ${key}`);
  const hooks = hookLines({ hooks: withoutOurs(withoutOurs(settings.hooks), notice.ours) }).map((command) => `hook ${command}`);
  const keys = ['apiKeyHelper', 'enableAllProjectMcpServers'].filter((key) => settings[key]);
  return [...[].concat(allow).map((row) => `permissions.allow ${row}`), ...(defaultMode ? [`permissions.defaultMode ${defaultMode}`] : []), ...env, ...keys, ...hooks];
}

/** THE reader of the product's block in a .gitignore, by whole marker lines: the first end with a begin before it (a begin with no end
 * is the person's own) -> its lines (`block`, null where there is none) and every other line as it stands (`rest`). A file git checked
 * out with CRLF (Windows' autocrlf) holds the same lines. */
function ignoreParts(text, [begin, end]) {
  const held = linesOf(String(text ?? ''));
  const lines = held.map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
  const to = lines.findIndex((line, i) => line === end && lines.lastIndexOf(begin, i) >= 0);
  if (to < 0) return { block: null, rest: held };
  const from = lines.lastIndexOf(begin, to);
  return { block: lines.slice(from, to + 1), rest: [...held.slice(0, from), ...held.slice(to + 1)] };
}

/** Every other line keeps its own end, and the last one its newline or the lack of it, so uninstall gives the same bytes; the block is
 * written in CRLF where every line of the file ends so. */
function swapBlock(text, marks, entries) {
  const eol = text.includes('\r\n') && !text.replaceAll('\r\n', '').includes('\n') ? '\r\n' : '\n';
  const open = text !== '' && !text.endsWith('\n');
  const { rest } = ignoreParts(open ? text + eol : text, marks);
  const next = [...rest.map((line) => `${line}\n`), ...(entries ? [marks[0], ...entries, marks[1]].map((line) => line + eol) : [])].join('');
  return open ? next.slice(0, -eol.length) : next;
}

/** What of `desired` does not stand in `actual` -> [{ what, name, pkgs: the packages that declared it, none for the host's own lines }]. */
function driftOf(desired, actual) {
  const present = Object.entries(actual.settings.hooks || {}).flatMap(([event, rows]) => [].concat(rows)
    .flatMap((row) => [].concat(row?.hooks ?? []).map((h) => `${event} ${row.matcher || ''} ${h?.command}`)));
  const rows = desired.rows.filter((r) => !present.includes(`${r.event} ${r.matcher || ''} ${r.command}`)).map((r) => ({ what: 'hook', name: `${r.event} ${r.runs}`, pkgs: r.pkgs }));
  const wiredAs = (name) => JSON.stringify((actual.mcp.mcpServers || {})[name]);
  const servers = Object.keys(desired.servers).filter((s) => wiredAs(s) !== JSON.stringify(desired.servers[s]))
    .map((name) => ({ what: 'mcp', name, pkgs: [desired.serverPkgs[name]] }));
  const files = desired.files.filter((f) => actual.bodies[f.key] !== actual.wanted[f.key]).map((f) => ({ what: 'file', name: f.key, pkgs: [f.pkg] }));
  const ignored = linesOf(actual.ignore.replaceAll('\r\n', '\n')); // a CRLF checkout's lines are the same lines
  const ignore = desired.ignore.filter((e) => !ignored.includes(e)).map((name) => ({ what: 'ignore', name, pkgs: [] }));
  const ruled = (list) => [].concat((actual.settings.permissions || {})[list] || []);
  const rules = ['allow', 'deny'].flatMap((list) => (desired[list] || []).filter((rule) => !ruled(list).includes(rule))
    .map((name) => ({ what: list, name, pkgs: [] })));
  return [...rows, ...servers, ...files, ...ignore, ...rules];
}

module.exports = { textOf, textLike, grantsOf, serversOf, placedCommands, desiredOf, isUnsafeRoot, teamFilesOf, liesIn,
  hookLines, portCommands, ownPort, withRows, withoutRows, withServers, withoutServers, ignoreParts, swapBlock, driftOf };
