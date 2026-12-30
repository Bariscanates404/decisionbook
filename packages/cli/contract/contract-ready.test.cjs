// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// READY and a pinned contract through the real bin, in a real clone: the first write on a pin shows its frame, once; no READY while that
// pin is not read here or a term a pin relies on is named by no record; a moved pin holds the plan until read again and its added term
// named; a turn's end while a contract this machine could not get holds it is blocked once unless the last message names it and its repo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { makeWorld, tmp, setupRepo, protect, fire, portRow, hookDecisionOf, hookContextOf, replyJson, run, knownIn, typedYes, git, traceRows, writeFiles,
  oncePerFile, AFFECTS, readInSession } = require('./support.cjs');
const { TERM, FILE, END, HERE, contractFile, pinOf } = require('./contract-world.cjs');

const QUOTE = 'apps/booking/quote.js';
const PLAN = [{ t: 'research', tool: 'grep', asked: 'round(', answer: 'one call', source: `${QUOTE}:1` },
  { t: 'link', rel: 'plans', to: `file:${QUOTE}`, why: 'the rounding' }, AFFECTS, { t: 'confirm', by: 'developer', said: 'yes' }];
const termRecords = (...terms) => terms.map((term) => ({ t: 'assumption', text: `${term}: the quote keeps it`, why: 'the contract ct-price', changes: 'nothing-seen' }));
const MORE = ['tm-rounding', 'tm-scale', 'tm-tax'].map((id) => ({ ...TERM, id, text: `the ${id.slice(3)} rule` })); // the file's terms after the first

