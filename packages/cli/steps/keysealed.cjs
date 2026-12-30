// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The port's refusal of what would let an AI session sign as the person, whatever the permission mode: a shell line or a write tool's
// target that names the person's signing key files (an installed manifest's `keys`: files under the product's store in the person's
// home), or a shell word that may expand to them, is denied, a read too (a read tool meets the host's own deny rule, core/permissions
// denyOf); and a write of a repository's trust list (a manifest's `trustFiles`) is denied: by a write tool whose target it is, and by a
// shell line that names it or its folder (or a word that may expand to either) and does not only read. What a write puts into a
// file is never read here: a document may name both. Never asked: a yes to one of these is a yes to the AI signing as the person. Named
// limit: a program whose own text holds or builds the path, a variable that holds it whole (the key is locked with a passphrase), for the
// trust list a word whose first name in the repository is a glob, a variable or a brace (`../*/"$D"/x`); for the key any from the home is.
const { paths: { OWN_STORE, dirOf, resolveFrom, repoRel }, host: { SHELL_TOOLS, WRITE_TOOLS },
  text: { shell: { writtenBy, writerOf, readingsOf, namesFolder, expandsTo } }, person: { personLine } } = require('@atlasbound/kit');
const { PORT_GATE } = require('../contracts/shapes.cjs');
const { shortOf, ruleOf } = require('../contracts/codes.cjs');
const { keyReach, judgedTexts } = require('./keysealed.helpers.cjs');
const { looksVerb } = require('./person.cjs');
// whether a call writes the trust list `file`: a write tool whose target is it (case folded: the disk may not tell case apart); a shell
// line that names its folder (any copy, find or cd into it reaches it), or holds a word the shell expands whose literal start leads there,
// where a part of it may write the file (kit's writerOf; the product's own looking verbs read, a link of a contract file names the folder
// in its path)
function writesTrust(io, payload, file, past) {
  const [text] = judgedTexts(payload);
  if (Object.hasOwn(WRITE_TOOLS, payload.tool_name)) {
    return repoRel(io.root, resolveFrom(payload.cwd || io.root, text), true)?.toLowerCase() === file.toLowerCase();
  }
  if (!Object.hasOwn(SHELL_TOOLS, payload.tool_name)) return false;
  const at = { home: io.env.userHome(), cwd: payload.cwd || io.root, root: io.root, lang: SHELL_TOOLS[payload.tool_name] };
  const folder = dirOf(file) || file;
  const names = (part) => Object.values(readingsOf(part, at)).some((said) => namesFolder(said, folder.toLowerCase()))
    || expandsTo(part, resolveFrom(io.root, folder).toLowerCase(), at);
  const looks = (words) => looksVerb(io, words);
  return names(text) && writerOf(text, writtenBy(text, past, { lang: at.lang }), { names, looks, at, past }) !== null;
}
// what of the key the call reaches -> 'key-sealed' (its text holds the key's path), 'key-folder-read' (a read that descends from the key
// folder or above it), or null
function keyReached(io, payload, folder) {
  const reach = keyReach({ home: io.env.userHome(), folder, cwd: payload.cwd || io.root, lang: SHELL_TOOLS[payload.tool_name] });
  const texts = judgedTexts(payload);
  if (reach.texts(texts)) return 'key-sealed';
  return Object.hasOwn(SHELL_TOOLS, payload.tool_name) && (reach.descends(texts[0]) || reach.globs(texts[0])) ? 'key-folder-read' : null;
}
// what the call reaches of the sealed files -> [code, what] or null
function sealedReached(io, manifests, payload, past) {
  const keys = manifests.flatMap((one) => one.keys ?? []);
  const folder = keys.length ? `${io.env.userHome()}/${OWN_STORE}${dirOf(keys[0])}` : null;
  const reached = folder && keyReached(io, payload, folder);
  if (reached) return [reached, `~/${OWN_STORE}${dirOf(keys[0])}`];
  const listed = manifests.flatMap((one) => one.trustFiles ?? []).find((file) => writesTrust(io, payload, file, past));
  return listed ? ['trust-sealed', listed] : null;
}

// what a refusal sends the person to type, by its code: signing, and choosing who is trusted, are theirs
const THEIRS = { 'key-sealed': 'decisionbook contract <confirm | publish>', 'trust-sealed': 'decisionbook contract trust' };

/** The port's gate on a call that names a signing key file or writes a trust list -> a denial with its code, or null. `past`: the
 * port's time for reading a command; past it a line that names the trust list's folder is refused unread. */
function keySealed(io, event, payload, past) {
  const found = event === PORT_GATE.event ? sealedReached(io, io.packages.installed().manifests, payload, past) : null;
  if (!found) return null;
  const [code, file] = found;
  io.trace.event(io.run, 'cli.verb', { code, msg: file });
  const rule = Object.hasOwn(THEIRS, code) ? personLine(io, ruleOf(code), THEIRS[code]) : ruleOf(code);
  return { verdict: 'deny', pkg: 'cli', key: `cli.${code}`, reason: `atlasbound: ${code}: ${file}: ${shortOf(code)}. ${rule}` };
}

module.exports = { keySealed };
