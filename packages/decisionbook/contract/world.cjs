// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contract suite's world: kit's in-memory fs, a clock a millisecond later per record, a scripted git, the trace bound to decisionbook's vocabulary.
const assert = require('node:assert/strict');
const kit = require('@atlasbound/kit');
const decisionbook = require('@atlasbound/decisionbook');

const ROOT = '/fake';
const SELF = { node: '/n/node', bin: '/i/atlasbound.cjs' }; // the install a line that hands the person a command names
/** A command only the person runs, as every text here hands it over: by its name and by that install's paths. */
const handed = (command) => `atlasbound ${command} (if it is not found there: "/n/node" "/i/atlasbound.cjs" ${command})`;
const OPENED = kit.time.localAt(Date.parse('2026-11-02T06:00:00.000Z')).day; // the day this world's plans open on, as an id says it: this machine's
const LEVEL_KEPT = 'level: normal work (as proposed: no danger, schema or risk-area path, fewer than 3 shared consumers)'; // what keeps it there
const PERSON = 'Amy';
// the development method a READY record of normal work binds where the policy names none (the ladder's: standard, whose close asks no
// proof and no review): its id and the digest of what it does (contract/method.test.cjs: READY writes it); a hand-built READY record
// carries it, as ready writes it
const BOUND = { method: 'standard', methodDigest: '1a2836dd23c0f1c03f790e7be66fa4c3217c2818ed7db237f64fa754dcd1baca' };
// who works in the world's clone, as its git names them: every record of the person's carries this name

/** the composition root's one import step of a file both ways, in the shape the root hands it, from `graph` (file -> the files it imports);
 * null: no import graph is handed. */
const importsFrom = (graph) => async () => (graph ? (file) => ({ file, imports: (graph[file] || []).map((to) => ({ to, line: 1 })),
  importers: Object.keys(graph).filter((from) => graph[from].includes(file)).map((from) => ({ from, line: 1 })) }) : null);

/** A plan file's first record; null where it does not read. */
const openedAs = (text) => { try { return JSON.parse(text.split('\n')[0]); } catch { return null; } };
const GUARD = { dir: '.atlasbound/labels', what: 'label', why: 'a label decides what a write may change', lowering: ['lock', 'takes', 'joins'], holds: 'lock' };
/** bookWorld({ files, branch, head, commits }) -> the io the composition root hands the package. `commits` answer git's commits read. `guarded`: the
 * folder a package declares the person's (GUARD: a toy guarded folder), null where none does; `guardedWay`, how a person makes a file there (null: none);
 * `research`, the root's answer where a plan's research goes first (null: none).
 * `changed`, the files git's status names (uncommitted; those of `state.untracked` as new files, `state.gitlinks` the submodules its index holds: key -> commit); `graph`, the import graph the root hands (null: none); `comments`, what the
 * root's tracker port reads at an address ({ text, author } each; any other address is one it cannot read). */
