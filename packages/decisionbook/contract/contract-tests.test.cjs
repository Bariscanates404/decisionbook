// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A contract catches the change that breaks it: a term's command, bound once in a committed file and confirmed by the person, is owed by
// any work that changes a file a card's scope or a pin's paths cover, or the card itself, until green on what it ships; no session binds
// its way out; `contract check` says each term's one state, and nothing a file or a row holds prints a line of its own.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const kit = require('@atlasbound/kit');
const treaty = require('@atlasbound/treaty');
const { TERMS, commitOf, providerOf, pinnedAt, pinnedWorld, contractCardOf } = require('./pinned.cjs');
const { personConfirms: confirmBy } = require('./confirming.cjs');
const { ROOT, handed, begin, added, readFor, readyOne, writeConfig, starting, closeAnswer, committedAs, stepRows } = require('./world.cjs');

const FILE = 'src/report/export.js';
const PAY = 'src/payments/pay.js';
const CARD = 'contracts/payments/payment-completed.card.json';
const SPEC = 'test/contracts/payments.test.js';
const BOUND = '.decisionbook/contract-tests.ndjson';
const EVENT = 'event.payment-completed';
const RUN = `node --test --test-name-pattern ${EVENT} ${SPEC}`;
const SCHEMA = '{"type":"object"}';
const REFUND = { id: 'route.refund', kind: 'http-route', says: { method: 'POST', path: '/refunds', errors: [404] }, text: 'Refunds one paid order.',
  schema: { path: 'schemas/refund.json', digest: `sha256:${kit.hash.sha256(Buffer.from(SCHEMA, 'utf8'))}` } };
const REPEAT = { id: 'at-least-once', kind: 'decision', says: { key: 'payments.event.repeat' }, text: 'Sent at least once.' };
const cardOver = (scope, more = []) => JSON.stringify(contractCardOf({ scope, terms: [...contractCardOf().terms, ...more] }));
const specFiles = { [SPEC]: `test('contract ${EVENT}', () => {});\ntest('contract tm-minor-units', () => {});\n` };
const boundRowLine = (row) => `${JSON.stringify({ schema: 'decisionbook-contract-test/1', ...row })}\n`;
const EVENT_ROW = { card: 'payments/payment-completed', term: EVENT, command: RUN, file: SPEC };
const testRan = (io, command, green = true, cwd = undefined) => handlers.check({ hook_event_name: green ? 'PostToolUse' : 'PostToolUseFailure',
  session_id: 's1', tool_name: 'Bash', tool_input: { command }, ...(cwd && { cwd }) }, io);
const bindTerm = (io, whose, term, flags = { command: RUN, file: SPEC }) => verbs.contractTest(io, { rest: [whose, term], flags });
const testRefused = (run) => run.then(() => null, (err) => [err.code, err.detail || null]);
const bindRefused = (io, whose, term, flags) => testRefused(bindTerm(io, whose, term, flags));
const termStatesOf = (judged) => judged.terms.map((term) => [term.id, term.state]);
const checkOf = async (io, args = {}) => {
  const { out, text, exit = 0 } = await verbs.contractCheck(io, { rest: [], ...args });
  return { out, exit, lines: text.split('\n').slice(0, -1).map((line) => line.split(' (signed by')[0]) }; // who signed: contract-sign.test
};
const commitWork = (io, sha, files) => { io.state.commits = [...io.state.commits, { sha, subject: 'Report export is slow', body: '', files, after: 'h0' }]; }; // the work as a person commits it

/** A repository whose payments card covers `scope`, its test bound, and a READY plan on the report code with its work committed. */
async function boundCardWorld(scope, more = {}) {
  const io = pinnedWorld({ files: { [FILE]: 'a\n', [PAY]: 'a\n', [CARD]: cardOver(scope), ...specFiles, ...more } });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  await bindTerm(io, CARD, EVENT).then(() => confirmBy(io, CARD, EVENT));
  committedAs(io, 'c1', 'b\n');
  return { io, id };
}

