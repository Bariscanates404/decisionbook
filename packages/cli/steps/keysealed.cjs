// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The port's refusal of what would let an AI session sign as the person, whatever the permission mode: a shell line or a write tool's
// target that names the person's signing key files (an installed manifest's `keys`: files under the product's store in the person's
// home) is denied, a read too (a read tool meets the host's own deny rule, core/permissions denyOf); and a write of a repository's trust
// list (a manifest's `trustFiles`) is denied, by a write tool whose target it is, by a shell write the reader places, and by a command
// whose write it cannot place (a script) that names the file. What a write puts into a file is never read here: a document may name
// both. Never asked: a yes to one of these is a yes to the AI signing as the person. Named limit: a program whose own text holds or
// builds the path (the key itself is locked with the person's passphrase).
const { paths: { OWN_STORE, dirOf, nameOf, resolveFrom, repoRel }, host: { SHELL_TOOLS, WRITE_TOOLS },
  text: { shell: { writtenBy } } } = require('@atlasbound/kit');
const { PORT_GATE } = require('../contracts/shapes.cjs');
const { shortOf, ruleOf } = require('../contracts/codes.cjs');
const { keyReach, shellCommandsOf, judgedTexts } = require('./keysealed.helpers.cjs');

// the programs a shell command naming the trust list may start with and still only read it; any other is taken as a write (a script)
const READERS = ['cat', 'head', 'tail', 'less', 'grep', 'rg', 'wc', 'jq', 'diff', 'ls', 'git diff', 'git log', 'git show', 'git blame'];

// whether a call writes the trust list `file`: a write tool whose target is it (case folded: the disk may not tell case apart); a shell
// line that names it and writes what the reader places, what it cannot place, or runs a command that names the file and starts with no
// reader (each command of `a && b`, `a; b`, `a | b` is judged on its own)
function writesTrust(io, payload, file) {
  const [text] = judgedTexts(payload);
  if (Object.hasOwn(WRITE_TOOLS, payload.tool_name)) {
    return repoRel(io.root, resolveFrom(payload.cwd || io.root, text), true)?.toLowerCase() === file.toLowerCase();
  }
  if (!Object.hasOwn(SHELL_TOOLS, payload.tool_name) || !text.includes(file)) return false;
  const read = writtenBy(text, () => false, { lang: SHELL_TOOLS[payload.tool_name] });
  const named = shellCommandsOf(text).filter((words) => words.join(' ').includes(file));
  const reader = (words) => READERS.some((one) => words.slice(0, one.split(' ').length).join(' ') === one)
    && !words.some((word) => word.startsWith('--output')); // `git log --output=<file>` writes
  return read.writes.length > 0 || Boolean(read.unplaced) || named.some((words) => !reader(words));
}
// what of the key the call reaches -> 'key-sealed' (its text holds the key's path), 'key-folder-read' (a read that descends from the key
// folder or above it), or null
function keyReached(io, payload, folder, names) {
  const reach = keyReach({ home: io.env.userHome(), folder, names, cwd: payload.cwd || io.root });
  const texts = judgedTexts(payload);
  if (reach.texts(texts)) return 'key-sealed';
  return Object.hasOwn(SHELL_TOOLS, payload.tool_name) && (reach.descends(texts[0]) || reach.globs(texts[0])) ? 'key-folder-read' : null;
}
// what the call reaches of the sealed files -> [code, what] or null
function sealedReached(io, manifests, payload) {
  const keys = manifests.flatMap((one) => one.keys ?? []);
  const folder = keys.length ? `${io.env.userHome()}/${OWN_STORE}${dirOf(keys[0])}` : null;
  const reached = folder && keyReached(io, payload, folder, keys.map(nameOf));
  if (reached) return [reached, `~/${OWN_STORE}${dirOf(keys[0])}`];
  const listed = manifests.flatMap((one) => one.trustFiles ?? []).find((file) => writesTrust(io, payload, file));
  return listed ? ['trust-sealed', listed] : null;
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
