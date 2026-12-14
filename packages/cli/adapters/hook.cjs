// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE hook port: fails open, never silently (a visible "no verdict formed" line), exit always 0: a non-zero hook blocks the agent or
// disappears. One call is answered in stages, one after another (answer): its inputs, the handlers, the port's own verdicts, what is
// merged and told, the rows it leaves. Every wait of a call ends by its one deadline (adapters/deadline).
const { traced, errors: { fail, isFail }, hash: { digest }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { EVENTS } = require('../contracts/shapes.cjs');
const validate = require('../contracts/validate.cjs');
const { WORDS: { adapters: W } } = require('../contracts/codes.cjs');
const core = require('../core/hooks.cjs');
const { conflictItem } = require('../core/modules.cjs');
const { compose, clock, stopChildren } = require('./compose.cjs');
const { deadlineOf } = require('./deadline.cjs');
const { tellContext } = require('../steps/said.cjs');
const { sayNow } = require('../core/said.cjs');
const { offOf } = require('../steps/modules.cjs');
const { hostCall } = require('../steps/person.cjs');
const { portGates } = require('../steps/sealed.cjs');

/** The context rule over every item, the `lines` last: once said, each goes to the person as a plain line, not into the agent's context. */
function toldOf(io, { event, payload, items, lines }) {
  const told = tellContext(io, { event, payload, items: [...items, ...lines] });
  const [plain, texts] = [true, false].map((own) => told.texts.filter((text) => lines.some((line) => line.text === text) === own));
  return { ...told, texts, sizes: told.sizes.slice(0, items.length), plain };
}

async function stdinText() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

/** The host's input, read once -> its payload with the paths as this host opens them, or null and why it is no hook event (the reader's
 * words, for the trace): a null payload is the visible hook-input-invalid note. */
const hookInput = (text) => Promise.resolve().then(() => validate.shape('Payload', validate.json(text, 'hook-input-invalid')))
  .then((payload) => ({ payload: core.hostPaths(payload), why: null }), (err) => ({ payload: null, why: String(err.message || err.name) }));

/** The notes of one call, each once, in the order they came: `add` one; `noting(fn, what)` runs `fn`, whose failure is the note
 * `<what> (<its code or name>)` and no value; `all()` those so far. */
function notesOf(first) {
  const noted = new Set(first);
  const add = (note) => {
    noted.add(note);
  };
  const noting = (fn, what) => Promise.resolve().then(fn).catch((err) => add(`${what} (${err.code || err.name})`));
  return { add, noting, all: () => [...noted] };
}

/** One handler, isolated: handed its own deadline (its io.deadline) and waited for no longer than its row's cut or the call's
 * deadline; a decision formed before the trace failed still stands. -> { decision, note }: the note names a cut or a throw. */
function runOne(io, decl, payload, { ref, deadline }) {
  const label = `${decl.pkg}.${decl.handler}`;
  let decision = null;
  const step = traced(io, 'hook.handler', async (input) => {
    const fn = (io.packages.load(decl.pkg).handlers || {})[decl.handler];
    if (typeof fn !== 'function') throw fail('package-broken', filled(W.noHandler, { label }));
    const said = await deadline.cutHandler(label, fn(input, io.packages.ioFor(decl.pkg, deadline.handler())), decl.timeout);
    decision = validate.shape('Decision', said || {});
    return { out: { handler: label, decision }, n: {}, codes: { [`hook-${decision.verdict || 'none'}`]: 1 } };
  });
  const own = () => decision && { ...decision, pkg: decl.pkg };
  const noteOf = (err) => `${label} (${isFail(err) && io.trace.knows(err.code) ? err.code : 'hook-handler-threw'})`;
  return step(payload, { run: io.run, ref: { ...ref, handler: label } })
    .then(() => ({ decision: own() }), (err) => ({ decision: own(), note: noteOf(err) }));
}

/** The trace's row of what the host sent: an input that is no hook event says why. */
function inRecord(io, text, why, ref) {
  io.trace.record({ run: io.run, step: 'hook.in', ok: !why, in: digest(text), n: { bytes: Buffer.byteLength(text) }, ref,
    ...(why ? { err: { code: 'hook-input-invalid', msg: why } } : {}) });
}

/** The wired packages' manifests, or why they cannot be told (`unread`: an install record that does not read names its file). */
const wiredOf = (io) => Promise.resolve().then(() => ({ ...io.packages.declared(), unread: [] }))
  .catch((err) => ({ manifests: [], problems: [], unread: [`packages (${isFail(err) ? err.message : err.name})`] }));

/** Why no gate could judge this event: a config or an install record that does not read (`setup`: what it could not read), an input
 * that is no hook event, or one naming no tool or target. */
function unjudgedOf(io, event, payload, setup) {
  const config = [...(io.configRefused ? [`hook (${io.configRefused.message})`] : []), ...setup];
  if (!payload || !Object.hasOwn(EVENTS, event)) return [...config, 'hook (hook-input-invalid)'];
  const gap = core.inputGap(event, payload);
  return gap ? [...config, `hook (hook-input-invalid: ${gap})`] : config;
}

/** Telemetry's notice while one is due (its answer `startLine`), at a session start: the host shows it to the person as its own line,
 * never into the agent's context. The port asks it beside the handlers, by its deadline; one that cannot be had is a note. */
async function noticeLines(io, event, heard) {
  const due = event === 'SessionStart' && heard ? await io.answer('startLine', {}) : null;
  return [due?.line].filter(Boolean);
}

/** A gate that formed no verdict asks in its place (core lostAsk), the command read for the port's share of the deadline; where that
 * read fails too it cannot tell a read, so it asks naming that failure as well. */
function askedFor(deadline, event, payload, lost) {
  const { past } = deadline.read();
  return Promise.resolve().then(() => core.lostAsk(event, payload, lost, past))
    .catch((err) => core.lostAsk(event, null, [...lost, `hook (${err.code || err.name})`], past));
}

/** Stage 1, the inputs of one call: whether it is heard, the wired manifests, its deadline (`from`: where it counts), why no gate could
 * judge it and the notes so far; the trace's row of what the host sent is written. A payload, a config or an install record that
 * cannot be read is a gate that formed no verdict: no handler runs, it asks like the failure path, and both rows are written. */
async function callInputs(io, event, text, { payload, why, from }) {
  const caller = hostCall(io, event); // a call of an event marked `host` is heard only from the host: else no handler runs
  const ref = { event, session: (payload && payload.session_id) || null };
  const { manifests, problems, unread: setup } = await wiredOf(io);
  const deadline = deadlineOf(io.clock, core.portRows(manifests), event, from);
  const unread = unjudgedOf(io, event, payload, setup);
  const notes = notesOf([...unread, ...problems.filter((one) => !io.catalog.conflicts.includes(one))]);
  await notes.noting(() => inRecord(io, text, why, ref), 'trace');
  return { event, payload, caller, ref, manifests, deadline, unread, known: !unread.length, notes };
}

/** Stage 2, the handlers the event reaches, all at once, and telemetry's notice asked beside them (awaited last, by the reply). */
async function handlersRun(io, { event, payload, caller, ref, manifests, deadline, known, notes }) {
  const reached = (known ? core.reached(manifests, event, payload) : []).filter(() => caller.heard);
  const notice = deadline.cut('notice', noticeLines(io, event, caller.heard)).catch((err) => {
    notes.add(`notice (${err.code || err.name})`);
    return [];
  });
  const results = await Promise.all(reached.map((decl) => runOne(io, decl, payload, { ref, deadline })));
  results.forEach((one) => one.note && notes.add(one.note));
  return { results, notice };
}

/** Stage 3, the port's own verdicts: the ask in place of a verdict that was not formed, then its own gates, whatever module is on (a
 * person's verbs, the product's own files). */
async function ownVerdicts(io, { event, payload, deadline, unread, known, notes }, results) {
  const unformed = results.filter((one) => one.note && !one.decision).map((one) => one.note);
  const lost = await askedFor(deadline, event, payload, [...unread, ...unformed]);
  const own = known ? await notes.noting(() => deadline.cut('port', portGates(io, event, payload, deadline)), 'port') : null;
  return [...(own || []), lost];
}

/** Stage 4, what is merged and told: one verdict of every decision, the lines of a module that is off and of an add-on in the way, the
 * context rule over each item (where its record cannot be had, every item is said). -> the verdict, what was told, per package what
 * reached the agent. */
async function mergedTold(io, { event, payload, manifests, known, notes }, results, own) {
  const merged = core.merge([...results.map((one) => one.decision), ...own].filter(Boolean));
  const off = await notes.noting(() => offOf(io, { known, results, event, payload, manifests }), 'packages');
  const lines = [off, conflictItem(io.catalog.conflicts)].filter(Boolean);
  const told = (await notes.noting(() => toldOf(io, { event, payload, items: merged.items, lines }), 'said'))
    || { ...sayNow(new Map(), merged.items), plain: lines.map(({ text }) => text) };
  return { verdict: merged.verdict, told, agent: core.reachedAgent(event, merged.verdict, told.sizes) };
}

/** Stage 5, the rows the call leaves: hook.out (its time since `started`; a run with a note says whose, never a bare failed), then one
 * hook.said row per item that reached the agent: whose, its key and form, its characters. */
async function rowsOut(io, { event, caller, ref, notes }, { verdict, told, agent, handlers, started }) {
  const sum = (key) => Object.values(agent).reduce((total, row) => total + row[key], 0);
  const noted = notes.all();
  const err = noted.length ? { code: 'hook-noted', msg: `hook-noted: ${noted.join(', ')}` } : null;
  await notes.noting(() => io.trace.record({ run: io.run, step: 'hook.out', ms: io.clock.elapsedMs() - started, ok: !err, err,
    n: { handlers, ...told.n, chars: sum('said'), held: sum('held') }, codes: { [`hook-${verdict || 'none'}`]: 1, ...caller.codes }, ref }),
  'trace');
  await notes.noting(() => told.sizes.forEach((size) => {
    const chars = core.reachedAgent(event, verdict, [size])[size.pkg].said;
    const whose = { ...ref, pkg: size.pkg, key: size.key, as: size.as };
    if (chars) io.trace.record({ run: io.run, step: 'hook.said', ok: true, n: { chars }, ref: whose });
  }), 'trace');
}

/** The port's whole answer to the host's input as read (`hookInput`): the reply, and per package what reached the agent (`agent`) and what
 * was the person's (`person`), which debug inject reads; `from`: where its deadline counts, for the host its process's start. */
async function answer(io, event, text, { payload, why, started = io.clock.elapsedMs(), from = started }) { // hook.out: its time from here
  const call = await callInputs(io, event, text, { payload, why, from });
  const { results, notice } = await handlersRun(io, call);
  const own = await ownVerdicts(io, call, results);
  const { verdict, told, agent } = await mergedTold(io, call, results, own);
  await rowsOut(io, call, { verdict, told, agent, handlers: results.length, started });
  const plain = [...told.plain, ...call.caller.plain, ...await notice];
  const notes = call.notes.all();
  const reply = core.replyOf(event, { verdict, texts: told.texts, reasons: told.reasons }, notes, plain);
  return { reply, agent, verdict, notes, handlers: results.length, deadline: call.deadline };
}

/** The reply where the port failed before it could answer (`note`: why), by the deadline of the port's own row. */
async function failedReply(event, payload, note) {
  const deadline = deadlineOf(clock, [], event, 0);
  const lost = await askedFor(deadline, event, payload, [note]);
  const reply = core.replyOf(event, { verdict: lost && lost.verdict, reasons: lost ? [lost.reason] : [], texts: [] }, [note], []);
  return { reply, deadline };
}

async function hookPort(event) {
  let payload = null;
  const opened = async () => {
    const text = await stdinText();
    const input = await hookInput(text);
    ({ payload } = input);
    return answer(compose({ start: (payload && payload.cwd) || process.cwd(), mode: 'hook' }), event, text, { ...input, from: 0 });
  };
  // a coded failure before any handler names its case (the file it could not read), as every verb would; an uncoded one its name only
  const failed = (err) => failedReply(event, payload, `hook (${isFail(err) ? err.message : err.name})`);
  const { reply, deadline } = await opened().catch(failed);
  await Promise.race([stopChildren(), clock.sleep(deadline.stopLeft())]); // a cut handler's child: told only
  return Object.keys(reply).length ? `${JSON.stringify(reply)}\n` : '';
}

module.exports = { hookPort, answer, hookInput, stdinText };