test('contract test keeps a term\'s command and test file one row a line, with the line that lets git join two branches\' rows', async () => {
  const io = pinnedWorld({ files: { [CARD]: cardOver(['src/payments/**'], [REPEAT]), ...specFiles, 'test/other.test.js': '// at-least-once\n' } });
  const { out, text } = await bindTerm(io, CARD, EVENT, { command: `  node  --test   --test-name-pattern ${EVENT} ${SPEC} `, file: SPEC });
  assert.deepEqual(out, { code: 'contract-test-bound', ...EVENT_ROW, whose: CARD, store: BOUND, dropped: 0 });
  assert.ok(text.startsWith(`contract test bound: card payments/payment-completed, term ${EVENT}: \`${RUN}\` is its test (${SPEC}); kept in ${BOUND}: commit it `));
  ['run it from the repository\'s root, word for word', 'does not prove that the test can fail', 'is the person\'s (contract unbind)', `confirms it in their own terminal: ${handed(`decisionbook contract confirm ${CARD} ${EVENT}`)}; until then the term is not verified`]
    .forEach((said) => assert.ok(text.includes(said), said));
  await bindTerm(io, CARD, 'at-least-once', { command: 'node --test test/other.test.js', file: 'test/other.test.js' });
  const again = await bindTerm(io, CARD, EVENT);
  assert.deepEqual([again.out.code, again.text], ['contract-test-held',
    `contract test: card payments/payment-completed, term ${EVENT} is already bound to this command and test file (${SPEC}): nothing was written\n`]);
  assert.equal(io.fs.readText(BOUND), boundRowLine({ card: 'payments/payment-completed', term: 'at-least-once', command: 'node --test test/other.test.js',
    file: 'test/other.test.js' }) + boundRowLine(EVENT_ROW));
  assert.deepEqual([io.fs.readText('.gitattributes'), io.fs.exists(treaty.LAYOUT.pins)], [`${BOUND} merge=union\n`, false]);
});

test('contract test refuses what is no card or pin here, a term it lacks, a file that is no test, a command not naming it', async () => {
  const pricing = providerOf();
  const first = pricing.revise([TERMS.minor, TERMS.writer]);
  const io = pinnedWorld({ pins: { 'booking.ct-price': pinnedAt(pricing, first, { here: true, terms: ['tm-minor-units'] }), torn: '{"schema": ' },
    files: { [CARD]: cardOver(['src/payments/**']), ...specFiles, 'contracts/payments/broken.card.json': JSON.stringify(contractCardOf({ side: 'both' })),
      '.atlasbound/drafts/payment-completed.card.json': cardOver(['src/payments/**']), 'test/empty.test.js': 'test(\'nothing\', () => {});\n' } });
  const flags = { command: RUN, file: SPEC };
  const said = (why) => verbs.contractTest(io, { rest: [CARD, EVENT], flags: { ...flags, ...why } }).then(() => null, (err) => err.detail.split(/[,:]/u)[0]);
  assert.deepEqual([
    await bindRefused(io, 'contracts/payments/none.card.json', EVENT, flags), await bindRefused(io, '.atlasbound/drafts/payment-completed.card.json', EVENT, flags),
    await bindRefused(io, 'booking.ct-other', 'tm-minor-units', flags), await bindRefused(io, 'torn', 'tm-minor-units', flags),
    await bindRefused(io, 'contracts/payments/broken.card.json', EVENT, flags),
    await bindRefused(io, CARD, 'event.refunded', flags), await bindRefused(io, 'booking.ct-price', 'tm-writer', flags),
    await bindRefused(io, CARD, EVENT, { ...flags, file: 'test/empty.test.js' }),
    await bindRefused(io, CARD, EVENT, { file: SPEC }), await bindRefused(io, CARD, undefined, flags),
  ], [['card-missing', null], ['contract-none-here', null], ['contract-none-here', null], ['contract-pin-invalid', null],
    ['card-malformed', 'Card.side'], ['contract-term-unknown', EVENT], ['contract-term-unknown', 'tm-minor-units'], ['contract-test-unnamed', EVENT],
    ['plan-args', 'contract test <card file | pin> <term id> --command "<one line>" --file <test file>[,<file>...]'],
    ['plan-args', 'contract test <card file | pin> <term id> --command "<one line>" --file <test file>[,<file>...]']]);
  // a file that is no test file says which it is; a command that passes whatever the term does (`true`) is no test of it
  assert.deepEqual([await said({ file: 'test/gone.test.js' }), await said({ file: '../outside.test.js' }), await said({ file: CARD }),
    await said({ file: `${treaty.LAYOUT.pins}/booking.ct-price.json` }), await said({ file: BOUND }), await said({ file: 'test' })],
  ['no file at that path', 'outside this repository', 'a card', 'a card', 'a card', 'the disk does not hand it over as a regular file\'s text (a folder']);
  assert.deepEqual([await said({ command: 'true' }), await said({ command: `echo ${EVENT}` }), await said({ command: '   ' }),
    await said({ command: `npm test ${EVENT}\nnpm run lint` }), await said({ command: `${RUN} ${'x'.repeat(200)}` })],
  ['none of its words is the test file\'s path', 'none of its words is the test file\'s path',
    'not one plain line of at most 200 characters', 'not one plain line of at most 200 characters', 'not one plain line of at most 200 characters']);
  assert.equal(io.fs.exists(BOUND), false, 'a refused binding writes nothing');
  const bound = await bindTerm(io, 'booking.ct-price', 'tm-minor-units', { command: `node --test ${SPEC}`, file: SPEC });
  assert.deepEqual([bound.out.pin, bound.out.revision, io.fs.readText(BOUND)], ['booking.ct-price', first.revision,
    boundRowLine({ pin: 'booking.ct-price', term: 'tm-minor-units', command: `node --test ${SPEC}`, file: SPEC, revision: first.revision })]);
});

