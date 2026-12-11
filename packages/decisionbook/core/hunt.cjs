// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A bug hunt's answer (commands/bug-hunt-agent.md: LENS, MUTANT, FINDING, DROPPED, TREE and VERDICT lines) judged as its stop gate
// judges it before the agent may stop: each row's closed words, every finding verified (the command and what it printed, or blocked with
// what is missing), a product finding's input reachable (the code that passes it, or the entry that takes it) and proven live (its
// screenshot, or browser-none), a LENS line for every mandatory lens, every candidate ended in one row, the verdict matching the
// findings, the work's files untouched (the plan's own record and its evidence folder, the bug verbs', are not the work tree);
// and the hunt's ledger part and numbers: findings by kind and by the lens that found them, reproduced,
// blocked, dropped and why, product findings on an input no code passes (kept as test notes), false alarms caught, precision, mutants.
// The hunt runs on a plan that writes end-to-end tests (core/e2e): the answer's e2e rows (ASSERT, ORACLE, HOUSE) are judged with it,
// and an oracle not covered, a vacuous assertion or a broken house rule asks a fix.

const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { AT, AT_SOURCE, tallyOf, needsUnmet, fieldsNeed, findingFields, productRow, unreached } = require('./hunt.helpers.cjs');
const { saysWhy } = require('../contracts/bug.cjs');
const { e2eRow, e2eWhole } = require('./e2e.cjs');
const { bugNamed } = require('./unrecorded.cjs');
const { e2e: { foundBy: E2E_FOUND_BY } } = require('../contracts/method.json');

const KINDS = ['wrong-result', 'crash', 'security', 'data-loss', 'decision-contradicted', 'test-gap', 'flake'];
const CLASSES = ['product-bug', 'product-question', 'test-note', 'infra', 'code-hygiene', 'retraction'];
const FOUND_BY = ['runtime', 'edges', 'gates', 'neighbours', 'mutation', 'causal-contract', 'blast-radius', 'cross-process', 'dispatch-table',
  'parameter-scope', 'data-flow', 'consistency', 'decisions', 'refuter', 'final-pass'];
const ROLES = [...FOUND_BY, 'final-pass-dropped'];
// what found a finding: a lens's role, or where the writing of end-to-end tests found it (research, code-reading, live-run, ...)
const FOUND = [...new Set([...FOUND_BY, ...E2E_FOUND_BY])];
const WHY = ['not-reproduced', 'refuted', 'duplicate'];
const DROPPERS = ['control', 'self', 'refuter', 'final-pass'];
const MUTANTS = ['killed', 'survived', 'equivalent'];
const RUN = /\S.*=>\s*\S/u;
const BLOCKED = 'blocked:'; // a finding not run: this word, then why (contracts/bug saysWhy)
const REACH = new RegExp(`^(from:${AT_SOURCE}|cli:\\S.*|http:[A-Z]+\\s+/\\S*|none)$`, 'u');
const SHOT = /\bshot:\S+/u;
const NO_BROWSER = /\bbrowser-none\b/u;
// a row: its tag, a colon, its fields; read too behind a list mark (`- `, `1. `) and inside bold or backticks, as answers write lists
const LINE = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?[*_`]*(LENS|MUTANT|FINDING|DROPPED|TREE|VERDICT|ASSERT|ORACLE|HOUSE)[*_`]*\s*:[*_`]*\s*(.*?)[*_`\s]*$/u;
const LIMIT = 12;
// a row's fields part at each `|`; one inside a field (a shell pipe, `||`) is written `\|`
const PIPE = /(?<!\\)\|/u;
const UNREACHED = 'a product finding needs a reachable input: "from:<file:line>" of the code that passes such a value, or "cli:<command>" or '
  + '"http:<method> <path>" of the entry that takes it; a claim on data the code never writes is test-note or code-hygiene, never a product '
  + 'bug (left so, it is kept as a MINOR test-note)';

const UNKEPT_FIX = 'write each finding as a FINDING row that holds, or say VERDICT: PASS (a test note alone is a pass); a FIX said is '
  + 'never kept as a pass';

