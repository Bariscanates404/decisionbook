// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE verb and handler table: every verb and handler is one traced step (kit's traced); a verb's row names its step, the function that
// does it, and the text of its answer (core/text).
const { traced, paths: { resolveFrom }, person: { typedFor } } = require('@atlasbound/kit');
const { isCode, WORDS, STEP } = require('../contracts/codes.cjs');
const { create, addRecords } = require('../steps/write.cjs');
const { ready } = require('../steps/ready.cjs');
const { close } = require('../steps/close.cjs');
const { showNode, findWords } = require('../steps/show.cjs');
const { resume, session } = require('../steps/start.cjs');
const gate = require('../steps/gate.cjs');
const recall = require('../steps/recall.cjs');
const { shellJudged } = require('../steps/shell.cjs');
const { SHELL_CALL, SHELL_READING } = require('../steps/shellkeeps.cjs');
const { planPack } = require('../steps/pack.cjs');
const { inbox } = require('../steps/inbox.cjs');
const { why } = require('../steps/why.cjs');
const { pr } = require('../steps/pr.cjs');
const stop = require('../steps/stop.cjs');
const { protect } = require('../steps/protect.cjs');
const { listSources, addSources, removeSource, bindSource, noSources } = require('../steps/sources.cjs');
const { scanSources } = require('../steps/sourcescan.cjs');
const { CONTRACT_VERBS } = require('./contractverbs.cjs');
const { bookConfig } = require('../steps/store.cjs');
const { placedWork } = require('../steps/closing.cjs');
const { openItems } = require('../steps/touch.cjs');
const { openLines } = require('../core/text/open.cjs');
const { CONFIG, planFile } = require('../contracts/shapes.cjs');
const { writtenText, closedText } = require('../core/text/state.cjs');
const { showText, nodeText, foundText } = require('../core/text/show.cjs');
const { relatedText } = require('../core/text/recall.cjs');
const { inboxText } = require('../core/text/inbox.cjs');
const { whyText } = require('../core/text/why.cjs');
const { prText } = require('../core/text/pr.cjs');
const { protectLine, protectText } = require('../core/text/protect.cjs');
const { sourcesListText, sourcesAddedText, sourcesRemovedText, sourcesScanText, sourcesNoneText } = require('../core/text/sources.cjs');
const { methodList, methodAdd, methodCheck } = require('../steps/ladder.cjs');
const { modelSwitched } = require('../steps/model.cjs');
const { commandEnded, browserUsed } = require('../steps/check.cjs');
const { toolCalled } = require('../steps/receipts.cjs');
const { reviewShow } = require('../steps/review.cjs');
const { agentStarts, agentEnds } = require('../steps/agents.cjs');
const { reviewShowText } = require('../core/text/review.cjs');
const { skillUsed } = require('../steps/skill.cjs');
const { methodText, methodCheckText } = require('../core/text/method.cjs');
const { seamsShow } = require('../steps/seam.cjs');
const { seamsText } = require('../core/text/seam.cjs');
const { bugAdd, bugShow, bugList } = require('../steps/bug.cjs');
const { bugEvidence, bugVerify } = require('../steps/evidence.cjs');
const { bugIssue, bugCheck } = require('../steps/issue.cjs');
const { bugsWritten } = require('../steps/report.cjs');
const { hudSwitch } = require('../steps/hud.cjs');
const { bugShot } = require('../steps/capture.cjs');
const bugSaid = require('../core/text/bug.cjs');

const planHelp = async (_args, io) => ({ out: { says: WORDS.plan, open: openLines(await openItems(io, (await placedWork(io)).web), []) },
  code: 'plan-shown' });
const notice = async (_args, io) => ({ out: { line: protectLine(bookConfig(io)) }, code: 'protect-shown' });
const shownText = (o) => (o.node ? nodeText(o.node, o.links, o.decisions, o.open) : showText(o));