function bookWorld({ files = {}, branch = 'feat/export', head = 'h0', commits = [], tracked = Object.keys(files), authors = {},
  home = kit.testing.memoryFs(), guarded = () => GUARD, changed = [], graph = null, heard = null, journalOff = false, person = true,
  begun = 's1', guardedWay = null, research = null, comments = {}, origin = null, method = null } = {}) {
  // `method`: the development method the world's policy names for every plan (critical: its close waits for its checks and a review;
  // null: none named, so a plan runs what its level picks); every policy writeConfig writes names it too
  const fs = kit.testing.memoryFs(method && !files['.decisionbook/config.json'] ? { ...files, '.decisionbook/config.json': JSON.stringify({ method: { default: method } }) } : files);
  // `begun`, the AI session whose start row the home holds from the world's first instant (its SessionStart came before the test); null: none
  if (begun && home) home.writeAtomic(kit.paths.hereKey(ROOT, 'decisionbook', `start-${kit.hash.sha256(begun).slice(0, 16)}.json`), `${JSON.stringify({ v: 1, head, dirty: [], at: '2026-11-02T06:00:00.000Z' })}\n`);
  let tick = 0; // each record a millisecond later, so the order of records across files is real
  const clock = { ...kit.testing.fixedClock(), now: () => `2026-11-02T06:00:00.${String((tick += 1) % 1000).padStart(3, '0')}Z` };
  const tracer = kit.io.createTrace({ fs, clock });
  const state = { branch, head, commits, tracked, changed, lines: {} };
  // every branch a plan here was opened on is there and holds that plan's work, unless a test says what it holds (`state.lines`, by its name;
  // []: it stands where the plan began)
  const plansHere = () => (fs.list('.decisionbook') ?? []).filter((name) => name.endsWith('.jsonl')).map((name) => `.decisionbook/${name}`)
    .map((file) => ({ file, opened: openedAs(fs.readText(file)) })).filter(({ opened }) => opened);
  const openedOn = () => [...new Set(plansHere().map(({ opened }) => opened.branch).filter(Boolean))];
  const lineOf = (tip) => state.lines[tip] ?? plansHere().filter(({ opened }) => opened.branch === tip)
    .map(({ file, opened }) => ({ sha: `work-${opened.id}`, subject: opened.id, body: '', files: ['lib/work.rb', file] }));
  const git = { branch: async () => state.branch, head: async () => state.head, origin: async () => origin,
    commits: async (base, { tips } = {}) => (tips ? tips.flatMap(lineOf) : state.commits.filter((c) => !base || c.after === base)),
    branches: async () => openedOn().map((name) => ({ sha: name, ref: `refs/heads/${name}` })), holding: async () => [], shared: async () => [],
    under: async () => true, filesOf: async (sha) => state.commits.find((c) => c.sha === sha)?.files ?? [],
    changedSince: async (base) => [...new Set([...state.commits.filter((c) => !base || c.after === base).flatMap((c) => c.files ?? []), ...(state.merged ?? [])])], // git diff base HEAD: `state.merged`, what a merge brought in
    changedLines: async () => state.diff ?? '', fileAt: async () => ({ missing: 'file' }), // a test's `git diff -U0` (none: no line); no commit holds a file
    lsFiles: async () => [...state.tracked.map((key) => ({ key, disk: key })), ...Object.entries(state.gitlinks ?? {}).map(([key, sha]) => ({ key, disk: key, sha }))],
      tracked: async (keys) => state.tracked.filter((key) => keys.some((k) => key.startsWith(k))),
    // the keys git would show: each but the ones a test says the repository ignores (state.ignored)
    unignored: async (keys) => keys.filter((key) => !(state.ignored ?? []).includes(key)).map((key) => ({ key, by: null })),
    author: async (key) => authors[key] || null, statusZ: async () => state.changed.map((key) => ({ xy: (state.untracked ?? []).includes(key) ? '??' : ' M', key, disk: key })),
    // whose a line is (steps/open): each author of `authors` commits under a mail of their own, never the one this clone commits as
    me: async () => ({ name: PERSON, mail: 'me@world.invalid' }),
    blame: async (key) => (authors[key] ? fs.readText(key).split('\n').map(() => ({ sha: 'c0', subject: null, author: authors[key],
      mail: `${authors[key]}@world.invalid` })) : []) };
  // `actor`, the root's answer to who acts (kit's own, over a faked process): in a session no terminal, outside one the world's `terminal`
  // (a person's unless a test says no) with `above`, its ancestors' command words (null: the walk could not be done).
  // `heard`, the person's journaled prompts the root hands from handoff ({ id, at, text }); null: none handed; `absent`, why an answer
  // is null as the root says it (off by choice when `journalOff`, else not installed)
  // `deadline`, a handler's own as the hook port hands it: no port runs here, so it never passes unless a test hands one that did
  return { fs, home, typed: (word) => fs.readText(word), clock, deadline: { left: () => Infinity, past: () => false }, proc: kit.io.proc, self: SELF, root: ROOT, run: 'r1', hostEnv: ['CLAUDE_PROJECT_DIR', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_PID'], trace: tracer.forPackage('decisionbook', decisionbook.vocabulary), git, state, guarded, imports: importsFrom(graph),
    identity: async () => ({ name: PERSON, from: 'git' }), tracker: { read: async (address) => comments[address] ?? null, host: async () => ({ host: null, served: null }) }, terminal: person, above: [], heard: () => heard, guardedWay: () => guardedWay, research: () => research,
    actor(prompts) {
      const walk = () => this.above && { chain: [['-zsh'], ...this.above], leader: 0 }; // under a login shell that leads the terminal
      const seat = { env: { get: () => null }, input: { isTTY: !this.session && this.terminal }, proc: { ancestry: walk } };
      return kit.person.createActor({ ...seat, said: () => {} })(prompts);
    },
    testMethod: method, absent: (what) => (what !== 'heard' || heard !== null ? null : (journalOff ? 'off' : 'not-installed')) };
}

const { verbs } = decisionbook;
const wire = (value) => JSON.stringify(value);
/** Start a plan (normal work, no risk word; a small fix is one of the kind that changes nothing anyone sees) whose reading no session here
 * did; -> its id. */
const beginUnread = async (io, over = {}) => (await verbs.create(io, { rest: [wire({ title: 'Report export is slow', why: 'large exports time out',
  success: 'a 10,000 row export finishes in 5 s', kind: over.level === 'micro' ? 'refactor' : 'feature', level: 'normal', ...over, records: [READING, AFFECTS, ...(over.records ?? [])] })] })).out.id;
/** Start one on what a session of its own (s0) read, the export's code; -> its id. */
async function begin(io, over = {}) {
  const id = await beginUnread(io, over);
  await readFor(io, id, ['src/report/export.js'], 's0');
  return id;
}
const added = (io, id, record) => verbs.add(io, { rest: [id, wire(record)] }); // an array of records is one batch
/** A close of plan `id` -> null where it closed, else [its refusal's code, its message]. */
const closeAnswer = (io, id) => verbs.close(io, { rest: [id] }).then(() => null, (err) => [err.code, err.message]);
/** The refusal a call ended with, or null where it was done. */
const refusalOf = (asked) => asked.then(() => null, (err) => err);
const refusedWith = (io, id, record) => added(io, id, record).then(() => null, (err) => [err.code, err.message]); // null: written
const logFile = (id) => `.decisionbook/${id}.jsonl`;
const planRecords = (io, id) => io.fs.readText(logFile(id)).trim().split('\n').map((line) => JSON.parse(line)); // a plan's records as written
const writtenDecisions = (io, id) => planRecords(io, id).filter((r) => r.t === 'decision'); // its decisions as written
/** One no-fork item per planned path among `records` (plans links): what a plan with fewer forks than its level states. */
const noForks = (records) => records.filter((r) => r.t === 'link' && r.rel === 'plans').map((r) => ({ t: 'item', kind: 'no-fork',
  file: r.to.slice('file:'.length), text: 'Read whole: the task settles what this file does, nothing in it is open.' }));
// the research record every `new` begins with: what the session read before it planned
const READING = { t: 'research', tool: 'read', asked: 'how the export runs', answer: 'one query, then a row at a time', source: 'src/report/export.js:1' };
// the one line every plan holds: who else it affects, or that none was seen and where that was looked
const AFFECTS = { t: 'item', kind: 'impact', text: 'none seen: read its callers here and the documents that name it' };
const onDay = (day) => `2026-10-${String(day).padStart(2, '0')}T09:00:00.000Z`; // a hand-built history's record time, on a day of October
const onSecond = (second) => `2026-11-02T05:00:${String(second).padStart(2, '0')}.000Z`; // the same, an hour before this world begins
const researchRows = (n) => Array.from({ length: n }, (_, i) => ({ t: 'research', tool: 'grep', asked: `export query ${i}`,
  answer: `src/report/export.js:${i + 1}`, source: `src/report/export.js:${i + 1}` }));
// each a fork, a person's decision with its effect on the plan; `tag` keeps one plan's forks apart from another's (the same key is settled)
const answeredPairs = (n, tag) => Array.from({ length: n }, (_, i) => [{ t: 'question', q: `Q${i + 1}`, text: `rule ${i + 1}?`,
  decides: `report.export${tag}.rule${i + 1}`,
  whyNotCode: 'a product rule', blocking: true }, { t: 'decision', key: `report.export${tag}.rule${i + 1}`, value: `v${i + 1}`, why: 'support', whose: 'person',
    answers: `Q${i + 1}`, effect: ['check:AC-1'] }]).flat();
// the gap list, frozen (contract/gaps.test.cjs pins it): renaming, dropping or reordering a gap fails until this line changes with it
const GAP_IDS = ['existing-data', 'invalid-input', 'config-docs', 'compat-rollout', 'failure-visibility', 'scope-surfaces', 'tests-proof'];
/** Every record a level's rubric asks for (a READY plan's rows; critical adds two edges, two answers, risk and rollback; normal and critical a step per
 * planned path;
 * and every gap closed, here each as not applying). */
const recordsFor = (level, plans, tag = '') => [...researchRows({ micro: 1, normal: 3, critical: 5 }[level]),
  { t: 'item', kind: 'feature', text: 'report export' },
  ...(level === 'micro' ? [] : GAP_IDS.map((gap) => ({ t: 'item', kind: 'gap', gap, status: 'na', text: 'the export adds nothing of this kind' }))),
  ...plans.map((to) => ({ t: 'link', rel: 'plans', to: `file:${to}`, why: 'the export code' })),
  ...(level === 'micro' ? [] : plans.map((file, i) => ({ t: 'item', kind: 'step', order: i + 1, file, change: 'stream the rows', verify: 'AC-1' }))),
  { t: 'check', id: 'AC-1', text: 'the export finishes in 5 s', how: 'e2e', command: 'npm test -- export' },
    { t: 'check', id: 'AC-2', text: 'rows keep their order', how: 'unit' },
  { t: 'item', kind: 'task', text: 'stream the rows', covers: ['AC-1', 'AC-2'] }, { t: 'item', kind: 'actor', text: 'an analyst' },
  ...['empty report', 'a cancelled export', 'a 1 GB report'].slice(0, level === 'critical' ? 3 : 2).map((text) => ({ t: 'item', kind: 'edge', text })),
  { t: 'item', kind: 'impact', text: 'the scheduler reads the same rows: unchanged' }, ...answeredPairs(level === 'critical' ? 5 : 3, tag),
  ...(level === 'critical' ? [{ t: 'item', kind: 'risk', text: 'memory on huge exports' }, { t: 'item', kind: 'rollback', text: 'revert the commit' }] : []),
  { t: 'confirm', by: 'Amy', said: 'yes, go ahead' }]; // the person's yes to this plan, last
/** An AI session (`session`) reads `files` with the Read tool and shows plan `id`: the read receipts the plan's research may
 * cite (its sessions are the ones that name it). */
async function readFor(io, id, files, session = 's1') {
  for (const file of files) await decisionbook.handlers.recall(readOf(file, session), io);
  const was = io.session;
  io.session = session;
  await verbs.show(io, { rest: [id] });
  io.session = was;
}
/** Plan `id`, whole but for its reading (made at a terminal, where no session reads): a session reads `files` for it, and it is judged again. */
async function readyOnceRead(io, id, files, session = 's0') {
  await readFor(io, id, files, session);
  return verbs.ready(io, { rest: [id] });
}
/** A plan that passes its level's rubric. */
async function readyOne(io, { plans = ['src/report/**'], title, level = 'normal' } = {}) {
  const id = await begin(io, { ...(title ? { title } : {}), level });
  let last = null; // the write that completes the plan makes it READY and says so; no ready call follows
  for (const record of recordsFor(level, plans, title ? `.${title.toLowerCase().replace(/\W+/g, '-')}` : '')) {
    if (record.t === 'confirm') await leavesOthers(io, id);
    last = await added(io, id, record);
  }
  return { id, res: { out: last.out.state, text: last.text } };
}
/** Plan `id` says, in a non-goal, that its change leaves as it is each person's standing decision of another plan on its files. */
async function leavesOthers(io, id) {
  const covers = ((await verbs.show(io, { rest: [id] })).out.unmet.find((u) => u.id === 'replaces')?.changed ?? []).map((c) => c.ref);
  return covers.length ? added(io, id, { t: 'item', kind: 'non-goal', text: 'this change leaves it as it is', covers }) : null;
}
/** Whether plan `id` waits for the person's answer on a decision it places nowhere (a conflict of one key among them). */
const waitsForAnswer = async (io, id) => (await verbs.ready(io, { rest: [id] })).out.unmet.some((u) => u.code === 'ready-replace-unasked');
/** The rubric rows a plan does not hold yet, by code. */
const unmetOf = async (io, id) => (await verbs.ready(io, { rest: [id] })).out.unmet.map((u) => u.code);
const editEvent = (file, tool = 'Edit') => ({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: tool, tool_input: { file_path: `${ROOT}/${file}` } });
const testWrite = (file, content) => ({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Write', tool_input: { file_path: `${ROOT}/${file}`, content } });
const readOf = (file, session = 's1', tool = 'Read') => ({ hook_event_name: 'PostToolUse', session_id: session, tool_name: tool,
  tool_input: { file_path: `${ROOT}/${file}` } }); // a read as PostToolUse sends it
/** The event as the host sends it in permission mode `mode`; a session's start as the host sends it (`source`: startup, resume, clear, compact). */
const asMode = (event, mode) => ({ ...event, permission_mode: mode });
const starting = (session = 's1', source = 'startup') => ({ hook_event_name: 'SessionStart', session_id: session, source });
const writeConfig = (io, config) => io.fs.writeAtomic('.decisionbook/config.json',
  wire(io.testMethod && !config.method ? { ...config, method: { default: io.testMethod } } : config));
/** The trace of the world's run as [step, ok, error code or null]; the n of the last trace record of one step. */
const tracedSteps = (io) => io.fs.readText('.atlasbound/trace/r1.ndjson').trim().split('\n').map((line) => JSON.parse(line)).map((r) => [r.step, r.ok,
  r.err ? r.err.code : null]);
const lastN = (io, step) => stepRows(io, step).at(-1).n;
/** The trace rows of one step. */
const stepRows = (io, step) => io.fs.readText('.atlasbound/trace/r1.ndjson').trim().split('\n').map((line) => JSON.parse(line)).filter((r) => r.step === step);
const ruling = (said) => [said.verdict, said.code]; // a gate's answer as [verdict, code]
const MODES = [[undefined, 'ask'], ['default', 'ask'], ['acceptEdits', 'ask'], ['plan', 'ask'], ['bypassPermissions', 'deny'], ['auto', 'deny'],
  ['dontAsk', 'deny']]; // a person-only write, as each permission mode answers it (none: the host's default)
const LABELS = '.atlasbound/labels';

/** the whole text a handler gives, its context then its say items, as the hook port joins them before its one context rule holds what a context was
 * told. */
function textOf(out) {
  // what the port's shape asks of each say item (a key naming its kind, a text): a handler that gives another is refused whole there
  (out.say || []).forEach((s) => assert.ok(/^\S+$/.test(s.key ?? '') && typeof s.text === 'string', `a say item with no key or text: ${JSON.stringify(s).slice(0, 120)}`));
  return [out.context, ...(out.say || []).map((s) => s.text)].filter(Boolean).join('\n');
}
/** What a session's start says of the branch's plan: all of it but the line that no source is named yet. */
const planTextOf = (out) => textOf({ ...out, say: (out.say || []).filter((s) => s.key !== 'decisionbook.unnamed') });
/** the JSON a text hands with the call `atlasbound decisionbook <words>`, as a draft (in the acting session's drafts folder, or the folder
 * itself with no session): the line between the draft's head and the call. */
function sentBy(text, words) {
  const lines = String(text).split('\n');
  const name = words.split(' ').at(-1);
  const at = lines.findIndex((line) => new RegExp(`^write this JSON with your Write tool \\(it makes the folder; no shell write\\) to \\.atlasbound/drafts/([0-9a-f]{12}/)?${name}\\.json:$`).test(line));
  const draft = at >= 0 && lines[at].slice('write this JSON with your Write tool (it makes the folder; no shell write) to '.length, -1);
  return at >= 0 && lines[at + 2] === `then run: atlasbound decisionbook ${words} --file ${draft}` ? JSON.parse(lines[at + 1]) : null;
}

/** A person's answer to question `q` as an AI sends it: signed for them, `value` its reading, `said` their words; the product decides whose it is. */
/** What is stored for words quoted from an item of an answer list: the item whole, after the sentence that opens the list. */
const storedOf = (reply, said) => `${reply.split('\n')[0]} ${reply.split('\n').find((line) => line.includes(said)).replace(/^- /u, '')}`;
const theirAnswer = (q, key, value, said) => ({ t: 'decision', key, value, why: 'the developer\'s answer', whose: 'person', said, answers: q, effect: ['check:AC-1'] });
/** The person's yes to plan `id` in the acting session: a message of its own, then the confirm that quotes it. -> the write's answer */
async function saysYes(io, id, said = 'Yes, go ahead with this plan.') {
  await decisionbook.handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: io.session, prompt: said }, io);
  return added(io, id, { t: 'confirm', by: '', said });
}
/** The state a write left: READY, or the codes of the rows the plan still lacks. */
const stateOf = (res) => (res.out.state.ready ? 'READY' : res.out.state.unmet.map((u) => u.code).join(','));

// the work committed as a person commits it: `file` written with `bytes`, and a commit after the plan's head that holds it
const committedAs = (io, sha, bytes, file = 'src/report/export.js') => {
  io.fs.writeAtomic(file, bytes);
  io.state.commits = [...io.state.commits, { sha, subject: 'Report export is slow', body: '', files: [file], after: 'h0' }];
};
// the session's Skill tool loading `skill`, as the host's PostToolUse hands it
const skillUse = (io, skill) => decisionbook.handlers.skill({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Skill', tool_input: { skill } }, io);
// A bug hunt's answer as its agent ends it (commands/bug-hunt-agent.md), sound unless a test breaks it: a LENS line for each base lens and
// stage (`lenses`: [role, count] pairs; none named: 0), each finding and dropped row, the tree, the verdict FIX where an IMPORTANT finding
// was reproduced.
const HUNT_ROLES = ['runtime', 'edges', 'gates', 'neighbours', 'mutation', 'refuter', 'final-pass'];
// the hunt's agent ending its run (SubagentStop), its own transcript in the person's home /home/ana (the world's io.env)
const huntStops = (io, message, more = {}) => decisionbook.handlers.reviewStop({ hook_event_name: 'SubagentStop', session_id: 's1',
  agent_type: 'decisionbook-bug-hunt', last_assistant_message: message, agent_transcript_path: '/home/ana/t/agent-h1.jsonl', ...more }, io);
// a turn of the session ending (Stop)
const turnStops = (io, more = {}) => decisionbook.handlers.stop({ hook_event_name: 'Stop', session_id: 's1', ...more }, io);
// The screen runner (the placed agent decisionbook-screen-runner) ending a run: its answer, one JSON object (commands/runner-agent.md)
const SCREEN_RUNNER = 'decisionbook-screen-runner';
const screenAnswer = (capture, over = {}) => JSON.stringify({ capture, pass: false, checks: [], console_errors: [], http_errors: [], shots: [],
  script_path: 'shots/run.cjs', notes: 'as seen', ...over });
const runnerStops = (io, message, more = {}) => decisionbook.handlers.reviewStop({ hook_event_name: 'SubagentStop', session_id: 's1',
  agent_type: SCREEN_RUNNER, last_assistant_message: message, ...more }, io);
// the screen runner's run beginning (SubagentStart) as agent `id`: the product's answer, with `shot`, the one path (no ending) its
// run saves its screenshot to
const runnerBegins = (io, id = 'agent-r1') => decisionbook.handlers.reviewStart({ hook_event_name: 'SubagentStart', session_id: 's1',
  agent_type: SCREEN_RUNNER, agent_id: id }, io);
/** A whole run of the screen runner as agent `id` on `model`: it begins, saves `bytes` at the path it was handed (none: it saves
 * nothing), does `inRun(file)`, and ends with the answer `said(file)` makes (`unread`: no transcript is handed).
 * -> { file (that path, ending .png), ended (its stop's answer) } */
async function screenRun(io, { id = 'agent-r1', model = 'claude-haiku-5-5', bytes, inRun = () => null, said, unread = false, more = {} }) {
  const file = `${(await runnerBegins(io, id)).shot}.png`;
  if (bytes) io.fs.writeAtomic(file, bytes);
  await inRun(file);
  return { file, ended: await runnerStops(io, said(file), { ...(unread ? { agent_id: id } : runnerRan(io, id, model)), ...more }) };
}
// what a runner's own run saves in these tests: a sound image of other bytes than any a session keeps
const RUN_SHOT = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000, 5)]);
/** The screen runner's accepted run for finding `bug`: it saves its own screenshot at the path it was handed, keeps a copy of it
 * under the name `kept` (on the step the record names for that file) and ends reproduced: its stop marks that line as its own. */
