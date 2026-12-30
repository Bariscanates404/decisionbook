// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Test only: the bin sees a terminal on a piped stdin, so the question setup asks a person is answered by the test's input.
// the preload stands for a person, so it also answers the terminal port's one process listing (`ps`: pid, parent, state, terminal, group, command line; the kernel says nothing of these made-up rows' words):
// this process under a login shell that leads the terminal's session, under the root, with no AI host above. TTY_PRELOAD_ABOVE puts more
// ancestors' command lines between that shell and the root (a test's AI host, a multiplexer, or a depth); TTY_PRELOAD_SHELL is the
// parent's command line instead of the login shell; TTY_PRELOAD_LEADS makes this process lead the session itself (a pseudo-terminal
// opened for it alone); TTY_PRELOAD_OUT makes stdout a terminal too (what the bin prints is a person's to read), TTY_PRELOAD_ERR stderr
// (where the update notice goes). TTY_PRELOAD_DNS=hang stands for a resolver that never answers: a name lookup gets no answer for a
// minute and holds the process open meanwhile, as a lookup under way in the system's resolver does.
const childProcess = require('node:child_process');
const dns = require('node:dns');
const fs = require('node:fs');

const HUNG_MS = 60000;
Object.defineProperty(process.stdin, 'isTTY', { value: true });
if (process.env.TTY_PRELOAD_OUT) Object.defineProperty(process.stdout, 'isTTY', { value: true });
if (process.env.TTY_PRELOAD_ERR) Object.defineProperty(process.stderr, 'isTTY', { value: true });
if (process.env.TTY_PRELOAD_DNS === 'hang') {
  dns.lookup = (host, options, answer) => setTimeout(() => (answer ?? options)(Object.assign(new Error(`${host}: no answer`), { code: 'EAI_AGAIN' })), HUNG_MS);
}
const real = childProcess.spawnSync;
const above = (process.env.TTY_PRELOAD_ABOVE || '').split('|').filter(Boolean);
const self = `${process.pid} ${process.ppid} ${process.env.TTY_PRELOAD_LEADS ? 'Ss+' : 'S+'} pts/0 ${process.pid} node atlasbound`;
const shell = `${process.ppid} ${above.length ? 9000 : 1} Ss pts/0 ${process.ppid} ${process.env.TTY_PRELOAD_SHELL || '-zsh'}`;
const listing = [self, shell, ...above.map((line, i) => `${9000 + i} ${i + 1 < above.length ? 9001 + i : 1} S ? ${9000 + i} ${line}`), '1 0 Ss ? 1 /sbin/init'].join('\n');
const asksWords = (cmd, args) => cmd === '/usr/bin/perl' && args[1]?.includes('for @ARGV'); // kit io/ps wordsHeld on macOS; on Linux /proc
childProcess.spawnSync = (cmd, args, ...rest) => (cmd === 'ps' ? { status: 0, stdout: `${listing}\n`, stderr: '' }
  : asksWords(cmd, args ?? []) ? { status: 1, stdout: '', stderr: '' } : real(cmd, args, ...rest));
const open = fs.openSync;
fs.openSync = (file, ...how) => {
  if (String(file).startsWith('/proc/') && String(file).endsWith('/cmdline')) throw Object.assign(new Error('hidden by the test'), { code: 'ENOENT' });
  return open(file, ...how);
};