test('[I-47] a work that changes a file in a card\'s scope closes only once the bound command ran green on what it ships', async () => {
  const { io, id } = await boundCardWorld(['src/report/**']);
  const held = await handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io);
  assert.deepEqual([held.verdict, held.code, held.reason.includes(`${RUN} (the test bound to a contract this work crosses`)], ['deny', 'stop-unproven', true]);
  const unrun = await closeAnswer(io, id);
  assert.deepEqual([unrun[0], unrun[1].endsWith(`: ${RUN} (the test bound to a contract this work crosses: run it from the repository's root)`)],
    ['close-unproven', true], 'not run: close waits, and says the command is a contract\'s test');
  assert.equal((await testRan(io, RUN, false)).code, 'check-red');
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'red: close waits');
  assert.equal((await testRan(io, RUN, true, `${ROOT}/src`)).code, 'check-other', 'a run from another folder is another run: nothing kept');
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven');
  assert.deepEqual([(await testRan(io, RUN, true, ROOT)).code, stepRows(io, 'decisionbook.check').at(-1).n.tests], ['check-green', 1]);
  committedAs(io, 'c2', 'c\n'); // an edit after the green run: it proved the tree before it
  assert.ok((await closeAnswer(io, id))[1].endsWith(`the work changed after the last run kept for it: ${FILE}`));
  await testRan(io, RUN);
  assert.equal(await closeAnswer(io, id), null, 'green on the tree it ships: closed');
});

test('what a work owes is read from the files it changed: one outside its plan\'s paths owes, and a glob\'s stem owes nothing', async () => {
  const { io, id } = await boundCardWorld(['src/payments/**']);
  assert.equal((await testRan(io, RUN, false)).code, 'check-red', 'kept for the plan: its work may come to owe it');
  io.fs.writeAtomic(PAY, 'b\n'); // the report plan's work changes a payments file: its paths name none
  commitWork(io, 'c2', [PAY]);
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'a changed file inside the scope owes the card\'s tests');
  const wide = await boundCardWorld(['src/**/*.proto', 'src/report/*.proto']);
  assert.equal(await closeAnswer(wide.io, wide.id), null, 'a scope that covers no changed file owes nothing, wherever its glob starts');
});

test('a card the work breaks, removes or narrows still owes its bound tests, and a card file that is none holds the close', async () => {
  const worlds = { broken: '{', narrowed: cardOver(['src/none/**']), removed: null };
  for (const [how, text] of Object.entries(worlds)) {
    const { io, id } = await boundCardWorld(['src/report/**']);
    await testRan(io, RUN, false);
    if (text === null) io.fs.remove(CARD);
    else io.fs.writeAtomic(CARD, text);
    commitWork(io, 'c2', [CARD]);
    const refused = await closeAnswer(io, id);
    assert.deepEqual([refused[0], refused[1].includes(RUN), refused[1].includes('contract changed: the card or pin file is not the one the person confirmed')], ['close-unproven', true, true], `${how}: the red command is still owed, and the person's confirmation`);
    assert.equal(refused[1].includes(`${CARD} is no contract card (card-malformed: `), how === 'broken', `${how}: a card that is none is said`);
    await testRan(io, RUN);
    await (how === 'removed' ? verbs.contractUnbind(io, { rest: [CARD, EVENT] }) : confirmBy(io, CARD, EVENT).catch(() => null));
    assert.equal((await closeAnswer(io, id))?.[0] ?? null, how === 'broken' ? 'close-unproven' : null, `${how}: confirmed or unbound, all but a card that is none close`);
  }
});

