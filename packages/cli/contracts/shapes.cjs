// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The shapes the cli checks at its edges and its tables: what a package may declare in package.json `atlasbound`, what a handler may
// answer, the config, the hook protocol per event, the trace vocabulary. A published shape changes only with a major.
const { host: { SHELL_TOOLS, WRITE_TOOLS } } = require('@atlasbound/kit');

// A package's whole declaration (package.json `atlasbound`): its hooks, commands, MCP servers, what a session's write tool may write in its
// store, its verbs, the answers it offers other packages (name -> its entry path) and needs (name -> the value while none answers), the
// verbs setup allows without a prompt (`freeAlone`: only typed alone),
// setup's next steps, its plain name, the store its team commits, the gate it runs, the module
// row an add-on brings (`module`: one of its packages holds it), the config keys its hooks read (`hookConfig`: a hook process hands those
// on), how `debug trace` says its rows (`trace`), the store paths its team commits (`teamFiles`), its records only its own verbs write
// (`sealed`: asked), the person's key files in the home store and the trust lists no session touches (`keys`, `trustFiles`: refused).
const SHAPES = {
  Manifest: { hooks: 'HookDecl[]?', commands: 'CommandDecl[]?', mcp: 'McpDecl?', sessionWrites: 'str[]?', verbs: 'VerbDecl[]?',
    provides: 'str{}?', needs: 'obj?', free: 'str[]?', freeAlone: 'str[]?', next: 'NextDecl[]?', plain: 'str?', teamStore: 'str?',
    gate: 'GateDecl?', module: 'ModuleRow?', hookConfig: 'word[]?', trace: 'TraceDecl?', teamFiles: 'str[]?', sealed: 'str[]?',
    keys: 'str[]?', trustFiles: 'str[]?' },
  // facet: a ref field said with its name, counted apart by --tally; ref: ref fields said as their values; counts: name -> [word before,
  // divisor, decimals, word after], said once in that unit
  TraceDecl: { facet: 'word?', ref: 'word[]?', counts: 'obj?' },
  // VerbDecl by: who alone may run it; when: only with one of these flags; phrase: a grave act, typed with these words at a plain terminal;
  // secret: it asks the person a secret (a passphrase) at their terminal, typed with no echo
  VerbDecl: { words: 'word[]', what: 'str', call: 'str?', short: 'word?', flags: 'str[]?', values: 'str[]?', render: 'str?',
    looks: 'bool?', reads: 'bool?', asks: 'bool?', noWords: 'bool?', host: 'bool?', stdin: 'int?', anywhere: 'bool?',
    tasks: 'TaskDecl[]?', by: 'by?', when: 'str[]?', phrase: 'str?', secret: 'bool?', help: 'VerbHelp?' },
  // what a newcomer reads in `--help`: `line` the plain line where `what` is a format the AI reads, `when` to use it, one `example`, what
  // it `changes`, each own flag's meaning, `ai` when the AI session runs it (a person seldom does), `exit` where it is not the usual,
  // `usage` the words after the verb's own where `what` does not begin with them
  VerbHelp: { line: 'str?', usage: 'str?', when: 'str', example: 'str', changes: 'str', flags: 'str{}?', ai: 'bool?', exit: 'str?' },
  TaskDecl: { question: 'str', run: 'str', read: 'str[]' },
  NextDecl: { step: 'int', verb: 'str', what: 'str' }, // step: its place in setup's list, in the order a person runs them
  GateDecl: { name: 'str', ask: 'str?' },
  HookDecl: { event: 'event', matcher: 'str?', handler: 'str', timeout: 'int' },
  // kind: what the host does with the file: a command and a skill the person types as /name, an agent the session hands work (no /name);
  // with/without: placed only while that package is / is not wired
  CommandDecl: { src: 'str', dest: 'str', kind: 'placeKind', with: 'word?', without: 'word?' },
  // the MCP servers a package declares, each its name, the words of this bin that start it and its tools; free: tools that only read;
  // first: what the package itself says of a session's first call
  McpDecl: { servers: 'McpServer[]', free: 'str[]?', first: 'obj?' },
  McpServer: { name: 'word', args: 'str[]', tools: 'str[]' },
  // context is said every time (the person's own ask); key and short put the reason under the rule
  Decision: { verdict: 'verdict?', reason: 'str?', key: 'word?', short: 'str?', context: 'str?', say: 'Say[]?' },
  Say: { key: 'word', text: 'str', short: 'str?' }, // a text under the one context rule (core/said); its key names the text's kind
  Doctor: { ok: 'bool', says: 'str?' },
  Payload: { session_id: 'str?', cwd: 'str?' },
  HostFile: { hooks: 'arr{}?', env: 'obj?', mcpServers: 'obj?' },
  // .atlasbound/cli/installed.json: this machine's record of what setup wrote and of the modules chosen. Another schema word (a newer
  // cli's) is refused, never read as this one; a record from before modules (cli-install/1) holds no `modules`: every module.
  InstallRecord: { schema: 'installSchema?', modules: 'word[]?', files: 'obj?', servers: 'arr?', linked: 'arr?', allow: 'arr?', deny: 'arr?', teamWas: 'any?' },
  // What config/1 holds that the cli reads (compose refuses a hookTraceDays of 0). Every other key is its package's and is checked once,
  // there.
  Config: { schema: 'str?', hookTraceDays: 'int?', analytics: 'Analytics?' },
  Analytics: { on: 'bool', since: 'str?' }, // the local analytics switch: on, with when a person turned it on (steps/analytics)
  // What a hook process reads of its own, beside the keys a package's hooks read: a typo anywhere else must not close a gate. A retention
  // that cannot be one keeps its default, in compose.
  HookConfig: { schema: 'str?', hookTraceDays: 'any?' },
  TraceRow: { run: 'id', seq: 'int', step: 'str', pkg: 'str', at: 'str' },
  Modules: { base: 'word[]', modules: 'ModuleRow[]' }, // contracts/modules.json
  // words: the verbs it answers, for the line a verb of a module with a package not installed says; optIn: wired only when named
  ModuleRow: { name: 'word', title: 'str', packages: 'word[]', what: 'str', loses: 'str', alias: 'word[]?', words: 'str[]?', optIn: 'bool?' },
};
const REFUSE = { Manifest: 'manifest-invalid', HookDecl: 'manifest-invalid', CommandDecl: 'manifest-invalid', McpDecl: 'manifest-invalid', McpServer: 'manifest-invalid',
  VerbDecl: 'manifest-invalid', VerbHelp: 'manifest-invalid', TaskDecl: 'manifest-invalid', TraceDecl: 'manifest-invalid', NextDecl: 'manifest-invalid', GateDecl: 'manifest-invalid',
  Payload: 'hook-input-invalid', Config: 'config-invalid', Analytics: 'config-invalid', HookConfig: 'config-invalid', Modules: 'manifest-invalid',
  ModuleRow: 'manifest-invalid' };

