// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE reading of a git remote's address: its host and the repository it names; and the links an issue carries: originOf reads the
// origin as { kind: github | gitlab, base: the web address of the repository }, or null for a host that is neither (its caller refuses it
// with why); a user and a token the URL holds are never kept. hostLink builds one link of a closed kind on that base: an evidence file at
// the commit that holds it (it renders for a reader the host lets read the code), a commit, a branch, or a file's line at a commit; each
// path part is URI-encoded.
const { source: { ON_DISK } } = require('@atlasbound/kit');

// scheme (http, https, ssh, git), user, host, port, path; or user, host and path in git's short form `user@host:path`
const FULL = /^(?<scheme>https?|ssh|git):\/\/(?:[^@/]+@)?(?<host>[^/:@]+)(?::(?<port>\d+))?\/(?<path>.+)$/i;
const SHORT = /^(?:[^@/:]+@)?(?<host>[^/:@]+):(?!\/\/)(?<path>.+)$/;
// a host's kind: GitHub where it is github.com or the host the person's gh is set for (`ghHost`), GitLab where its name holds the word
const hostKind = (host, ghHost) => (['github.com', ghHost].includes(host) && 'github') || (host.includes('gitlab') && 'gitlab');
// what each host calls the four places: an evidence file as its raw bytes, a commit, a branch, a file's line at a commit
const FORMS = {
  github: { evidence: (base, at, path) => `${base}/blob/${at}/${path}?raw=true`, commit: (base, at) => `${base}/commit/${at}`,
    branch: (base, at) => `${base}/tree/${at}`, line: (base, at, path, n) => `${base}/blob/${at}/${path}#L${n}` },
  gitlab: { evidence: (base, at, path) => `${base}/-/raw/${at}/${path}`, commit: (base, at) => `${base}/-/commit/${at}`,
    branch: (base, at) => `${base}/-/tree/${at}`, line: (base, at, path, n) => `${base}/-/blob/${at}/${path}#L${n}` },
};

/** A remote URL's parts -> { web, host, port, path, repository }: `web` its scheme where it is one a browser opens (http, https), else
 * null; `path` the repository on that host, no `.git` at its end; `repository` its `<account>/<name>` in lower case; null where it is no
 * remote URL at all (none, or a path on this machine). */
function remoteParts(url) {
  const text = String(url ?? '').trim();
  const read = ON_DISK.test(text) ? null : FULL.exec(text) ?? SHORT.exec(text);
  if (!read) return null;
  const { scheme = '', host, port, path } = read.groups;
  const named = path.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  return { web: ['http', 'https'].find((one) => one === scheme.toLowerCase()) ?? null, host: host.toLowerCase(), port, path: named,
    repository: named.split('/').slice(-2).join('/').toLowerCase() };
}

/** The origin URL as the web knows the repository -> { kind, base }; null where it is no remote of a GitHub or GitLab host (a local
 * folder, another host). `ghHost`: the host the person's gh is set for, or null. A web origin keeps its scheme and port; ssh's port
 * is no web port and goes. */
function originOf(url, ghHost) {
  const parts = remoteParts(url);
  if (!parts) return null;
  const { host, path } = parts;
  const kind = hostKind(host, ghHost);
  if (!kind || path.split('/').filter(Boolean).length < 2) return null;
  const port = parts.web && parts.port ? `:${parts.port}` : '';
  return { kind, base: `${parts.web ?? 'https'}://${host}${port}/${path}` };
}

/** One link on `origin` (originOf's answer): `what` evidence (`path` at commit `at`), commit (`at`), branch (`at` is its name) or line
 * (`path` at commit `at`, line `line`). */
function hostLink(origin, what, { at, path = '', line = 1 }) {
  const encoded = (text) => String(text).split('/').map(encodeURIComponent).join('/');
  return FORMS[origin.kind][what](origin.base, encoded(at), encoded(path), line);
}

module.exports = { remoteParts, originOf, hostLink };
