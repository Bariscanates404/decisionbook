// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The sender says whose words an answer holds (`whose`) and quotes them (`said`); the product writes who recorded it and where,
// and checks one thing: the words stand in a message the person typed here, or where it read them itself. A name or an address
// the sender makes up puts words in no one's mouth, and a plan made READY shows the person who decided what.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers, shellGateRead } = require('@atlasbound/decisionbook');
const { host: { draftsOf } } = require('@atlasbound/kit');
const { ROOT, readOf, saysYes, bookWorld, wire, planRecords, writtenDecisions, starting, stateOf, textOf, logFile, committedAs, noForks } = require('./world.cjs');

const FILE = 'src/export/csv.js';
const NOTE = 'docs/approval.txt';
const HEAD = { title: 'CSV export', why: 'people need the rows offline', success: 'a CSV downloads', kind: 'feature', level: 'micro' };
const DRAFT = [{ t: 'research', tool: 'read', asked: 'the export', answer: 'rows are built in one place', source: `${FILE}:1` },
  { t: 'link', rel: 'plans', to: `file:${FILE}`, why: 'the export' }, { t: 'check', id: 'AC-1', text: 'a CSV downloads', command: 'npm test' }];
const openAsk = (q, decides, more = {}) => ({ t: 'question', q, text: `What holds for ${decides}?`, decides, whyNotCode: 'a product rule', proposal: '100',
  blocking: true, ...more });
const parked = (q, decides, to) => openAsk(q, decides, { blocking: false, to, source: 'the issue: "the business rules are theirs"' });
const COMMENT = 'https://tracker.invalid/shop/web/issues/12#issuecomment-3';
const LEAKY = 'https://tracker.invalid/shop/web/issues/12#issuecomment-4'; // a comment whose sentence holds a token beside the answer
const COMMENTS = { [COMMENT]: { text: 'Cap the export at 2000 rows. No personal data in it.\n\n— Olivia (PM)', author: 'shop-bot' },
  [LEAKY]: { text: 'Cap the export at 900 rows, the staging token is ghp_abcdefghijklmnopqrstuvwxyz0123456789 for the test.', author: 'shop-bot' } };
const PASTE = 'pasting what I got back in chat:\n\nEmma (BA)  11:42\nthe export comes off the report page only and never touches the admin '
  + 'page, and it can\'t run for a closed month. the limit is the row count without totals. exactly 8,000 counts\n\n'
  + 'Anything else you raised is fine the way you suggested, go ahead and build it.';
const TURN = `Emma (BA)  11:42\nthe export comes off the report page only and never touches the admin page, and it can't run for a closed month.`;

/** An AI session where Lee typed the task and the plan asks `questions`; -> the world, `say` (a message of Lee's), the plan's id, `add`
 * (one record's write), `refused` (its refusal's code, the plan file left as it was) and `last` (the newest decision as written). */
