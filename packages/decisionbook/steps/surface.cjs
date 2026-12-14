// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The promised surface here, from three sources in this order: the statements DecisionBook kept from the prompts it was handed,
// DecisionBook records, and the person's journaled prompts when the composition root hands a journal (`io.heard`, handoff's); each module
// word resolved to a file of this repository.
const { paths: { join }, text: { lines: { shortId } } } = require('@atlasbound/kit');
const { endings: ENDINGS, entry: ENTRY } = require('../contracts/promise.json');
const { importsOf, promisesOf } = require('../core/promise.cjs');
const store = require('./store.cjs');
const { keptRows } = require('./here.cjs');
const { refOf } = require('../contracts/shapes.cjs');
const { orRefused } = require('../base/refusal.cjs');

/** A module word's file here: the file, one with an ending an import leaves out, or a folder's entry file (the folder is then the
 * module's). The word is a guess at a file, never the person's own path: where the disk refuses to say what it holds (a folder this
 * user cannot open, a link loop, a name it does not take), no file is here. */
const resolved = (io, key) => orRefused(() => moduleFile(io, key), () => null);
function moduleFile(io, key) {
  if (!key) return null;
  const ended = (stem) => ENDINGS.map((ending) => `${stem}${ending}`);
  const file = [...(io.fs.list(key) ? [] : [key]), ...ended(key)].find(io.fs.exists);
  if (file) return { file, folder: null };
  const entry = ended(`${key}/${ENTRY}`).find(io.fs.exists);
  return entry ? { file: entry, folder: key } : null;
}

/** The person's journaled prompts; null: none handed, that source empty (why, off or not installed: the root's `absent('heard')`). */
const journalHere = async (io) => (io.heard ? io.heard() : null);

async function saidHere(io, web) {
  return [...keptRows(io).map((r) => ({ text: r.statement, from: `prompt:${shortId(r.session ?? '')}`, at: r.at })),
    ...web.views.flatMap((v) => [v.why, v.goal].map((text) => ({ text, from: refOf('plan', v.id), at: v.at }))),
    ...web.decisions.flatMap((d) => [d.value, d.why].map((text) => ({ text, from: refOf('decision', d.key), at: d.at }))),
    ...((await journalHere(io)) || []).map((r) => ({ text: r.text, from: `heard:${r.id}`, at: r.at }))]
    .filter((s) => typeof s.text === 'string');
}

/** Every promise the plans of `web` and the person's kept words hold; one speaks from the repository's root, as a person writes a
 * module in a prompt. A secret statement of any source is never a promise, so it is never shown, linked or traced. */
async function promisesIn(io, web) {
  const found = (await saidHere(io, web)).flatMap((s) => importsOf(s.text).filter((imp) => !imp.secret)
    .map((imp) => ({ ...imp, ...resolved(io, join('', imp.word)), from: s.from, at: s.at })));
  return promisesOf(found);
}
/** Every promise here, as the files hold the plans. */
const promisesHere = (io) => promisesIn(io, store.readWeb(io));

module.exports = { resolved, journalHere, promisesIn, promisesHere };
