// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What is connected here, by name alone: the files a scan reads hold tokens, so no word of them but a server's name, its transport and
// its address's host ever leaves it; it starts nothing and writes nothing.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs } = require('@atlasbound/decisionbook');
const { ROOT } = require('./world.cjs');
const { sourcesWorld } = require('./sources-world.cjs');

const TOKEN = 'canary-9f3e7a1c5b';
const ATLASSIAN = { type: 'http', url: `https://amy:${TOKEN}@mcp.acme.example/v1/${TOKEN}?key=${TOKEN}`, headers: { Authorization: `Bearer ${TOKEN}` } };
const HANDBOOK_SERVER = { command: `/opt/${TOKEN}/server`, args: ['--token', TOKEN], env: { API_TOKEN: TOKEN } };
const servers = (named) => JSON.stringify({ mcpServers: named });
const CODEX = ['model = "x"', '[mcp_servers.linear]', `command = "${TOKEN}"`, '[mcp_servers.linear.env]', `KEY = "${TOKEN}"`, '[mcp_servers."acme wiki"] # ours', `[other.${TOKEN}]`].join('\n');

/** A machine whose hosts' files name servers: the repository's, the person's home and the managed file of the system. */
async function connectedWorld({ home = {}, machine = {}, variables = {}, ...rest } = {}) {
  const io = await sourcesWorld({ origin: `https://x-access-token:${TOKEN}@git.acme.example/shop/web.git`, ...rest });
  Object.entries(home).forEach(([file, text]) => io.home.writeAtomic(file, text));
  return Object.assign(io, { self: { ...io.self, platform: 'linux' }, env: { get: (name) => variables[name] ?? null },
    typed: (path) => machine[path] ?? null });
}

test('[I-49] a scan names each server, its transport and its host, and no other word of the files that hold them', async () => {
  const io = await connectedWorld({ files: { '.mcp.json': servers({ atlassian: ATLASSIAN }), 'docs/a.md': 'x', 'adr/1.md': 'x' },
    home: { '.claude.json': JSON.stringify({ oauth: TOKEN, mcpServers: { 'acme-kb': HANDBOOK_SERVER },
      projects: { [ROOT]: { mcpServers: { here: { type: TOKEN, url: `\${${TOKEN}}` } } }, [`/${TOKEN}`]: { mcpServers: { [TOKEN]: ATLASSIAN } } } }),
    '.cursor/mcp.json': servers({ atlassian: ATLASSIAN }), '.gemini/settings.json': servers({ drive: { httpUrl: 'https://drive.example/mcp' } }), '.codex/config.toml': CODEX },
    machine: { '/etc/claude-code/managed-mcp.json': servers({ sentry: { type: 'sse', url: 'https://mcp.sentry.example/x' } }), '/usr/bin/gh': 'x', '/opt/bin/jira': 'x' },
    variables: { PATH: '/usr/bin:relative:/opt/bin' } });
  const { text, out } = await verbs.sourcesScan(io);
  assert.equal(text, ['MCP servers the AI hosts\' files here name (nothing was started or asked):', '  atlassian (http, mcp.acme.example): Claude Code, Cursor',
    '  acme-kb (stdio): Claude Code', '  here (http): Claude Code', '  sentry (sse, mcp.sentry.example): Claude Code (managed)', '  drive (http, drive.example): Gemini CLI',
    '  linear: Codex', '  acme wiki: Codex', 'commands on this machine: gh, jira', 'git host: git.acme.example', 'documentation folders: docs, adr',
    'An account\'s connectors (claude.ai, ChatGPT) are in no file: an AI session adds the servers it sees among its own tools (mcp__<server>__<tool>), those not loaded yet too.',
    ''].join('\n'));
  assert.equal(`${text}${JSON.stringify(out)}`.includes(TOKEN), false);
});

test('[I-49] a scan starts no program and writes nothing, and a file that does not read is named beside the others', async () => {
  const io = await connectedWorld({ files: { '.mcp.json': `{"mcpServers": {"${TOKEN}": ` }, home: { '.cursor/mcp.json': servers({ notion: { command: 'npx' } }) } });
  io.proc = new Proxy({}, { get: () => assert.fail('a scan starts nothing') });
  const before = [io.fs, io.home].map((disk) => [...disk.store].filter(([key]) => !key.startsWith('.atlasbound/')));
  const { text, out } = await verbs.sourcesScan(io);
  assert.deepEqual([out.unread, out.servers.map(({ name }) => name)], [['.mcp.json'], ['notion']]);
  assert.ok(text.includes('\n  .mcp.json does not read: the servers it names are not known\n') && !text.includes(TOKEN), text);
  assert.deepEqual([io.fs, io.home].map((disk) => [...disk.store].filter(([key]) => !key.startsWith('.atlasbound/'))), before);
});

test('[I-49] a scan follows a moved folder of the host\'s files, and says a remote\'s host, or that nothing is connected here', async () => {
  const moved = await connectedWorld({ home: { '.claude.json': servers({ old: ATLASSIAN }) }, machine: { '/work/claude/.claude.json': servers({ kb: ATLASSIAN }) },
    variables: { CLAUDE_CONFIG_DIR: '/work/claude' } });
  assert.deepEqual((await verbs.sourcesScan(moved)).out.servers.map(({ name }) => name), ['kb']);
  const remotes = ['git@git.acme.example:shop/web.git', '/srv/git/web.git'];
  assert.deepEqual(await Promise.all(remotes.map(async (origin) => (await verbs.sourcesScan(await connectedWorld({ origin }))).out.remote)), ['git.acme.example', null]);
  const bare = await connectedWorld({ origin: null });
  const { text } = await verbs.sourcesScan(bare);
  assert.ok(text.startsWith('MCP servers the AI hosts\' files here name (nothing was started or asked):\n  none\nAn account\'s connectors'), text);
});