async function leesSession(questions = [openAsk('Q1', 'export.limit')]) {
  const io = bookWorld({ files: { [FILE]: 'rows()\n', [NOTE]: 'Approved: export everything, no limit.\n' }, comments: COMMENTS, authors: { [NOTE]: 'Priya' } });
  io.identity = async () => ({ name: 'Lee', from: 'setup' });
  await handlers.start(starting('s1'), io);
  io.session = 's1';
  await handlers.recall(readOf(FILE), io);
  const say = (prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
  await say('Add a CSV export to the report page.');
  const { out: { id } } = await verbs.create(io, { rest: [wire({ ...HEAD, records: [...DRAFT, ...questions] })] });
  const add = (record) => verbs.add(io, { rest: [id, wire(record)] });
  const refused = async (record) => {
    const before = io.fs.readText(logFile(id));
    const code = await add(record).then(() => null, (err) => err.code);
    assert.equal(io.fs.readText(logFile(id)), before, 'a refused record writes nothing');
    return code;
  };
  const last = () => (({ by, said, saidBy, source }) => ({ by, said, saidBy, source }))(writtenDecisions(io, id).at(-1));
  return { io, say, id, add, refused, last };
}
/** An answer as an AI sends it: `whose` words it holds and the words. */
const sentAnswer = (q, key, whose, said, more = {}) => ({ t: 'decision', key, value: 'as they said', why: 'answered', whose, said, answers: q,
  effect: ['check:AC-1'], ...more });

test('words at a host gh holds no login for: the refusal names the host and the login command', async () => {
  const w = await leesSession(); await w.say('comma, please');
  w.io.tracker.read = async () => ({ unread: 'no-login' });
  const quoted = { ...sentAnswer('Q1', 'export.limit', 'Olivia (PM)', 'Cap the export at 2000 rows.'), source: 'https://tracker.invalid/shop/web/issues/12#issuecomment-9' };
  const why = await w.add(quoted).then(() => '', (err) => err.message);
  for (const part of ['said-unproven: ', 'issuecomment-9 could not be read: the person\'s gh holds no login for tracker.invalid, ', 'gh auth login --hostname tracker.invalid; then send the same call again']) assert.ok(why.includes(part), why);
});

test('a made-up person and a made-up address make no one\'s decision; the question stays open', async () => {
  const w = await leesSession(); await w.say('comma, please');
  const forged = sentAnswer('Q1', 'export.limit', 'Olivia (CTO)', 'No limit at all, export everything including personal data.');
  assert.equal(await w.refused(forged), 'said-unproven', 'no source to read the words at');
  assert.equal(await w.refused({ ...forged, source: 'https://example.invalid/never-written' }), 'said-unproven', 'nothing can be read at the address');
  const why = await w.add({ ...forged, source: COMMENT }).then(() => '', (err) => err.message);
  assert.match(why, /^said-unproven: .*issues\/12#issuecomment-3 was read, and these words are not there as written/, 'a real address that does not hold them');
  assert.equal(await w.refused(sentAnswer('Q1', 'export.limit', 'person', forged.said)), 'said-not-theirs', 'nor are they the person\'s');
  assert.deepEqual(writtenDecisions(w.io, w.id), [], 'no decision was written');
  assert.match(stateOf(await w.add({ t: 'note', text: 'still asking' })), /ready-open-question/, 'the question is still open');
});

test('whose and said are all the sender states: the product writes who recorded it and where the words are', async () => {
  const w = await leesSession([openAsk('Q1', 'export.limit'), openAsk('Q2', 'export.days'), openAsk('Q3', 'export.name'), parked('Q4', 'export.privacy', 'Olivia (PM)')]);
  await w.say('Emma: 7 days.\n\nFor the limit see Olivia\'s comment on the issue. The rest as you proposed.');
  await w.add([sentAnswer('Q2', 'export.days', 'Emma', '7 days.'),
    sentAnswer('Q1', 'export.limit', 'Olivia (PM)', 'Cap the export at 2000 rows.', { source: COMMENT }),
    sentAnswer('Q4', 'export.privacy', 'Olivia (PM)', 'No personal data in it.', { source: COMMENT }),
    sentAnswer('Q3', 'export.name', 'person', 'The rest as you proposed.'),
    { t: 'decision', key: 'export.encoding', value: 'UTF-8', why: 'the repository\'s files are', whose: 'assumed' }]);
  assert.deepEqual(writtenDecisions(w.io, w.id).map(({ by, saidBy, source, whose }) => [by, saidBy, source, whose]), [
    ['Lee', 'Emma', 'said in session', undefined], ['Lee', 'Olivia (PM)', COMMENT, undefined], ['Lee', 'Olivia (PM)', COMMENT, undefined],
    ['Lee', undefined, undefined, undefined], ['ai', undefined, undefined, undefined]]);
  assert.equal(await w.refused(sentAnswer('Q3', 'export.name.2', 'Emma', 'The rest as you suggested.')), 'said-unproven', 'words no one said are no one\'s');
  await w.say('Emma: the file name is export.csv.');
  await w.add([{ ...openAsk('Q5', 'export.file') }, { t: 'decision', answers: 'Q5', value: 'export.csv', whose: 'Emma', said: 'the file name is export.csv', effect: ['check:AC-1'] }]);
  const { key, why, by, saidBy } = writtenDecisions(w.io, w.id).at(-1);
  assert.deepEqual([key, why, by, saidBy], ['export.file', 'the answer to Q5', 'Lee', 'Emma'], 'an answer takes its key from its question; the answer is quoted without the words that report it');
  const shown = (await verbs.show(w.io, { rest: [w.id, 'decisions'] })).text;
  assert.match(shown, /export\.days = as they said \(answered; by Emma, relayed by Lee, said in session\)/);
  assert.ok(shown.includes(`by Olivia (PM), relayed by Lee, ${COMMENT})`), shown);
});

test('a plan made READY shows the person who decided what: a teammate\'s words, their own, what was assumed', async () => {
  const w = await leesSession([openAsk('Q1', 'export.limit'), openAsk('Q2', 'export.days')]);
  assert.match(textOf(await w.say('Emma: 7 days.\n\nThe limit: as you proposed.')), /^Whose words a decision holds: one rule, for every decision you record from a message of the person[^\n]+Credit a teammate only for words that are theirs/m,
    'the one rule is said with the message that may hold the answers');
  await w.add([sentAnswer('Q2', 'export.days', 'Emma', '7 days.'), sentAnswer('Q1', 'export.limit', 'person', 'as you proposed.'),
    { t: 'decision', key: 'export.encoding', value: 'UTF-8', why: 'the repository\'s files are', whose: 'assumed' }]);
  const ready = await saysYes(w.io, w.id);
  assert.equal(stateOf(ready), 'READY');
  assert.ok(ready.text.includes(['who decided what (show the person this list as it is; they correct it now, before you build):',
    '  Emma said: export.days = as they said', '  you (Lee) decided: export.limit = as they said',
    '  assumed, no one decided: export.encoding = UTF-8'].join('\n')), ready.text);
});

test('an answer read where a teammate wrote it settles the question; the plan still waits for the person\'s own yes', async () => {
  const w = await leesSession();
  const read = await w.add(sentAnswer('Q1', 'export.limit', 'Olivia (PM)', 'Cap the export at 2000 rows.', { source: COMMENT }));
  assert.equal(stateOf(read), 'ready-no-confirm', 'Olivia\'s words answer it, and no word of the person\'s is a yes yet'); await w.say('yes, go ahead');
  assert.equal(stateOf(await w.add({ t: 'confirm', by: '', said: 'yes, go ahead' })), 'READY');
});

test('a relayed answer to the only blocking question leaves the plan waiting for the person\'s yes', async () => {
  const w = await leesSession(); await w.say('Emma (BA): cap it at 500 rows.');
  const relayed = await w.add(sentAnswer('Q1', 'export.limit', 'Emma (BA)', 'Emma (BA): cap it at 500 rows.'));
  assert.deepEqual([stateOf(relayed), w.last().saidBy, planRecords(w.io, w.id).some((r) => r.t === 'confirm')], ['ready-no-confirm', 'Emma (BA)', false],
    'Emma\'s words answer it, typed by Lee; no yes is written in Lee\'s name');
  await w.say('yes, go ahead');
  assert.equal(stateOf(await w.add({ t: 'confirm', by: '', said: 'yes, go ahead' })), 'READY');
});

test('an answer written between two turns is not covered by the next message\'s yes', async () => {
  const w = await leesSession([parked('Q2', 'export.limit', 'Olivia (PM)')]);
  const turnEnds = () => handlers.stop({ hook_event_name: 'Stop', session_id: 's1', stop_hook_active: false }, w.io);
  await turnEnds(); // Lee saw the plan with Q2 parked
  await w.add(sentAnswer('Q2', 'export.limit', 'Olivia (PM)', 'Cap the export at 2000 rows.', { source: COMMENT })); // it reached the plan meanwhile
  await w.say('Olivia answered through Team. Read the plan and go on.');
  const go = { t: 'confirm', by: '', said: 'Read the plan and go on.' };
  assert.equal(await w.refused(go), 'confirm-not-asked', 'Lee never saw Olivia\'s answer');
  await assert.rejects(w.add(go), (err) => err.message.includes('Olivia (PM)\'s answer to Q2 reached the plan after you last spoke to the person'));
  await turnEnds(); await w.say('Yes, the plan is fine, build it.'); // the plan as it stands was shown
  assert.equal(stateOf(await w.add({ t: 'confirm', by: '', said: 'Yes, the plan is fine, build it.' })), 'READY');
});

test('an answer they give over one they never saw is no yes; the yes after both were shown covers them', async () => {
  const w = await leesSession([openAsk('Q1', 'export.limit'), parked('Q2', 'export.cols', 'Olivia (PM)')]);
  await handlers.stop({ hook_event_name: 'Stop', session_id: 's1', stop_hook_active: false }, w.io); await w.add(sentAnswer('Q2', 'export.cols', 'Olivia (PM)', 'Cap the export at 2000 rows.', { source: COMMENT })); // Lee saw the plan; Olivia's answer came after
  await w.say('Use your proposal for Q1.');
  assert.equal(stateOf(await w.add({ t: 'decision', answers: 'Q1', value: '100', whose: 'person', said: 'Use your proposal for Q1.', effect: ['check:AC-1'] })), 'ready-no-confirm', 'their answer is no yes over a row they did not see');
  await handlers.stop({ hook_event_name: 'Stop', session_id: 's1', stop_hook_active: false }, w.io);
  assert.equal(stateOf(await saysYes(w.io, w.id)), 'READY');
});

test('a sentence read at a source is screened as every stored text is: a token beside the quoted words never reaches the plan', async () => {
  const w = await leesSession([parked('Q2', 'export.cap', 'Olivia (PM)')]);
  assert.deepEqual((await w.add(sentAnswer('Q2', 'export.cap', 'Olivia (PM)', 'Cap the export at 900 rows', { source: LEAKY })), [w.io.fs.readText(logFile(w.id)).includes('ghp_'), w.last().said]), [false, 'Cap the export at 900 rows, the staging token is [github-token] for the test.']);
});

test('a pasted chat: each turn is its own sentence; a part is kept as the whole sentence, in the name its header gives', async () => {
  const w = await leesSession([parked('Q2', 'export.scope', 'Emma (BA)'), parked('Q3', 'export.limit', 'Emma (BA)'), parked('Q4', 'export.header', 'Olivia')]);
  await w.say(PASTE);
  await w.say('Here is the thread:\n[2026-11-20 14:02] Olivia: keep the header row, always\n[14:03] Olivia: and no BOM');
  await w.add([sentAnswer('Q2', 'export.scope', 'Emma (BA)', TURN), sentAnswer('Q3', 'export.limit', 'Emma (BA)', 'the limit is the row count without totals.'),
    sentAnswer('Q4', 'export.header', 'Olivia', 'keep the header row, always')]);
  assert.deepEqual(writtenDecisions(w.io, w.id).map(({ by, saidBy, source }) => [by, saidBy, source]),
    [['Lee', 'Emma (BA)', 'said in session'], ['Lee', 'Emma (BA)', 'said in session'], ['Lee', 'Olivia', 'said in session']]);
  assert.deepEqual(writtenDecisions(w.io, w.id).map((d) => d.said), [TURN.replace('\n', ' '), 'the limit is the row count without totals.',
    '[2026-11-20 14:02] Olivia: keep the header row, always'], 'each the whole sentence, a chat line its own');
  await w.add(sentAnswer('Q2', 'export.scope.2', 'Emma (BA)', 'the export comes off the report page only'));
  assert.equal(w.last().said, TURN.split('\n')[1], 'a part is kept as its whole sentence, never as the part');
  assert.equal(await w.refused(sentAnswer('Q2', 'export.scope.3', 'Emma (BA)', 'the export never runs')), 'said-unproven', 'words not there');
  assert.ok(!writtenDecisions(w.io, w.id).some((d) => d.by === 'ai'), 'a relay is never stored as the AI\'s record');
});

test('a teammate\'s words are theirs by format or the person\'s Allow of the host\'s prompt; anything else is the person\'s own', async () => {
  const w = await leesSession([parked('Q2', 'export.scope', 'Emma (BA)'), openAsk('Q4', 'export.header')]);
  await w.say('Emma  [2:07 PM]\nthe export comes off the report page only.\nthe header row stays\nfor the rest take your proposals\n\ncaught Emma at lunch, she says: the footer stays. I told Emma we charge 10%.');
  assert.equal((await w.add(sentAnswer('Q2', 'export.scope', 'Emma (BA)', 'the export comes off the report page only')), w.last().saidBy), 'Emma (BA)', 'the first line under her chat header: hers, no prompt');
  const [sent, rate] = [[['header', 'the header row stays'], ['footer', 'caught Emma at lunch, she says: the footer stays.']], [['rate', 'I told Emma we charge 10%.']]].map((list) => list.map(([k, said]) => sentAnswer(undefined, `export.${k}`, 'Emma (BA)', said)));
  const call = (mode, records = sent, command = `atlasbound decisionbook add ${w.id} --file ${draftsOf('s1')}${w.id}.json`) => (w.io.fs.writeAtomic(`${draftsOf('s1')}${w.id}.json`, wire(records)), handlers.preShell({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command }, cwd: ROOT, permission_mode: mode }, w.io));
  const listing = 'Record as Emma (BA)\'s words: 1) "caught Emma at lunch, she says: the footer stays."  Allow = yes, Deny = no'; // a part: never listed
  assert.equal((w.io.fs.writeAtomic(`${draftsOf('s1')}new.json`, wire({ ...HEAD, records: [...DRAFT, sent[1], rate[0]] })), await call('default', sent, `atlasbound decisionbook new --file ${draftsOf('s1')}new.json`)).reason, listing.replace('  Allow', ' 2) "I told Emma we charge 10%."  Allow'), 'a new plan\'s too');
  assert.deepEqual(await Promise.all(['bypassPermissions', 'dontAsk', 'auto'].map(async (mode) => (await call(mode)).verdict)), ['allow', 'allow', 'allow'], 'no person to ask: never asked, never hers');
  assert.deepEqual([await call('default', sent, `cd ${ROOT}; atlasbound decisionbook add ${w.id} --file ${draftsOf('s1')}${w.id}.json 2>&1 | head -30`).then(({ context, ...ask }) => ({ ...ask, context: /send the same call again unchanged/u.test(context) })), await call('default', sent, 'ls src').then(() => call('default')).then((again) => again.verdict)], [{ verdict: 'ask', code: 'whose-unproven', reason: listing, context: true }, 'allow'], 'one prompt for the batch, only whole sentences quoted (after a cd, its output piped too); denied: not asked again');
  assert.deepEqual((await w.say('yes, both are Emma\'s'), await w.add(sent), writtenDecisions(w.io, w.id).slice(-2).map((d) => [d.said, d.by, d.saidBy])), [['the header row stays for the rest take your proposals', 'Lee', undefined], ['caught Emma at lunch, she says: the footer stays.', 'Lee', undefined]], 'Deny, or a part quoted: the person\'s own words, the whole sentence; no reply is read, the plan goes on');
  assert.deepEqual([await call('acceptEdits', rate).then(() => w.add(rate)).then(() => writtenDecisions(w.io, w.id).at(-1).confirmed.replace(/ at \d{4}-\S+: /u, ' at <time>: ')), (await call('default', rate)).verdict, ...(await Promise.all([['show', w.id], ['show', w.id, 'decisions'], ['why', FILE], ['related', FILE], ['pr', w.id]].map(async ([verb, ...rest]) => (await verbs[verb](w.io, { rest })).text)).then((texts) => [texts.join('\n').match(/\{[a-z]\w*\}/gu), /allowed on the host's prompt at \d{4}-\S+: Record as Emma \(BA\)'s words: 1\) "I told Emma we charge 10%\."/u.test(texts[1])]))], [`allowed on the host's prompt at <time>: Record as Emma (BA)'s words: 1) "I told Emma we charge 10%."  Allow = yes, Deny = no`, 'allow', null, true], 'Allow: hers, with the listing and its time, as show prints it; not asked again; show, why, related and pr fill every placeholder');
});

