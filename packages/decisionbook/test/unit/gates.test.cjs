// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The finding gates as pure judges: a finding names its record, none open untried (and the ask after three refusals), the files of a
// reproduced finding on disk as kept, an issue for a bug before and after it opens, none left open at close; the capture runner's
// answer; a finding's numbers; a test kept red as a known failure of an issued finding.
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { text: { shell: { writtenBy } } } = require('@atlasbound/kit');
const assert = require('node:assert/strict');
const { bugNamed, findingsUnkept, unrecordedAtClose, untried, untriedSaid, heldAgain, ASKS, unevidenced, unsettled
} = require('../../core/findinggates.cjs');
const { isBugId, bugIdsIn, saysWhy } = require('../../contracts/bug.cjs');
const { citedPlace } = require('../../base/words.cjs');
const { bugHunt, e2e: e2eRows } = require('../../contracts/method.json');
const { planIdOf } = require('../../core/id.cjs');
const { foldPlan } = require('../../core/fold.cjs');
const { webOf, openPlan } = require('../../core/web.cjs');
const { bugIdOf } = require('../../core/bug.cjs');
const { rawIssue, issueOpenedBy, unchecked } = require('../../core/issuegate.cjs');
const { knownUnsettled } = require('../../core/knownred.cjs');
const { huntRead } = require('../../core/hunt.cjs');
const { shotSteps } = require('../../core/capture.cjs');
const { runnerRead, runRead, findingsNamed, MODEL } = require('../../core/screen.cjs');
const { keptCodes, evidenceNumbers, triedNumbers } = require('../../core/bugcount.cjs');
const { evidenceRow, bugProven, evidenceCounted } = require('../../core/evidence.cjs');
const { bound } = require('../../contracts/shapes.cjs');

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000, 7)]);
const LOG = Buffer.from('GET /cart 200 {"total": 10} where the two items cost 5 and 7\n');
const bugOf = (over = {}) => ({ id: 'bug-1a2b3', title: 'The cart total is wrong', class: 'product-bug', found_by: 'live-run', surface: 'screen',
  steps: [{ text: 'open the cart', evidence: ['total.png'] }], expected: '12', actual: '10', outcome: { state: 'open' }, evidence: [],
  found: '2026-12-10T10:00:00.000Z', ...over });
const proven = () => bugOf({ verified: { how: 'browser', result: 'reproduced', at: 'x' },
  evidence: [{ ...evidenceRow({ bug: 'bug-1a2b3', file: 'total.png', kind: 'screen', step: 1, bytes: PNG }), runner: true },
    evidenceRow({ bug: 'bug-1a2b3', file: 'cart.log', kind: 'in-app', bytes: LOG })] });

test('a finding names its record by bug:<id>; one with none, or with an id the plan does not keep, is named', () => {
  assert.equal(bugNamed('node x => 10 bug:bug-1a2b3 shot:/s/1.png'), 'bug-1a2b3');
  assert.equal(bugNamed('node x => 10 nobug:bug-1a2b3'), null);
  const known = new Set(['bug-1a2b3']);
  assert.deepEqual(findingsUnkept([{ at: 'a.js:1', bug: 'bug-1a2b3' }], known, 'p'), []);
  const said = findingsUnkept([{ at: 'a.js:1' }, { at: 'b.js:2', bug: 'bug-99999' }], known, 'p');
  assert.equal(said.length, 2);
  assert.match(said[0], /^a\.js:1: a FINDING with no bug record/u);
  assert.match(said[1], /bug:bug-99999 is no finding this plan keeps/u);
  const view = { reviews: [{ hunt: { findings: [{ at: 'a.js:1' }, { at: 'b.js:2', bug: 'bug-1a2b3' }] } }, { hunt: null }] };
  assert.equal(unrecordedAtClose(view, known).length, 1, 'the close reads every hunt pass');
});

test('an open finding with no try holds every end; after three refusals only a message asking the person about each goes on', () => {
  const found = [{ plan: 'p', bug: bugOf() }, { plan: 'p', bug: bugOf({ id: 'bug-00001', outcome: { state: 'blocked', blocked_on: 'x'.repeat(20) } }) },
    { plan: 'p', bug: bugOf({ id: 'bug-00002', verified: { result: 'reproduced' } }) }];
  assert.deepEqual(untried(found).map(({ bug }) => bug.id), ['bug-1a2b3'], 'blocked and tried ones are not untried');
  assert.equal(ASKS, 3);
  assert.equal(heldAgain(2, ['bug-1a2b3'], 'anything').code, null, 'below three: the gate\'s own refusal');
  assert.equal(heldAgain(3, ['bug-1a2b3'], 'I will look at it later.').code, 'finding-ask-person');
  assert.equal(heldAgain(3, ['bug-1a2b3'], 'Should I drop bug-1a2b3 or open its issue?').code, 'finding-asked');
  assert.equal(heldAgain(3, ['bug-1a2b3'], 'Should I drop bug-1a2b3-2 or not?').code, 'finding-ask-person', 'another id is not this one');
  assert.equal(heldAgain(4, ['bug-1a2b3'], 'What now for bug-1a2b3? I stop here.').code, 'finding-ask-person', 'it ends on the question');
  assert.equal(heldAgain(3, [], 'Anything?').code, 'finding-ask-person', 'no id named (a plan that does not read): never asked past');
});