const blockedWhy = (verified) => String(verified ?? '').startsWith(BLOCKED) && saysWhy(String(verified).slice(BLOCKED.length));
const proven = (verified, proof) => (verified === 'reproduced' ? RUN.test(proof ?? '') : blockedWhy(verified));
const ended = (why, proof) => (why === 'duplicate' ? /[^\s|:]+:\d+/u.test(proof ?? '') : RUN.test(proof ?? ''));
// a product finding is proven live, wherever it is: it names its screenshot or browser-none (`f`: the row's fields)
const shown = (f) => !productRow(f) || SHOT.test(f[6]) || NO_BROWSER.test(f[6]);

// what a FINDING row's form lacks, before any proof is judged: its 9 fields, each closed word, its file:line, its reach, its input
const formUnmet = (c, f = findingFields(c)) => needsUnmet([fieldsNeed(9, c), [['IMPORTANT', 'MINOR'].includes(f[0]), 'IMPORTANT|MINOR'],
  [CLASSES.includes(f[1]), `a class of: ${CLASSES.join(', ')}`], [KINDS.includes(f[2]), `a kind of: ${KINDS.join(', ')}`],
  [AT.test(f[3]), 'a file:line'], [REACH.test(f[4]), '"from:<file:line>", "cli:<command>", "http:<method> <path>" or "none"'],
  [/->/u.test(f[5]), '"<input> -> <wrong output or crash>"'], [FOUND.includes(f[7]), `a found-by of: ${FOUND.join(', ')}`]]);

// what is wrong with one row, by its tag: [why, ...]; none: []
const CHECK = {
  LENS: ([role, how, n]) => needsUnmet([[ROLES.includes(role) && ['agent', 'self'].includes(how) && /^\d+$/u.test(n ?? ''),
    `"<role> | agent|self | <count>", a role of: ${ROLES.join(', ')}`]]),
  MUTANT: (c) => needsUnmet([[c.length === 3 && MUTANTS.includes(c[2]), '"<file:line> | <the change> | killed|survived|equivalent"']]),
  FINDING: (c) => [findingFields(c)].flatMap((f) => needsUnmet([ // its proof; its form is judged first (rowInto)
    [proven(f[8], f[6]), 'reproduced with "<command> => <what it printed>", or "blocked: <what is missing, 20 characters or more>"'],
    [shown(f), 'a product finding of end-to-end tests names its browser screenshot "shot:<path>" in its proof, or "browser-none" where '
      + 'this session has no browser tool']])),
  DROPPED: (c) => needsUnmet([fieldsNeed(7, c), [KINDS.includes(c[0]) && AT.test(c[1] ?? '') && FOUND.includes(c[3]),
    'a kind, a file:line and a found-by'], [WHY.includes(c[4]) && DROPPERS.includes(c[5]), `why one of ${WHY.join(', ')}, by one of ${DROPPERS.join(', ')}`],
  [ended(c[4], c[6]), '"<command> => <what it printed>", or the file:line of the finding it duplicates']]),
};

const KEEP = {
  LENS: (c, into) => into.lenses.push({ role: c[0], how: c[1], n: Number(c[2]) }),
  MUTANT: (c, into) => into.mutants.push(c[2]),
  // a product finding on an input no code passes stays a finding, as the MINOR test note it is
  FINDING: (c, into) => into.findings.push({ ...(unreached(c) ? { sev: 'MINOR', cls: 'test-note', moved: true } : { sev: c[0], cls: c[1] }),
    kind: c[2], at: c[3], by: c[7], verified: c[8] === 'reproduced' ? 'reproduced' : 'blocked', shot: SHOT.test(c[6]), blind: NO_BROWSER.test(c[6]),
    ...(bugNamed(c[6]) && { bug: bugNamed(c[6]) }) }),
  DROPPED: (c, into) => into.dropped.push({ kind: c[0], at: c[1], by: c[3], why: c[4], dropper: c[5] }),
  TREE: (c, into) => { into.tree = c[0]; },
  VERDICT: (c, into) => { into.said = c[0]; },
};