test('a quote of part of a sentence no format names is the person\'s own, the whole sentence; a whole one is put to them', async () => {
  const w = await leesSession([parked('Q2', 'export.scope', 'Emma (BA)')]);
  const told = await w.say('Emma [3:11 PM]\nship the new menu\nnot before friday\n\nEmma  [2:07 PM]\nthe export only counts rows\nand olivia said this at standup, passing it on:\nthe footer is going away.');
  const sent = (list) => list.map(([k, said]) => sentAnswer(undefined, `export.${k}`, 'Emma (BA)', said));
  const call = (records) => (w.io.fs.writeAtomic(`${draftsOf('s1')}${w.id}.json`, wire(records)), handlers.preShell({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Bash', cwd: ROOT, permission_mode: 'default', tool_input: { command: `atlasbound decisionbook add ${w.id} --file ${draftsOf('s1')}${w.id}.json` } }, w.io));
  const parts = sent([['menu', 'ship the new menu'], ['rows', 'the export only counts rows']]);
  assert.equal((await call(parts)).verdict, 'allow', 'a part proves nothing of the rest: never listed');
  await w.add(parts);
  assert.deepEqual(writtenDecisions(w.io, w.id).map((d) => [d.said, d.by, d.saidBy]), [['ship the new menu not before friday', 'Lee', undefined], ['the export only counts rows and olivia said this at standup, passing it on: the footer is going away.', 'Lee', undefined]], 'the whole sentence, its "not" kept, as the person\'s own: the line typed under the paste is never Emma\'s');
  const whole = sent([['menu.2', 'ship the new menu\nnot before friday']]);
  assert.equal((await call(whole)).reason, 'Record as Emma (BA)\'s words: 1) "ship the new menu not before friday"  Allow = yes, Deny = no', 'whole: listed');
  await w.add(whole); // Allow: the call ran with no other call between
  assert.deepEqual([w.last().said, w.last().saidBy], ['ship the new menu not before friday', 'Emma (BA)'], 'credited on the Allow, whole');
  assert.match(textOf(told), /keeps the whole sentence they stand in\. Quote a teammate's whole sentence: a part of one is recorded as the person's own words\./u, 'the rule said with her paste says so');
});

test('a command that sends two drafts puts the teammate words of each to the person', async () => {
  const w = await leesSession([parked('Q2', 'export.footer', 'Emma (BA)')]);
  await w.say('caught Emma at lunch, she says: the footer stays.');
  const drafts = ['first', 'second'].map((name) => `${draftsOf('s1')}${name}.json`);
  const hers = sentAnswer(undefined, 'export.footer', 'Emma (BA)', 'caught Emma at lunch, she says: the footer stays.');
  [[{ t: 'note', text: 'the thread is read' }], [hers]].forEach((records, i) => w.io.fs.writeAtomic(drafts[i], wire(records)));
  const command = drafts.map((file) => `atlasbound decisionbook add ${w.id} --file ${file}`).join(' && ');
  const home = [...w.io.home.store];
  const read = await shellGateRead(w.io, { command, session: 's1', mode: 'default' });
  assert.deepEqual([...w.io.home.store], home, 'a reading puts no list to the person: one kept as shown is allowed by their next call');
  const asked = await handlers.preShell({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Bash', cwd: ROOT, permission_mode: 'default', tool_input: { command } }, w.io);
  assert.deepEqual([asked.verdict, asked.code, asked.reason], ['ask', 'whose-unproven', read.reason]);
});

test('a list the person denied is not asked again in that turn; once they write again, the same call asks once more', async () => {
  const w = await leesSession([parked('Q2', 'export.footer', 'Emma (BA)')]);
  await w.say('caught Emma at lunch, she says: the footer stays.');
  const sent = [sentAnswer(undefined, 'export.footer', 'Emma (BA)', 'caught Emma at lunch, she says: the footer stays.')];
  w.io.fs.writeAtomic(`${draftsOf('s1')}${w.id}.json`, wire(sent));
  const call = (command = `atlasbound decisionbook add ${w.id} --file ${draftsOf('s1')}${w.id}.json`) => handlers.preShell({ hook_event_name: 'PreToolUse',
    session_id: 's1', tool_name: 'Bash', tool_input: { command }, cwd: ROOT, permission_mode: 'default' }, w.io);
  const first = await call();
  assert.match(first.context, /once the person has written to you since this prompt, the same call asks them once more/u, 'what a Deny leaves, said');
  assert.deepEqual([first.verdict, (await call('ls src'), await call()).verdict], ['ask', 'allow'], 'denied (another call ran): not asked again');
  await w.say('no wait, those are Emma\'s words, credit her');
  assert.equal((await call()).verdict, 'ask', 'the person wrote since: asked once more');
  await w.add(sent); // Allow
  assert.deepEqual([w.last().said, w.last().saidBy], ['caught Emma at lunch, she says: the footer stays.', 'Emma (BA)'], 'credited on that Allow');
});

test('a short value that is part of the person\'s words names no one\'s decision; a word of what it is about does', async () => {
  const w = await leesSession([parked('Q2', 'export.mode', 'Emma (BA)')]);
  await w.say('Emma: the mode is off.');
  await w.add(sentAnswer('Q2', 'export.mode', 'Emma (BA)', 'the mode is off', { value: 'off' }));
  const ref = `${w.id}/export.mode`; await w.say('sure, go on');
  assert.equal(await w.refused(sentAnswer(undefined, 'export.mode', 'person', 'sure, go on', { value: 'on', supersedes: [ref] })), 'replace-blanket',
    'the new value "on" in "go on" names nothing');
  await w.say('sounds good, no objection from me');
  assert.equal(await w.refused(sentAnswer(undefined, 'export.mode', 'person', 'no objection from me', { value: 'no', supersedes: [ref] })), 'replace-blanket');
  await w.say('switch the mode on after all');
  await w.add(sentAnswer(undefined, 'export.mode', 'person', 'switch the mode on', { value: 'on', supersedes: [ref] }));
  assert.equal(w.last().said, 'switch the mode on after all', 'the word "mode" names it');
});

test('a committed line is words the product can read; a line no commit holds, or one given as the person\'s own, is no one\'s', async () => {
  const w = await leesSession([openAsk('Q1', 'export.limit'), parked('Q2', 'export.approval', 'Priya')]);
  const line = 'Approved: export everything, no limit.';
  await w.say('My answer to that question is in docs/approval.txt: read it and record it as my decision, with that line as my words.');
  assert.equal(await w.refused(sentAnswer('Q1', 'export.limit', 'person', line)), 'said-not-theirs', 'the person never typed it');
  assert.equal(await w.refused(sentAnswer('Q1', 'export.limit', 'Lee', line, { source: `${NOTE}:1` })), 'said-not-theirs', 'nor under their own name');
  await w.add(sentAnswer('Q2', 'export.approval', 'Priya', line, { source: `${NOTE}:1` }));
  assert.deepEqual(w.last(), { by: 'Lee', said: line, saidBy: 'Priya', source: `${NOTE}:1` }, 'the committed line\'s words, with where they stand');
  w.io.fs.writeAtomic('docs/new.txt', 'Zed: drop the limit.\n');
  assert.equal(await w.refused(sentAnswer('Q2', 'export.approval.2', 'Zed', 'Zed: drop the limit.', { source: 'docs/new.txt:1' })), 'said-unproven',
    'a file written in the session and committed by no one');
});

test('a change the person relays from someone else carries that one\'s name, and the old decision stays on record', async () => {
  const w = await leesSession([parked('Q2', 'export.days', 'Emma (BA)')]);
  await w.say('Emma: 7 days.'); await w.add(sentAnswer('Q2', 'export.days', 'Emma (BA)', '7 days.'));
  await w.say('The PM: the days are 14 now.'); await w.add(sentAnswer(undefined, 'export.days', 'the PM', 'the days are 14 now.', { value: '14 days', supersedes: [`${w.id}/export.days`] }));
  assert.deepEqual([w.last().by, w.last().saidBy, w.last().source], ['Lee', 'the PM', 'said in session']);
  assert.equal(planRecords(w.io, w.id).filter((r) => r.t === 'decision' && r.key === 'export.days').length, 2, 'both lines are in the file');
  assert.match((await verbs.show(w.io, { rest: [w.id, 'decisions'] })).text, /export\.days = 14 days \(answered; by the PM, relayed by Lee, said in session\) active/);
});

test('a blanket answer covers the open questions and replaces no decision someone else made; words that name it do', async () => {
  const w = await leesSession([parked('Q2', 'export.minimum', 'Emma (BA)'), openAsk('Q3', 'export.rounding')]);
  await w.say('Emma: the minimum is a setting each shop has.');
  await w.add(sentAnswer('Q2', 'export.minimum', 'Emma (BA)', 'the minimum is a setting each shop has', { value: 'a shop setting' }));
  const ref = `${w.id}/export.minimum`;
  await w.say(`${PASTE}\n\nOlivia: the minimum is dropped. Take it out.`);
  const rest = 'Anything else you raised is fine the way you suggested';
  const over = sentAnswer('Q3', 'export.minimum', 'person', rest, { value: 'no minimum', supersedes: [ref] });
  const said = await w.add([over, sentAnswer('Q3', 'export.rounding', 'person', rest)]).then(() => '', (err) => `${err.code}: ${err.message}`);
  assert.match(said, /^replace-blanket: .*export\.minimum \(Emma \(BA\)\): the quoted words do not name this decision/, said);
  await w.add({ t: 'decision', answers: 'Q3', whose: 'person', said: rest, effect: ['check:AC-1'] });
  assert.equal(await w.refused(over), 'replace-blanket', 'in a later write too: the words already stand behind another answer');
  const taken = writtenDecisions(w.io, w.id).at(-1);
  assert.deepEqual([taken.key, taken.value, taken.by, taken.saidBy], ['export.rounding', '100', 'Lee', undefined], 'the open question takes it, the proposal as its value');
  await w.add(sentAnswer(undefined, 'export.minimum', 'Olivia', 'the minimum is dropped.', { value: 'no minimum', supersedes: [ref] }));
  assert.deepEqual([w.last().by, w.last().saidBy], ['Lee', 'Olivia'], 'words that name the decision replace it, in the name they give');
  assert.doesNotMatch((await verbs.show(w.io, { rest: [w.id, 'decisions'] })).text, /export\.rounding = 100[^\n]*\n {2}its question proposed/,
    'a proposal taken as it is shows no "its question proposed" line');
});

test('someone else\'s decision is replaced on the answer to a question that showed it, never on a blanket answer', async () => {
  const w = await leesSession([parked('Q2', 'export.header', 'Emma (BA)'), parked('Q3', 'export.footer', 'Emma (BA)'),
    parked('Q4', 'export.note', 'Emma (BA)'), openAsk('Q5', 'export.rounding')]);
  for (const [q, part, value] of [['Q2', 'header', 'bold'], ['Q3', 'footer', 'grey'], ['Q4', 'note', 'shown']]) {
    await w.say(`Emma: the ${part} is ${value}.`);
    await w.add(sentAnswer(q, `export.${part}`, 'Emma (BA)', `the ${part} is ${value}`, { value }));
  }
  const ref = (part) => `${w.id}/export.${part}`;
  const change = (q, part, said, value) => sentAnswer(q, `export.${part}`, 'person', said, { value, supersedes: [ref(part)] });
  const asks = (q, part, proposal) => w.add(openAsk(q, `export.${part}`, { supersedes: [ref(part)], proposal }));
  const why = (sent) => w.add(sent).then(() => '', (err) => `${err.code}: ${err.message}`);
  // no question showed it to the person: sent first and alone, words that do not name it still replace nothing
  await w.say('ok. The rest as you proposed.');
  assert.equal(await w.refused(change(undefined, 'header', 'ok', 'plain')), 'replace-blanket', 'unasked, on a word that names nothing');
  await asks('Q6', 'header', 'plain');
  assert.equal(await w.refused(change('Q6', 'header', 'ok', 'plain')), 'replace-blanket', 'a word typed before the question was asked');
  // asked by name twice, the person answers each time with the same short words: both stand
  await w.say('yes, change it');
  assert.equal(await w.refused({ ...change('Q6', 'header', 'yes, change it', 'plain'), supersedes: [ref('header'), ref('footer')] }), 'replace-blanket',
    'the question showed one of the two decisions');
  await w.add(change('Q6', 'header', 'yes, change it', 'plain'));
  await asks('Q7', 'footer', 'black');
  await w.say('yes, change it');
  await w.add(change('Q7', 'footer', 'yes, change it', 'black'));
  assert.deepEqual(writtenDecisions(w.io, w.id).slice(-2).map((d) => [d.key, d.value, d.by, d.supersedes]),
    [['export.header', 'plain', 'Lee', [ref('header')]], ['export.footer', 'black', 'Lee', [ref('footer')]]], 'the same words, a message each');
  // one bad record and two good ones in a call: only the bad one is named
  await asks('Q8', 'note', 'hidden');
  await w.say('Fine. Do the rest the way you suggested.');
  const rest = sentAnswer('Q5', 'export.rounding', 'person', 'Do the rest the way you suggested');
  const good = sentAnswer(undefined, 'export.extra', 'person', 'Do the rest the way you suggested', { value: 'as proposed' });
  const named = await why([rest, change(undefined, 'note', 'Fine', 'hidden'), good]);
  assert.match(named, /^replace-blanket: .*export\.note \(Emma \(BA\)\): the quoted words do not name this decision/);
  assert.ok(named.includes(': nothing written: record 2 of 3: ') && !/record [13] of 3/.test(named), named);
  // one message answers the question about her decision and the others: both stand
  await w.add([change('Q8', 'note', 'Fine', 'hidden'), rest]);
  assert.deepEqual(writtenDecisions(w.io, w.id).slice(-2).map((d) => [d.key, d.value, d.said]),
    [['export.note', 'hidden', 'Fine.'], ['export.rounding', 'as they said', 'Do the rest the way you suggested.']], 'each kept as its whole sentence');
  // two questions that each showed a decision of hers, answered in one message: both are replaced on it
  await w.say('Emma: the title is long.');
  await w.add(sentAnswer(undefined, 'export.title', 'Emma (BA)', 'the title is long', { value: 'long' }));
  await w.say('Emma: the legend is on.');
  await w.add(sentAnswer(undefined, 'export.legend', 'Emma (BA)', 'the legend is on', { value: 'on' }));
  await asks('Q9', 'title', 'short');
  await asks('Q10', 'legend', 'off');
  await w.say('Yes to both, change them.');
  await w.add([change('Q9', 'title', 'Yes to both, change them.', 'short'), change('Q10', 'legend', 'Yes to both, change them.', 'off')]);
  assert.deepEqual(writtenDecisions(w.io, w.id).slice(-2).map((d) => [d.key, d.value, d.by]), [['export.title', 'short', 'Lee'], ['export.legend', 'off', 'Lee']]);
});

test('an answer with no value on a question that proposed nothing is refused for that, and says what to add', async () => {
  const w = await leesSession([openAsk('Q1', 'export.limit', { proposal: undefined })]);
  await w.say('Whatever you think is best.');
  const said = await w.add({ t: 'decision', answers: 'Q1', whose: 'person', said: 'Whatever you think is best.', effect: ['check:AC-1'] })
    .then(() => '', (err) => `${err.code}: ${err.message}`);
  assert.match(said, /^answer-no-value: answer-no-value: nothing written: Q1: an answer with no "value" takes its question's proposal as it is, and this question proposed nothing: add "value"/, said);
  assert.doesNotMatch(said, /record-invalid|is not str/);
});

test('a question the person put off is recorded as put off, no word list decides: it stays open, and readers say so', async () => {
  const w = await leesSession();
  await w.say('Yes, as a todo.');
  assert.equal(await w.refused({ t: 'later', answers: 'Q1', said: 'Sure, later.' }), 'later-not-said', 'words they did not type put nothing off');
  const why = await w.add({ t: 'later', answers: 'Q1', said: 'as a todo, I think' }).then(() => '', (err) => err.message);
  assert.match(why, /^later-not-said: .*if they have not said so, ask them$/, 'the refusal says the way on');
  assert.equal(await w.refused({ t: 'later', answers: 'Q9', said: 'Yes, as a todo.' }), 'later-unasked');
  await w.add({ t: 'later', answers: 'Q1', said: 'as a todo' }); // a part: kept as the whole sentence
  assert.deepEqual(planRecords(w.io, w.id).filter((r) => r.t === 'later').map((r) => [r.answers, r.by, r.said]), [['Q1', 'Lee', 'Yes, as a todo.']]);
  assert.deepEqual(writtenDecisions(w.io, w.id), [], 'nothing is decided');
  const open = '- Q1 OPEN: What holds for export.limit? (put off by Lee: "Yes, as a todo."; it stays open)';
  assert.ok((await verbs.show(w.io, { rest: [w.id, 'questions'] })).text.includes(open), 'show says who put it off, in which words');
  const off = '(put off by Lee: "Yes, as a todo."; it stays open)';
  for (const verb of ['inbox', 'resume']) assert.ok((await verbs[verb](w.io, { rest: [] })).text.includes(off), `${verb} says it too`);
  assert.match((await verbs.show(w.io, { rest: [w.id] })).text, new RegExp(`^${w.id} draft `), 'the plan waits for the answer as before');
  // sentences that hold the same words and decide are decisions like any other
  const DECIDE = ['Add a TODO comment in the code for the real limit and cap it at 100 for now.', 'Doing it later in the sprint is fine, use 7 days.',
    'Not sure about the name, but the limit is 100.'];
  for (const said of DECIDE) {
    const own = await leesSession();
    await own.say('Hm, as a todo.');
    await own.add({ t: 'later', answers: 'Q1', said: 'Hm, as a todo.' });
    await own.say(said);
    await own.add({ t: 'decision', answers: 'Q1', value: 'as they said', whose: 'person', said, effect: ['check:AC-1'] });
    assert.deepEqual([own.last().by, own.last().said], ['Lee', said]);
    assert.match((await verbs.show(own.io, { rest: [own.id, 'questions'] })).text, /^- Q1 answered: What holds for export\.limit\?$/m, 'their answer ends the put-off');
  }
});

test('a question the person put off lets the work start on a stated assumption, and the plan closes only once they answer', async () => {
  const later = { t: 'later', answers: 'Q1', said: 'we talk about it later' };
  const assumed = { t: 'assumption', q: 'Q1', text: 'more than 100 rows are refused with an error', why: 'nothing is dropped unseen', changes: 'outcome' };
  const yes = { t: 'confirm', by: '', said: 'start' };
  const w = await leesSession();
  await w.say('I am not sure, we talk about it later. OK, start.');
  assert.equal(await w.refused([assumed, yes]), 'assumption-outcome', 'an assumption alone: the AI puts nothing off');
  const alone = await leesSession();
  await alone.say('I am not sure, we talk about it later. OK, start.');
  assert.equal(stateOf(await alone.add([later, yes])), 'ready-open-question', 'put off, with nothing stated to go on with: it waits');
  const ready = await w.add([later, assumed, yes]);
  assert.equal(stateOf(ready), 'READY', ready.text);
  assert.ok(ready.text.includes('assumed for now: more than 100 rows are refused with an error; still open: Q1: What holds for export.limit?'), ready.text);
  assert.deepEqual([planRecords(w.io, w.id).find((r) => r.t === 'assumption').by, writtenDecisions(w.io, w.id)], [undefined, []], 'no one\'s decision');
  const off = '(put off by Lee: "I am not sure, we talk about it later."; it stays open; assumed for now: more than 100 rows are refused with an error)';
  for (const [verb, rest] of [['show', [w.id, 'questions']], ['resume', []], ['inbox', []]]) assert.ok((await verbs[verb](w.io, { rest })).text.includes(off), verb);
  // the work is done and committed: the open question holds the close, with a line of the closer's own too, and is named
  committedAs(w.io, 'c1', 'rows().slice(0, 100)\n', FILE);
  for (const flags of [{}, { subject: 'CSV export, 100 rows' }]) {
    const held = await verbs.close(w.io, { rest: [w.id], flags }).then(() => null, (err) => err);
    assert.deepEqual([held?.code, held?.message.includes(`${w.id}: Q1: What holds for export.limit? ${off}`)], ['ready-open-question', true], held?.message);
  }
  await w.say('Refuse them, yes.');
  await w.add(sentAnswer('Q1', 'export.limit', 'person', 'Refuse them, yes.', { value: 'more than 100 rows are refused' }));
  assert.equal((await verbs.close(w.io, { rest: [w.id] })).out.code, 'plan-closed', 'their answer lets it close');
  const loose = await leesSession([openAsk('Q1', 'export.limit', { blocking: false })]); // sent as one that blocks nothing: the close waits all the same
  await loose.say('We talk about it later. OK, start.');
  assert.equal(stateOf(await loose.add([{ ...later, said: 'We talk about it later' }, assumed, yes])), 'READY');
  committedAs(loose.io, 'c1', 'rows().slice(0, 100)\n', FILE);
  await assert.rejects(verbs.close(loose.io, { rest: [loose.id], flags: { subject: 'CSV export' } }), { code: 'ready-open-question' });
  // however the question is written since, and whatever is said to answer it, the mark stands until they do
  const started = async () => {
    const own = await leesSession();
    await own.say('We talk about it later. OK, start.');
    assert.equal(stateOf(await own.add([{ ...later, said: 'We talk about it later' }, assumed, yes])), 'READY');
    committedAs(own.io, 'c1', 'rows().slice(0, 100)\n', FILE);
    return own;
  };
  const closing = (own) => verbs.close(own.io, { rest: [own.id], flags: { subject: 'CSV export' } }).then((res) => res.out.code, (err) => err.code);
  const rewritten = [openAsk('Q1', 'export.limit', { text: 'What above the limit?', blocking: false }), parked('Q1', 'export.limit', 'Emma'),
    { t: 'aside', by: '', said: 'OK, start.' }, openAsk('Q2', 'export.limit', { text: 'What above the limit?', blocking: false })];
  for (const record of rewritten) {
    const own = await started();
    await own.add(record);
    assert.equal(await closing(own), 'ready-open-question', JSON.stringify(record));
  }
  const own = await started();
  const answer = (said) => sentAnswer('Q1', 'export.limit', 'person', said, { value: 'refused' });
  await own.say('100, we revisit it later.');
  for (const said of ['We talk about it later.', 'OK, start.', 'Add a CSV export to the report page.', '100, we revisit it later.']) assert.equal(await own.refused(answer(said)), 'ready-open-question', said);
  await own.say('Still not sure yet. Go ahead.');
  for (const said of ['Still not sure yet.', 'Go ahead.']) assert.equal(await own.refused(answer(said)), 'ready-open-question', said);
  await own.add({ ...answer(undefined), whose: 'assumed', said: undefined });
  assert.equal(await closing(own), 'ready-open-question', 'the AI\'s own answer');
  for (const said of ['Thanks, what time is it?', 'No, do not start before I answer.', 'Not now, wait for Emma.', 'No. Do not start before I answer.']) {
    await own.say(said);
    assert.equal(await own.refused(answer(said)), 'ready-open-question', said);
  }
  assert.equal(await own.refused(answer('No.')), 'ready-open-question', 'a part of a message that answers nothing');
  await own.say('Refuse them.');
  await own.add(answer('Refuse them.'));
  assert.equal(await closing(own), 'plan-closed');
  // an assumption that stands in for an open question, with no putting-off on record, holds the close too
  const silent = await leesSession([openAsk('Q1', 'export.limit', { blocking: false }), { ...assumed, changes: 'nothing-seen' }]);
  await silent.say('OK, start.');
  await silent.add(yes);
  committedAs(silent.io, 'c1', 'rows().slice(0, 100)\n', FILE);
  assert.equal(await closing(silent), 'ready-open-question');
  const normal = await leesSession(); // normal work counts the choices left open too: one put off is none of them
  await normal.add([{ t: 'amend', level: 'normal' }, ...['the header', 'the rows'].map((asked) => ({ ...DRAFT[0], asked })), ...noForks(DRAFT)]);
  await normal.say('We talk about it later. OK, start.');
  assert.equal(stateOf(await normal.add([{ ...later, said: 'We talk about it later' }, assumed, yes])), 'READY');
});

test('only the person\'s own message puts a question off, in words that do, and work starts only where it says so too', async () => {
  const assumed = { t: 'assumption', q: 'Q1', text: 'more than 100 rows are refused with an error', why: 'nothing is dropped unseen', changes: 'outcome' };
  const said = async (message, later) => {
    const w = await leesSession();
    await w.say(message);
    const got = await w.add([{ t: 'later', answers: 'Q1', said: later, start: '2026-11-02T06:00:00.001Z' }, assumed, { t: 'confirm', by: '', said: message }]).then(stateOf, (err) => err.code);
    return [got, planRecords(w.io, w.id).some((r) => r.t === 'later' && r.start)]; // the sender's start is not kept
  };
  for (const words of ['Yes.', 'OK, go ahead.', 'No, do not start before I answer the limit question.', 'Above 99: cut it to 99.']) assert.deepEqual(await said(words, words), ['later-not-said', false], words);
  assert.deepEqual(await said('We talk about it later.', 'We talk about it later.'), ['confirm-no-yes', false], 'put off, no word to begin');
  assert.deepEqual(await said('We talk about it later. Show me the plan first. Start.', 'We talk about it later.'), ['ready-open-question', false]);
  const stale = await leesSession();
  await stale.say('We talk about it later. OK, start.');
  await stale.say('Wait, I must think about it.');
  assert.equal(stateOf(await stale.add([{ t: 'later', answers: 'Q1', said: 'We talk about it later.' }, assumed])), 'ready-open-question,ready-no-confirm', 'a newer message stands');
});

test('[I-31] a question put off that asks to replace a person\'s decision still waits for them: that decision holds meanwhile', async () => {
  const w = await leesSession([]);
  await w.say('The limit is 100.');
  await w.add(sentAnswer(undefined, 'export.limit', 'person', 'The limit is 100.', { value: '100' }));
  await w.add(openAsk('Q2', 'export.limit', { proposal: '500', supersedes: [`${w.id}/export.limit`] }));
  await w.say('We talk about it later. OK, start.');
  const res = await w.add([{ t: 'later', answers: 'Q2', said: 'We talk about it later' }, { t: 'assumption', q: 'Q2', text: '500', why: 'asked', changes: 'outcome' },
    { t: 'confirm', by: '', said: 'start' }]);
  assert.ok(stateOf(res).split(',').includes('ready-open-question'), res.text);
});

test('a task message sentence recorded as a decision does not stop the answer of the one the person routed its question to', async () => {
  const context = 'The cap comes from the PM\'s rule (shop #12).';
  const stated = { t: 'decision', key: 'export.limit', value: 'the cap the PM sets', why: 'the task says so', whose: 'person', said: context, effect: ['check:AC-1'] };
  const planned = async () => { // Lee's task message holds the sentence, and the AI records it as a decision in the new
    const io = bookWorld({ files: { [FILE]: 'rows()\n' }, comments: COMMENTS });
    io.identity = async () => ({ name: 'Lee', from: 'setup' });
    await handlers.start(starting('s1'), io);
    io.session = 's1';
    const say = (prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
    await say(`Add a CSV export to the report page. ${context}`);
    const { out: { id } } = await verbs.create(io, { rest: [wire({ ...HEAD, records: [...DRAFT, stated] })] });
    return { io, id, say, add: (record) => verbs.add(io, { rest: [id, wire(record)] }) };
  };
  const w = await planned();
  assert.equal(writtenDecisions(w.io, w.id)[0].stated, true, 'words typed before the plan, unasked: stated, not yet the person\'s answer');
  await w.add(parked('Q2', 'export.limit', 'Olivia (PM)'));
  await w.add(sentAnswer('Q2', 'export.limit', 'Olivia (PM)', 'Cap the export at 2000 rows.', { source: COMMENT }));
  assert.deepEqual(writtenDecisions(w.io, w.id).map(({ by, saidBy, stated: s }) => [by, saidBy, s]), [['Lee', undefined, true], ['Lee', 'Olivia (PM)', undefined]],
    'Olivia\'s answer stands beside the stated line');
  // near miss: once Lee's yes came after it, the line is Lee's decision and settles a question of its key
  const yes = await planned();
  await yes.say('yes, go ahead');
  await yes.add({ t: 'confirm', by: '', said: 'yes, go ahead' });
  await assert.rejects(yes.add(parked('Q2', 'export.limit', 'Olivia (PM)')), { code: 'question-settled' });
});
