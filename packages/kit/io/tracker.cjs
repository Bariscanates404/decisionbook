// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE port to the person's own `gh`, one GET a read: an issue or a comment at its address, a file as one commit holds it. `gh` is started
// for one host only, the one this clone's origin names (no record, variable or file names another; no remote, none), and is handed an
// enterprise token only where the person's own GH_HOST names that host. No URL is handed to any program: a read asks one API path, and
// what came counts only where it says it is that address's. No address is null; another host's or an ungiven one is unread. Whether
// the person's gh is set for the clone's host is gh's own answer from its settings (`gh auth token`, its exit code alone: nothing is
// sent, and the token it prints is not kept).
const { answeredOnce } = require('../base/errors.cjs');
const { jsonOrNull } = require('../contracts/validate.cjs');
const { FORMS } = require('../base/source.cjs');

const ADDRESS = /^https:\/\/([\w.-]+)\/(?!\.\.?\/)([\w.-]+)\/(?!\.\.?\/)([\w.-]+)\/(?:issues|pull)\/(\d+)(?:#issuecomment-(\d+))?$/; // a dot step is no name
// the host a remote names: `https://[user@]host[:port]/...` (http, ssh, git too) or `user@host:path`; a path or a bare number names none
const HOST = /^(?:(?:https?|ssh|git)(?:\+ssh)?:\/\/(?:[^/@]*@)?|[^/@:]+@(?=[^/:]*:))([\w.-]*[a-z][\w.-]*)(?::\d+)?[:/]/i;
const READ_MS = 15000;
// all the person's `gh` runs on and reads its login from, as a starter of the product hands it on; on Windows also its login (APPDATA),
// state (LOCALAPPDATA), home (USERPROFILE) and SystemRoot (Go opens no socket without it); gh.exe is found here and starts nothing else
// a company's own certificate authority and its proxy, by the names the person's shell gives them to gh (a proxy's also in small letters)
const COMPANY_NET = 'SSL_CERT_FILE SSL_CERT_DIR NODE_EXTRA_CA_CERTS HTTPS_PROXY HTTP_PROXY NO_PROXY https_proxy http_proxy no_proxy';
const ghEnvOn = (platform) => `PATH HOME GH_TOKEN GITHUB_TOKEN GH_ENTERPRISE_TOKEN GITHUB_ENTERPRISE_TOKEN GH_HOST GH_CONFIG_DIR XDG_CONFIG_HOME ${COMPANY_NET}${platform === 'win32' ? ' APPDATA LOCALAPPDATA USERPROFILE SystemRoot' : ''}`.split(' ');
const PLACED = { host: 'gitHost', owner: 'hostName', repo: 'hostName', commit: 'commit', path: 'recordsPath' }; // a file's address, by its forms

/** What the host's answer for a file holds -> { bytes }, or why it is not that file: `moved` (it names another address, or no file),
 * `too-large` (the host hands a file over 1 MB with no content). `download_url` and every other link in it are never read. */
function handedFile(row, { host, owner, repo, commit, path }) {
  const link = String(row.html_url);
  if (!link.startsWith(`https://${host}/${owner}/${repo}/blob/${commit}/`) || !link.endsWith(path) || row.type !== 'file') return { unread: 'moved' };
  if (row.encoding !== 'base64' || typeof row.content !== 'string') return { unread: row.content === '' ? 'too-large' : 'moved' };
  return { bytes: Buffer.from(row.content, 'base64') };
}

/** createTracker({ proc, env, root, git }) -> read(address): { text } (the body) | { unread: unreachable | no-login } | null;
 * file(source): { bytes } | { unread: host | unreachable | moved | too-large }; host(): { host, served } (the clone's own host or null,
 * and that host again where the person's gh is set for it, else null). An address is asked once. */
function createTracker({ proc, env, root, git }) {
  const asked = new Map();
  const once = (key, ask) => (asked.get(key) ?? asked.set(key, answeredOnce(ask)).get(key))();
  // the clone's own host, in lower case
  const own = answeredOnce(() => git.origin().then((at) => HOST.exec(at ?? '')?.[1].toLowerCase() ?? null));
  const plain = Object.fromEntries(Object.entries(env).filter(([key]) => !/ENTERPRISE_TOKEN$/.test(key))); // gh's own login serves it
  /** One GET on the clone's own host -> the JSON object gh printed, null where it printed none (not there, refused, too slow), or
   * undefined for any other host: nothing is started. */
  const ghOn = (host, args) => proc.run({ cmd: 'gh', args, env: env.GH_HOST?.toLowerCase() === host ? env : plain, cwd: root, timeoutMs: READ_MS });
  // whether the person's gh holds a login for `host`
  const loggedIn = (host) => once(`login ${host}`, async () => (await ghOn(host, ['auth', 'token', '--hostname', host])).code === 0);
  async function fetched(host, path) {
    if (host !== await own()) return undefined;
    const res = await ghOn(host, ['api', '--hostname', host, path]);
    const row = res.code === 0 && !res.killedBy ? jsonOrNull(res.stdout) : null;
    return row !== null && typeof row === 'object' && !Array.isArray(row) ? row : null;
  }
  return { read(address) {
    const [whole, host, owner, repo, number, comment] = ADDRESS.exec(String(address).trim()) ?? [];
    if (!whole) return Promise.resolve(null);
    const path = `repos/${owner}/${repo}/issues/${comment ? `comments/${comment}` : number}`;
    return once(whole, async () => {
      const row = Object(await fetched(host, path));
      if (typeof row.body === 'string' && String(row.html_url).startsWith(`https://${host}/${owner}/${repo}/`)) return { text: row.body };
      return { unread: host === await own() && !(await loggedIn(host)) ? 'no-login' : 'unreachable' };
    });
  }, async host() {
    const host = await own();
    return { host, served: host !== null && (env.GH_HOST?.toLowerCase() === host || await loggedIn(host)) ? host : null };
  }, file(source) {
    const placed = Object.entries(PLACED).every(([field, form]) => typeof source[field] === 'string' && FORMS[form].test(source[field]));
    if (!placed) return Promise.resolve({ unread: 'host' });
    const { host, owner, repo, commit, path } = source;
    const asks = `repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${commit}`;
    return once(`${host} ${asks}`, async () => {
      const row = await fetched(host, asks);
      return row ? handedFile(row, source) : { unread: row === null ? 'unreachable' : 'host' };
    });
  } };
}

module.exports = { createTracker, GH_ENV: ghEnvOn(process.platform), ghEnvOn };
