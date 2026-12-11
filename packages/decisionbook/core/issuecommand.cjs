// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The issues a command line opens, read from its commands' own words, never from its text: kit's one shell reading names each
// command a line runs (behind any wrapper, command string or substitution, { name: the program's base name, words }; its options read
// the getopt way by kit's one option reader), and the words of contracts/issue.json `gh` say which opens an issue: `gh issue
// create|new`, and `gh api <an address that ends in /issues>` sent as a POST. One reader for the gate before an issue opens and for
// the keeper of the issue it opened (core/issuegate).
const { text: { shell: { rowWordsOf } } } = require('@atlasbound/kit');
const ISSUE = require('../contracts/issue.json');
const { optionTakes, wordIs, labelled, builtBodyOf } = require('./issuecommand.helpers.cjs');

const GH = ISSUE.gh;

// `gh issue create|new` as its words say it: whether it carries the bug label, and the finding whose built body it opens from
function createRead(words) {
  const { opts, files: [group, verb] } = rowWordsOf(words, GH);
  if (!wordIs(group, GH.group) || !GH.create.some((one) => wordIs(verb, one))) return null;
  return { label: labelled(optionTakes(opts, GH.label), ISSUE.label),
    bug: optionTakes(opts, GH.bodyFile).map(builtBodyOf).find(Boolean) ?? null };
}

// a field of `gh api` as written (`key=value`) -> [key, value]
const fieldOf = (field) => (field.includes('=') ? [field.slice(0, field.indexOf('=')), field.slice(field.indexOf('=') + 1)] : [field, '']);

// `gh api <address>` that creates an issue: the address ends in /issues and the call is a POST (said, or gh's own default once a field
// or an input is sent); its label and body are its fields' (a typed field's `@<file>` sends that file)
function apiRead(words) {
  const { opts, files: [verb, address] } = rowWordsOf(words, GH.api);
  const [raw, typed] = [GH.api.raw, GH.api.typed].map((names) => optionTakes(opts, names).map(fieldOf));
  const sends = raw.length + typed.length + optionTakes(opts, GH.api.input).length > 0;
  const method = optionTakes(opts, GH.api.method).at(-1)?.toUpperCase() ?? (sends ? GH.api.creates : null);
  const collection = wordIs(verb, GH.api.verb) && address?.literal ? address.word.split('?')[0].split('/').filter(Boolean).at(-1) : null;
  if (collection !== GH.api.collection || method !== GH.api.creates) return null;
  const bodies = typed.filter(([key, value]) => key === GH.api.body && value.startsWith('@')).map(([, value]) => builtBodyOf(value.slice(1)));
  return { label: labelled([...raw, ...typed].filter(([key]) => GH.api.labels.includes(key)).map(([, value]) => value), ISSUE.label),
    bug: bodies.find(Boolean) ?? null };
}

/** The issues the commands of a line open, in the line's order, each { label: whether it carries the bug label, bug: the finding whose
 * built body it opens from, or null }. */
const issuesCreatedBy = (commands) => commands.filter(({ name }) => name === GH.program)
  .flatMap(({ words }) => createRead(words) ?? apiRead(words) ?? []);

module.exports = { issuesCreatedBy };
