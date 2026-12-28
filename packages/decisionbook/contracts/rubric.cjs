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
  { id: 'sources', code: 'ready-source', floor: {} }, // each source its work must look in, asked only where there is one (core/looks raisesOf)
  { id: 'feature', code: 'ready-no-feature', floor: critical() }, // the primary feature it changes
  { id: 'plan', code: 'ready-no-plan', floor: all() }, // files or globs listed, none too broad
  { id: 'checks', code: 'ready-checks', floor: full(1, 2) }, // testable acceptance criteria
  { id: 'command', code: 'ready-no-command', floor: full(1) }, // a validation command
  { id: 'tasks', code: 'ready-tasks', floor: critical() }, // every criterion covered by a task, every task covers one
  { id: 'questions', code: 'ready-open-question', floor: all() }, // no open blocking question
  { id: 'replaces', code: 'ready-replace-unasked', floor: all() }, // a person's decision their words here change has their answer
  { id: 'danger', code: 'ready-danger-undecided', floor: all() }, // every danger zone has a decision
  { id: 'standards', code: 'ready-standard-undecided', floor: full(1) }, // two ways where a new file goes, asked once (judged at `ready`)
  { id: 'actors', code: 'ready-no-actor', floor: critical() },
  { id: 'edges', code: 'ready-edges', floor: critical(3) },
  { id: 'impact', code: 'ready-impact', floor: critical() }, // cross-feature impact covering each shared consumer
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
// first `.`, is named so, whole: `src/auth/token.ts` and `lib/billing.py` are, `src/orders/authToken.ts` is not. Read from the path alone;
// a repository's policy `risk` list stands in place of this one (ADR I-11).
const RISK_AREAS = ['auth', 'authn', 'authz', 'authentication', 'authorization', 'login', 'password', 'passwords', 'permission',
  'permissions', 'billing', 'payment', 'payments', 'payout', 'payouts', 'refund', 'refunds', 'invoice', 'invoices', 'subscription',
  'subscriptions', 'checkout', 'kyc'];
// A price path, where a wrong number is one someone pays: named so, whole, as a risk area is. A small fix there runs as normal work, with a
// check, unless its plan is of UNCHANGING_KIND, the one `kind` that changes nothing anyone sees (a rename)
const PAID_NAMES = ['cart', 'carts', 'basket', 'baskets', 'price', 'prices', 'pricing', 'tax', 'taxes', 'vat', 'fee', 'fees', 'tariff',
  'tariffs', 'surcharge', 'surcharges', 'discount', 'discounts', 'coupon', 'coupons', 'voucher', 'vouchers', 'total', 'totals', 'subtotal',
  'subtotals', 'currency', 'money'];
const UNCHANGING_KIND = 'refactor';
const MICRO_PATHS = [/(^|\/)(common|shared)(-[^/]+)?\//, /(^|\/)(bin|cmd|entrypoints?)\//, /(^|\/)(e2e|playwright|cypress)\//];
const UI_PATHS = [/(^|\/)([^/]*-)?(frontend|css)\//, /(^|\/)(ui|web|views?|pages|screens|styles?)\//,
  /\.(css|scss|sass|less|jsx|tsx|vue|html|cljs)$/];
// kit's file roles: a plan of them alone stays a small fix at any count, and none is a risk area
const QUIET_ROLES = ['test', 'fixture', 'docs'];
// What the person sees before a yes counts, though the level may leave it a small fix: a file whose path is named for config, a build,
// delivery, a database, access, money or deletion (`stems`: how a word of it starts, or two run together, `signIn`; `words`: a whole word,
// where a longer one is ordinary, `builder`), and a script. Wider than RISK_AREAS on purpose: here a word too many costs one question,
// there it makes work critical. It goes by the name alone. `testMarks`: what a test's name holds beside the name of its source file.
const SEEN_FIRST = Object.freeze({ endings: ['.sh', '.sql', '.rake', '.kts', '.gradle', '.groovy'], testMarks: ['test', 'tests', 'spec', 'it'],
  words: ['env', 'build', 'builds', 'versions', 'wsgi', 'asgi', 'script', 'scripts', 'ci', 'cd', 'ops', 'drop', 'token', 'tokens',
    'session', 'sessions', 'sso', 'jwt', 'acl', 'rbac', 'csrf', 'roles', 'keys', 'pay'],
  stems: ['config', 'setting', 'environment', 'gulp', 'webpack', 'rake', 'install', 'preinstall', 'postinstall', 'seed', 'deploy',
    'releas', 'publish', 'infra', 'terraform', 'pulumi', 'docker', 'migrat', 'secur', 'crypt', 'encrypt', 'decrypt', 'cipher', 'vault',
    'secret', 'credential', 'oauth', 'apikey', 'authent', 'authoriz', 'authoris', 'signin', 'signup', 'passw', 'admin', 'gdpr',
    'privacy', 'paym', 'paypal', 'payroll', 'stripe', 'wallet', 'refund', 'invoic', 'delet', 'eras', 'purg', 'wipe', 'destroy',
    'truncat', 'remov', 'cleanup'] });
const FANOUT_MIN = 3; // shared consumers outside the plan's own plan that make normal work critical, unless waived
const MICRO_FILES = 2;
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

module.exports = { LEVELS, E2E_ROW_IDS, higher, RUBRIC, levelRows, isDangerPath, HARD_PATHS, RISK_AREAS, PAID_NAMES, UNCHANGING_KIND,
  MICRO_PATHS, UI_PATHS, QUIET_ROLES, SEEN_FIRST, FANOUT_MIN, MICRO_FILES, GROWN_FACTOR, GROWN_FLOOR, FORKS, GAPS, isPointerTool };
