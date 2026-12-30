// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reader and writer of `.decisionbook/`: one file per plan, appended to (only a close no commit holds yet is taken out again),
// and the config; an unreadable plan is named, never stops the others. What one write holds before its commit is steps/held's.
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { SCHEMA, DIR, CONFIG, planFile, planIdAt, storedLine, bound } = require('../contracts/shapes.cjs');
const { isClosedFiled } = require('../contracts/planstate.cjs');
const { policyHeld } = require('../contracts/policy.cjs');
const { FILE: SOURCES_FILE } = require('../contracts/sources.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { foldPlan, scopeOf, seenView } = require('../core/fold.cjs');
const { webOf } = require('../core/web.cjs');
const { planUnread } = require('../core/text/open.cjs');
const { guardCount } = require('../core/policy.cjs');
const { cardsIn, sourcesText, withVia } = require('../core/sources.cjs');
const { isGlob } = require('../base/glob.cjs');
const { FORKS, areasInForce } = require('../contracts/rubric.cjs');
const { stepPath } = require('../contracts/line.cjs');
const { pinStanding } = require('../core/pins.cjs');
const { readsByPlan } = require('./here.cjs');
const { boundHere } = require('./bindings.cjs');
const { pinsHere, receiptsHere } = require('./relied.cjs');
const { methodsHere } = require('./method.cjs');

const MARKER = /^(<{7}|={7}|>{7}|\|{7})( |$)/u; // a line git writes around the sides of a merge it could not finish (diff3's base too)
const NEWER = 'schema-major';
const textAt = (io, key) => io.fs.readText(key, { noLink: 'symbolic' }); // a committed link never carries an outside file into a view

/** git's blame of a file of the store, a row per line; none while no commit holds the file. */
const blameHeld = async (io, key) => ((await io.git.author(key)) ? io.git.blame(key) : []);

const put = (io, id, record, { first = false } = {}) => commit(io, { id, lines: [storedLine(record, io.clock.now())], fresh: first });
/** A plan's file less one line: a close record no commit holds gives way to the close that takes its place (steps/close). */
const dropLine = (io, id, line) => io.fs.writeAtomic(planFile(id),
  textAt(io, planFile(id)).split('\n').filter((_, i) => i !== line - 1).join('\n'));
/** What ends `text`'s last line before more is written after it: a line left without its end (cut off, or saved so) is ended first,
 * never glued onto. */
const lineEnd = (text) => (text && !text.endsWith('\n') ? '\n' : '');
// a write ({ id, lines, fresh }: steps/held) is one append, or for a `fresh` one (a new: its plan record first) one exclusive create, so a
// refused new leaves no file. -> false where another process made a fresh write's file while it was judged: nothing is written, the
// new takes the next id
function commit(io, { id, lines, fresh }) {
  if (fresh) return io.fs.createExclusive(planFile(id), lines.join(''));
  return io.fs.append(planFile(id), `${lineEnd(textAt(io, planFile(id)) ?? '')}${lines.join('')}`);
}

/** The records of plan `id` as `text` holds them, its plan record first, with the lines refused and the file line of each record. */
function rowsIn(id, text, file = planFile(id)) {
  const markers = text.split('\n').flatMap((line, i) => (MARKER.test(line) ? [i + 1] : []));
  if (markers.length) throw fail('plan-unmerged', filled(WORDS.mergeMarkers, { file, lines: markers.join(', ') }));
  const { rows, refused } = bound.kept(text, 'Record');
  if (!rows.length || rows[0].t !== 'plan') throw planUnread('file', { file, code: 'record-invalid' });
  if (rows[0].id !== id) throw planUnread('copy', { file, code: 'record-invalid', named: rows[0].id });
  if (rows[0].schema !== SCHEMA) throw planUnread('newer', { file, code: NEWER, schema: rows[0].schema });
  const lines = text.split('\n').flatMap((line, i) => (line.trim() && !refused.some((r) => r.line === i + 1) ? [i + 1] : []));
  return { rows, refused: refused.map(({ line, code }) => ({ line, code })), lines };
}
/** A plan's records as its file holds them. */
function planRows(io, id) {
  const text = orRefused(() => textAt(io, planFile(id)), ({ code }) => planUnread('file', { file: planFile(id), code })); // a link, no read right
  if (typeof text !== 'string') throw text ?? fail('plan-unknown', id);
  return rowsIn(id, text);
}
function readPlan(io, id) {
  const { rows, refused, lines } = planRows(io, id);
  return foldPlan(rows, refused, lines);
}

/** The ids of the plan files here, as the folder lists them. */
const planIds = (io) => (io.fs.list(DIR) || []).map(planIdAt).filter((id) => id !== null);
/** Each of `ids` as `viewOf` reads it, and the ids that do not read, each with its code and why. -> { views, refused } */
function plansRead(ids, viewOf) {
  const views = [];
  const refused = [];
  ids.forEach((id) => orRefused(() => views.push(viewOf(id)), ({ code, detail: why }) => refused.push({ id, code, why })));
  return { views, refused };
}
/** Every plan file here folded, nothing else read (no home, no session), and the ids that do not read. */
const plansOf = (io) => plansRead(planIds(io), (id) => readPlan(io, id));

/** What was read here for each open plan among the views it is handed, the readers read once: what its research rests on (core/ready:
 * the files read in its sessions, which planned or no-fork files are here; a new one has nothing to read) and what its contracts row
 * reads (each pin here applying to its paths, with its latest receipt for the plan); the methods here, its method is picked from
 * (core/web); the sources the team named, which its work may have to look in (core/looks). -> (views) => { [id]: receipts } */
function receiptsBy(io) {
  const readOf = readsByPlan(io);
  const pins = pinsHere(io);
  const reliedOf = pins.length ? receiptsHere(io).of : () => ({});
  const named = (v) => [...scopeOf(v), ...v.items.filter((i) => i.kind === FORKS.NONE && i.file).map((i) => stepPath(i.file))]
    .filter((f) => !isGlob(f));
  const there = (v) => [...new Set(named(v))].filter((file) => io.fs.exists(file) && io.fs.list(file) === null);
  const methods = methodsHere(io);
  const sources = readSources(io);
  return (views) => Object.fromEntries(views.filter((v) => !isClosedFiled(v) || v.waits).map((v) => [v.id, { ...readOf(v.id),
    there: there(v), pins: pinStanding(pins, scopeOf(seenView(v)), reliedOf(v.id)), methods, sources }]));
}

/** The web over the plans read (`plans`: { views, refused }); a policy that does not read is named in `refused` and marks no folder
 * danger, so a torn policy never stops a view. */
const webOver = (plans, policy, receipts, asked) => ({ ...webOf(plans.views, policy.config ?? {}, asked, receipts),
  refused: [...(policy.unreadable ? [{ id: CONFIG, code: 'policy-unreadable' }] : []), ...plans.refused] });
/** A plan on the branch it is the work of now (`branches`: steps/branchof placesNow). */
const onItsBranch = (view, branches) => (Object.hasOwn(branches, view.id) ? { ...view, branch: branches[view.id] } : view);
/** Every plan here as the files hold it (`config`: the policy where the caller read it, `plans`: these files folded). `branches`:
 * onItsBranch's; `waiting`: the closed plans that wait for the commit of
 * their record (steps/closing), read whole as an open one is: its method, its pins, what was read for it. */
function readWeb(io, { config = null, asked, waiting = [], branches = {}, plans = plansOf(io) } = {}) {
  const policy = config ? { config } : readPolicy(io);
  const views = plans.views.map((v) => onItsBranch(v, branches)).map((v) => (waiting.includes(v.id) ? { ...v, waits: true } : v));
  return webOver({ refused: plans.refused, views }, policy, receiptsBy(io)(views), asked);
}

/** What of plans read ({ views, refused }) does not read -> [{ id, code, why, line? }]: a file whole, or lines of one. */
const unreadPlans = ({ refused, views }) => [...refused.filter((one) => one.id !== CONFIG),
  ...views.filter((v) => v.refused.length).map(({ id, refused: torn, code = torn[0].code, line = torn.map((one) => one.line).join(', ') }) => (
    { id, code, line, why: planUnread('line', { file: planFile(id), code, line }).detail }))];
/** The same, each `ours` where it can be this work's: git does not track its file here (an ignored one too), or names it changed (an
 * unfinished merge too). Nobody is stopped by one kept as committed, whoever broke it, nor by a newer version's: it is named. */
async function unreadHere(io, plans) {
  const unread = unreadPlans(plans);
  const changed = unread.length ? (await io.git.statusZ()).map((row) => row.key) : [];
  const kept = (await io.git.tracked(unread.map((one) => planFile(one.id)))).filter((key) => !changed.includes(key)); // none: no call
  return unread.map((one) => ({ ...one, ours: one.code !== NEWER && !kept.includes(planFile(one.id)) }));
}
/** The policy as its file says it; one that does not read is refused naming the file, where it breaks and the way out. */
const bookConfig = (io) => orRefused(() => policyHeld(textAt(io, CONFIG)), ({ code, detail, broken }) => {
  const at = detail.startsWith(CONFIG) ? '' : `${CONFIG}${broken?.line ? ` line ${broken.line}` : ''}: `;
  throw fail(code, filled(WORDS.policyRepair, { why: `${at}${detail}` }));
});
// an unreadable policy is never read as none, so a hostile, broken or misspelt file never switches the gate off; its code and why are told
const readPolicy = (io) => orRefused(() => ({ config: bookConfig(io), text: textAt(io, CONFIG) }), (err) => ({ unreadable: err.message }));

const writeConfig = (io, config) => io.fs.writeAtomic(CONFIG,
  `${JSON.stringify(Object.fromEntries(Object.entries(config).filter(([, v]) => v !== null)))}\n`);
/** The `areas` a person named risky joined to the repository's own `risk` list, beside what it held (none named: the built-in ones). ->
 * those that joined; none where the policy does not read. */
function writeRiskAreas(io, areas) {
  const config = areas.length ? readPolicy(io).config : null;
  const { names, listed } = areasInForce(config?.risk);
  const added = config ? areas.filter((area) => !names.includes(area)) : [];
  if (added.length) writeConfig(io, { ...config, risk: [...listed, ...added] });
  return added;
}
/** The cards of the sources the team named here (none: no file); a file that does not read is refused by its name, never read as none. */
const teamSources = (io) => orRefused(() => cardsIn(textAt(io, SOURCES_FILE)), ({ code, detail }) => {
  throw fail(code, `${SOURCES_FILE}: ${detail}`);
});
/** The cards as a judgement reads them, each with how this machine reaches it; `unreadable`: why their file does not read. */
const readSources = (io) => orRefused(() => ({ cards: withVia(teamSources(io), boundHere(io)) }),
  ({ detail }) => ({ cards: [], unreadable: detail }));
/** What is known of where the team's rules live outside the code -> { cards, unreadable, none: the person's word that there is none | null,
 * unanswered: files are protected and nobody said either }. Silence is never read as none. `config`: the policy; null, it does not read. */
function sourcesKnown(io, config) {
  const { cards, unreadable } = readSources(io);
  const none = config?.answer?.sources ?? null;
  return { cards, unreadable, none, unanswered: Boolean(config) && guardCount(config) > 0 && !cards.length && !unreadable && !none };
}
/** A person's word that there is no outside source (`none`: { answer, by, door, said? }) kept beside their protect answer; null takes it
 * back out. */
function writeNoSource(io, config, none) {
  const held = Object.entries({ ...config.answer, sources: none }).filter(([, said]) => said);
  writeConfig(io, { ...config, answer: held.length ? Object.fromEntries(held) : null });
}
/** The sources file written whole; with no card left it goes: a repository that names no source holds no file. */
const writeSources = (io, cards) => (cards.length ? io.fs.writeAtomic(SOURCES_FILE, sourcesText(cards)) : io.fs.remove(SOURCES_FILE));
const keepsPlan = (io) => io.fs.list(DIR) !== null;
const taken = (io) => (id) => io.fs.exists(planFile(id));

module.exports = { textAt, blameHeld, put, dropLine, lineEnd, commit, rowsIn, planRows, readPlan, planIds, plansRead, plansOf,
  receiptsBy, webOver, onItsBranch,
  readWeb, unreadPlans, unreadHere, bookConfig, readPolicy, writeConfig, writeRiskAreas, teamSources, readSources, sourcesKnown,
  writeNoSource, writeSources, keepsPlan, taken };
