// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reader and writer of `.decisionbook/`: one file per plan, appended to (only a close no commit holds yet is taken out again),
// and the config; an unreadable plan is named, never stops the others.
const { errors: { fail }, text: { lines: { filled } }, paths: { repoRel } } = require('@atlasbound/kit');
const { SCHEMA, DIR, CONFIG, SHAPES, storedLine, bound, orRefused } = require('../contracts/shapes.cjs');
const { WORDS, SHOWN: { store: shown } } = require('../contracts/codes.cjs');
const { foldPlan, scopeOf, seenView } = require('../core/fold.cjs');
const { webOf } = require('../core/web.cjs');
const { bareWord, isGlob } = require('../base/glob.cjs');
const { FORKS } = require('../contracts/rubric.cjs');
const { stepPath } = require('../base/text.cjs');
const { pinsKnown } = require('../contracts/reading.cjs');
const { readsByPlan, worksOn } = require('./here.cjs');
const { unreadPins } = require('../core/ready.cjs');
const { relayLines } = require('../core/text/contract.cjs');
const { pinsHere, receiptsHere } = require('./relied.cjs');

const pathOf = (id) => `${DIR}/${id}.jsonl`;
const MARKER = /^(<{7}|={7}|>{7}|\|{7})( |$)/u; // a line git writes around the sides of a merge it could not finish (diff3's base too)
const textAt = (io, key) => io.fs.readText(key, { noLink: 'symbolic' }); // a committed link never carries an outside file into a view

/** git's blame of a file of the store, a row per line; none while no commit holds the file. */
const blameHeld = async (io, key) => ((await io.git.author(key)) ? io.git.blame(key) : []);

const put = (io, id, record, { first = false } = {}) => commit(io, { id, lines: [storedLine(record, io.clock.now())], fresh: first });
/** A plan's file less one line: a close record no commit holds gives way to the close that takes its place (steps/close). */
const dropLine = (io, id, line) => io.fs.writeAtomic(pathOf(id),
  textAt(io, pathOf(id)).split('\n').filter((_, i) => i !== line - 1).join('\n'));
// a batch ({ id, lines, fresh }) holds its records and is read after the file's text, so each is checked as if the ones before it were
// written; then one append, or for a `fresh` one (a new: its plan record first) one exclusive create, so a refused new leaves no file.
// commit -> false where another process made a fresh batch's file while it was judged: nothing is written, the new takes the next id
const hold = (io, batch, record) => batch.lines.push(storedLine(record, io.clock.now()));
function commit(io, { id, lines, fresh }) { // a last line left without its end (cut off, or saved so) is ended first, never glued onto
  const held = fresh ? null : textAt(io, pathOf(id)) ?? '';
  return fresh ? io.fs.createExclusive(pathOf(id), lines.join('')) : io.fs.append(pathOf(id), `${held && !held.endsWith('\n') ? '\n' : ''}${lines.join('')}`);
}

const batchOf = (batch, id) => (batch && batch.id === id ? batch : { lines: [], fresh: false });

/** A plan's records as written, its plan record first, with the lines refused and the file line of each record; `batch`: the records a
 * write holds, read after the file's. */
function planRows(io, id, batch = null) {
  const held = batchOf(batch, id);
  const text = textAt(io, pathOf(id)) ?? (held.fresh ? '' : null);
  if (text === null) throw fail('plan-unknown', id);
  const markers = text.split('\n').flatMap((line, i) => (MARKER.test(line) ? [i + 1] : []));
  if (markers.length) throw fail('plan-unmerged', filled(WORDS.mergeMarkers, { file: pathOf(id), lines: markers.join(', ') }));
  const whole = text + held.lines.join('');
  const { rows, refused } = bound.kept(whole, 'Record');
  if (!rows.length || rows[0].t !== 'plan') throw fail('record-invalid', filled(WORDS.notPlanFirst, { id }));
  if (rows[0].id !== id) throw fail('record-invalid', filled(WORDS.planCopy, { id, named: rows[0].id }));
  if (rows[0].schema !== SCHEMA) throw fail('schema-major', `${id}: ${rows[0].schema}`);
  const lines = whole.split('\n').flatMap((line, i) => (line.trim() && !refused.some((r) => r.line === i + 1) ? [i + 1] : []));
  return { rows, refused: refused.map(({ line, code }) => ({ line, code })), lines };
}
const readPlan = (io, id, batch = null, { rows, refused, lines } = planRows(io, id, batch)) => foldPlan(rows, refused, lines);

/** Every plan file here folded, nothing else read (no home, no session), and the ids that do not read; `batch`: a write's records. */
function plansOf(io, batch) {
  const listed = (io.fs.list(DIR) || []).filter((name) => name.endsWith('.jsonl')).map((name) => name.slice(0, -'.jsonl'.length));
  const ids = batch && batch.fresh && !listed.includes(batch.id) ? [...listed, batch.id] : listed;
  const views = [];
  const refused = [];
  const unread = (id) => (err) => refused.push({ id, code: err.code, ...(err.code === 'plan-unmerged' && { why: err.detail }) });
  ids.forEach((id) => orRefused(() => views.push(readPlan(io, id, batch)), unread(id)));
  return { views, refused };
}