test('a reproduced finding holds with its files on disk as kept; a changed, missing or stub file, or an unread plan, is named', () => {
  const ok = [{ plan: 'p', bug: proven() }];
  const said = (...asked) => unevidenced(...asked).said;
  assert.deepEqual(unevidenced(ok, [], () => ({ 'total.png': PNG, 'cart.log': LOG })), { ids: [], said: [] });
  assert.match(said(ok, [], () => ({ 'total.png': Buffer.concat([PNG, Buffer.from('x')]), 'cart.log': LOG })).join(), /total\.png: changed/u);
  assert.match(said(ok, [], () => ({ 'total.png': PNG, 'cart.log': null })).join(), /cart\.log: not on disk/u);
  assert.deepEqual(said([], [{ id: 'q', why: 'q does not read' }], () => ({})), ['q does not read']);
  assert.deepEqual(said([{ plan: 'p', bug: bugOf() }], [], () => ({})), [], 'an untried finding is G2\'s, not G3\'s');
});

test('each gate hands the ids its ask names beside its words: the findings, and the plans that do not read', () => {
  assert.deepEqual(untriedSaid([{ plan: 'p', bug: bugOf() }]).ids, ['bug-1a2b3']);
  assert.deepEqual(untriedSaid([]), { ids: [], said: [] }, 'none untried: no words, not even what to do next');
  assert.deepEqual(unevidenced([{ plan: 'p', bug: proven() }], [{ id: 'q', why: 'q does not read' }], () => ({})).ids, ['q', 'bug-1a2b3']);
  assert.deepEqual(unchecked([{ plan: 'p', bug: proven() }], [{ bug: 'bug-1a2b3', number: 7 }], { subagent: false }).ids, ['bug-1a2b3']);
});

// what kit's shell reading says a command line runs: the gate reads these, never the line's text
const ranBy = (command) => writtenBy(command).commands;