// the answer's rows, each kept by its tag or counted as a problem (a FINDING or DROPPED row that does not hold is unverified; a product
// finding on an input no code passes is a problem, and kept as a test note where it holds otherwise); `e2e`: the plan's end-to-end part
function answerRows(message, e2e) {
  const into = { lenses: [], mutants: [], findings: [], dropped: [], tree: null, said: null, problems: [], unverified: 0, lost: 0,
    asserts: [], uncovered: [], house: [] };
  String(message ?? '').split('\n').forEach((raw, i) => lineInto(into, raw, i, e2e));
  return into;
}
// one line of the answer (`i`: its index): an end-to-end row judged by core/e2e where the plan writes such tests (none: no answer of it),
// a row of the hunt's own kept or said; any other line is no answer
function lineInto(into, raw, i, e2e) {
  const [, tag, rest] = LINE.exec(raw) ?? [];
  if (!tag) return;
  const c = rest.split(PIPE).map((one) => one.trim().replace(/\\\|/gu, '|'));
  const e2eWrong = e2eRow(tag, c, into, e2e);
  if (e2eWrong?.length) into.problems.push(`line ${i + 1} ${tag}: ${e2eWrong.join('; ')}`);
  else if (!CHECK[tag]) KEEP[tag]?.(c, into);
  else if (!e2eWrong && !(tag === 'MUTANT' && c[0] === 'none')) rowInto(into, tag, c, i);
}
// one row of the answer (`i`: its index) kept by its tag where it holds, else a problem said; an unreached finding is both. A FINDING
// whose form did not read, unless it plainly says MINOR, is `lost`: what it found is not known, so the answer is no pass
function rowInto(into, tag, c, i) {
  const form = tag === 'FINDING' ? formUnmet(c) : [];
  const wrong = [...form, ...CHECK[tag](c)];
  const said = [...wrong, ...(tag === 'FINDING' && unreached(c) ? [UNREACHED] : [])];
  if (said.length) into.problems.push(`line ${i + 1} ${tag}: ${said.join('; ')}`);
  if (!wrong.length) KEEP[tag](c, into);
  else into.unverified += Number(tag === 'FINDING' || tag === 'DROPPED');
  into.lost += Number(form.length > 0 && c[0] !== 'MINOR');
}

// what the answer as a whole lacks: a mandatory lens, the closure of its candidates, a verdict that matches, the tree untouched
function wholeProblems(rows, mandatory, important, e2eFix) {
  const ran = new Set(rows.lenses.map((one) => one.role));
  const candidates = rows.lenses.reduce((n, one) => n + one.n, 0);
  // a lens's candidates end in its rows; a finding the writing of end-to-end tests found (research, code-reading, ...) was no candidate
  const endedRows = [...rows.findings, ...rows.dropped].filter((one) => FOUND_BY.includes(one.by)).length + rows.unverified;
  return [...mandatory.filter((role) => !ran.has(role)).map((role) => `no LENS line for the mandatory lens ${role}`),
    ...needsUnmet([[candidates === endedRows, `the LENS lines count ${candidates} candidates and the answer ends ${endedRows} as FINDING or DROPPED`],
      [['PASS', 'FIX'].includes(rows.said), 'no VERDICT: PASS|FIX line'],
      [!['PASS', 'FIX'].includes(rows.said) || (rows.said === 'FIX') === (important || e2eFix), `VERDICT ${rows.said}, and ${important ? 'an' : 'no'} `
        + `IMPORTANT reproduced finding stands${e2eFix ? `; ${WORDS.e2eFix}` : ''}${rows.said === 'FIX' ? `: ${UNKEPT_FIX}` : ''}`],
      [rows.tree === 'untouched', filled(WORDS.huntTree, { said: rows.tree ?? WORDS.huntTreeUnsaid })]])];
}

const dropsOf = (dropped) => {
  const why = tallyOf(dropped.map((one) => one.why));
  return { dropped_not_reproduced: why['not-reproduced'] ?? 0, dropped_refuted: why.refuted ?? 0, dropped_duplicate: why.duplicate ?? 0 };
};
const mutantsOf = (list) => {
  const said = tallyOf(list);
  return { mutants_killed: said.killed ?? 0, mutants_survived: said.survived ?? 0, mutants_equivalent: said.equivalent ?? 0 };
};

