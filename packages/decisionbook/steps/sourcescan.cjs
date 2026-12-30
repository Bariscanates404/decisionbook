// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `sources scan`: what is connected here, for the person to choose from. It only reads, and only by name (core/sourcescan): the MCP
// configuration files of the AI hosts, which commands of a closed list lie on the PATH, the git remote's host and the documentation
// folders. It starts and asks nothing: a host's own listing starts every server, and an account's connectors are in no file.
const { paths: { windowsFolders } } = require('@atlasbound/kit');
const { SCAN } = require('../contracts/sources.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { serversIn, serversTogether } = require('../core/sourcescan.cjs');
const { remoteParts } = require('../core/link.cjs');

/** Where a configuration file is and how it is said -> { said, read }; null: this platform has none. */
function configPlace(io, { at, file, env }) {
  const moved = env ? io.env.get(env) : null;
  const path = moved ? `${moved}/${file}` : at === 'machine' && file[io.self.platform];
  if (path) return { said: path, read: () => io.typed(path) };
  if (at === 'repository') return { said: file, read: () => io.fs.readText(file) };
  return at === 'home' && io.home ? { said: `~/${file}`, read: () => io.home.readText(file) } : null;
}
/** One host's file -> { host, servers } | { unread: where it is } | null: no such file here. */
function hostFile(io, row) {
  const place = configPlace(io, row);
  const text = place && orRefused(place.read, () => undefined);
  if (text === null) return null;
  const servers = text === undefined ? null : serversIn(text, row, io.root);
  return servers ? { host: row.host, servers } : { unread: place.said };
}

/** Whether a program of this name lies in a folder of the PATH: a file there, never run; one byte of it is read. */
function isOnPath(io, name) {
  const windows = io.self.platform === 'win32';
  const folders = windows ? windowsFolders(io.env.get('PATH')) : String(io.env.get('PATH')).split(':').filter((dir) => dir.startsWith('/'));
  const files = windows ? SCAN.endings.map((ending) => `${name}${ending}`) : [name];
  const isThere = (path) => orRefused(() => io.typed(path, { head: true, maxBytes: 1 }) !== null, () => false);
  return folders.some((dir) => files.some((file) => isThere(`${dir}/${file}`)));
}

async function scanSources(_args, io) {
  const remote = remoteParts(await io.git.origin());
  const found = SCAN.servers.map((row) => hostFile(io, row)).filter(Boolean);
  const out = { servers: serversTogether(found.filter(({ servers }) => servers)), unread: found.flatMap(({ unread }) => unread ?? []),
    commands: SCAN.commands.filter((name) => isOnPath(io, name)), remote: remote && [remote.host, remote.port].filter(Boolean).join(':'),
    folders: SCAN.folders.filter((folder) => io.fs.list(folder) !== null) };
  return { out, code: 'sources-scanned', n: { servers: out.servers.length } };
}

module.exports = { scanSources };
