// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE address of one file at one commit on a Git host, as closed forms (a host, an owner and a repository, a full commit id, a path),
// never kept or handed on as a URL (it can hold a user, a token, a port or a query): one strict pattern reads the link a person types.
const STEP = '(?![.]{1,2}(?:/|$))[A-Za-z0-9_.-]+'; // a name the host gives: never a dot step
const FILE = `${STEP}(?:/${STEP})*[.]jsonl`; // one record a line
const FORMS = Object.freeze({
  name: /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/, // what a repository's own records call a module, a contract, a pin
  gitHost: /^(?=[a-z0-9.-]*[a-z])[a-z0-9][a-z0-9.-]{0,252}$/, // lower case, a letter in it: no port, no address of numbers alone
  hostName: new RegExp(`^${STEP}$`),
  hostRepository: new RegExp(`^${STEP}/${STEP}$`),
  commit: /^[0-9a-f]{40}$/,
  recordsPath: new RegExp(`^(?=.{1,512}$)${FILE}$`),
});
const ON_DISK = /^(?:file:|\.{0,2}\/|~\/|[A-Za-z]:[\\/])/u; // a remote that is a path on this machine, no host's address: it names no owner
const LINK = new RegExp(`^https://([^/]+)/(${STEP})/(${STEP})/blob/([0-9a-f]{40})/(${FILE})$`);

/** The first part of a text that is no link of a file at a commit, by its name: never the text itself. */
function wrongPart(text) {
  if (!text.startsWith('https://')) return 'scheme';
  const [authority, owner, repo, blob, commit] = text.slice('https://'.length).split('/');
  const mark = [['query', '?'], ['fragment', '#']].find(([, sign]) => text.includes(sign));
  if (mark || /[@:]/.test(authority)) return mark ? mark[0] : (authority.includes('@') && 'user') || 'port';
  const parts = [['host', FORMS.gitHost, authority], ['owner', FORMS.hostName, owner], ['repository', FORMS.hostName, repo], ['blob', /^blob$/, blob],
    ['commit', FORMS.commit, commit]];
  return parts.find(([, form, part]) => !form.test(part ?? ''))?.[0] ?? 'path';
}

/** linkParts(text) -> { host, owner, repo, commit, path } of exactly `https://<host>/<owner>/<repo>/blob/<commit>/<path>`; else
 * { wrong }: the first part that is not that (scheme, query, fragment, user, port, host, owner, repository, blob, commit, path). */
function linkParts(text) {
  const [whole, host, owner, repo, commit, path] = LINK.exec(String(text)) ?? [];
  const fits = whole && FORMS.gitHost.test(host) && FORMS.recordsPath.test(path);
  return fits ? { host, owner, repo, commit, path } : { wrong: wrongPart(String(text)) };
}

/** linkOf(source) -> the link of a file's address, nothing encoded, as linkParts reads it back; fields outside their forms have none. */
function linkOf(source) {
  const text = `https://${source.host}/${source.owner}/${source.repo}/blob/${source.commit}/${source.path}`;
  return Object.entries(linkParts(text)).every(([part, value]) => value === source[part]) ? text : null;
}

/** originOwner(remote) -> the owner a remote's address names (`.../<owner>/<repo>[.git]`, as a link or as `user@host:`), or null. */
const originOwner = (remote) => (ON_DISK.test(String(remote ?? '')) ? null
  : new RegExp(`[:/](${STEP})/${STEP}/?$`).exec(String(remote ?? ''))?.[1] ?? null);

module.exports = { FORMS, ON_DISK, linkParts, linkOf, originOwner };
