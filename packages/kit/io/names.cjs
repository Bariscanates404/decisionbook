// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whether a host's name is found, asked before a call with a bound: in a child that ends at that bound, since a process that ends waits
// for a lookup of its own, however long. A proxy Node sends through finds the name itself, so there it is not asked here.
const LOOPBACK = Object.freeze(['localhost', '127.0.0.1', '[::1]']);
const LOOKUP = "require('node:dns').lookup(process.argv[1], (err) => process.exit(err ? 1 : 0))";

const isProxied = (env) => env.get('NODE_USE_ENV_PROXY') === '1' || (env.get('NODE_OPTIONS') ?? '').split(' ').includes('--use-env-proxy');
/** Whether `hostname` (as a URL writes it) has an address, within `timeoutMs`; `proc` and `env`: the process's own ports. */
const nameFound = async ({ proc, env }, hostname, timeoutMs) => LOOPBACK.includes(hostname) || isProxied(env) ||
  (await proc.run({ cmd: process.execPath, args: ['-e', LOOKUP, hostname], env: { SystemRoot: env.get('SystemRoot') ?? undefined }, timeoutMs })).code === 0;

module.exports = { LOOPBACK, nameFound };
