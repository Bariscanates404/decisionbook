// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a configuration text names, by name alone (contracts/sources.json `scan`): each MCP server with its transport and the host of
// its address, and the host of a git remote. Such a file holds tokens (an environment, a header, an argument, a user in an address), so
// nothing else of it is ever taken: what is not named here cannot be shown.
const { source: { ON_DISK }, text: { lines: { linesOf } } } = require('@atlasbound/kit');
const { SCAN } = require('../contracts/sources.cjs');
const { bound } = require('../contracts/shapes.cjs');

/** The host of an address, null where the text is none: never its user, its path or its query. */
const addressHost = (address) => (URL.canParse(String(address)) && new URL(address).host) || null;

/** One server as its entry says it: a transport of the known ones, else what the entry starts it by; never a word of the entry itself. */
function serverRow([name, entry]) {
  const { type, url, httpUrl, command } = Object(entry);
  const address = httpUrl ?? url;
  const how = SCAN.transports.find((known) => known === type) ?? ((address && 'http') || (command && 'stdio') || null);
  return { name, transport: how, address: address ? addressHost(address) : null };
}
/** The servers a JSON configuration names for every folder and, where it keeps them per folder, for `root`; null: it does not read. */
function jsonServers(text, root) {
  const value = bound.jsonOrNull(text);
  const named = (held) => Object.entries(Object(held?.[SCAN.keys.json]));
  return value && [value, value.projects?.[root]].flatMap(named).map(serverRow);
}
/** The name a table header goes on with after its first word, quoted or up to the next dot or its end. */
function nextName(rest) {
  const [quote] = rest;
  if (quote === '"' || quote === '\'') return rest.slice(1, Math.max(rest.indexOf(quote, 1), 1)); // one never closed names nothing
  return rest.slice(0, [...rest].findIndex((char) => char === '.' || char === ']'));
}
/** The servers a TOML configuration names: its `[mcp_servers.<name>]` headers alone, no line under them. */
function tomlServers(text) {
  const start = `[${SCAN.keys.toml}.`;
  const names = linesOf(text).map((line) => line.trim()).filter((line) => line.startsWith(start) && line.includes(']'))
    .map((line) => nextName(line.slice(start.length))).filter(Boolean);
  return [...new Set(names)].map((name) => ({ name, transport: null, address: null }));
}
const READS = { json: jsonServers, toml: tomlServers };
/** The servers the configuration `text` of a host (`row` of the scan's data) names -> [{ name, transport, address }] | null. */
const serversIn = (text, { format }, root) => READS[format](text, root);

/** Each server once, with every host whose file names it so. `found`: [{ host, servers }] in the order the files are read. */
function serversTogether(found) {
  const rows = found.flatMap(({ host, servers }) => servers.map((server) => ({ ...server, host })));
  return [...Map.groupBy(rows, ({ name, transport, address }) => JSON.stringify([name, transport, address])).values()]
    .map(([{ host, ...server }, ...more]) => ({ ...server, hosts: [...new Set([host, ...more.map((row) => row.host)])] }));
}

/** A git remote as an address: `user@host:path` is `ssh://user@host/path`; null for a path on this machine or no remote. */
function remoteAddress(remote) {
  if (!remote || ON_DISK.test(remote)) return null;
  return remote.includes('://') ? remote : `ssh://${remote.split(':').join('/')}`;
}

module.exports = { serversIn, serversTogether, addressHost, remoteAddress };
