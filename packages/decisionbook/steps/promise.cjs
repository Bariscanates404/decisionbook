// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The promised surface (steps/surface): the line a reader of a concerned file is shown, and the gate's one ask on a test
// file's imports.
const { paths: { join, dirOf }, repo: { fileRole }, text: { lines: { filled } }, person: { asksPerson } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { says: { promise: { broken: NAMED } } } = require('../contracts/bounds.json');
const { verdictBy } = require('../contracts/verdicts.cjs');
const { importsOf, promptKept, brokenOf, concerns } = require('../core/promise.cjs');
const { afterEdit } = require('../core/personwrite.cjs');
const { sessionRows, sessionAdd, keptRows, keepRows } = require('./here.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { resolved, promisesIn, promisesHere } = require('./surface.cjs');
const { scopeOf } = require('../core/fold.cjs');
const { globCovers } = require('../base/glob.cjs');
const { refOf } = require('../contracts/shapes.cjs');

const PROMISE_LINK = 'promise'; // the stored rel of the derived link a plan's promise is written as (contracts/record.json)

const promiseCard = (p) => filled(WORDS.promiseCard, { from: p.from, line: p.text, file: p.file,
  names: p.names.join(', ') || WORDS.promiseNoNames, own: p.folder ? filled(WORDS.promiseOwn, { folder: p.folder }) : '' });

/** The promise said: to a reader of `file`, every promise, where one speaks for the file (a test file, the promised file or its folder);
 * in a prompt's answer, only the promises of the files its own statements name (`named`). */
async function promiseSay(io, { file = null, named = null }) {
  const promises = await promisesHere(io);
  const said = named ? promises.filter((p) => named.includes(p.file))
    : promises.filter(() => concerns(promises, file, fileRole(file).role === 'test'));
  if (!said.length) return { say: [], n: { promises: promises.length } };
  return { say: [{ key: 'decisionbook.promise', text: said.map(promiseCard).join('\n') }], n: { promises: promises.length, promise: 1 } };
}

const howOf = (b) => (b.why === 'whole' ? filled(WORDS.promiseWhole, { module: b.file, name: b.names[0] })
  : filled(WORDS.promiseInside, { module: b.file, folder: b.promise.folder, promised: b.promise.file }));
const brokenLine = (file, b) => filled(WORDS.promiseBroken,
  { file, line: b.line, text: b.text, how: howOf(b), promise: b.promise.text, from: b.promise.from });

// the test's text after the write, each import resolved from the test's folder (a bare word is a package, never a file here)
function brokenIn(event, io, file, promises) {
  const input = event.tool_input || {};
  const text = afterEdit(io.fs.readText(file), event.tool_name, input) ?? input.new_string ?? '';
  const imports = importsOf(text)
    .map((imp) => ({ ...imp, file: imp.word.startsWith('.') ? resolved(io, join(dirOf(file), imp.word))?.file ?? null : null }));
  return brokenOf(imports, promises);
}

/** The gate's one ask: a test file importing outside a promise, until the person lets such a write run (`ran`: the write ran, postEdit,
 * so it was their yes; a no runs nothing); no one to ask: refused once. */
async function promiseVerdict(event, io, file, ran = false) {
  const promises = fileRole(file).role === 'test' ? await promisesHere(io) : [];
  if (!promises.length) return { n: {} };
  const broken = brokenIn(event, io, file, promises);
  const asked = new Set(sessionRows(io, event.session_id).filter((row) => row.t === ROW.promise).map((row) => row.promise));
  const fresh = broken.filter((b) => !asked.has(b.promise.file));
  const n = { promises: promises.length, broken: broken.length, promiseAsked: Number(broken.length > 0 && !fresh.length) };
  const kept = ran || !asksPerson(event.permission_mode); // passed: their yes, or told once where no one is asked
  [...new Set(kept ? fresh.map((b) => b.promise.file) : [])]
    .forEach((promise) => sessionAdd(io, event.session_id, { t: ROW.promise, promise }));
  if (!fresh.length || ran) return { n };
  const reason = `${WORDS.gatePrefix} promise-unkept: ${fresh.slice(0, NAMED).map((b) => brokenLine(file, b)).join(' ; ')}`;
  return { ...verdictBy('write', 'promise-unkept', { reason }, event.permission_mode), n };
}

/** the promises a plan takes on, each once as a derived `promise` link: a planned path covering the promised file, its folder, a test.
 * `web`: the plans as a write leaves them, so a promise decided in that same call is read too. */
async function planPromises(io, view, web) {
  const planned = scopeOf(view);
  const promises = planned.length ? await promisesIn(io, web) : [];
  const held = new Set(view.links.filter((l) => l.rel === PROMISE_LINK).map((l) => l.to));
  const takes = (p) => planned.some((glob) => globCovers(glob, p.file) || concerns([p], glob, fileRole(glob).role === 'test'));
  return promises.filter((p) => !held.has(refOf('file', p.file)) && takes(p))
    .map((p) => ({ t: 'link', rel: PROMISE_LINK, to: refOf('file', p.file), why: p.text, source: p.from }));
}

/** DecisionBook's own ear: a prompt's statements are kept on this machine, nothing else of it (core promptKept), and the promise is said
 * in that prompt's answer (once a context, by the cli's rule). */
async function promptPromise(event, io) {
  const typed = { session: event.session_id ?? null, at: io.clock.now() };
  const { rows, held, n: kept } = promptKept(keptRows(io), String(event.prompt || ''), typed);
  const named = held.map((imp) => resolved(io, join('', imp.word))?.file).filter(Boolean); // read before anything is kept
  if (kept.kept) keepRows(io, rows);
  const said = named.length ? await promiseSay(io, { named }) : { say: [], n: {} };
  return { say: said.say, n: Object.fromEntries(Object.entries({ ...kept, ...said.n }).filter(([, v]) => v)) };
}

module.exports = { promiseSay, promiseVerdict, planPromises, promptPromise, PROMISE_LINK };