const SOURCES = 'decisionbook.sources'; // the one step of every verb over the sources a team names
const BUG = 'decisionbook.bug'; // the one step of every finding verb: a finding, its evidence, its issue, the page, the HUD switch
// verb: [its step, what does it, the text of its answer (handed how it says a person's command, kit
// person typedFor), the exit code an answer leaves when it is not 0]
const VERBS = {
  plan: ['decisionbook.plan', planHelp, (o) => [o.says, ...o.open].join('\n')],
  create: ['decisionbook.create', create, writtenText],
  add: ['decisionbook.add', addRecords, writtenText],
  ready: ['decisionbook.ready', ready, writtenText],
  close: ['decisionbook.close', close, closedText],
  show: ['decisionbook.show', showNode, shownText],
  find: ['decisionbook.find', findWords, foundText],
  related: ['decisionbook.related', recall.related, relatedText],
  pack: ['decisionbook.pack', planPack, (o) => o.text], // `decisionbook plan <path|words>`
  resume: ['decisionbook.resume', resume, (o) => o.text],
  inbox: ['decisionbook.inbox', inbox, inboxText],
  why: ['decisionbook.why', why, whyText],
  pr: ['decisionbook.pr', pr, prText],
  protect: ['decisionbook.protect', protect, protectText],
  sourcesScan: [SOURCES, scanSources, sourcesScanText],
  sourcesList: [SOURCES, listSources, sourcesListText],
  sourcesAdd: [SOURCES, addSources, sourcesAddedText],
  sourcesRemove: [SOURCES, removeSource, sourcesRemovedText],
  sourcesNone: [SOURCES, noSources, sourcesNoneText],
  sourcesBind: [SOURCES, bindSource, sourcesListText],
  notice: ['decisionbook.notice', notice, (o) => o.line],
  method: ['decisionbook.method', methodList, methodText],
  methodAdd: ['decisionbook.method', methodAdd, methodText],
  methodCheck: ['decisionbook.method', methodCheck, methodCheckText, (o) => Number(o.refused.length > 0)],
  seams: ['decisionbook.review', seamsShow, seamsText],
  review: ['decisionbook.review', reviewShow, reviewShowText],
  bugAdd: [BUG, bugAdd, bugSaid.bugAddedText],
  bugShow: [BUG, bugShow, bugSaid.bugShownText],
  bugList: [BUG, bugList, bugSaid.bugListText],
  bugEvidence: [BUG, bugEvidence, bugSaid.evidenceKeptText],
  bugVerify: [BUG, bugVerify, bugSaid.bugTriedText],
  bugShot: [BUG, bugShot, (o) => o.steps.join('\n')],
  bugIssue: [BUG, bugIssue, bugSaid.issueBuiltText],
  bugCheck: [BUG, bugCheck, bugSaid.issueCheckedText, (o) => Number(o.problems.length > 0 && !o.waived)],
  bugs: [BUG, bugsWritten, bugSaid.bugsPageText],
  hud: [BUG, hudSwitch, bugSaid.hudText],
  ...CONTRACT_VERBS,
};
// handler: [its step, what does it]
const HANDLERS = {
  preEdit: ['decisionbook.gate', gate.preEdit],
  postEdit: ['decisionbook.trust', gate.postEdit],
  session: ['decisionbook.session', session],
  prompt: ['decisionbook.prompt', recall.recallPrompt],
  recall: ['decisionbook.recall', recall.recallFile],
  preShell: ['decisionbook.shell', (event, io) => shellJudged(event, io, SHELL_CALL)],
  start: ['decisionbook.start', stop.keepStart],
  stop: ['decisionbook.stop', stop.stopCheck],
  model: ['decisionbook.model', modelSwitched],
  check: ['decisionbook.check', commandEnded],
  browser: ['decisionbook.check', browserUsed],
  skill: ['decisionbook.skill', skillUsed],
  called: [SOURCES, toolCalled],
  reviewStart: ['decisionbook.review', agentStarts],
  reviewStop: ['decisionbook.review', agentEnds],
};
// what a trace of this package accepts, every step once: the table's rows and the steps that record themselves (STEP); the composition
// root binds it
const STEPS = [...new Set([...[...Object.values(VERBS), ...Object.values(HANDLERS)].map(([step]) => step), ...Object.values(STEP)])];
const vocabulary = Object.freeze({ steps: STEPS, isCode });

// a row names the file it judged and the plan it read or wrote (repo-relative path and id, never a command or a record's text)
const tracedStep = ({ io, step, fn, ref = null }) => (input) => traced(io, step, async (given, at) => {
  const { out, code, n = {}, codes = {} } = await fn(given, at);
  return { out, n, codes: { [code]: 1, ...codes },
    ...(ref && { ref: { file: out.file ?? out.files?.[0] ?? null, plan: out.plan ?? out.id ?? null } }) };
})(input, { run: io.run, ref });

const verbRows = Object.entries(VERBS);
const verbs = Object.freeze(Object.fromEntries(verbRows.map(([name, [step, fn, textOf, exitOf]]) => [name, async (io, args = {}) => {
  const { out } = await tracedStep({ io, step, fn, ref: {} })({ rest: [], flags: {}, ...args }); // debug: a verb's row names its plan
  return { out, text: `${textOf(out, typedFor(io))}\n`, ...(exitOf?.(out) ? { exit: exitOf(out) } : {}) };
}])));

const handlers = Object.freeze(Object.fromEntries(Object.entries(HANDLERS).map(([name, [step, fn]]) => [name,
  async (event, io) => (await tracedStep({ io, step, fn, ref: { session: event.session_id ?? null } })(event)).out])));

const UNGUARDED = ['gate-off', 'gate-not-protected', 'gate-not-write-tool'];

async function gateRead(io, { file, tool = 'Edit', session = null, mode }) {
  const event = { tool_name: tool, tool_input: { file_path: resolveFrom(io.root, file) }, permission_mode: mode, session_id: session };
  const { out: said } = await tracedStep({ io, step: STEP.debug, fn: (given, at) => gate.preEdit(given, at, { dry: true }) })(event);
  const guarded = !UNGUARDED.includes(said.code);
  return { read: `${CONFIG}, ${planFile('*')}`, verdict: said.verdict, code: said.code, reason: said.reason || null, guarded };
}

const NO_LIMIT = Object.freeze({ past: () => false }); // no host waits for a reading
/** What the shell gate would say of `command` typed in `cwd`, in the session and mode given, with nothing kept and no row of its own (the
 * asking verb's row is the one: `debug shell`) -> { verdict, code, reason }. */
async function shellGateRead(io, { command, tool = 'Bash', session = null, mode, cwd = io.root }) {
  const event = { tool_name: tool, tool_input: { command }, permission_mode: mode, session_id: session, cwd };
  const { out } = await shellJudged(event, { ...io, deadline: NO_LIMIT }, SHELL_READING);
  return { verdict: out.verdict, code: out.code, reason: out.reason || null };
}

module.exports = { vocabulary, verbs, handlers, tracedStep, gateRead, shellGateRead };