// what an open plan's research rests on (core/ready): the files read in its sessions and which planned or no-fork files are here (a new
// one has nothing to read); and what its contracts row reads: each pin here applying to its paths, with its latest receipt for the plan
function plansReceipts(io, views) {
  const readOf = readsByPlan(io);
  const pins = pinsHere(io);
  const reliedOf = pins.length ? receiptsHere(io).of : () => ({});
  const named = (v) => [...scopeOf(v), ...v.items.filter((i) => i.kind === FORKS.NONE && i.file).map((i) => stepPath(i.file))]
    .filter((f) => !isGlob(f));
  const there = (v) => [...new Set(named(v))].filter((file) => io.fs.exists(file) && io.fs.list(file) === null);
  return Object.fromEntries(views.filter((v) => v.stage !== 'closed').map((v) => [v.id, { read: readOf(v.id), there: there(v),
    pins: pinsKnown(pins, scopeOf(seenView(v)), reliedOf(v.id)) }]));
}

/** Every plan (`config`: the policy where the caller read it); a config that does not read is named in `refused` and marks no folder
 * danger, so a torn policy never stops a view. */
function readWeb(io, { config = null, batch = null, asked } = {}) {
  const policy = config ? { config } : readPolicy(io);
  const { views, refused } = plansOf(io, batch);
  return { ...webOf(views, policy.config ?? {}, asked, plansReceipts(io, views)),
    refused: [...(policy.unreadable ? [{ id: CONFIG, code: 'policy-unreadable' }] : []), ...refused] };
}

// the failed readings of `views` the session works on that its last message does not name: the host's own, else its transcript's (`from`)
const textsOf = (row) => (row?.type === 'assistant' && !row.isSidechain ? [].concat(row.message?.content ?? []).filter((b) => b?.type === 'text') : []);
const lastText = (io, rel) => String((rel && orRefused(() => io.home.readText(rel, { maxBytes: 1 << 20, tail: true, noLink: true }), () => '')) || '')
  .split('\n').map(bound.jsonOrNull).flatMap(textsOf).at(-1)?.text; // under the person's home only, its last MiB, read where one relays
function unrelayed(io, event, views, heard = typeof event.last_assistant_message === 'string') {
  const failed = views.filter((v) => v.stage !== 'closed' && worksOn(io, event.session_id, v)).flatMap(unreadPins).filter((one) => relayLines([one]).length);
  const said = String((heard ? event.last_assistant_message : failed.length && lastText(io, repoRel(io.env?.userHome(), String(event.transcript_path), true))) || '');
  const owed = failed.filter((one) => ![one.contract, `${one.source.owner}/${one.source.repo}`].every((name) => said.includes(name)));
  return { owed, from: failed.length ? { [heard ? 'input' : 'transcript']: 1, owed: owed.length } : {} };
}

// the plans not read whole: a file that did not read, and one with a line that did not (its line numbers named)
const unreadPlans = (web) => [...web.refused.filter((r) => r.id !== CONFIG).map((r) => ({ file: pathOf(r.id), code: r.code })),
  ...web.views.filter((v) => v.refused.length).map((v) => ({ file: `${pathOf(v.id)}:${v.refused.map((r) => r.line).join(',')}`, code: v.refused[0].code }))];
const WORDS_READ = Object.keys(SHAPES.Config);

function bookConfig(io) {
  const text = textAt(io, CONFIG);
  const said = bound.shape('Config', text === null ? {} : bound.json(text, 'policy-unreadable'));
  const stray = Object.keys(said).find((word) => !WORDS_READ.includes(word));
  if (stray) throw fail('policy-word-unknown', filled(WORDS.policyWords, { stray: shown.stray(stray), words: WORDS_READ.join(', ') }));
  const risk = said.risk ? said.risk.map((area) => area.trim().toLowerCase()).filter(Boolean) : null; // none named: the built-in list
  return { protect: (said.protect || []).map(bareWord), danger: (said.danger || []).map(bareWord), risk, answer: said.answer || null };
}

// an unreadable policy is never read as none, so a hostile, broken or misspelt file never switches the gate off; its code and why are told
const readPolicy = (io) => orRefused(() => ({ config: bookConfig(io), text: textAt(io, CONFIG) }), (err) => ({ unreadable: err.message }));

/** The danger zones and the risk areas the policy names (core/level); one that does not read names none (its readers say why). */
const zonesOf = (io, { danger = [], risk = null } = readPolicy(io).config || {}) => ({ danger, risk });
const writeConfig = (io, config) => io.fs.writeAtomic(CONFIG, `${JSON.stringify(Object.fromEntries(Object.entries(config).filter(([, v]) => v !== null)))}\n`);
const keepsPlan = (io) => io.fs.list(DIR) !== null;
const taken = (io) => (id) => io.fs.exists(pathOf(id));

module.exports = { pathOf, textAt, blameHeld, put, dropLine, hold, commit, planRows, readPlan, readWeb, unreadPlans, bookConfig, readPolicy,
  zonesOf, writeConfig, keepsPlan, taken, plansOf, unrelayed };
