// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// debug shell: what kit's shell reader saw in a command the person types (words, writes and by what, the host's variables it sets, what
// it cannot place and why), and what the gates say of it: DecisionBook's (its answer `shellGate`, which keeps nothing) and the port's own
// (steps/sealed), merged and worded as the hook does; the trace keeps counts.
const { errors: { fail }, text: { shell: { writtenBy, setBy, readWords }, lines: { filled } }, debug: { render: { columns } } } = require('@atlasbound/kit');
const { DEBUG_SCHEMA, PORT_GATE } = require('../contracts/shapes.cjs');
const { shortOf, WORDS: { shell: W } } = require('../contracts/codes.cjs');
const { merge, replyOf, failedNote, lostAsk } = require('../core/hooks.cjs');
const { portGates } = require('../steps/sealed.cjs');

const wordLine = ({ words, redirs }) => ['words', [...words.map((w) => (w.literal ? w.word : `${w.word}(expands)`)), ...redirs.map((r) => `${r.op} ${r.word ?? ''}`)].join(' ')];
const writeLine = (w) => ['write', [...w.cd, w.path].join(' > '), `by ${w.by}${w.maybe ? W.maybe : ''}`];
const whyLine = ({ code, word }) => ['unplaced', word ?? '', `${shortOf(code)} (${code})`];

const PLAN_GATE = 'decisionbook.preShell'; // the handler whose verdict `shellGate` reads, as the hook's note of a failed one names it
const past = () => false; // a look has no deadline

/** What the host would be told of `command` as this session's Bash call where a person is asked: { verdict, reason }, or null where no
 * gate stops it. A plan gate that fails asks here too, as in the hook; no trace row of a gate is left. */
async function gateSaid(io, command) {
  const payload = { tool_name: 'Bash', tool_input: { command }, cwd: io.start, permission_mode: 'default' };
  const asked = { command, session: io.session ?? null, mode: payload.permission_mode, cwd: payload.cwd };
  const plan = await Promise.resolve().then(() => io.answer('shellGate', asked)) // null where DecisionBook is off or not installed
    .catch((err) => lostAsk(PORT_GATE.event, payload, [failedNote(PLAN_GATE, err, io.trace)], past));
  const own = portGates({ ...io, trace: { event: () => {} } }, PORT_GATE.event, payload, { read: () => ({ past }) });
  const { verdict, items } = merge([plan, ...own].filter(Boolean));
  const reasons = items.filter(({ reason }) => reason).map(({ text }) => text);
  const { hookSpecificOutput: told } = replyOf(PORT_GATE.event, { verdict, reasons, texts: [] }, [], []);
  return told ? { verdict: told.permissionDecision, reason: told.permissionDecisionReason } : null;
}

async function debugShell({ rest }, io) {
  if (rest.length !== 1) throw fail('args-invalid', W.oneWord);
  const read = writtenBy(rest[0]);
  const commands = readWords(rest[0]);
  const posed = setBy(read, io.hostEnv);
  const gate = await gateSaid(io, rest[0]);
  const seen = read.writes.length || read.unplaced ? filled(W.named, { ...read, n: read.writes.length }) : W.nothing;
  const rows = [...commands.map(wordLine), ...read.writes.map(writeLine), ...posed.map((name) => ['sets', name, W.setsHost]),
    ...read.why.map(whyLine), ['answer', gate ? filled(W[gate.verdict], gate) : seen]];
  const codes = Object.fromEntries(read.why.map(({ code }) => [code, read.why.filter((u) => u.code === code).length]));
  return { out: { schema: DEBUG_SCHEMA, verb: 'shell', commands, ...read, hostEnv: posed, gate }, n: { commands: commands.length, writes: read.writes.length, why: read.why.length }, codes,
    text: `${columns(rows).join('\n')}\n` };
}

module.exports = { debugShell };