test('no session binds its way out: another command or file for a bound term is the person\'s, through contract unbind', async () => {
  const { io, id } = await boundCardWorld(['src/report/**']);
  await testRan(io, RUN, false);
  const call = handed(`decisionbook contract unbind ${CARD} ${EVENT}`);
  assert.deepEqual([await bindRefused(io, CARD, EVENT, { command: `node --test ${SPEC}`, file: SPEC }), await bindRefused(io, CARD, EVENT, { command: RUN, file: FILE })],
    [['contract-test-taken', call], ['contract-test-unnamed', EVENT]]);
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'the red command is still the one owed');
  assert.deepEqual(await testRefused(verbs.contractUnbind(io, { rest: [CARD, 'event.other'] })), ['contract-test-unbound', null]);
  const { out, text } = await verbs.contractUnbind(io, { rest: [CARD, EVENT] });
  assert.deepEqual([out.removed, text, io.fs.readText(BOUND)], [1,
    `contract unbind: 1 binding(s) of term ${EVENT} taken out of ${BOUND}: commit it; the term can be bound again\n`, '']);
  assert.equal((await bindTerm(io, CARD, EVENT, { command: `node --test ${SPEC}`, file: SPEC })).out.code, 'contract-test-bound', 'bound again after the person\'s unbind');
});

test('a binding file a merge tore costs no other row, holds the close in words, and never stops the keeper of runs', async () => {
  const { io, id } = await boundCardWorld(['src/report/**']);
  const theirs = { card: 'payments/payment-completed', term: 'at-least-once', command: `node --test ${SPEC}`, file: SPEC };
  io.fs.writeAtomic(BOUND, `<<<<<<< ours\n${boundRowLine(EVENT_ROW)}=======\n${boundRowLine(theirs)}>>>>>>> theirs\n${boundRowLine({ ...EVENT_ROW, command: `echo ${EVENT}` })}`);
  assert.equal((await testRan(io, RUN)).code, 'check-green', 'the keeper keeps on');
  const refused = await closeAnswer(io, id);
  assert.deepEqual([refused[0], refused[1].includes(`lines 1, 3, 5 of ${BOUND} are no rows of bound tests`), refused[1].includes(`echo ${EVENT}`)],
    ['close-unproven', true, true], 'the torn lines hold the close, and a term a merge bound twice owes both commands');
  const { out, exit, lines } = await checkOf(io);
  assert.deepEqual([exit, termStatesOf(out.cards[0]), out.orphans.map((row) => row.term), out.torn.lines], [1, [[EVENT, 'bound-twice']], ['at-least-once'], [1, 3, 5]]);
  assert.ok(lines.includes(`bound test with no term: card payments/payment-completed, term at-least-once (the card, the pin or the term is gone): the person takes it out (atlasbound decisionbook contract unbind ${CARD} at-least-once)`));
  const unbound = await verbs.contractUnbind(io, { rest: [CARD, 'at-least-once'] });
  assert.ok(unbound.text.endsWith(`(3 line(s) of ${BOUND} that were no rows were taken out)\n`), 'a write says the lines that went with it');
  assert.equal(io.fs.readText(BOUND), boundRowLine({ ...EVENT_ROW, command: `echo ${EVENT}` }) + boundRowLine(EVENT_ROW));
});

