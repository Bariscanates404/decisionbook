// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The port's refusal of what would let an AI session sign as the person, whatever the permission mode: any tool call or shell command
// that names the person's signing key files (an installed manifest's `keys`: files under the product's store in the person's home)
// is denied, a read too; and a write of a repository's trust list (a manifest's `trustFiles`) is denied, by a write tool, by a shell
// write the reader places, and by a command whose write it cannot place (a script) that names the file. Never asked: a yes to one
// of these is a yes to the AI signing as the person. Named limit: a program that builds the path so its text never holds it.
const { paths: { OWN_STORE, dirOf, nameOf }, host: { SHELL_TOOLS, WRITE_TOOLS }, text: { shell: { writtenBy } } } = require('@atlasbound/kit');
const { PORT_GATE } = require('../contracts/shapes.cjs');
const { shortOf, ruleOf } = require('../contracts/codes.cjs');
const { keyReach, shellCommandsOf } = require('./keysealed.helpers.cjs');

// the programs a shell command naming the trust list may start with and still only read it; any other is taken as a write (a script)
const READERS = ['cat', 'head', 'tail', 'less', 'grep', 'rg', 'wc', 'jq', 'diff', 'ls', 'git diff', 'git log', 'git show', 'git blame'];

// whether a shell line writes the trust list `file`: a write the reader places, one it cannot place, or any command of the line that names
// the file and starts with no reader (each command of `a && b`, `a; b`, `a | b` is judged on its own)
function writesTrust(payload, file) {
  if (Object.hasOwn(WRITE_TOOLS, payload.tool_name)) return true;
  if (!Object.hasOwn(SHELL_TOOLS, payload.tool_name)) return false;
  const line = String(payload.tool_input?.command ?? '');
  const read = writtenBy(line, () => false, { lang: SHELL_TOOLS[payload.tool_name] });
  const named = shellCommandsOf(line).filter((words) => words.join(' ').includes(file));
  const reader = (words) => READERS.some((one) => words.slice(0, one.split(' ').length).join(' ') === one)
    && !words.some((word) => word.startsWith('--output')); // `git log --output=<file>` writes
  return read.writes.length > 0 || Boolean(read.unplaced) || named.some((words) => !reader(words));
}
// what of the key the call reaches -> 'key-sealed' (its text holds the key's path), 'key-folder-read' (a read that descends from the key
// folder or above it), or null
function keyReached(io, payload, folder, names) {
  const input = payload.tool_input ?? {};
  const textsOf = (value) => (typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(textsOf));
  const reach = keyReach({ home: io.env.userHome(), folder, names, cwd: payload.cwd || io.root });
  const shell = Object.hasOwn(SHELL_TOOLS, payload.tool_name);
  if (reach.texts(textsOf(input)) || reach.readsInside(payload.tool_name, input)) return 'key-sealed';
  return reach.descends(shell, payload.tool_name, input) || reach.globs(shell, payload.tool_name, input) ? 'key-folder-read' : null;
}
// what the call reaches of the sealed files -> [code, what] or null
function sealedReached(io, manifests, payload) {
  const keys = manifests.flatMap((one) => one.keys ?? []);
  const folder = keys.length ? `${io.env.userHome()}/${OWN_STORE}${dirOf(keys[0])}` : null;
  const reached = folder && keyReached(io, payload, folder, keys.map(nameOf));
  if (reached) return [reached, `~/${OWN_STORE}${dirOf(keys[0])}`];
  const texts = JSON.stringify(payload.tool_input ?? {});
  const listed = manifests.flatMap((one) => one.trustFiles ?? []).find((file) => texts.includes(file));
  return listed && writesTrust(payload, listed) ? ['trust-sealed', listed] : null;
}

/** The port's gate on a call that names a signing key file or writes a trust list -> a denial with its code, or null. */
function keySealed(io, event, payload) {
  const found = event === PORT_GATE.event ? sealedReached(io, io.packages.installed().manifests, payload) : null;
  if (!found) return null;
  const [code, file] = found;
  io.trace.event(io.run, 'cli.verb', { code, msg: file });
  return { verdict: 'deny', pkg: 'cli', key: `cli.${code}`, reason: `atlasbound: ${code}: ${file}: ${shortOf(code)}. ${ruleOf(code)}` };
}

module.exports = { keySealed };