// One row per host event a package may attach to. `on`: the payload field a matcher reads. `blocks`: the verdicts the host is told (a
// pre-edit gate blocks a write, a Stop or SubagentStop completion). `context`: whether it carries additionalContext. `host`: only the
// host's own call is heard (adapters/hook), no shell command may name it (steps/person): the person's words, what the AI's last message
// showed them (Stop), or how a command ended (a tool's end: a plan's checks and a bound test count it as a run).
const EVENTS = {
  SessionStart: { on: 'source', blocks: [], context: true, keeps: ['resume'] }, // keeps: a start that restores the transcript; any other begins anew
  UserPromptSubmit: { on: null, blocks: [], context: true, host: true },
  PreToolUse: { on: 'tool_name', blocks: ['deny', 'ask'], context: true },
  PostToolUse: { on: 'tool_name', blocks: [], context: true, host: true },
  Stop: { on: null, blocks: ['deny'], context: false, host: true },
  PreCompact: { on: 'trigger', blocks: [], context: false }, // never blocks a compaction; the reply is silence
  PostModelSwitch: { on: null, blocks: [], context: false }, // the model a session switched to (the host's own switches too)
  PostToolUseFailure: { on: 'tool_name', blocks: [], context: false, host: true }, // a tool that failed: a shell command's exit other than 0
  SubagentStart: { on: 'agent_type', blocks: [], context: true }, // a subagent begins: what it is handed before its first prompt
  SubagentStop: { on: 'agent_type', blocks: ['deny'], context: false }, // a subagent ended: its last message, read; a deny keeps it working (a stop gate)
};
const INSTALL_SCHEMA = 'cli-install/2'; // what this cli writes
const VERDICTS = ['deny', 'ask', 'allow']; // the host's verdict words, the gravest first: of several decisions the gravest stands
const ENUMS = { event: Object.keys(EVENTS), verdict: VERDICTS, by: ['person'], installSchema: ['cli-install/1', INSTALL_SCHEMA],
  placeKind: ['command', 'skill', 'agent'] };