/** A clone whose booking module pins pricing's contract (read from the clone's own git objects), with a plan READY on the booking code. */
async function pinWorld() {
  const pricing = providerOf();
  const first = pricing.revise([TERMS.minor, TERMS.writer]);
  const second = pricing.revise([{ ...TERMS.minor, says: { ...TERMS.minor.says, scale: 0 } }, TERMS.writer]);
  const pins = { 'booking.ct-price': pinnedAt(pricing, first, { here: true, terms: ['tm-minor-units'] }) };
  const objects = { [commitOf(1)]: { [pricing.path]: first.bytes }, [commitOf(2)]: { [pricing.path]: second.bytes } };
  const io = pinnedWorld({ pins, trust: pricing.trust, objects, files: { 'apps/booking/price.js': '// price\n', ...specFiles } });
  writeConfig(io, { protect: ['apps/**'] });
  await handlers.start(starting('s1'), io);
  const id = await begin(io, { title: 'Round the price in one place', kind: 'refactor', level: 'micro' });
  await added(io, id, [{ t: 'research', tool: 'read', asked: 'where the price is rounded', answer: 'in one place', source: 'apps/booking/price.js:1' },
    { t: 'link', rel: 'plans', to: 'file:apps/booking/price.js', why: 'the price code' }]);
  await added(io, id, { t: 'assumption', text: 'tm-minor-units: the price stays an integer of minor units', why: 'the contract ct-price', changes: 'nothing-seen' });
  await readFor(io, id, ['apps/booking/price.js']);
  const made = await added(io, id, { t: 'confirm', by: 'Amy', said: 'yes, go ahead' });
  assert.equal(made.out.state.ready, true, 'the plan is READY over its pin');
  await bindTerm(io, 'booking.ct-price', 'tm-minor-units', { command: `node --test ${SPEC}`, file: SPEC }).then(() => confirmBy(io, 'booking.ct-price'));
  return { io, id, run: `node --test ${SPEC}`, moved: pinnedAt(pricing, second, { here: true, commit: commitOf(2), terms: ['tm-minor-units'] }) };
}

test('a work that changes a file under a pin\'s consumer paths closes only once the relied term\'s bound command ran green on it', async () => {
  const { io, id, run } = await pinWorld();
  committedAs(io, 'c1', '// price, rounded once\n', 'apps/booking/price.js');
  const unrun = await closeAnswer(io, id);
  assert.deepEqual([unrun[0], unrun[1].includes(run)], ['close-unproven', true]);
  await testRan(io, run, false);
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'red: close waits');
  await testRan(io, run);
  assert.equal(await closeAnswer(io, id), null, 'green on the tree it ships: closed');
});

test('contract check says each term\'s state on the contract\'s own files, non-zero on a broken term or a moved schema', async () => {
  const io = pinnedWorld({ files: { [PAY]: 'a\n', [FILE]: 'a\n', [CARD]: cardOver(['src/payments/**'], [REPEAT, REFUND]), 'schemas/refund.json': SCHEMA, ...specFiles } });
  await bindTerm(io, CARD, EVENT).then(() => confirmBy(io, CARD));
  const checked = async () => {
    const { out, exit, lines } = await checkOf(io);
    return [out.code, exit, termStatesOf(out.cards[0]).map(([, state]) => state).join(' '), lines];
  };
  const said = (event, counted) => ['no pin applies', '0 of 0 verified',
    'bound tests, judged on each contract\'s own files as they are (its scope or consumer paths, its card or pin, its schema files, the test file); an edit elsewhere moves nothing here:',
    'contract card payments/payment-completed (level 3: inside)', `  ${EVENT}: ${event}`, '  at-least-once: no test (decision)', '  route.refund: no test',
    `terms: ${counted}, 0 schema moved`, 'verified says the bound command ran green on that tree; it does not say the test can fail: only a term broken once and seen red shows that'];
  const first = await checked();
  assert.deepEqual([first.slice(0, 3), first[3].slice(0, 7)], [['contracts-checked', 0, 'not-run no-test no-test'], said(`not run on this tree: ${RUN}`, '').slice(0, 7)]);
  assert.equal(first[3][7], 'terms: 0 verified, 0 broken, 0 schema moved, 1 not run, 2 no test, 0 stale, 0 bound twice, 0 not confirmed, 0 changed since confirmed');
  await testRan(io, RUN);
  assert.deepEqual((await checked()).slice(0, 3), ['contracts-checked', 0, 'verified no-test no-test']);
  io.fs.writeAtomic(FILE, 'b\n'); // a file outside the card's scope: nothing of the contract moved
  io.state.changed = [FILE];
  assert.deepEqual((await checked()).slice(0, 3), ['contracts-checked', 0, 'verified no-test no-test']);
  io.fs.writeAtomic(PAY, 'b\n'); // a file in the card's scope moved: the green run proves the tree before it
  io.state.changed = [FILE, PAY];
  assert.deepEqual((await checked()).slice(0, 3), ['contracts-checked', 0, 'not-run no-test no-test']);
  await testRan(io, RUN, false);
  const broken = await checked();
  assert.deepEqual([broken.slice(0, 3), broken[3][4]], [['contracts-broken', 1, 'broken no-test no-test'], `  ${EVENT}: broken: ${RUN}`]);
  await testRan(io, RUN);
  io.state.changed = []; // the same bytes, committed: the run still counts
  assert.deepEqual((await checked()).slice(0, 3), ['contracts-checked', 0, 'verified no-test no-test']);
  io.fs.writeAtomic('schemas/refund.json', '{"type":"array"}');
  const moved = await checked();
  assert.deepEqual([moved.slice(0, 3), moved[3][6]], [['contracts-broken', 1, 'not-run no-test schema-moved'],
    '  route.refund: schema moved: schemas/refund.json (atlasbound decisionbook contract draft says the digest of its bytes)']);
});