async function runnerCaptured(io, bug, [kept]) {
  const step = (await verbs.bugShow(io, { rest: [bug] })).out.record.evidence.find((one) => one.file === kept)?.step;
  const inRun = () => {
    io.fs.writeAtomic(kept, RUN_SHOT);
    return verbs.bugEvidence(io, { rest: [bug], flags: { file: kept, kind: 'screen', ...(step && { step: String(step) }) } });
  };
  return (await screenRun(io, { bytes: RUN_SHOT, inRun, said: (file) => screenAnswer(bug, { shots: [file], hud: 'hud:on lint:ok', verify: 'reproduced' }) }))
    .ended;
}
/** The runner's own transcript `name` in the person's home, as a run on `model` that made `calls` (none given: it ran its script):
 * what its stop is handed to read it by. */
function runnerRan(io, name, model, calls = [['Bash', { command: 'node shots/run.cjs' }]]) {
  io.env = { userHome: () => '/home/ana' };
  io.home.writeAtomic(`t/${name}.jsonl`, `${JSON.stringify({ type: 'assistant', isSidechain: true, agentId: name,
    timestamp: '2026-11-02T08:00:00.000Z', message: { model, content: calls.map(([tool, input]) => ({ type: 'tool_use', name: tool, input })) } })}\n`);
  return { agent_id: name, agent_transcript_path: `/home/ana/t/${name}.jsonl` };
}
/** A finding kept as plan `id`'s bug record and ended blocked (no try owed), as a hunt's FINDING names it: its `bug:<id>` word. */
async function keptFinding(io, id, title = 'The export breaks on an empty name') {
  const { out } = await verbs.bugAdd(io, { rest: [id, wire({ title, class: 'product-bug', found_by: 'lens', surface: 'none',
    unseen: 'a batch export no person watches while it runs', steps: [{ text: 'export with an empty name' }], expected: 'a refusal',
    actual: 'a TypeError' })] });
  await verbs.bugVerify(io, { rest: [out.bug], flags: { result: 'not-run', how: 'trace', why: 'the scratch copy holds no export data' } });
  return `bug:${out.bug}`;
}
/** Finding `bug` of plan `id` as a pass of its issue's check leaves it: issued, its newest record line (the fixture writes the line the
 * check's verb writes; no host is asked). */