// The port's own row, wired whatever module is on: an AI's shell command meets the gate of the verbs only a person runs (steps/person),
// and a shell or write tool (kit's tables) the seal of the product's own files (steps/sealed). A read tool never wakes it: the host's own
// deny rule refuses a read of the person's signing key files (core/permissions denyOf).
const PORT_GATE = { event: 'PreToolUse', matcher: [...Object.keys(SHELL_TOOLS), ...Object.keys(WRITE_TOOLS)].join('|'), timeout: 10 };
// THE times of one hook call, in ms, each written once: every wait of the call is counted on its one deadline (adapters/deadline).
// `spare`: the deadline is this long before the host's timeout of the event, so the answer is out in time; a child a cut handler
// left is awaited `stopShare` of it past the deadline. `cutSpare`, `cutLeast`: a handler is cut this long before its own row's
// timeout, never sooner than the least. `read`: how long the port itself reads a shell command (the seal, a gate that formed no
// verdict); past it, it asks. `handler`: a handler's own deadline (its io.deadline), by which it answers with what it read.
const PORT_TIMES = { spare: 2000, stopShare: 0.5, cutSpare: 1000, cutLeast: 500, read: 300, handler: 1500 };

const STEPS = ['cli.verb', 'actor', 'hook.in', 'hook.handler', 'hook.out', 'hook.said', 'packages', 'setup', 'update', 'uninstall', 'doctor', 'probes', 'protect', 'status', 'debug.trace', 'debug.doctor', 'debug.shell', 'debug.inject', 'debug.who', 'modules', 'leftovers', 'whoami', 'analytics', 'pin'];
const DEBUG_SCHEMA = 'ab-debug/1';

// How compose opens the repository, one word per verb (argv picks it from the row): `hostRoot` the host's project directory names it,
// `hook` reads only the hook's config keys and keeps its trace days, `looking` makes no trace folder (a verb that looks; one that
// wires, until its own write made it), `reading` holds the trace in this process, `cleaning` lets uninstall enter a root a setup left
// and makes no trace folder either.
const MODES = {
  work: {}, look: { looking: true }, wire: { looking: true }, read: { reading: true }, clean: { cleaning: true }, host: { hostRoot: true },
  'host-read': { hostRoot: true, reading: true }, hook: { hostRoot: true, hook: true },
};

// config/1: every setting with its default, data. Absent from the repository's file means this value; compose freezes the result.
const CONFIG = { schema: 'config/1', hookTraceDays: 14, analytics: { on: false } };
const STORE = '.atlasbound';
const CLI_STORE = `${STORE}/cli`; // the cli's own folder of the store: its config, its install record, what each session was told
const CONFIG_FILE = `${CLI_STORE}/config.json`;
const SAID_DIR = `${CLI_STORE}/said`; // one record per session of what its context was told (digests, never text)

module.exports = { SHAPES, REFUSE, EVENTS, ENUMS, VERDICTS, INSTALL_SCHEMA,
  PORT_GATE, PORT_TIMES, STEPS, DEBUG_SCHEMA, CONFIG, CONFIG_FILE, STORE, CLI_STORE, SAID_DIR,
  MODES };