test('contract check with a plan judges a bound test on that plan\'s work as its close does: an edit outside the scope moves it', async () => {
  const { io, id } = await boundCardWorld(['src/report/**'], { 'docs/notes.md': 'a\n' });
  await testRan(io, RUN);
  io.fs.writeAtomic('test/report.test.js', 't\n'); // the plan's work grows by a test, outside the card's scope
  Object.assign(io.state, { changed: ['test/report.test.js'], untracked: ['test/report.test.js'] });
  const [plain, planned] = [await checkOf(io), await checkOf(io, { flags: { plan: id } })];
  assert.deepEqual([termStatesOf(plain.out.cards[0]), termStatesOf(planned.out.cards[0]), planned.lines[2]], [[[EVENT, 'verified']], [[EVENT, 'not-run']],
    `bound tests, judged on the work of plan ${id} as its close judges it (every file the work changed):`]);
  assert.equal((await closeAnswer(io, id))[0], 'plan-close-uncommitted', 'the close asks the new test\'s commit first');
  io.state.untracked = [];
  commitWork(io, 'c2', ['test/report.test.js']);
  io.state.changed = [];
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven', 'and then says what the check said');
});

test('nothing a card file\'s name, a refusal or a hand-written row holds prints a line of its own in contract check', async () => {
  const forged = '\n  route.refund: verified';
  const odd = `contracts/payments/x${forged}\u001b[2K‮.card.json`;
  const io = pinnedWorld({ files: { [CARD]: cardOver(['src/payments/**'], [REFUND]), [odd]: '{', 'schemas/refund.json': SCHEMA, ...specFiles,
    [BOUND]: boundRowLine(EVENT_ROW) + boundRowLine({ ...EVENT_ROW, term: 'route.refund', command: `true${forged}` })
      + boundRowLine({ ...EVENT_ROW, term: 'route.refund', file: `t‮.js` }) + boundRowLine({ ...EVENT_ROW, card: `x${forged}`, term: 'route.refund' }) } });
  const { out, exit, lines } = await checkOf(io);
  assert.deepEqual([exit, out.torn.lines, termStatesOf(out.cards.find((one) => one.module)), lines.filter((line) => line.startsWith('  route.refund'))],
    [1, [2, 3, 4], [[EVENT, 'unconfirmed'], ['route.refund', 'no-test']], ['  route.refund: no test']], 'the odd rows are lines that are no rows');
  assert.ok(lines.every((line) => !/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/u.test(line)), 'no control or bidi character reaches a line');
  assert.equal(lines.filter((line) => line.startsWith('contract card contracts/payments/x')).length, 1, 'the odd file name is one line');
});

test('contract check says a pin\'s term stale once the pin moved to another revision than its test was bound for', async () => {
  const { io, id, run, moved } = await pinWorld();
  const pinTerms = async (args) => termStatesOf((await checkOf(io, args)).out.pins[0]);
  assert.deepEqual(await pinTerms(), [['tm-minor-units', 'not-run']]);
  await testRan(io, run);
  assert.deepEqual([await pinTerms({ rest: ['booking.ct-price'] }), await pinTerms({ flags: { plan: id } })],
    [[['tm-minor-units', 'verified']], [['tm-minor-units', 'verified']]]);
  io.fs.writeAtomic(`${treaty.LAYOUT.pins}/booking.ct-price.json`, JSON.stringify(moved));
  const { out, exit, lines } = await checkOf(io);
  assert.deepEqual([out.code, exit, termStatesOf(out.pins[0])], ['contracts-checked', 0, [['tm-minor-units', 'stale']]]);
  assert.ok(lines.includes(`  tm-minor-units: stale: bound for revision ${out.pins[0].terms[0].bound}, and the pin is on another now: the person takes the binding out (atlasbound decisionbook contract unbind booking.ct-price tm-minor-units), then it is bound again`));
});