function issuedFinding(io, id, bug, issue = '#7') {
  const last = planRecords(io, id).findLast((r) => r.t === 'bug' && r.id === bug);
  io.fs.writeAtomic(logFile(id), `${io.fs.readText(logFile(id))}${JSON.stringify({ ...last, outcome: { state: 'issued', issue } })}\n`);
}
const huntAnswer = ({ lenses = {}, findings = [], dropped = [], tree = 'untouched', verdict = null } = {}) => [
  ...[...new Set([...HUNT_ROLES, ...Object.keys(lenses)])].map((role) => `LENS: ${role} | agent | ${lenses[role] ?? 0}`),
  ...findings.map((row) => `FINDING: ${row}`), ...dropped.map((row) => `DROPPED: ${row}`), `TREE: ${tree}`,
  `VERDICT: ${verdict ?? (findings.some((row) => /^IMPORTANT .*\| reproduced$/u.test(row)) ? 'FIX' : 'PASS')}`].join('\n');

module.exports = { refusalOf, READING, AFFECTS, saysYes, readyOnceRead, beginUnread, issuedFinding, keptFinding, huntStops, huntAnswer, SCREEN_RUNNER, screenAnswer, runnerStops, runnerRan, runnerBegins, screenRun, RUN_SHOT, runnerCaptured, turnStops, committedAs, skillUse, closeAnswer, ROOT, handed, PERSON, BOUND, LEVEL_KEPT, waitsForAnswer, readFor, theirAnswer, stateOf, bookWorld, begin, added, refusedWith, logFile, planRecords, writtenDecisions, onDay, onSecond, GAP_IDS, recordsFor, readyOne, leavesOthers, unmetOf, editEvent, testWrite, readOf,
  asMode, starting, writeConfig, tracedSteps, lastN, stepRows, ruling, MODES, LABELS, wire, textOf, planTextOf, sentBy, noForks, storedOf, OPENED };