// the hunt's numbers: candidates, what was kept and dropped and why (a product finding on an input no code passes: its own number, beside
// precision, which counts it nowhere), false alarms caught, precision, mutants, findings by kind
function numbersOf(rows, kept) {
  const drops = dropsOf(rows.dropped);
  const standing = rows.findings.filter((one) => !one.moved);
  const checked = kept.length + drops.dropped_not_reproduced + drops.dropped_refuted;
  return { candidates: rows.lenses.reduce((n, one) => n + one.n, 0), reproduced: kept.length,
    blocked: standing.filter((one) => one.verified === 'blocked').length, ...drops, dropped_unreachable: rows.findings.length - standing.length,
    unverified: rows.unverified, false_alarms: rows.dropped.filter((one) => one.why !== 'duplicate' && one.dropper !== 'self').length,
    ...(checked && { precision: Math.round((100 * kept.length) / checked) }), lenses: rows.lenses.length,
    independent: Number(rows.lenses.length > 0 && rows.lenses.every((one) => one.how === 'agent')), shots: rows.findings.filter((one) => one.shot).length,
    ...mutantsOf(rows.mutants), ...Object.fromEntries(KINDS.map((kind) => [`kind_${kind.replace(/-/gu, '_')}`, kept.filter((one) => one.kind === kind).length])) };
}

// the product's own verdict: fix where a finding or the tests ask one, where a finding's row did not read (`lost`), and wherever the
// answer itself says FIX (its own FIX is never turned into a pass)
const huntVerdict = (fix, rows) => (fix || rows.lost || rows.said === 'FIX' ? 'fix' : 'pass');

/** The hunt's answer `message` judged (`mandatory`: the lens roles its base and the work's seams make mandatory; `e2e`: what a plan
 * that writes end-to-end tests holds the answer to, with `issued`: its findings that stand issued). -> { problems: [text],
 * more: problems past the first few, verdict: pass | fix (the product's own, from the rows that hold; fix too where a finding's row did
 * not read, and wherever the answer itself says FIX: its own FIX is never turned into a pass), hunt: its record part, n, codes } */
function huntRead(message, { mandatory = [], e2e, issued = [] }) {
  const rows = answerRows(message, e2e);
  const kept = rows.findings.filter((one) => one.verified === 'reproduced' && !one.moved);
  const tests = e2eWhole(rows, e2e);
  // a finding whose record is issued asks no fix of a plan that writes end-to-end tests: the product's fix is another plan's work
  const important = kept.some((one) => one.sev === 'IMPORTANT' && !issued.includes(one.bug));
  const fix = important || tests.fix;
  const problems = [...rows.problems, ...tests.problems, ...wholeProblems(rows, mandatory, important, tests.fix)];
  const n = numbersOf(rows, kept);
  const findings = rows.findings.map(({ sev, cls, kind, at, by, verified, bug }) => ({ sev, class: cls, kind, at, by, verified,
    ...(bug && { bug }) }));
  const hunt = { findings, dropped: rows.dropped, lenses: rows.lenses, killed: n.mutants_killed, survived: n.mutants_survived,
    equivalent: n.mutants_equivalent, unverified: rows.unverified, unreachable: n.dropped_unreachable, independent: n.independent,
    ...(tests.e2e && { e2e: tests.e2e }) };
  // which lens or stage found each finding kept, and each candidate dropped: its precision, lens by lens; and each finding a person would
  // see proven without a browser, the session having none
  const blind = rows.findings.filter((one) => one.blind).length;
  const codes = { ...Object.fromEntries(Object.entries(tallyOf(kept.map((one) => one.by))).map(([by, k]) => [`found-${by}`, k])),
    ...Object.fromEntries(Object.entries(tallyOf(rows.dropped.map((one) => one.by))).map(([by, k]) => [`drop-${by}`, k])),
    ...(blind && { 'hunt-browser-none': blind }) };
  return { problems: problems.slice(0, LIMIT), more: Math.max(0, problems.length - LIMIT), verdict: huntVerdict(fix, rows), hunt, n,
    codes };
}

module.exports = { huntRead };