test('a screenshot of a bug a person sees counts only from the screen runner\'s run: its line carries the mark', () => {
  const files = () => ({ 'total.png': PNG, 'cart.log': LOG });
  const own = (over = {}) => ({ ...proven(), ...over, evidence: proven().evidence.map((row) => ({ ...row, runner: undefined })) });
  assert.match(unevidenced([{ plan: 'p', bug: own() }], [], files).said.join('\n'),
    /^bug-1a2b3: total\.png: a screenshot no screen runner's run took: start the agent decisionbook-screen-runner with BUG: bug-1a2b3 on its first line/u);
  assert.deepEqual(unevidenced([{ plan: 'p', bug: own() }], [], files, { atCapture: true }).said, [], 'at the runner\'s own end no mark is asked: its stop writes it');
  assert.deepEqual(bugProven(own(), files(), true).problems, [], 'the try itself asks none: the runner verifies before it ends');
  assert.equal(bugProven(own(), files()).holds, false);
  assert.equal(evidenceRow({ bug: 'bug-1a2b3', file: 'total.png', kind: 'screen', step: 1, by: 'decisionbook-screen-runner', bytes: PNG }).runner,
    undefined, 'the line the verb writes never carries it');
  const line = evidenceRow({ bug: 'bug-1a2b3', file: 'total.png', kind: 'screen', step: 1, bytes: PNG });
  assert.deepEqual([bound.problems('evidence', { ...line, runner: true }).length, bound.problems('evidence', { ...line, runner: 'yes' }).length], [0, 1],
    'the mark is a field of the evidence shape: true or absent');
  // the recovery under another name: the runner's own shot carries the finding, the session's earlier one counts nowhere, on disk or not
  const both = { ...own(), evidence: [...own().evidence, { ...evidenceRow({ bug: 'bug-1a2b3', file: 'runner.png', kind: 'screen', bytes: PNG }), runner: true }] };
  assert.deepEqual(bugProven(both, { 'runner.png': PNG, 'cart.log': LOG, 'total.png': null }).problems, [], 'no problem of its own');
  assert.deepEqual(evidenceCounted(both).map((one) => one.file), ['cart.log', 'runner.png']);
  assert.deepEqual(evidenceCounted(own()).map((one) => one.file), ['cart.log']);
  assert.equal(unevidenced([{ plan: 'p', bug: own() }], [], files).said.length, 1, 'with none that counts: the one sentence, nothing beside it');
  // the same file where a run took it that this machine could not read (its sha256 is that run's): the cause is said, not "no run took it"
  const unread = bugProven(own(), files(), false, [own().evidence[0].sha256]).problems.join('\n');
  assert.match(unread, /^total\.png: the screen runner's own run took it, but this machine cannot read that run[^\n]*starting the runner again changes nothing/u);
  assert.match(unevidenced([{ plan: 'p', bug: own() }], [], files, { unread: [own().evidence[0].sha256] }).said.join(), /cannot read that run/u);
  assert.doesNotMatch(bugProven(own(), files(), false, ['f'.repeat(64)]).problems.join(), /cannot read that run/u, 'another file\'s bytes: not this cause');
  const quiet = own({ surface: 'none', unseen: 'only the nightly export holds the total' });
  assert.equal(evidenceCounted(quiet).length, quiet.evidence.length, 'every line of a bug with no screen counts');
  assert.deepEqual(bugProven({ ...quiet, evidence: [...quiet.evidence, evidenceRow({ bug: 'bug-1a2b3', file: 'x.log', kind: 'log', bytes: LOG })] },
    { ...files(), 'x.log': LOG }).problems, [], 'a bug with no screen is untouched');
});

test('a raw issue for a bug waits for the skill and opens only from a finding\'s built body', () => {
  const known = () => new Set(['bug-1a2b3']);
  const built = 'gh issue create --title \'x\' --body-file .decisionbook/bugs/bug-1a2b3.md --label bug';
  assert.equal(rawIssue(ranBy('gh issue list --label bug'), { loaded: [], known }), null);
  assert.equal(rawIssue(ranBy('gh issue create --title docs --label docs'), { loaded: [], known }), null, 'an issue that is no bug');
  assert.equal(rawIssue(ranBy(built), { loaded: [], known }).code, 'issue-skill-unloaded');
  assert.equal(rawIssue(ranBy('gh issue create -t x -b "it breaks" -l bug'), { loaded: ['decisionbook-issue'], known }).code, 'issue-unrecorded');
  assert.equal(rawIssue(ranBy(built.replace('bug-1a2b3.md', 'bug-99999.md')), { loaded: ['decisionbook-issue'], known }).code, 'issue-unrecorded');
  assert.equal(rawIssue(ranBy(built), { loaded: ['decisionbook-issue'], known }).code, null);
  assert.equal(rawIssue(ranBy(`${built} && gh issue new -t y -l bug`), { loaded: ['decisionbook-issue'], known }).code, 'issue-unrecorded',
    'every issue for a bug a line opens is held to a built body, not only its first');
});

test('the label and the body file are read as the options\' own words; a word an option takes is never an option', () => {
  const code = (command) => rawIssue(ranBy(command), { loaded: [], known: () => new Set() })?.code ?? null;
  for (const labelled of ['--label bug', '--label=bug', '-l bug', '-l=bug', '-lbug', '--label ui,bug', '-l "bug, ui"', '-l ui -l bug']) {
    assert.equal(code(`gh issue create -t x ${labelled}`), 'issue-skill-unloaded', labelled);
  }
  for (const other of ['--label bugs', '--label debug', '-l "$KIND"', '--body "--label bug"', '-t "-l bug"', '-m bug', '--assignee bug']) {
    assert.equal(code(`gh issue create -t x ${other}`), null, other);
  }
  for (const body of ['-F .decisionbook/bugs/bug-1a2b3.md', '--body-file=/work/shop/.decisionbook/bugs/bug-1a2b3-2.md', '-F./.decisionbook/bugs/bug-1a2b3.md']) {
    assert.equal(code(`gh issue create -t x ${body}`), 'issue-skill-unloaded', body);
  }
  for (const body of ['-F notes/bugs/bug-1a2b3.md', '-F .decisionbook/bugs/notes.md', '-F .decisionbook/bugs/bug-1a2b3.md.bak', '-F "$BODY"']) {
    assert.equal(code(`gh issue create -t x ${body}`), null, body);
  }
});

test('the issue opened is kept; until its finding is issued by its check the end waits; a waiver inside an agent never stands', () => {
  const command = 'gh issue create --title \'x\' --body-file .decisionbook/bugs/bug-1a2b3.md --label bug';
  assert.deepEqual(issueOpenedBy(ranBy(command), 'https://github.com/o/r/issues/7\n'), { bug: 'bug-1a2b3', number: 7 });
  assert.deepEqual(issueOpenedBy(ranBy(command), 'see https://github.com/o/r/issues/3\nhttps://github.com/o/r/issues/70\n'), { bug: 'bug-1a2b3', number: 70 },
    'the last address printed');
  assert.equal(issueOpenedBy(ranBy(command), 'error: not found'), null);
  assert.equal(issueOpenedBy(ranBy('gh issue create -t x -l bug'), 'https://github.com/o/r/issues/7\n'), null, 'no built body: no finding to keep it on');
  const opened = [{ bug: 'bug-1a2b3', number: 7 }];
  const said = (...asked) => unchecked(...asked).said;
  assert.equal(said([{ plan: 'p', bug: proven() }], opened, { subagent: false }).length, 1);
  const issued = proven();
  issued.outcome = { state: 'issued', issue: '#7' };
  assert.deepEqual(unchecked([{ plan: 'p', bug: issued }], opened, { subagent: false }), { ids: [], said: [] });
  assert.deepEqual(said([{ plan: 'p', bug: issued }], [{ bug: 'bug-1a2b3', number: 6 }, ...opened], { subagent: false }), [], 'only its newest issue counts');
  assert.match(said([{ plan: 'p', bug: issued }], [...opened, { bug: 'bug-1a2b3', number: 8 }], { subagent: false }).join(), /^issue #8 of bug-1a2b3/u);
  assert.deepEqual(said([], opened, { subagent: false }), [], 'a finding the caller does not hand holds nothing: nothing here to check');
  const waived = { ...issued, outcome: { ...issued.outcome, waived: 'I changed #7 by hand, the steps are mine' }, at: '2026-12-10T11:00:00.000Z' };
  assert.deepEqual(said([{ plan: 'p', bug: waived }], opened, { subagent: false }), [], 'the person\'s waiver in the main chat stands');
  assert.match(said([{ plan: 'p', bug: waived }], opened, { subagent: true, since: '2026-12-10T10:30:00.000Z' }).join(), /never inside a subagent/u);
  assert.deepEqual(said([{ plan: 'p', bug: waived }], opened, { subagent: true, since: '2026-12-10T11:30:00.000Z' }), [],
    'a waiver from before the agent started is the main chat\'s');
});

test('a close leaves no finding open: issued, dropped, blocked, a duplicate or decided by the person', () => {
  const person = { key: 'finding.bug-1a2b3', value: 'later', saidBy: 'Amy', source: 'chat' };
  const ai = { key: 'finding.bug-1a2b3', value: 'later', proposed: true };
  assert.equal(unsettled([bugOf()], { decisions: [] }).length, 1);
  assert.equal(unsettled([proven()], { decisions: [] }).length, 1, 'reproduced and not issued is still open');
  assert.equal(unsettled([bugOf()], { decisions: [ai] }).length, 1, 'an AI\'s proposal decides nothing');
  assert.deepEqual(unsettled([bugOf()], { decisions: [person] }), []);
  assert.equal(unsettled([bugOf()], { decisions: [{ ...person, state: 'superseded' }] }).length, 1, 'one another decision replaced since settles nothing');
  assert.deepEqual(unsettled([bugOf()], { decisions: [{ ...person, state: 'superseded' }, { ...person, state: 'active' }] }), [], 'the one that stands does');
  assert.deepEqual(unsettled(['dropped', 'blocked', 'duplicate', 'issued'].map((state) => bugOf({ outcome: { state } })), { decisions: [] }), []);
});

test('capture: the steps say the HUD as the switch sets it, and who captures a screen', () => {
  const on = shotSteps(bugOf(), { hud: true, script: '/pkg/hud/hud.js' });
  assert.match(on.join('\n'), /the text of \/pkg\/hud\/hud\.js[\s\S]*lint\(\)[\s\S]*--kind screen[\s\S]*--kind in-app[\s\S]*bug verify bug-1a2b3/u);
  assert.match(on.at(-1), /^a screen is captured by the screen runner alone \(the agent decisionbook-screen-runner, on Haiku, one capture per launch/u);
  assert.doesNotMatch(shotSteps(bugOf(), { hud: false, script: 'x' }).join('\n'), /evaluate/u, 'HUD off: no script, a plain screenshot');
  assert.match(shotSteps(bugOf({ surface: 'none' }), { hud: true, script: 'x' }).join('\n'), /--kind log\|trace\|repl\|response/u);
});

const runnerAnswer = (over = {}) => JSON.stringify({ capture: 'bug-1a2b3', pass: false, checks: [{ name: 'the total', pass: false, evidence: 'says 10' }],
  console_errors: [], http_errors: [], shots: ['shots/total.png'], script_path: 'shots/total.cjs', hud: 'hud:on lint:ok', verify: 'reproduced',
  notes: 'the total says 10', ...over });

test('the screen runner\'s answer is one small JSON object of one capture: any other form is said, and nothing else is judged', () => {
  const tried = { 'bug-1a2b3': 'reproduced' };
  const good = runnerRead(runnerAnswer(), tried);
  assert.deepEqual([good.form, good.lint, good.problems, good.shots, good.end], [[], [], [], ['shots/total.png'], 'done']);
  assert.deepEqual(runnerRead(`\`\`\`json\n${runnerAnswer()}\n\`\`\``, tried).form, [], 'a code fence around it is no other text');
  for (const other of ['done', `Here it is:\n${runnerAnswer()}`, `${runnerAnswer()}\n${runnerAnswer({ capture: 'proof' })}`, runnerAnswer({ pass: 'yes' }),
    JSON.stringify(JSON.parse(runnerAnswer()), null, 1).replace('{', `{${'\n'.repeat(40)}`)]) {
    assert.match(runnerRead(other, tried).form.join(), /^the answer is not one JSON object of at most 40 lines/u, other.slice(0, 30));
  }
  for (const two of [['bug-1a2b3', 'bug-00001'], ['proof', 'bug-1a2b3'], '', undefined]) {
    assert.match(runnerRead(runnerAnswer({ capture: two }), tried).form.join(), /^one capture per launch/u, `capture ${JSON.stringify(two)}`);
  }
  assert.deepEqual(findingsNamed(runnerAnswer()), ['bug-1a2b3']);
  assert.deepEqual([findingsNamed(runnerAnswer({ capture: 'proof' })), findingsNamed('done')], [[], []], 'a proof, and no answer, name no finding');
});

test('the screen runner never says pass beside an error: a console error, an HTTP status of 400 or more, a failed check', () => {
  const proof = (over) => runnerRead(runnerAnswer({ capture: 'proof', pass: true, checks: [{ name: 'footer', pass: true, evidence: '2026' }], ...over }), {});
  assert.deepEqual([proof({}).form, proof({}).pass, proof({}).proof], [[], true, true]);
  for (const seen of [{ console_errors: ['TypeError: x is undefined'] }, { http_errors: ['500 GET /cart'] },
    { checks: [{ name: 'footer', pass: false, evidence: 'no footer' }] }]) {
    assert.match(proof(seen).form.join(), /^pass is true beside 1 errors or failed checks/u, Object.keys(seen)[0]);
    assert.deepEqual(proof({ ...seen, pass: false }).form, [], 'said as seen, it reads');
  }
  for (const end of ['blocked', 'uncertain']) assert.deepEqual([proof({ end }).pass, proof({ end }).end], [false, end], 'never a pass where it ended so');
  assert.equal(proof({ end: 'tired' }).end, 'done', 'any other word is no end of its own');
});

test('a finding\'s capture: its verify is the result its record holds; which file a shot is, the answer never settles', () => {
  const tried = { 'bug-1a2b3': 'reproduced' };
  const read = (over, held = tried) => runnerRead(runnerAnswer(over), held);
  assert.match(read({}, {}).problems.join(), /bug-1a2b3: verify says reproduced and its record holds no try/u);
  // a finding that could not be captured owes no file: its verify alone ends the run once the record holds that result
  assert.deepEqual(read({ shots: [], verify: 'not-run' }, { 'bug-1a2b3': 'not-run' }).problems, []);
  assert.deepEqual(read({ shots: [], verify: 'not-reproduced' }, { 'bug-1a2b3': 'not-reproduced' }).problems, []);
  assert.match(read({ shots: [], verify: 'not-run' }).problems.join(), /verify says not-run and its record holds reproduced/u);
  assert.match(read({ shots: [] }).problems.join(), /no file in shots: a reproduced finding names the screenshot this run took, at the path it was handed/u);
  assert.match(read({ verify: undefined }).problems.join(), /no verify: run atlasbound decisionbook bug verify bug-1a2b3/u);
  assert.deepEqual(read({ shots: ['any/name/at-all.png'] }).problems, [], 'a name in the answer is judged by no one here: the stop reads the run\'s own path');
});

test('the HUD\'s rule reads the repository\'s switch: on, a capture states a passed lint; off, a drawn HUD is still linted', () => {
  const tried = { 'bug-1a2b3': 'reproduced' };
  const lint = (hud, on = true) => runnerRead(runnerAnswer({ hud }), tried, on).lint;
  assert.deepEqual(lint('hud:on lint:ok'), []);
  for (const failed of ['hud:on lint:overlaps=1', 'hud:on lint:ok:false', 'hud:on lint:ok=false (overlaps 1)', 'hud:on lint:ok false']) {
    assert.match(lint(failed).join(), /^bug-1a2b3: shots\/total\.png: the HUD lint did not pass/u, `${failed}: only the exact field passes`);
    assert.equal(lint(failed, false).length, 1, `${failed}: with the switch off too`);
  }
  assert.match(lint(undefined).join(), /^bug-1a2b3: the HUD is on in this repository and this answer says no hud: put the HUD into the page, pass its lint/u);
  assert.match(lint('hud:off').join(), /this answer says hud:off: /u, 'only the person turns the HUD off');
  assert.deepEqual([lint('hud:off', false), lint(undefined, false)], [[], []], 'the switch off: a plain screenshot');
  assert.deepEqual(runnerRead(runnerAnswer({ hud: undefined, shots: [], verify: 'not-run' }), { 'bug-1a2b3': 'not-run' }).lint, [], 'no shot, nothing to lint');
  assert.deepEqual(runnerRead(runnerAnswer({ capture: 'proof', hud: undefined }), {}).lint, [], 'a proof takes no HUD');
});

test('the screen runner\'s own run is read for its model family alone: one no row names, or of no family, is not judged', () => {
  const turn = (model, calls = []) => ({ model, tools: calls.map(([name, input]) => ({ name, input })) });
  assert.equal(MODEL, 'haiku', 'the runner\'s own model');
  assert.deepEqual(runRead([]), { read: false, family: 'unread', judged: false }, 'no row read: nothing is known');
  assert.deepEqual(runRead([turn('claude-haiku-5-5', [['Bash', { command: 'node shots/proof.cjs' }], ['mcp__playwright__browser_take_screenshot', {}]])]),
    { read: true, family: 'haiku', judged: true }, 'what it called says nothing of a screenshot: that is read at its own path');
  assert.equal(runRead([turn('claude-sonnet-5-5'), turn('claude-opus-5-5')]).family, 'opus', 'its newest row names it');
  assert.deepEqual(runRead([turn('some-other-model')]), { read: true, family: 'unread', judged: false }, 'a model of no known family is not guessed');
});

test('numbers: a finding\'s class, what found it, minutes to its first evidence and to its result, its bytes; counts only', () => {
  assert.deepEqual(keptCodes(bugOf()), { 'bug-class-product-bug': 1, 'bug-found-live-run': 1, 'bug-surface-screen': 1 });
  const row = evidenceRow({ bug: 'bug-1a2b3', file: 'total.png', kind: 'screen', bytes: PNG });
  assert.deepEqual(evidenceNumbers(bugOf(), row, '2026-12-10T10:07:00.000Z'),
    { n: { bytes: PNG.length, minutes_to_evidence: 7 }, codes: { 'evidence-kind-screen': 1 } });
  assert.deepEqual(evidenceNumbers(proven(), row, '2026-12-10T10:07:00.000Z').n, { bytes: PNG.length }, 'only the first file times it');
  assert.deepEqual(triedNumbers(proven(), '2026-12-10T10:12:00.000Z'), { evidence_files: 2, evidence_bytes: PNG.length + LOG.length, minutes_to_result: 12 });
});

test('a test kept red counts only marked the house\'s way on a line naming a finding that stands issued; every other is named', () => {
  const rule = { answer: 'the runner\'s own `test.fixme(` or `{ todo:` with the finding in the title', source: 'e2e/login.spec.ts:2' };
  const row = (line, text) => ({ file: 'e2e/cart.spec.ts', line, text });
  const rows = [row(1, 'test(\'a viewer sees the total\', async () => {'), row(7, 'test.fixme(\'bug-1a2b3: the discount is not taken off\', async () => {'),
    row(12, 'test(\'the total has two decimals\', { todo: \'bug-00002 and bug-1a2b3\' }, async () => {')];
  const issued = (id) => (id === 'bug-1a2b3' ? null : 'is open, not issued');
  assert.deepEqual(knownUnsettled(rows.slice(0, 2), rule, issued), [], 'a marked test of an issued finding counts');
  assert.deepEqual(knownUnsettled(rows.slice(0, 1), null, issued), [], 'no mark and no finding named: nothing to judge');
  // a test skipped the runner's own way counts as a mark with no rule read, and whatever the rule spells: never a silent pass
  for (const line of ['test.skip(\'the total adds every item\', async () => {})', 'test.describe.skip(\'totals\', () => {', 'it.todo(\'adds every item\')',
    'test(\'the total\', { skip: true }, async () => {', '  test.fail();']) {
    assert.match(knownUnsettled([row(9, line)], null, issued)[0], /:9 marks a known failure \([^)]+\) and names no finding/u, line);
    assert.match(knownUnsettled([row(9, line)], rule, issued)[0], /:9 marks a known failure/u, `${line}, the rule read`);
  }
  const [unissued] = knownUnsettled(rows, rule, issued);
  assert.match(unissued, /^e2e\/cart\.spec\.ts:12: bug-00002 is open, not issued: a test stays red only for a finding of this plan/u);
  assert.equal(knownUnsettled(rows, rule, issued).length, 1, 'only the finding that does not stand is named');
  assert.match(knownUnsettled([row(3, 'test.fixme(\'flaky on CI\', async () => {')], rule, issued)[0],
    /^e2e\/cart\.spec\.ts:3 marks a known failure \(test\.fixme\(\) and names no finding/u);
  assert.deepEqual(knownUnsettled([row(4, 'test.skip(\'bug-1a2b3: the discount\', async () => {')], rule, issued), [],
    'the runner\'s own skip for an issued finding counts; whether it is the house\'s way the hunt\'s HOUSE row judges');
  assert.match(knownUnsettled([row(4, '// see bug-1a2b3 for the discount')], rule, issued)[0],
    /^e2e\/cart\.spec\.ts:4 names bug-1a2b3 on a line with no mark of the house \(test\.fixme\(, \{ todo:/u);
  assert.match(knownUnsettled(rows.slice(1, 2), null, issued)[0],
    /^e2e\/cart\.spec\.ts:7 names bug-1a2b3 in a test, and how this repository marks a known failure was never read[^\n]*house\.known-failure/u);
  assert.match(knownUnsettled(rows.slice(1, 2), rule, () => 'is no finding of this plan')[0], /bug-1a2b3 is no finding of this plan/u);
  assert.match(knownUnsettled(rows.slice(1, 2), { answer: 'skipped tests are marked' }, issued)[0], /was never read[^\n]*the mark between backticks/u,
    'a rule that spells no mark between backticks names none');
});

test('a mark is the runner\'s call or option, read by its tokens: an assertion, a fixture\'s key, a longer name are none', () => {
  const issued = () => null;
  const said = (text, rule = null) => knownUnsettled([{ file: 'e2e/cart.spec.js', line: 3, text }], rule, issued);
  for (const text of ['    assert.fail(\'the cart must refuse an empty basket\');', '    await expect.fail(\'unreachable\');', 't.fail(\'x\')', 'done.fail(err)',
    'todo: buy milk   # a fixture row of the app under test', 'const row = { todo: \'buy milk\', skip: 0 };', 'submit.skip(1)', 'obj.xit(1)', 'testing.skip()',
    'benchmark.skipper()', 'mytest.skip(\'x\')', 'await page.test.skip()', 'run({ skip: true })', '@Ignored', 'test.only(\'the total\', () => {})']) {
    assert.deepEqual(said(text), [], text);
  }
  for (const [text, mark] of [['test.skip(\'x\', () => {})', 'test.skip('], ['test.describe.skip(\'x\', () => {', 'test.describe.skip('],
    ['suite.skip(\'x\')', 'suite.skip('], ['context.skip(\'x\')', 'context.skip('], ['specify.skip(\'x\')', 'specify.skip('], ['it.failing(\'x\')', 'it.failing('],
    ['test.fails(\'x\')', 'test.fails('], ['xtest(\'x\')', 'xtest('], ['xdescribe(\'x\')', 'xdescribe('], ['  pending(\'later\')', 'pending('],
    ['test(\'x\', { skip: \'slow\' }, () => {})', 'skip:'], ['@skip', '@skip'], ['@skipIf(os.name == "nt")', '@skipIf'], ['  @Ignore', '@Ignore'],
    ['@pytest.mark.skip(reason="x")', 'mark.skip'], ['  t.Skip("x")', 't.Skip'], ['#[ignore]', '#[ignore]'], ['  t.skip(\'not on this runner\');', 't.skip'], ['t.todo()', 't.todo'], ['fixture.skip`cart`', 'fixture.skip`'], ['QUnit.skip(\'x\', () => {})', 'QUnit.skip(']]) {
    assert.ok((said(text)[0] ?? '').includes(`:3 marks a known failure (${mark}) and names no finding`), text);
  }
  const house = { answer: 'a known failure is `known(` here' };
  assert.deepEqual(said('unknown(\'cart\')', house), [], 'the house\'s letters inside a longer name are no mark');
  assert.match(said('  known(\'cart\')', house)[0], /marks a known failure \(known\(\)/u);
});

test('a finding\'s id, the length of a why and a file:line each have one owner that every reader asks', () => {
  assert.deepEqual(['bug-1a2b3', 'bug-1a2b3-12', 'bug-1a2b', 'bug-1A2B3', 'bug-1a2b3-', 'xbug-1a2b3'].map(isBugId), [true, true, false, false, false, false]);
  assert.deepEqual(bugIdsIn('bug-1a2b3, then bug-00002-2 (and bug-1a2b3 again); notabug-1a2b3 bug-1a2b3-x'), ['bug-1a2b3', 'bug-00002-2']);
  assert.equal(bugNamed('curl /cart => 10 bug:bug-1a2b3, kept'), 'bug-1a2b3', 'a sign after the id ends it');
  assert.deepEqual([saysWhy('x'.repeat(20)), saysWhy(`  ${'x'.repeat(19)}  `), saysWhy(`the price list\n${'x'.repeat(10)}`), saysWhy(null)],
    [true, false, true, false], 'twenty characters, the blanks at its ends aside; a line break inside is no end');
  assert.deepEqual(['e2e/cart.spec.ts:12', 'C:/work/e2e/cart.spec.ts:12-14', 'e2e/my cart.spec.ts:3', 'e2e/cart.spec.ts', 'e2e/cart.spec.ts:', 'ab:b.ts:1', 'a.ts:x']
    .map((at) => citedPlace(at)?.line ?? null), [12, 12, 3, null, null, null, null]);
});

test('an id already taken is numbered from two on, a plan\'s and a finding\'s alike', () => {
  const now = '2026-11-02T06:00:00.000Z';
  for (const idOf of [planIdOf, bugIdOf]) {
    const taken = [];
    for (let i = 0; i < 3; i += 1) taken.push(idOf('Fee', now, (id) => taken.includes(id)));
    assert.deepEqual(taken.slice(1), [`${taken[0]}-2`, `${taken[0]}-3`]);
  }
});

test('a plan\'s id begins with the day where the person is, which the UTC day of its time is not', (t) => {
  const machineZone = process.env.TZ;
  t.after(() => {
    if (machineZone === undefined) delete process.env.TZ;
    else process.env.TZ = machineZone;
  });
  const dayIn = (zone, at) => {
    process.env.TZ = zone;
    return planIdOf('Fee', at, () => false).slice(0, '2026-12-28'.length);
  };
  assert.deepEqual([dayIn('Asia/Tokyo', '2026-12-27T14:59:59.999Z'), dayIn('Asia/Tokyo', '2026-12-27T15:00:00.000Z'), dayIn('America/Los_Angeles', '2026-12-28T03:00:00.000Z')],
    ['2026-12-27', '2026-12-28', '2026-12-27']);
});

test('the open plan of a branch is the draft opened last, whatever day its id begins with', () => {
  const draft = (id, at) => foldPlan([{ t: 'plan', id, title: id, branch: 'feat', at }]);
  const web = webOf([draft('2026-12-27-opened-last', '2026-12-28T05:00:00.000Z'), draft('2026-12-28-opened-first', '2026-12-28T01:00:00.000Z')]);
  assert.equal(openPlan(web, 'feat').id, '2026-12-27-opened-last');
});

test('a plan\'s id holds its title\'s words in ASCII; a title with none (Japanese) gives the branch\'s, and with no branch `plan`', () => {
  const [now, free] = ['2026-11-02T06:00:00.000Z', () => false];
  const words = [['Çarpım fix', 'feature/x'], ['発送済みの注文をキャンセルできるようにする', 'feature/cancel-shipped'], ['発送', undefined]]
    .map(([title, branch]) => planIdOf(title, now, free, branch).slice('2026-11-02-'.length, -'-xxxx'.length));
  assert.deepEqual(words, ['carpim-fix', 'feature-cancel-shipped', 'plan']);
});

test('the hunt agent is told every lens and stage a finding may name, and no other', () => {
  const told = fs.readFileSync(path.join(__dirname, '..', '..', 'commands', 'bug-hunt-agent.md'), 'utf8').split('\n').find((line) => line.startsWith('found-by: '));
  const named = told.slice(told.indexOf(': ', 'found-by: '.length) + 2, -1).split('; for a finding the writing of end-to-end tests raised before you (handed to you in the prompt): ');
  const written = [...named[0].split(', '), ...named[1].split(', ')];
  assert.deepEqual(written.toSorted(), [...new Set([...bugHunt.foundBy, ...e2eRows.foundBy])].toSorted());
});

test('an issued finding asks no fix of a plan that writes end-to-end tests; one not issued still does', () => {
  const roles = ['runtime', 'edges', 'gates', 'neighbours', 'mutation', 'refuter', 'final-pass'];
  const answer = (verdict) => [...roles.map((role) => `LENS: ${role} | agent | 0`),
    'FINDING: IMPORTANT | product-bug | wrong-result | src/cart.js:1 | http:GET /cart | 2 items -> total 10 | curl /cart => 10 browser-none bug:bug-1a2b3 | live-run | reproduced',
    'ASSERT: e2e/cart.spec.ts:4 | O1 | src/cart.js:1 total+1 | killed', 'HOUSE: runner | kept | e2e/cart.spec.ts:1', 'TREE: untouched',
    `VERDICT: ${verdict}`].join('\n');
  const e2e = { oracles: ['O1'], blocked: 0, house: ['runner'] };
  const read = (verdict, issued) => huntRead(answer(verdict), { mandatory: roles, e2e, issued });
  assert.deepEqual([read('FIX', []).verdict, read('FIX', []).problems], ['fix', []], 'not issued: the hunt asks its fix');
  assert.deepEqual([read('PASS', ['bug-1a2b3']).verdict, read('PASS', ['bug-1a2b3']).problems], ['pass', []]);
  assert.match(read('FIX', ['bug-1a2b3']).problems.join('\n'), /VERDICT FIX, and no IMPORTANT reproduced finding stands/u);
  assert.equal(read('PASS', ['bug-00002']).verdict, 'fix', 'another finding issued settles nothing of this one');
  assert.equal(read('PASS', ['bug-1a2b3']).hunt.findings[0].bug, 'bug-1a2b3', 'the finding is kept on the record all the same');
});
