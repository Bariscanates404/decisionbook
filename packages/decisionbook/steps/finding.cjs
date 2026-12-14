// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE finding gates at the host, over the plans' own records alone (fail closed: a plan file or line that does not read and can be
// this work's holds the end too; a kept file the disk refuses to read is that finding's problem, never a throw).
// At a turn's end (Stop) and an agent's (SubagentStop of the hunt, its lens worker and the capture runner): G2 no finding open with no
// try in the running app (core/unproven), G3 every reproduced finding's files on disk as kept (core/unevidenced), G4 every issue this
// session opened passed its check (core/issuegate). Each refusal is kept as a row of the session, so the same findings hold every end,
// never one nudge; after three, only a message that asks the person about each of them lets the end go on. At close: G1 each finding of
// the hunt's passes names its record (core/unrecorded), G4 no opened issue unchecked, G5 none left open (core/unsettled), and each test
// an end-to-end plan keeps red is a known failure of an issued finding (core/knownred).
const { transcript: { agentTurns }, errors: { fail } } = require('@atlasbound/kit');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { verdictBy } = require('../contracts/verdicts.cjs');
const { isTime } = require('../base/time.cjs');
const { ASKS, untried, untriedSaid, heldAgain } = require('../core/unproven.cjs');
const { unevidenced } = require('../core/unevidenced.cjs');
const { unchecked } = require('../core/issuegate.cjs');
const { unrecordedAtClose } = require('../core/unrecorded.cjs');
const { unsettled } = require('../core/unsettled.cjs');
const { findingsOf, findingFiles, unreadShots } = require('./bug.cjs');
const { sessionRows, sessionAdd } = require('./here.cjs');
const { transcriptPart } = require('./model.cjs');
const { knownHeld } = require('./knownred.cjs');
const store = require('./store.cjs');

/** The plans of this branch not closed yet: the ones whose findings hold a turn's end. */
async function openPlansHere(io) {
  const branch = await io.git.branch();
  return store.readWeb(io).views.filter((v) => v.branch === branch && v.stage !== 'closed').map((v) => v.id);
}

// an agent's start: its own transcript's first row with a time; none read: the person's last prompt (an agent starts after it)
function agentSince(io, event) {
  const first = agentTurns(transcriptPart(io, event.agent_transcript_path, 'head')).find((turn) => isTime(turn.at))?.at;
  return first ?? sessionRows(io, event.session_id).filter((row) => row.t === ROW.prompt).at(-1)?.at ?? null;
}

/** What holds the end of a turn or an agent (`subagent`), first gate first: [code, [words], [the ids its ask names]]; nothing: null.
 * The plans' records are read once: G2 and G3 judge the findings of this branch's open plans, G4 looks each opened issue's finding up
 * among every plan this checkout holds (its plan may be closed, or of another branch). `only`: the findings an agent that works on one
 * finding is held to prove (the capture runner's answer names them); none named: every one. */
async function endHeldBy(io, event, subagent, only) {
  const here = await openPlansHere(io);
  const { found: every, plans } = findingsOf(io);
  const refused = (await store.unreadHere(io, plans)).filter((one) => one.ours); // it may hold a finding of this work
  const found = every.filter(({ plan }) => here.includes(plan));
  const opened = sessionRows(io, event.session_id).filter((row) => row.t === ROW.issue); // the issues this session opened (steps/check)
  const since = subagent && opened.length ? agentSince(io, event) : null;
  const open = untried(found).filter(({ bug }) => !only.length || only.includes(bug.id));
  const held = [['finding-unproven', untriedSaid(open)],
    ['finding-evidence-missing', unevidenced(found, refused, (plan, bug) => findingFiles(io, plan, bug),
      { atCapture: only.length > 0, unread: unreadShots(io, event.session_id) })],
    ['issue-unchecked', unchecked(every, opened, { subagent, since })]].find(([, gate]) => gate.said.length);
  return held ? [held[0], held[1].said, held[1].ids] : null;
}

/** The end of a turn (Stop) or an agent (SubagentStop) held by a finding gate; none holds: null. A refusal stands at every end; the
 * same refusal a fourth time asks the person, and their question in the message lets it go on. */
async function findingsHeld(event, io, { subagent = false, only = [] } = {}) {
  const held = await endHeldBy(io, event, subagent, only);
  return held ? refusedAgain(io, event, held, { subagent }) : null;
}

/** The end held by gate `first` with `said` (its words) and `ids` (the findings and unreadable plans it names, as its gate handed
 * them: what the ask names), kept as a refusal of the session; the same refusal past ASKS asks the person (`kept`: a G1 refusal of an
 * agent's answer is kept instead, and its close refuses: -> null). */
function refusedAgain(io, event, [first, said, ids = []], { subagent = false, kept = false } = {}) {
  const key = `${first}:${said.join('\n')}`;
  const times = sessionRows(io, event.session_id).filter((row) => row.t === ROW.refused && row.key === key).length;
  const again = heldAgain(times, [...new Set(ids)], event.last_assistant_message);
  const n = { refusals: times + 1, findings: said.length, agent: Number(subagent) };
  if (kept && times >= ASKS) return null;
  if (again.code === 'finding-asked') return { out: verdictBy('stop', 'finding-asked'), code: 'finding-asked', n };
  sessionAdd(io, event.session_id, { t: ROW.refused, key });
  const code = again.code ?? first;
  const reason = [...said, ...(again.said ? [again.said] : [])].join('\n');
  return { out: verdictBy('stop', code, { reason }), code, n, codes: { [first]: 1 } };
}

/** What the close of plan `view` waits for, by its own findings: its file reads whole, G1 each hunt finding kept as a record, G4 each issue
 * opened for one of them checked (one of another plan's finding is not this close's), G5 none left open, each test kept red a known
 * failure of an issued finding; the first that holds is refused with its code. */
async function closeFindings(io, view) {
  const { found, refused } = findingsOf(io, [view.id]);
  const bugs = found.map(({ bug }) => bug);
  const held = [['finding-evidence-missing', unevidenced([], refused).said],
    ['finding-unrecorded', unrecordedAtClose(view, new Set(bugs.map((bug) => bug.id)))],
    ['issue-unchecked', unchecked(found, sessionRows(io, io.session).filter((row) => row.t === ROW.issue), { subagent: false }).said],
    ['close-findings-open', unsettled(bugs, view)], ['close-known-failure', await knownHeld(io, view, found)]].find(([, said]) => said.length);
  if (held) throw fail(held[0], `${view.id}: ${held[1].join('; ')}`);
}

module.exports = { findingsHeld, refusedAgain, closeFindings, openPlansHere };
