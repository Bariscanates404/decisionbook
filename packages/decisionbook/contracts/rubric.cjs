// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// DecisionBook's readiness rubric, open, as data: READY is a yes/no list per level, never a number. `floor` per level is the count a row
// needs; absent, the row does not apply there. The form is light: a small fix needs what was read, its files and the person's yes; normal
// work adds how success is seen, its checks and the questions asked; only critical work fills the whole form. core/rubric.cjs holds each
// row's tests.
const { enums: { itemKind } } = require('./record.json');
const { globsOverlap } = require('../base/glob.cjs');

const LEVELS = ['micro', 'normal', 'critical']; // small fix · normal work · critical work
const E2E_ROW_IDS = ['e2e-feature', 'e2e-users', 'e2e-house', 'e2e-oracles'];
const higher = (level, than) => LEVELS.indexOf(level) > LEVELS.indexOf(than);
const all = (n = 1) => ({ micro: n, normal: n, critical: n });
const full = (normal, critical = normal) => ({ normal, critical });
const critical = (n = 1) => ({ critical: n });

const RUBRIC = Object.freeze([
  { id: 'success', code: 'ready-no-success', floor: full(1) }, // a success signal and a kind
  { id: 'research', code: 'ready-research', floor: { micro: 1, normal: 3, critical: 5 } }, // no level goes without what was read
  { id: 'sources', code: 'ready-source', floor: {} }, // each source its work must look in, asked only where there is one (core/rubric rubricRows)
  { id: 'feature', code: 'ready-no-feature', floor: critical() }, // the primary feature it changes
  { id: 'plan', code: 'ready-no-plan', floor: all() }, // files or globs listed, none too broad
  { id: 'checks', code: 'ready-checks', floor: full(1, 2) }, // testable acceptance criteria
  { id: 'command', code: 'ready-no-command', floor: full(1) }, // a validation command
  { id: 'tasks', code: 'ready-tasks', floor: critical() }, // every criterion covered by a task, every task covers one
  { id: 'questions', code: 'ready-open-question', floor: all() }, // no open blocking question
  { id: 'gaps', code: 'ready-gap-unasked', floor: all() }, // each choice of the AI rests on something it saw, or is asked
  { id: 'replaces', code: 'ready-replace-unasked', floor: all() }, // a person's decision their words here change has their answer
  { id: 'danger', code: 'ready-danger-undecided', floor: all() }, // every danger zone has a decision
  { id: 'standards', code: 'ready-standard-undecided', floor: full(1) }, // two ways where a new file goes, asked once (judged at `ready`)
  { id: 'actors', code: 'ready-no-actor', floor: critical() },
  { id: 'edges', code: 'ready-edges', floor: critical(3) },
  { id: 'impact', code: 'ready-impact', floor: all() }, // one line of who else it affects, or none seen and where that was looked; each shared consumer
  { id: 'answers', code: 'ready-answers', floor: full(3, 5) }, // FORKS settled, never answers counted
  { id: 'repro', code: 'ready-no-repro', floor: full(1) }, // a bug only
  { id: 'precedent', code: 'ready-no-precedent', floor: full(1) }, // a user-interface surface only
  { id: 'risk', code: 'ready-no-risk', floor: critical() },
  { id: 'rollback', code: 'ready-no-rollback', floor: critical() },
  { id: 'contracts', code: 'ready-contract-unread', floor: all() }, // every pinned contract its paths rely on, read and verified here
  // a plan that writes end-to-end tests (its method's tests.mode e2e, core/method raiseOf asks these at every level; none else): the
  // feature under test and a non-goal, the person's own test users and roles, the house rules read here, the oracles
  ...E2E_ROW_IDS.map((id) => ({ id, code: `ready-${id}`, floor: {} })),
  { id: 'method', code: 'method-unknown', floor: all() }, // the development method it runs resolves to one here, one the policy allows
  { id: 'confirm', code: 'ready-no-confirm', floor: all() }, // the person's yes to this plan, recorded
]);
/** The rows `level` asks, each row a method's `raise` ({ <row>: { <level>: n } }) names at its floor there or the raise, whichever is
 * more: a method raises a floor, or adds a row at a level, never lowers one. */
