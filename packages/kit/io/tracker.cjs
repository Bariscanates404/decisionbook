// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE issue tracker port: one issue or one comment at its address, read through the person's own `gh` with one GET. `gh` is started for
// one host only, the one this clone's origin names (no record, variable or file names another; no remote, no tracker), and is handed an
// enterprise token only where the person's own GH_HOST names that host. No address is null; another host's or an ungiven one is unread.
const { jsonOrNull } = require('../contracts/validate.cjs');

const ADDRESS = /^https:\/\/([\w.-]+)\/(?!\.\.?\/)([\w.-]+)\/(?!\.\.?\/)([\w.-]+)\/(?:issues|pull)\/(\d+)(?:#issuecomment-(\d+))?$/; // a dot step is no name
// the host a remote names: `https://[user@]host[:port]/...` (http, ssh, git too) or `user@host:path`; a path or a bare number names none
const HOST = /^(?:(?:https?|ssh|git)(?:\+ssh)?:\/\/(?:[^/@]*@)?|[^/@:]+@(?=[^/:]*:))([\w.-]*[a-z][\w.-]*)(?::\d+)?[:/]/i;
const READ_MS = 15000;
const UNREACHABLE = Object.freeze({ unread: 'unreachable' });

/** createTracker({ proc, env, root, git }) -> read(address): { text } (the body) | { unread } | null. An address is asked once. */
function createTracker({ proc, env, root, git }) {
  const asked = new Map();
  let own = null; // the clone's own host, in lower case (git is asked for the origin once)
  const plain = Object.fromEntries(Object.entries(env).filter(([key]) => !/ENTERPRISE_TOKEN$/.test(key))); // gh's own login serves it
  async function fetched(host, path, repository) {
    if (host !== await (own ??= git.origin().then((at) => HOST.exec(at ?? '')?.[1].toLowerCase() ?? null))) return UNREACHABLE;
    const handed = env.GH_HOST?.toLowerCase() === host ? env : plain;
    const res = await proc.run({ cmd: 'gh', args: ['api', '--hostname', host, path], env: handed, cwd: root, timeoutMs: READ_MS });
    const row = res.code === 0 && !res.killedBy ? Object(jsonOrNull(res.stdout)) : {};
    if (typeof row.body !== 'string' || !String(row.html_url).startsWith(repository)) return UNREACHABLE; // what came is that address's
    return { text: row.body };
  }
  return { read(address) {
    const [whole, host, owner, repo, number, comment] = ADDRESS.exec(String(address).trim()) ?? [];
    if (!whole) return Promise.resolve(null);
    const path = `repos/${owner}/${repo}/issues/${comment ? `comments/${comment}` : number}`;
    if (!asked.has(whole)) asked.set(whole, fetched(host, path, `https://${host}/${owner}/${repo}/`));
    return asked.get(whole);
  } };
}

module.exports = { createTracker };