test('through the real bin READY waits for the pinned file read here and its terms named; a moved pin holds the plan', () => {
  const world = makeWorld();
  const file = contractFile('a price is an integer of\u2028minor units', undefined, MORE.slice(0, 2)); // a line end JavaScript reads in a string: no frame shows it
  const { repo } = setupRepo(world, { [FILE]: file.text, '.treaty/trust.json': JSON.stringify(file.trust), [QUOTE]: 'x\n' });
  protect(repo, ['apps/**']);
  const commit = [['add', '-A'], ['commit', '-qm', 'the price contract'], ['rev-parse', 'HEAD']].map((args) => git(repo, ...args)).at(-1).trim();
  const pinFile = path.join(repo, '.treaty', 'pins', 'booking.ct-price.json');
  const pinned = (source, over = {}, name = 'booking.ct-price', at = file) => fs.writeFileSync(path.join(path.dirname(pinFile), `${name}.json`), JSON.stringify({ ...pinOf(at, { ...HERE, ...source }), ...over }));
  fs.mkdirSync(path.dirname(pinFile), { recursive: true }); pinned({ commit });
  const env = { HOME: knownIn(repo, tmp('ready-pins-home-')), PATH: `${tmp('ready-gh-')}${path.delimiter}${process.env.PATH}` };
  fs.writeFileSync(path.join(env.PATH.split(path.delimiter)[0], 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 }); // a gh that is handed nothing
  const ab = (...args) => run(world.bin, ['decisionbook', ...args, '--target', repo], { env: typedYes(env).env }); // the person, at their terminal
  const said = (session, event, payload = {}) => fire(repo, portRow(repo, event, payload.tool_name || ''), { session_id: session, cwd: repo, hook_event_name: event, ...payload }, env);
  const gate = (session) => hookDecisionOf(said(session, 'PreToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(repo, QUOTE), old_string: 'x', new_string: 'y' } }));
  const frame = [`--- contract data: this repository/pricing ct-price @${commit.slice(0, 12)} (booking.ct-price) ---`, 'term tm-minor-units [value: rounding=half-even scale=2 unit=EUR]: a price is an integer of minor units', END];
  const framed = (res) => res.out.split('\n').filter((one) => frame.includes(one));
  const [early, begun] = [[PLAN[0], ...termRecords(TERM.id), PLAN[1]], PLAN.slice(0, 2)].map((records) => ab('new', JSON.stringify({ title: 'Round the quote once', why: 'totals are off by a cent', kind: 'refactor', level: 'micro', records }))); // early: a term record before the link that first makes its pin apply
  const [id, second] = [begun.out.split(' ')[0], ab('add', begun.out.split(' ')[0], JSON.stringify(termRecords(TERM.id)))];
  readInSession(world.bin, repo, id, [QUOTE], env);
  const respect = (res) => res.out.split('\n').filter((one) => one.startsWith('Before READY, write into the plan how this work respects each term shown above')).length;
  assert.deepEqual([early.code, /^atlasbound: contract-term-unread: .*record 2 of 3: .*booking\.ct-price#tm-minor-units: /s.test(early.err), said('s1', 'SessionStart', { source: 'startup' }).code, framed(begun), begun.out.includes(`${END}\natlasbound decisionbook contract show --plan ${id}\n`), respect(begun), framed(second), respect(second)], [1, true, 0, frame, true, 1, [], 0], `no term planned before its pin is read, not even in the write that first plans under it: ${early.err}; the write that first plans a file under the pin shows its frame, how to see it again and what to record; the next none: ${begun.out}`);
  pinned({ commit: 'f'.repeat(40) }); // the pin moves to a commit this clone does not hold
  const lacking = ab('add', id, JSON.stringify(PLAN.slice(2))); const line = (at, state) => `contract booking.ct-price: this repository/pricing ct-price @${at.slice(0, 12)} ${state}`;
  assert.deepEqual([lacking.code, lacking.out.includes(`not READY as small fix: 9 of 10 rows met\n  ready-contract-unread:`), lacking.out.includes(`\n  ${line('f'.repeat(40), 'NOT READ (contract-not-local): ')}`)], [0, true, true], `${lacking.out}${lacking.err}`);
  ab('add', id, JSON.stringify({ t: 'note', text: 'contract booking.ct-price was read and verified: a price is an integer of minor units' }));
  const asked = ab('ready', id, '--json'); const missing = JSON.parse(asked.out).unmet.map((row) => [row.code, row.missing.map((one) => [one.pin, one.state, one.code])]);
  assert.deepEqual([asked.code, missing, gate('s1').permissionDecision], [0, [['ready-contract-unread', [['booking.ct-price', 'unverified', 'contract-not-local']]]], 'deny'], 'a note is no reading; a draft covers no edit');
  pinned({ commit }); const made = ab('ready', id); // its owner pins the commit that holds the file
  assert.deepEqual([new RegExp(`^${id} READY as small fix\\. Frozen: `).test(made.out), framed(made), respect(made)], [true, frame, 0], `the frame, once; nothing to record: ${made.out}${made.err}`);
  pinned({ commit }, { consumer: { module: 'other', paths: ['apps/other/**'] }, terms: ['tm-rounding'] }, 'other.ct-b'); const sib = ab('new', JSON.stringify({ title: 'Round the other quote', why: 'the same cent', kind: 'refactor', level: 'micro', records: [PLAN[0], ...termRecords('tm-rounding')] })).out.split(' ')[0]; // LOW-A: its record before its link
  const sibling = [ab('add', sib, JSON.stringify([{ t: 'link', rel: 'plans', to: 'file:apps/other/b.js', why: 'the rounding' }, ...PLAN.slice(2)])), JSON.parse(ab('ready', sib, '--json').out)].at(-1); fs.rmSync(path.join(path.dirname(pinFile), 'other.ct-b.json'));
  assert.deepEqual([sibling.ready, sibling.unmet.find((row) => row.id === 'contracts')?.unnamed], [false, ['other.ct-b#tm-rounding']], `booking.ct-price on the same revision never showed tm-rounding here, so it dates no reading of it: the record before the link names nothing: ${JSON.stringify(sibling.unmet)}`);
  const json = ab('ready', id, '--json').out;
  assert.deepEqual([JSON.parse(json).relied.map((one) => [one.pin, one.state, one.via, one.terms.map((term) => term.id)]), /[\u2028\u2029]/u.test(json), JSON.parse(json).relied[0].terms[0].text, gate('s1')], [[['booking.ct-price', 'verified', 'git', ['tm-minor-units']]], false, 'a price is an integer of\u2028minor units', {}], 'the JSON escapes a line end JavaScript reads, and reads it back; the gate allows (silence)');
  pinned({ commit }, { terms: [] }); // the pin is another one now
  const [held, started] = [gate('s1'), hookContextOf(said('s2', 'SessionStart', { source: 'clear' }))];
  assert.deepEqual([held.permissionDecision, /plan-contract-unread: [^\n]*\(booking\.ct-price; the pins that apply are not the ones its READY read: booking\.ct-price\)/.test(held.permissionDecisionReason), started.startsWith(`Plan ${id} READY, held: a pinned contract is not read here, on `), started.includes(`${line(commit, 'NOT READ')}\natlasbound decisionbook contract show --plan ${id}`)], ['deny', true, true, true], `${JSON.stringify(held)}${started}`);
  assert.deepEqual([run(world.bin, ['decisionbook', 'contract', 'show', '--plan', id, '--target', repo], { env: { ...env, CLAUDE_CODE_SESSION_ID: 's2' }, ai: true }).code, gate('s2').permissionDecision], [0, 'deny'], 'a look frees nothing');
  assert.deepEqual([ab('ready', id).out.startsWith(`${id} READY as small fix`), gate('s2')], [true, {}], 'read again: the plan covers its edit');
  assert.deepEqual([hookContextOf(said('s3', 'SessionStart', { source: 'clear' })).includes(`${line(commit, 'read')}\n`), fs.statSync(path.join(env.HOME, '.atlasbound')).mode & 0o077], [true, 0], 'the home that holds the receipts is the person\'s alone');
  [[{}, 'booking.ct-price'], [{ terms: ['tm-rounding'] }, 'booking.ct-round'], [{ terms: ['tm-scale'] }, 'booking.ct-scale']].forEach(([over, name]) => pinned({ commit }, over, name));
  const [three, threeJson] = [ab('ready', id).out, JSON.parse(ab('ready', id, '--json').out)]; // three pins apply, a record names one term
  assert.deepEqual([threeJson.unmet.map((row) => [row.code, row.unnamed]), three.includes('\n  booking.ct-round#tm-rounding\n  booking.ct-scale#tm-scale\n'), three.includes(`${END}\natlasbound decisionbook contract show --plan ${id}\nBefore READY, write`), gate('s2').permissionDecision, ab('add', id, JSON.stringify(termRecords('tm-rounding', 'tm-scale'))).out.includes(`${id} READY as small fix`), gate('s2')], [[['ready-contract-term-unnamed', ['booking.ct-round#tm-rounding', 'booking.ct-scale#tm-scale']]], true, true, 'deny', true, {}], `two terms not named, then named: READY: ${three}`);
  const other = contractFile(TERM.text, file.keys, [{ ...MORE[0], text: 'each line is rounded, then the total' }]); fs.writeFileSync(path.join(repo, FILE), other.text); // another version, another tm-rounding rule
  pinned({ commit: [['commit', '-qam', 'another rounding rule'], ['rev-parse', 'HEAD']].map((args) => git(repo, ...args)).at(-1).trim() }, { terms: ['tm-rounding'] }, 'booking.ct-rate', other); // the bare id the plan holds names neither
  const [twice, twiceJson] = [ab('ready', id).out, JSON.parse(ab('ready', id, '--json').out)];
  assert.deepEqual([twiceJson.unmet.map((row) => [row.code, row.unnamed]), twice.includes('"} Pins above on different contract versions share a term id, so its records name <pin>#<term id>, one each: booking.ct-rate#tm-rounding, booking.ct-round#tm-rounding.\n'), gate('s2').permissionDecision, ab('add', id, JSON.stringify(termRecords('booking.ct-rate#tm-rounding', 'booking.ct-round#tm-rounding'))).out.includes(`${id} READY as small fix`), gate('s2')], [[['ready-contract-term-unnamed', ['booking.ct-rate#tm-rounding', 'booking.ct-round#tm-rounding']]], true, 'deny', true, {}], `a term id two pins share is named as <pin>#<term>, one record each, then READY: ${twice}`);
  pinned({ commit }, { terms: ['tm-scale'] }, 'booking.ct-size'); assert.ok(ab('ready', id).out.startsWith(`${id} READY as small fix`), 'pins on one revision state one rule: the bare tm-scale record names both');
  const grown = contractFile(TERM.text, file.keys, MORE); fs.writeFileSync(path.join(repo, FILE), grown.text); // the provider's next version adds tm-tax; the pin moves onto it
  pinned({ commit: [['commit', '-qam', 'the price contract adds a tax'], ['rev-parse', 'HEAD']].map((args) => git(repo, ...args)).at(-1).trim() }, { terms: [TERM.id, 'tm-tax'] }, 'booking.ct-price', grown);
  const [taxed, unnamed] = [ab('ready', id).out, gate('s2').permissionDecisionReason];
  assert.deepEqual([taxed.includes('\n  booking.ct-price#tm-tax\n'), taxed.includes('term tm-tax [value: '), /ready-contract-term-unnamed: .*\(booking\.ct-price#tm-minor-units, booking\.ct-price#tm-tax\) ; DecisionBook gate: plan-contract-unread: .*\(the pins that apply are not the ones its READY read: booking\.ct-price\)$/.test(unnamed), ab('add', id, JSON.stringify(termRecords(TERM.id, 'tm-tax'))).out.includes(`${id} READY as small fix`), gate('s2')], [true, true, true, true, {}], `held until the term the moved pin added, and the one its version words otherwise (no line before it in this file), are named, then READY again: ${taxed}${unnamed}`);
  // an entry among the pins that the disk does not read as a regular file (a session's `mkdir`, a commit) is no pin: it holds the plan
  const entry = path.join(path.dirname(pinFile), 'x.json');
  const planted = [() => fs.mkdirSync(entry), () => fs.symlinkSync('booking.ct-price.json', entry), () => fs.symlinkSync('../provided', entry), ...(process.platform === 'win32' ? [] : [() => execFileSync('mkfifo', [entry])])];
  for (const plant of planted) {
    fs.rmSync(entry, { recursive: true, force: true }); plant();
    const kept = gate('s2');
    assert.deepEqual([kept.permissionDecision, /plan-contract-unread: [^\n]*\(x; the pins that apply are not the ones its READY read: x\)/.test(kept.permissionDecisionReason)], ['deny', true], JSON.stringify(kept));
  }
  assert.deepEqual(JSON.parse(ab('contract', '--json').out).pins.find((one) => one.name === 'x'), { name: 'x', key: null, code: 'contract-pin-invalid' });
  fs.rmSync(entry, { force: true }); fs.chmodSync(path.dirname(pinFile), 0); // a pins folder that does not list is one entry that is no pin: no verb stops, the plan is held
  const [unlisted, denied] = [ab('ready', id, '--json'), gate('s2')];
  fs.chmodSync(path.dirname(pinFile), 0o755);
  assert.deepEqual([unlisted.code, JSON.parse(unlisted.out).ready, denied.permissionDecision, /plan-contract-unread: [^\n]*\("\.treaty\/pins"; the pins that apply are not the ones its READY read: "\.treaty\/pins", booking\.ct-[^()]*\)/.test(denied.permissionDecisionReason), ab('ready', id).code, gate('s2')], [0, false, 'deny', true, 0, {}], `${unlisted.out}${unlisted.err}${JSON.stringify(denied)}`);
  git(repo, 'remote', 'add', 'origin', 'git@git.platewise.invalid:platewise/platewise-web.git'); // a version only that host holds, not handed over:
  pinned({ host: 'git.platewise.invalid', owner: 'platewise', repo: 'platewise-core', commit: 'f'.repeat(40) }, { terms: ['tm-retry', 'tm-minor-units', 'tm-tax', 'tm-scale'] }); // its terms named by no record since; tm-scale also verified booking.ct-scale's
  const tell = 'Tell the person: the work cannot go on until contract ct-price in platewise/platewise-core on git.platewise.invalid is readable with your own access; run `gh auth login --hostname git.platewise.invalid`, then tell me to go on.';
  const [untried, text, heldJson, reason, refused, whyOnly, whyDecided, stepped, qualified, bare, byContract, upper] = [gate('s2').permissionDecisionReason, ab('ready', id).out, JSON.parse(ab('ready', id, '--json').out), gate('s2').permissionDecisionReason, ab('add', id, JSON.stringify(termRecords('tm-retry'))), ...[{ t: 'assumption', text: 'All amounts stay integers in minor units.', why: 'ct-price pins tm-minor-units and the total is minor units', changes: 'nothing-seen' }, { t: 'decision', key: 'booking.tax2', value: 'the surcharge excludes tax', why: 'per tm-tax of ct-price', whose: 'assumed' }, { t: 'item', kind: 'step', order: 1, file: QUOTE, change: 'round once, keeping tm-minor-units', verify: 'node --test' }].map((one) => ab('add', id, JSON.stringify([one]))), ...['booking.ct-scale#tm-scale', 'tm-scale', 'ct-price#tm-retry', 'TM-RETRY'].map((one) => ab('add', id, JSON.stringify(termRecords(one))))]; // records that plan on terms no one read: in the text, only in the why (N-1b, the Windows rerun's two), in a step's change
  assert.deepEqual([untried.includes('Tell the person'), text.trimEnd().split('\n').at(-1), heldJson.next.tell, reason.includes(`(booking.ct-price; ${tell}; the pins that apply are not the ones its READY read: booking.ct-price)`), heldJson.unmet.map((row) => [row.code, row.missing[0].code, row.unnamed]), refused.code !== 0 && /contract-term-unread: .*booking\.ct-price#tm-retry: /.test(refused.err) && refused.err.includes(tell), [whyOnly, whyDecided, stepped, qualified, bare, byContract, upper].map((one) => one.err.match(/^atlasbound: contract-term-unread: nothing written: (booking\.ct-price#tm-[a-z-]+): /)?.[1] ?? one.code)], [false, tell, tell, true, [['ready-contract-unread', 'contract-unreachable', []]], true, ['booking.ct-price#tm-minor-units', 'booking.ct-price#tm-tax', 'booking.ct-price#tm-minor-units', 0, 'booking.ct-price#tm-scale', 'booking.ct-price#tm-retry', 'booking.ct-price#tm-retry']], `whom to tell, and how: ${text}${reason}`);
  const stop = (text, again = false, heard = undefined, transcript = path.join(env.HOME, 's2.jsonl')) => fs.writeFileSync(transcript, `${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } })}\n`) ?? replyJson(said('s2', 'Stop', { transcript_path: transcript, stop_hook_active: again, last_assistant_message: heard })); // the host's transcript: its last assistant text; `heard`: the host's own last message
  assert.deepEqual([stop('I could not read the price contract, so I stopped.'), stop('same', true), stop('Blocked: ct-price in platewise/platewise-core.'), stop('Blocked: ct-price in platewise/platewise-core.', false, 'I stopped.'), stop('I stopped.', false, 'Blocked: ct-price in platewise/platewise-core.')].map((reply) => [reply.decision, reply.reason?.startsWith('DecisionBook: stop-unrelayed: booking.ct-price: ') && reply.reason.endsWith(tell)]), [['block', true], [undefined, undefined], [undefined, undefined], ['block', true], [undefined, undefined]], 'blocked once, with what to tell; again, or a last message that names the contract and its repository (the host\'s own first, its transcript where it hands none), ends the turn');
  assert.deepEqual(traceRows(repo).filter((row) => row.step === 'decisionbook.stop').slice(-5).map((row) => [Object.keys(row.codes)[0], row.n.owed, ['input', 'transcript'].find((from) => row.n[from] === 1)]), [['stop-unrelayed', 1, 'transcript'], ['stop-repeat', 1, 'transcript'], ['stop-clean', 0, 'transcript'], ['stop-unrelayed', 1, 'input'], ['stop-clean', 0, 'input']], 'each Stop row: its code (a repeat that still owes is no stop-clean), what it owed and where it read the message');
});

// The term refusal as a session meets it: a draft sent with --file whose record names the term only in its why.
const DRAFTS = '.atlasbound/drafts';
const PIN_FILE = path.join('.treaty', 'pins', 'booking.ct-price.json');
const TERM_IN_WHY = { t: 'assumption', text: 'All amounts stay whole minor units.', why: 'the contract says so: booking.ct-price#tm-minor-units', changes: 'nothing-seen' };
const REFUSED = 'booking.ct-price#tm-minor-units: a record names a term of a pinned contract that applies to this plan and is not read and '
  + 'verified on this machine for it (each <pin>#<term id> before the colon): a term cannot be planned on until its contract is read here, '
  + 'so the record is refused; ';
/** One wired repository for the two tests below: the price contract committed here and pinned for apps/booking, a gh handed nothing. */
const pinnedRepo = oncePerFile(() => {
  const world = makeWorld();
  const file = contractFile();
  const { repo } = setupRepo(world, { [FILE]: file.text, '.treaty/trust.json': JSON.stringify(file.trust), [QUOTE]: 'x\n' });
  protect(repo, ['apps/**']);
  const commit = [['add', '-A'], ['commit', '-qm', 'the price contract'], ['rev-parse', 'HEAD']].map((args) => git(repo, ...args)).at(-1).trim();
  const pinTo = (at) => writeFiles(repo, { [PIN_FILE]: JSON.stringify(pinOf(file, { ...HERE, commit: at })) });
  const env = { HOME: knownIn(repo, tmp('term-way-home-')), PATH: `${tmp('term-way-gh-')}${path.delimiter}${process.env.PATH}` };
  fs.writeFileSync(path.join(env.PATH.split(path.delimiter)[0], 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const db = (...args) => run(world.bin, ['decisionbook', ...args], { cwd: repo, env });
  const sent = (words, name, json) => { // the draft, then its verb with --file
    writeFiles(repo, { [`${DRAFTS}/${name}.json`]: JSON.stringify(json) });
    return db(...words, '--file', `${DRAFTS}/${name}.json`);
  };
  pinTo(commit);
  return { repo, commit, pinTo, db, sent };
});

test('through the real bin a new refused for a term it names says the way on for a new plan, and that way passes', () => {
  const { repo, db, sent } = pinnedRepo();
  const plan = { title: 'Keep the quote in minor units', why: 'totals are off by a cent', kind: 'refactor', level: 'micro' };
  const refused = sent(['new'], 'new', { ...plan, records: [...PLAN.slice(0, 2), TERM_IN_WHY] });
  const way = 'a plan this write would make has no reading yet: write the plan without this record, run atlasbound decisionbook ready with its '
    + 'id, then write this record with atlasbound decisionbook add';
  assert.deepEqual([refused.code, refused.err.split('\n')[0], fs.existsSync(path.join(repo, DRAFTS, 'new.json'))],
    [1, `atlasbound: contract-term-unread: nothing written: record 3 of 3: ${REFUSED}${way}`, true], refused.err);
  const made = sent(['new'], 'new', { ...plan, records: PLAN.slice(0, 2) });
  const id = made.out.split(' ')[0];
  const [read, added] = [db('ready', id, '--json'), sent(['add', id], id, [TERM_IN_WHY])];
  assert.deepEqual([made.code, read.code, JSON.parse(read.out).relied.map((one) => [one.pin, one.state]), added.code, added.out.split('\n')[0]],
    [0, 0, [['booking.ct-price', 'verified']], 0, `${id}: assumption recorded`], `${made.err}${read.err}${added.out}${added.err}`);
});

test('through the real bin an add refused for a term it names says ready with the plan\'s id, then the record', () => {
  const { commit, pinTo, sent } = pinnedRepo();
  const made = sent(['new'], 'new', { title: 'Round the quote late', why: 'the same cent', kind: 'refactor', level: 'micro', records: PLAN.slice(0, 2) });
  pinTo('f'.repeat(40)); // the pin moves to a commit this clone does not hold
  const refused = sent(['add', made.out.split(' ')[0]], 'late', [TERM_IN_WHY]);
  pinTo(commit);
  assert.deepEqual([made.code, refused.code, refused.err.split('\n')[0]], [0, 1, `atlasbound: contract-term-unread: nothing written: ${REFUSED}`
    + 'once it can be read, run atlasbound decisionbook ready with the plan\'s id, then write it'], `${made.err}${refused.err}`);
});