const levelRows = (level, raise = {}) => RUBRIC.filter((row) => row.floor[level] !== undefined || raise[row.id]?.[level] !== undefined)
  .map((row) => (raise[row.id]?.[level] === undefined ? row
    : { ...row, floor: { ...row.floor, [level]: Math.max(row.floor[level] ?? 0, raise[row.id][level]) } }));

// The level ratchet's data: a path rule names what a directory IS, at any depth. A database schema or migration is critical and never
// waived.
const HARD_PATHS = [/(^|\/)(migrations|migrate)\//, /(^|\/)(db|database)\//, /(^|\/)schema\.[A-Za-z]+$/];
/** A danger path: a danger zone of the policy, or a database schema or migration. Only the person lets one into a plan. */
const isDangerPath = (danger, file) => danger.some((zone) => globsOverlap(zone, file)) || HARD_PATHS.some((re) => re.test(file));
// A risk area: where a mistake costs money or lets the wrong one in. A planned path is in one where a folder of it, or its file before the
// first `.`, is named so, whole: `src/auth/token.ts` is, `src/orders/authToken.ts` is not. RISK_WORDS count inside a name too, as a word
// of it: `payout-record.ts`. A repository's policy `risk` list stands in place of these, beside them where it holds BUILT_IN (ADR I-11).
const RISK_WORDS = ['payment', 'payments', 'payout', 'payouts', 'refund', 'refunds', 'refunding', 'invoice', 'invoices', 'invoicing',
  'chargeback', 'chargebacks', 'settlement', 'settlements', 'reimbursement', 'reimbursements', 'authorization', 'authorisation', 'authorize',
  'authorise', 'authorizer', 'authoriser', 'permission', 'permissions'];
const RISK_AREAS = ['auth', 'authn', 'authz', 'authentication', 'access-control', 'acl', 'rbac', 'oauth', 'sso', 'signin', 'login', 'password',
  'passwords', 'billing', 'subscription', 'subscriptions', 'checkout', 'kyc', 'deposit', 'deposits', 'wallet', 'wallets', 'payroll',
  ...RISK_WORDS];
const BUILT_IN = 'built-in';
/** The risk areas in force under a policy's `risk` list (null: none) -> { names: whole ones, words: those that count in a name, own: the
 * repository's, listed: the list as stored, the built-in names beside their mark, for release 0.33.3 reads names alone }. */
function areasInForce(risk) {
  if (risk && !risk.includes(BUILT_IN)) return { names: risk, words: [], own: risk, listed: risk };
  const own = (risk ?? []).filter((name) => ![BUILT_IN, ...RISK_AREAS].includes(name));
  return { names: [...RISK_AREAS, ...own], words: RISK_WORDS, own, listed: [...RISK_AREAS, BUILT_IN, ...own] };
}
// folders that name no area of the work: what is asked of a file under one is its own name (core/riskarea)
const PLAIN_FOLDERS = ['src', 'lib', 'app', 'apps', 'packages', 'pkg', 'internal', 'server', 'client', 'core', 'main', 'services', 'modules',
  'components', 'models', 'controllers', 'handlers', 'views', 'pages', 'utils', 'helpers', 'common', 'shared', 'api'];
// How small a change is excuses no question: only a plan of this `kind`, which says that nothing anyone sees, pays or loses changes (a
// rename), or one that writes QUIET_ROLES alone, is a small fix. Read from the plan, never from what a file is named.
const UNCHANGING_KIND = 'refactor';
const MICRO_PATHS = [/(^|\/)(common|shared)(-[^/]+)?\//, /(^|\/)(bin|cmd|entrypoints?)\//, /(^|\/)(e2e|playwright|cypress)\//];
// kit's file roles: a plan of them alone stays a small fix at any count, beside source files they add nothing to it, and none is a risk
// area
const QUIET_ROLES = ['test', 'fixture', 'docs'];
// What the person sees before a yes counts, though the level may leave it a small fix: a file whose path is named for config, a build,
// delivery, a database, access, money or deletion (`stems`: how a word of it starts, or two run together, `signIn`; `words`: a whole word,
// where a longer one is ordinary, `builder`), and a script. Wider than RISK_AREAS on purpose: here a word too many costs one question,
// there it makes work critical. It goes by the name alone. `docs`: a doc that follows a change of the code (`of`), but one that steers an
// AI or binds the company (`not`). `testMarks`: what a test's name holds beside the name of its source file.
const SEEN_FIRST = Object.freeze({ endings: ['.sh', '.sql', '.rake', '.kts', '.gradle', '.groovy'], testMarks: ['test', 'tests', 'spec', 'it'],
  docs: { of: ['readme', 'docs', 'doc'], not: ['agents', 'skill', 'skills', 'prompt', 'prompts', 'instructions', 'rules', 'terms', 'policy',
    'legal', 'license', 'licence', 'notice'] },
  words: ['env', 'build', 'builds', 'versions', 'wsgi', 'asgi', 'script', 'scripts', 'ci', 'cd', 'ops', 'drop', 'token', 'tokens',
    'session', 'sessions', 'sso', 'jwt', 'acl', 'rbac', 'csrf', 'roles', 'keys', 'pay'],
  stems: ['config', 'setting', 'environment', 'gulp', 'webpack', 'rake', 'install', 'preinstall', 'postinstall', 'seed', 'deploy',
    'releas', 'publish', 'infra', 'terraform', 'pulumi', 'docker', 'migrat', 'secur', 'crypt', 'encrypt', 'decrypt', 'cipher', 'vault',
    'secret', 'credential', 'oauth', 'apikey', 'authent', 'authoriz', 'authoris', 'signin', 'signup', 'passw', 'admin', 'gdpr',
    'privacy', 'paym', 'paypal', 'payroll', 'stripe', 'wallet', 'refund', 'invoic', 'delet', 'eras', 'purg', 'wipe', 'destroy',
    'truncat', 'remov', 'cleanup'] });
const FANOUT_MIN = 3; // shared consumers outside the plan's own plan that make normal work critical, unless waived
const MICRO_FILES = 2; // source files: the tests and docs that go with them count for nothing
const GROWN_FACTOR = 3;
const GROWN_FLOOR = 6; // a yes covers max(GROWN_FACTOR x files held at the person's prompt, GROWN_FLOOR) files added after it
// The answers row (ADR I-19; EFFECTS: where an `effect` may land, RESTATE: how much of the TASK's words a refused question shares). The
// level's number is a floor of what is asked: a NONE item that says why in NONE_WORDS words stands for the rest only once every question
// asked is answered and the asking reached the number or each planned path has its own (`file`): no filler question, no empty asking.
const FORKS = Object.freeze({ EFFECTS: ['file', 'check', ...itemKind.filter((kind) => !['step', 'gap', 'no-fork'].includes(kind))],
  RESTATE: 0.6, TASK: ['title', 'why', 'success', 'goal'], NONE: 'no-fork', NONE_WORDS: 3 });
// Research is the AI's own reading of this repository (core/ready). A tool's answer is a pointer, never research: an MCP server's tool
// (`mcp__<server>__<tool>`, or a tool named after this product), a web or documentation tool.
const POINTER_TOOLS = [/^mcp__/i, /atlasbound/i, /^web[_-]?(fetch|search)$/i, /context7/i];
const isPointerTool = (tool) => POINTER_TOOLS.some((re) => re.test(String(tool ?? '')));
// The gaps of any change, fixed and in order: the guide for what to ask the person and what to research (the words are in
// words.json `askGuide` and the command text), never records a plan must fill. A gap item is still read (an older plan holds them).
const GAPS = Object.freeze(['existing-data', 'invalid-input', 'config-docs', 'compat-rollout', 'failure-visibility', 'scope-surfaces',
  'tests-proof']);

module.exports = { LEVELS, E2E_ROW_IDS, higher, RUBRIC, levelRows, isDangerPath, HARD_PATHS, RISK_AREAS, areasInForce,
  PLAIN_FOLDERS, UNCHANGING_KIND, MICRO_PATHS, QUIET_ROLES, SEEN_FIRST, FANOUT_MIN, MICRO_FILES, GROWN_FACTOR, GROWN_FLOOR, FORKS, GAPS,
  isPointerTool };
