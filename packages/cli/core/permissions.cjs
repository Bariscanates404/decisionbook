// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE: the host's permission rules setup writes into a repository's settings, per list: allow (the commands and tools that only look,
// so they never ask) and deny (every read of the person's signing key files); merged into a person's own lists and taken back out.
const { host: { mcpTool, DRAFTS }, paths: { OWN_STORE, dirOf } } = require('@atlasbound/kit');
const { serversOf } = require('./host.cjs');

/** The rules setup allows: each free verb with whatever follows it, each `alone` verb only as typed alone (its sub-verbs still ask), the
 * session's write tool in the drafts folder (from the project's root: a leading `/` in a project's settings), the read-only tools. */
const allowOf = ({ free, alone = [], bin, manifests = [] }) => [...free.map((words) => `Bash(${bin} ${words}:*)`),
  ...alone.map((words) => `Bash(${bin} ${words})`), ...['Write', 'Edit'].map((tool) => `${tool}(/${DRAFTS}**)`),
  ...serversOf(manifests).flatMap((server) => server.free.map((tool) => mcpTool(server.name, tool)))];

/** The rules setup denies: the folder of each signing key a package declares, under the product's store in `home`, from the root
 * (`//`; a Windows drive as `/c`). The host applies a Read rule to Grep and Glob, to a link's target and to every spelling of the
 * path; a shell command is the port's (steps/keysealed), which no rule sees inside. No home: none. */
function denyOf({ home, manifests }) {
  const slashed = String(home ?? '').replaceAll('\\', '/');
  const root = slashed[1] === ':' ? `/${slashed[0].toLowerCase()}${slashed.slice(2)}` : slashed;
  return home ? [...new Set(manifests.flatMap((m) => m.keys ?? []).map((key) => `Read(/${root}/${OWN_STORE}${dirOf(key)}/**)`))] : [];
}

/** `settings` with our rules of each list (`wanted`: allow, deny): a person's own rule stays, a rule an earlier setup `recorded` and no
 * longer wants goes -> the settings and, per list, the rules this write added. */
function withPermissionRules(settings, wanted, recorded) {
  const permissions = { ...settings.permissions };
  const added = Object.fromEntries(Object.keys(wanted).map((list) => {
    const theirs = [].concat(permissions[list] ?? []).filter((rule) => !(recorded[list] ?? []).includes(rule));
    const ours = wanted[list].filter((rule) => !theirs.includes(rule));
    permissions[list] = [...theirs, ...ours]; // in its place in the file, a new list last
    if (!permissions[list].length) delete permissions[list];
    return [list, ours];
  }));
  const out = { ...settings, permissions };
  if (!Object.keys(permissions).length) delete out.permissions;
  return { settings: out, added };
}

module.exports = { allowOf, denyOf, withPermissionRules };
