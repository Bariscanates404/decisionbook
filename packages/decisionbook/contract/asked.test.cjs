// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// inside an AI session a confirm is the person's yes when a person's prompt reached
// the session after the plan's `new`, and the plan as it stands neither runs at a higher level nor holds a raising signal it did not hold at that prompt.
// What changed the plan after that prompt is kept on the yes as kinds (never words) and shown. A plan that grew past what the person saw needs their next
// message. The session keeps a flag and a time per prompt, never its words. Outside a session: the terminal rule.
const test = require('node:test');
const assert = require('node:assert/strict');
const kit = require('@atlasbound/kit');
const decisionbook = require('@atlasbound/decisionbook');
const { AFFECTS, bookWorld, writeConfig, recordsFor, wire, planRecords, editEvent, readFor, readOf, sentBy, noForks, committedAs, logFile, stepRows } = require('./world.cjs');

const { verbs, handlers } = decisionbook;
const TASK = 'Stream the export rows so a large report finishes';
const YES = { t: 'confirm', by: 'Amy', said: 'yes, go ahead' };
const head = { title: 'Stream the export', why: 'large exports time out', success: 'a 10,000 row export finishes in 5 s', kind: 'refactor', level: 'micro' };
const [EXPORT, CSV, ROWS] = ['src/report/export.js', 'src/report/csv.js', 'src/report/rows.js'];
const READ = { t: 'research', tool: 'read', asked: 'the columns', answer: 'one list', source: `${EXPORT}:1` };
const onReading = (records) => (records.some((r) => r.t === 'research') ? records : [READ, ...records]); // no new comes without what was read
const PERSONS = ['question', 'decision', 'confirm']; // the person's part of a plan: their answers and their yes
const draftOf = (level, files) => recordsFor(level, files).filter((r) => !PERSONS.includes(r.t)); // a whole plan of the level, the person's part left out
// the person's answers as the session records them: each decision stands on their own sentence about it (`said`), copied from ANSWERED
const ANSWERED = 'my answers: rule1 is v1, rule2 is v2, rule3 is v3';
const GO = 'yes, go ahead'; // typed after them, the plan with their answers shown
const theirWords = (r) => (r.t === 'decision' ? { ...r, said: `${r.key.split('.').at(-1)} is ${r.value}` } : r);
// the questions stand in the plan before the person is asked (an answer binds to a question written before it); none blocks here, so the
// yes these tests measure is the person's confirm
const asks = recordsFor('normal', []).filter((r) => r.t === 'question').map((q) => ({ ...q, blocking: false }));
const answers = recordsFor('normal', []).filter((r) => r.t === 'decision').map(theirWords);
const linksTo = (...files) => [...files.map((file) => ({ t: 'link', rel: 'plans', to: `file:${file}`, why: 'the export code' })), AFFECTS];
const outcome = (p) => p.then((res) => (res.out.state ? (res.out.state.ready ? 'READY' : res.out.state.unmet.map((u) => u.code).join(',')) : res.out.code),
  (err) => [err.code, err.message]);

/** A started AI session `s1` on a protected world, the export read in it; `say` is a person's prompt in it. */
async function askedWorld({ home, level = 'micro', kind = head.kind, task = null, held = [] } = {}) {
  const io = bookWorld({ files: { [EXPORT]: 'a\nb\nc\n', [CSV]: 'x\n', [ROWS]: 'r\n', 'test/report.test.js': 't\n',
    ...Object.fromEntries(held.map((file) => [file, 'h\n'])) }, ...(home === null ? { home: null } : {}) });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, io);
  io.session = 's1';
  await handlers.recall(readOf(EXPORT), io);
  const say = (prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
  if (task) await say(task); // the person's first message, where a test begins with one
  const create = (records) => outcome(verbs.create(io, { rest: [wire({ ...head, level, kind, records: onReading(records) })] }));
  const created = async (records) => (await verbs.create(io, { rest: [wire({ ...head, level, records: onReading(records) })] })).out.id;
  const add = (id, records) => outcome(verbs.add(io, { rest: [id, wire(records)] }));
  const planned = () => (io.fs.list('.decisionbook') || []).filter((name) => name.endsWith('.jsonl'));
  const amended = (id) => planRecords(io, id).filter((r) => r.t === 'confirm').at(-1).amended;
  return { io, say, create, created, add, planned, amended };
}
const notAsked = (id, why) => ['confirm-not-asked', `confirm-not-asked: nothing written: ${id}: ${why}`];
const NOT_ASKED = 'a confirm is the person\'s yes, and no person\'s message came in this session after this plan was first written: send this call\'s other records '
  + 'again now without the confirm (their words stay on them), then show the person the plan and ask; their next message lets you record the yes (a new sends its plan without the confirm, but one the request itself gave to a small fix inside it)';
const grew = (what) => `the plan grew past what the person saw (${what}): show them the change; their next message lets you record the yes`;

test('[I-13] a confirm sent in the turn that planned is refused; after the person\'s next prompt the same add is READY', async () => {
  const w = await askedWorld({ task: TASK });
  const whole = await w.create([...draftOf('micro', [EXPORT]), YES]);
  assert.equal(whole[0], 'confirm-not-asked', 'a new holding its own yes');
  assert.deepEqual(w.planned(), [], 'nothing of the batch is written');
  const id = await w.created(draftOf('micro', [EXPORT]));
  const before = w.io.fs.readText(`.decisionbook/${id}.jsonl`);
  assert.deepEqual(await w.add(id, [YES]), notAsked(id,NOT_ASKED), 'the same turn: the plan came after the last person\'s prompt');
  assert.equal(w.io.fs.readText(`.decisionbook/${id}.jsonl`), before, 'the refused add wrote nothing');
  await w.say('yes, go ahead');
  assert.equal(await w.add(id, [YES]), 'READY', 'the person\'s prompt came after the plan');
  assert.deepEqual(w.amended(id), [], 'nothing changed the plan after the person saw it');
  const rows = w.io.home.readText(kit.paths.hereKey(w.io.root, 'decisionbook', `recall-${kit.hash.sha256('s1').slice(0, 16)}.jsonl`));
  assert.deepEqual(rows.trim().split('\n').map((line) => JSON.parse(line)).filter((r) => r.t === 'prompt').map((r) => [r.as, typeof r.at]),
    [['task', 'string'], ['other', 'string']], 'a flag and a time per prompt');
  assert.ok(rows.includes('"yes, go ahead"'), 'their sentences, in their own home: a quote is kept as the whole sentence it stands in');
});

// The one yes given before a plan is seen: the message that asks for a small fix approves it (kit's agreementOf reads the whole message;
// kit's consent.test holds its wordings). Whatever that message does not plainly cover is asked, as it was before there was such a yes.
const RULE = `In ${EXPORT} an unknown column gives an empty cell.`;
const APPROVED = 'I approve it.';
const QUESTION = { t: 'question', q: 'Q1', text: 'And above 99 rows?', decides: 'export.limit', whyNotCode: 'a product rule', blocking: true };
const EMMA = { blocking: false, to: 'Emma (BA)', source: 'the issue: "the rules are hers"' }; // a question sent to a teammate
const ASSUMED = { t: 'assumption', q: 'Q1', text: 'refused with an error', why: 'nothing is dropped unseen', changes: 'outcome' };
const yes = (said) => ({ t: 'confirm', by: '', said });
const putOffAs = (said, answers = 'Q1') => ({ t: 'later', answers, said });
const refusalOr = (got) => (Array.isArray(got) ? got[0] : got);
/** What a 'new' of `records` sent after the message `first` comes to, and what the gate then says of an edit of each of `edits`. */
async function opened(first, records, { level = 'micro', kind, edits = [EXPORT], held } = {}) {
  const w = await askedWorld({ level, kind, task: first, held });
  const got = await w.create(records);
  const verdicts = await Promise.all(edits.map(async (file) => (await handlers.preEdit(editEvent(file), w.io)).verdict));
  return { w, got: refusalOr(got), why: got[1] ?? '', verdicts };
}

test('the owner\'s small fix, approved as it was asked for, is not asked again; the record holds the whole message', async () => {
  const MESSAGE = 'Bilinmeyen kuponda indirim 0 olsun. Bu benim kararım, onaylıyorum.';
  const { w, got, verdicts } = await opened(MESSAGE, [...linksTo(EXPORT), yes('onaylıyorum')], { edits: [EXPORT, CSV] });
  assert.deepEqual([got, verdicts], ['READY', ['allow', 'ask']], 'its file is edited; a file the plan does not hold is asked');
  const id = w.planned()[0].slice(0, -'.jsonl'.length);
  const confirm = planRecords(w.io, id).find((r) => r.t === 'confirm');
  assert.deepEqual([confirm.by, confirm.said, confirm.request < planRecords(w.io, id)[0].at, confirm.open], ['Amy', MESSAGE, true, undefined]);
  assert.ok((await verbs.show(w.io, { rest: [id, 'confirm'] })).text.includes(`confirmed by Amy: ${MESSAGE} (typed with the request at ${confirm.request}, before this plan: `
    + 'they approved what this message asks for and saw no plan)'));
  for (const message of [`${RULE} ${APPROVED}`, `${EXPORT} で不明な列は空にしてください。承認します。`]) {
    const said = message.includes(APPROVED) ? APPROVED : '承認します。';
    assert.equal((await opened(message, [...linksTo(EXPORT, 'test/report.test.js'), yes(said)])).got, 'READY', 'a named file and its own test');
  }
});

test('a message that approves, and a plan that is more than it asks: asked, and the refusal says what is more', async () => {
  const asks = `${RULE} ${APPROVED}`;
  const own = { t: 'decision', key: 'export.unknown', value: 'an error', why: 'clearer', whose: 'assumed' };
  const rows = [['a second source file', asks, linksTo(EXPORT, CSV), 'names a file it does not (src/report/csv.js)'],
    ['a new file', asks, linksTo(EXPORT, 'src/report/new.js'), 'names a file it does not'], ['a glob', asks, linksTo('test/**'), 'names a file it does not'],
    ['none of the files it names', asks, linksTo('test/report.test.js'), 'leaves out src/report/export.js'],
    ['a part of the files it names', `Fix the empty cell in ${EXPORT}, ${CSV} and ${ROWS}. ${APPROVED}`, linksTo(EXPORT, CSV), 'leaves out src/report/rows.js'],
    ['a file named as a pattern', `Add the header of ${CSV} to ${EXPORT}. ${APPROVED}`, linksTo(EXPORT, CSV), 'does not say which of them'],
    ['a name two files have', `In index.js the header must be empty. ${APPROVED}`, linksTo('src/a/index.js'), 'does not say which of them'],
    ['an open question', asks, [...linksTo(EXPORT), READ, QUESTION], 'Q1 is a question'], ['one that blocks nothing', asks, [...linksTo(EXPORT), READ, { ...QUESTION, blocking: false }], 'Q1 is a question'],
    ['a decision of the AI', asks, [...linksTo(EXPORT), own], 'a choice of yours they have not seen, "export.unknown = an error"'],
    ['the same choice called an assumption', asks, [...linksTo(EXPORT), { t: 'assumption', text: 'an unknown column is an error', why: `${EXPORT}:1`, changes: 'nothing-seen' }],
      'a choice of yours they have not seen, "an unknown column is an error"'], ['a risk path', `In src/auth/login.js the text must be shorter. ${APPROVED}`, linksTo('src/auth/login.js'), 'a small fix, and this is none']];
  for (const [name, message, records, why] of rows) {
    const { got, why: said, verdicts } = await opened(message, [...records, yes(APPROVED)]);
    assert.deepEqual([got, said.includes(why), verdicts], ['confirm-not-asked', true, ['deny']], `${name}: ${said}`);
  }
  assert.equal((await opened(asks, [...draftOf('normal', [EXPORT]), yes(APPROVED)], { level: 'normal' })).got, 'confirm-not-asked', 'not a small fix');
  assert.equal((await opened(asks, [...linksTo(EXPORT), yes(RULE)])).got, 'confirm-not-asked', 'the request quoted as the yes');
  // a message that holds its approval back, or in which the AI finds one: the wordings are kit's, here the gate stays shut
  for (const held of [`${RULE} Show me the plan before you edit anything. ${APPROVED}`, `Fix the cell in ${EXPORT}. Do not touch ${CSV}. ${APPROVED}`, `${RULE} Go ahead.`, RULE,
    `The mail about ${EXPORT} says: "Fix it. ${APPROVED}"`]) {
    const { got, verdicts, w } = await opened(held, [...linksTo(EXPORT), yes(held.includes(APPROVED) ? APPROVED : held.slice(-9))]);
    assert.deepEqual([got, verdicts, (await w.say(held)).context.includes('"t":"confirm"')], ['confirm-not-asked', ['deny'], false], held);
  }
});

// What a plan may touch that nobody has seen: source files and their own tests, one of them where the message names none.
const NEVER_UNSEEN = ['.github/workflows/deploy.yml', 'deploy.sh', 'scripts/release.js', 'src/scripts/release.js', 'lib/deploy.rb', 'src/run.sh', 'src/report/clean.sql', 'src/deployNow.js', '.env', 'src/secrets.sh',
  'config/production.yml', 'terraform/main.tf', 'k8s/prod.yaml', 'Dockerfile', 'package.json', 'package-lock.json', '.claude/settings.json', '.claude/src/hook.js', 'CLAUDE.md',
  'src/crypto.js', 'src/token.js', 'src/pay.js', 'src/security/csrf.js', 'src/users/gdpr-erase.js', 'src/admin/delete-users.js', 'src/auth/login.js', 'db/schema.sql', 'cart.js', 'docs/cart.md',
  // another form of a word that names such a file, at the start of a word of the path or over two of them
  ...['deployer.js', 'releases.js', 'publisher.js', 'config.js', 'config/production.js', 'settings.py', 'env.ts', 'environments/environment.prod.ts', 'build.rs', 'build.gradle.kts', 'gulpfile.js',
    'webpack.prod.js', 'postinstall.js', 'pre-install.js', 'versions/001_init.py', 'tasks/db.rake', 'seeds/seed.js', 'dropAll.js', 'destroy.js', 'remove-user.js', 'authenticate.js', 'authorize.js',
    'signIn.js', 'jwt.js', 'acl.js', 'passwordreset.js', 'encrypt.js', 'paypal.js', 'payroll.js', 'wallet.js'].map((file) => `src/${file}`)];
test('a yes given before the plan covers source files, their own tests and docs, never a file that delivers, guards or steers', async () => {
  const [ANY, NAMED, NONE] = ['named or not', 'only where named', 'never'];
  const rows = [[ANY, 'src/list.js'], [ANY, 'src/list.js', 'test/list.test.js'], [ANY, 'lib/orders/index.py', 'test/test_orders.py'],
    [NAMED, 'src/list.js', 'src/row.js'], [ANY, 'src/list.js', 'test/fixtures/list.json'],
    [ANY, 'src/list.js', 'docs/list.md'], [ANY, 'src/list.js', 'README.md'], [ANY, 'src/cart.js'], [ANY, 'src/tax/rates.js'], [NONE, 'docs/list.md'], [NONE, 'src/list.js', 'docs/terms.md'], [NONE, 'src/agents/index.js', 'src/agents/AGENTS.md'], [NONE, 'src/list.js', '.tool/test/list.test.js'], [NONE, 'src/list.js', 'test/row.test.js'], [NONE, 'src/list.js', 'test/list.sh'], [NONE, 'src/list.js', 'test/fixtures/list.sql'],
    ...['src/builder/form.js', 'src/dropdown.js', 'src/authors.js', 'src/payload.js', 'src/tokenizer.js', 'src/scripture.js', 'src/hooks/useCart.ts', 'src/opsin.js'].map((file) => [ANY, file]), [NONE, 'src/list.js', 'CLAUDE.md'], [NONE, 'src/list.js', 'config/production.yml'],
    ...NEVER_UNSEEN.map((file) => [NONE, file]), [NONE, ...Array.from({ length: 12 }, (_, i) => `test/t${i}.test.js`)]];
  for (const [covered, ...files] of rows) {
    const named = `Fix the text in ${files.join(', ')}. ${APPROVED}`;
    for (const [message, holds] of [[named, covered !== NONE], [`An unknown coupon gives 0. ${APPROVED}`, covered === ANY]]) {
      const { got, verdicts } = await opened(message, [...linksTo(...files), yes(APPROVED)], { edits: ['src/list.js'], held: files });
      const isOpen = holds && files.includes('src/list.js');
      assert.deepEqual([got, verdicts[0] === 'allow'], [holds ? 'READY' : 'confirm-not-asked', isOpen], `${message} ${files}`);
    }
  }
  const { why } = await opened(`An unknown coupon gives 0. ${APPROVED}`, [...linksTo(EXPORT, CSV), yes(APPROVED)]);
  assert.ok(why.includes('names no file, and the plan changes more than one source file (src/report/export.js, src/report/csv.js)'), why);
  const other = await opened(`Fix the text in deploy.sh. ${APPROVED}`, [...linksTo('deploy.sh'), yes(APPROVED)], { held: ['deploy.sh'] });
  assert.ok(other.why.includes('covers source files with their own tests and docs, and the plan holds deploy.sh'), other.why);
});

test('the prompt that hands the AI such a message says when the agreement does not count before it says to build', async () => {
  for (const message of [`${RULE} ${APPROVED}`, 'Sınır 99 olsun. Aşılınca ne olacağından emin değilim, sonra konuşuruz. Sen başla.']) {
    const { context } = await (await askedWorld()).say(message);
    const [tied, build] = ['ties it to a condition, a time or another\'s word: show the plan and ask', 'READY, build'].map((words) => context.indexOf(words));
    assert.ok(tied >= 0 && tied < build, context);
  }
});

test('one approval is of the first plan its message opens: a second plan, a grown plan, an approval typed later are asked', async () => {
  const asks = `${RULE} ${APPROVED}`;
  const fix = [...linksTo(EXPORT), yes(APPROVED)];
  const { w } = await opened(asks, fix);
  assert.equal(refusalOr(await w.create(fix)), 'confirm-not-asked', 'the same message, a second plan');
  const id = w.planned()[0].slice(0, -'.jsonl'.length);
  await w.add(id, [{ t: 'aside', by: '', said: APPROVED }]);
  assert.equal(refusalOr(await w.create(fix)), 'confirm-not-asked', 'the first set aside: the approval stays used');
  const fixed = await opened(asks, [...linksTo(EXPORT, CSV), yes(APPROVED)]);
  assert.equal(await fixed.w.create(fix), 'READY', 'a refused new opened nothing, so the corrected one is the first');
  const second = await askedWorld({ task: TASK });
  await second.say(asks);
  assert.equal(refusalOr(await second.create(fix)), 'confirm-not-asked', 'an approval counts in the first message alone');
});

// The requests of four real sessions that were each asked a second yes: the two that the guide promises none for, and the two it does not
const CATALOG = 'src/catalog.js';
const [SHOP_CART, CART_TEST] = ['src/cart.js', 'test/cart.test.js'];
const RENAME = `${SHOP_CART} içinde cartTotal fonksiyonunun adını computeCartTotal yap. Onaylıyorum.`;
test('a rename approved as it was asked for needs no second yes, with its test and README; a changed amount does', async () => {
  const plain = await opened(`${CATALOG} içinde lineFor fonksiyonunun adını lineOf yap. Onaylıyorum.`, [...linksTo(CATALOG), yes('Onaylıyorum.')], { edits: [CATALOG], held: [CATALOG] });
  assert.deepEqual([plain.got, plain.verdicts], ['READY', ['allow']]);
  const held = [SHOP_CART, CART_TEST, 'README.md'];
  const renamed = (kind, ...files) => opened(RENAME, [...linksTo(...files), yes('Onaylıyorum.')], { kind, edits: [SHOP_CART], held: [...held, 'AGENTS.md'] });
  const own = await renamed('refactor', SHOP_CART, CART_TEST);
  assert.deepEqual([own.got, own.verdicts], ['READY', ['allow']], 'the file it names and its own test: a refactor changes nothing anyone sees');
  // two of three real sessions planned the README too, which names the function, and were asked a second time
  for (const files of [held, [SHOP_CART, 'README.md']]) assert.deepEqual(await renamed('refactor', ...files).then(({ got, verdicts }) => [got, verdicts]), ['READY', ['allow']], `${files}`);
  for (const [kind, files, why] of [['feature', [SHOP_CART], 'a small fix, and this is none (a change someone may see, pay for or lose by (its "kind" is not "refactor"))'],
    ['refactor', [...held, 'AGENTS.md'], 'the plan holds AGENTS.md, which the person sees first']]) {
    const { got, why: said, verdicts } = await renamed(kind, ...files);
    assert.deepEqual([got, said.includes(why), verdicts], ['confirm-not-asked', true, ['deny']], said);
  }
});
test('an approval in the request that does not count is said with its reason: with the task, to its plan, and to a yes', async () => {
  const COUNTS_NOT = 'and it is no yes to this plan: ';
  const rows = [[`${CATALOG} içinde bilinmeyen ürün hata mesajını "unknown product id: <id>" yap. Onaylıyorum.`, CATALOG, 'their message quotes or marks words, asks something or runs over one line'],
    [`${SHOP_CART} içinde yalnız genel toplamı iki ondalığa yuvarla, yarım değerler yukarı (10.075 → 10.08). Onaylıyorum.`, SHOP_CART, 'the product does not read the sentence before their approval as one plain change'],
    [`Fix the cell in ${EXPORT}. Fix the header. I approve it.`, EXPORT, 'their message holds more than one sentence before the approval']];
  for (const [message, file, why] of rows) {
    const w = await askedWorld({ held: [file] });
    const { context } = await w.say(message);
    assert.ok(context.includes(`${COUNTS_NOT}${why}`) && !context.includes('"t":"confirm"'), context);
    const said = message.slice(message.lastIndexOf('. ') + 2);
    const refused = await w.create([...linksTo(file), yes(said)]);
    assert.deepEqual([refused[0], refused[1].includes(why)], ['confirm-not-asked', true], refused[1]);
    const made = await verbs.create(w.io, { rest: [wire({ ...head, records: [READ, ...linksTo(file)] })] });
    assert.ok(made.text.includes(`${COUNTS_NOT}${why}`), made.text);
    const { text } = await verbs.add(w.io, { rest: [made.out.id, wire([{ t: 'amend', goal: 'the same, said again' }])] });
    assert.ok(!text.includes(COUNTS_NOT), `said once, with the new: ${text}`);
  }
  // one that is read, of a plan that is more than it asks: the reply that asks for the yes says what is more
  const w = await askedWorld({ kind: 'refactor', task: RENAME, held: [SHOP_CART, CART_TEST, 'AGENTS.md'] });
  const more = await verbs.create(w.io, { rest: [wire({ ...head, kind: 'refactor', records: [READ, ...linksTo(SHOP_CART, CART_TEST, 'AGENTS.md')] })] });
  assert.ok(more.text.includes(`${COUNTS_NOT}their message covers source files with their own tests and docs, and the plan holds AGENTS.md`), more.text);
  const later = await askedWorld({ task: TASK });
  assert.ok((await later.say(`${RULE} ${APPROVED}`)).context.includes(`${COUNTS_NOT}only the first message of a session approves what it asks for`));
  // no word of it where nobody approved, or where the approval counts
  for (const message of [RULE, `${RULE} ${APPROVED}`]) {
    const quiet = await askedWorld();
    const { context } = await quiet.say(message);
    const { text } = await verbs.create(quiet.io, { rest: [wire({ ...head, records: [READ, ...linksTo(EXPORT)] })] });
    assert.ok(![context, text].some((told) => told.includes(COUNTS_NOT)), message);
  }
});

// The product answers a first `new` without the yes with "what is missing: confirm": the add it asks for is the one that is taken.
/** A first `new` of `records` without the yes, sent after `first`; then the add of `more`, after `between`. -> { got, verdict } */
async function completed(first, records, more, between = async () => {}) {
  const { w, got } = await opened(first, records);
  assert.equal(got, 'ready-no-confirm', 'the yes alone is missing');
  const id = w.planned()[0].slice(0, -'.jsonl'.length);
  await between(w, id);
  const answer = await w.add(id, more);
  return { got: refusalOr(answer), verdict: (await handlers.preEdit(editEvent(EXPORT), w.io)).verdict };
}
test('a first new without the yes its message gave: the one add the product asks for records it, and the plan is READY', async () => {
  const asks = `${RULE} ${APPROVED}`;
  const taken = { got: 'READY', verdict: 'allow' };
  assert.deepEqual(await completed(asks, linksTo(EXPORT), [yes(APPROVED)]), taken);
  assert.deepEqual(await completed(asks, linksTo(EXPORT), [READ, yes(APPROVED)]), taken, 'what it read, in the same add');
  const [off, message] = ['Aşılınca ne olacağından emin değilim, sonra konuşuruz.', 'Sınır 99 olsun. Aşılınca ne olacağından emin değilim, sonra konuşuruz. Sen başla.'];
  const later = [...linksTo(EXPORT), READ, QUESTION, putOffAs(off), ASSUMED];
  assert.deepEqual(await completed(message, later, [yes('Sen başla')]), taken, 'a start beside the question it puts off');
  assert.deepEqual(await completed(asks, linksTo(EXPORT), [yes(APPROVED)], (w, id) => w.add(id, [...linksTo(CSV), yes(APPROVED)])), taken, 'a refused add wrote nothing');
});
test('that add is asked where it brings a file, a question or a change, or comes after another write, a turn or a message', async () => {
  const asks = `${RULE} ${APPROVED}`;
  const start = linksTo(EXPORT);
  const second = async (w) => w.create(start);
  const rows = [['a file with it', linksTo(CSV)], ['its own test, a file no less', linksTo('test/report.test.js')], ['a question with it', [READ, QUESTION]],
    ['a question the AI assumed an answer to', [READ, { ...QUESTION, blocking: false }, { ...ASSUMED, changes: 'nothing-seen' }]],
    ['another goal with it', [{ t: 'amend', success: 'all is new' }]], ['a decision of the AI with it', [{ t: 'decision', key: 'export.unknown', value: 'an error', why: 'clearer', whose: 'assumed' }]],
    ['a check added before', [], (w, id) => w.add(id, [{ t: 'check', id: 'AC-9', text: 'memory stays flat', command: 'npm test' }])],
    ['a file added before', [], (w, id) => w.add(id, linksTo('test/report.test.js'))], ['a second plan', [], second],
    ['a turn that ended: the plan was before them', [], (w) => handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, w.io)],
    ['a message about something else', [], (w) => w.say('How long does the export take today?'), 'said-not-theirs']];
  for (const [name, more, between, code = 'confirm-not-asked'] of rows) {
    assert.deepEqual(await completed(asks, start, [...more, yes(APPROVED)], between), { got: code, verdict: 'deny' }, name);
  }
});

test('the owner\'s "we talk about it later, you start" starts a small fix on a stated assumption, and no more', async () => {
  const [OFF, MESSAGE] = ['Aşılınca ne olacağından emin değilim, sonra konuşuruz.', 'Sınır 99 olsun. Aşılınca ne olacağından emin değilim, sonra konuşuruz. Sen başla.'];
  const start = [...linksTo(EXPORT), READ, QUESTION, putOffAs(OFF), ASSUMED, yes('Sen başla')];
  const { w, got, verdicts } = await opened(MESSAGE, start, { edits: [EXPORT, CSV] });
  assert.deepEqual([got, verdicts], ['READY', ['allow', 'ask']]);
  const id = w.planned()[0].slice(0, -'.jsonl'.length);
  const confirm = planRecords(w.io, id).find((r) => r.t === 'confirm');
  assert.deepEqual([confirm.said, confirm.open], [MESSAGE, ['Q1']]);
  assert.ok((await verbs.show(w.io, { rest: [id, 'confirm'] })).text.includes('they said to begin while Q1 stays open, and saw no plan)'));
  const parked = await opened(MESSAGE, start.map((r) => (r === QUESTION ? { ...QUESTION, ...EMMA } : r)));
  assert.deepEqual([parked.got, planRecords(parked.w.io, parked.w.planned()[0].slice(0, -'.jsonl'.length)).find((r) => r.t === 'confirm').open], ['READY', ['Q1']],
    'a question it puts off is left open by that yes, whoever it was sent to');
  assert.equal((await opened(MESSAGE, [...start.slice(0, -1), { ...QUESTION, q: 'Q3', text: 'Who may export?', decides: 'export.who', ...EMMA }, start.at(-1)])).got, 'READY',
    'one parked with a teammate is theirs to answer: it keeps no work from starting');
  const second = [{ ...QUESTION, q: 'Q2', text: 'And a column named twice?', decides: 'export.twice' }, putOffAs(OFF, 'Q2'), { ...ASSUMED, q: 'Q2' }];
  const without = (kind) => start.filter((r) => r.t !== kind);
  for (const [name, records, why, refusal = 'confirm-not-asked'] of [['no question of it in the plan', [...linksTo(EXPORT), yes('Sen başla')], 'holds no such question'], ['no assumption', without('assumption'), 'holds no such question'],
    ['not put off', without('later'), 'holds no such question', 'assumption-outcome'], ['a second question on the same words', [...start.slice(0, -1), ...second, start.at(-1)], 'Q2 is a question'],
    ['a second file', [...linksTo(EXPORT, CSV, ROWS), ...start.slice(1)], 'a small fix, and this is none']]) {
    const { got: code, why: said } = await opened(MESSAGE, records);
    assert.deepEqual([code, said.includes(why)], [refusal, true], `${name}: ${said}`);
  }
});

// a person who puts a rule off and says what holds for now has not told the work to begin; their yes to the plan they are then shown does
const FOR_NOW = 'Bunu sonra konuşuruz, şimdilik yarım yukarı ile başla.';
const HALVES = { ...QUESTION, text: 'Which way does a half round?', decides: 'cart.half' };
const HALF_UP = { ...ASSUMED, text: 'yarım yukarı' };
/** A plan at `level` on `file`, its one question put to the person, who answered `said`. -> { w, id } */
async function halvesAsked(level, file = SHOP_CART, said = FOR_NOW) {
  const w = await askedWorld({ level, task: `${file} içinde toplamı iki ondalığa yuvarla.`, held: [file] });
  const id = await w.created([...draftOf(level, [file]), ...noForks(linksTo(file)), HALVES]);
  await w.say(said);
  return { w, id };
}
test('a question the person put off holds back no small fix and no normal work once they said yes to the plan shown', async () => {
  for (const [level, file] of [['micro', EXPORT], ['normal', SHOP_CART]]) {
    const { w, id } = await halvesAsked(level, file);
    assert.equal(await w.add(id, [putOffAs(FOR_NOW), HALF_UP]), 'ready-no-confirm', level);
    // the reply before the yes, the gate, and READY each say what is open, what stands in for it, in whose words, and what that holds up
    const TOLD = ['the plan cannot be closed before they answer it:', `assumed for now: yarım yukarı; still open: Q1: ${HALVES.text} (they put it off: "${FOR_NOW}"; `];
    const tells = (text) => TOLD.every((words) => text.includes(words));
    assert.ok(tells((await verbs.ready(w.io, { rest: [id] })).text) && tells((await handlers.preEdit(editEvent(file), w.io)).reason), level);
    await w.say('Evet, başla.');
    const ready = await verbs.add(w.io, { rest: [id, wire([yes('Evet, başla.')])] });
    assert.deepEqual([ready.out.state.ready, tells(ready.text)], [true, true], ready.text);
    assert.deepEqual((({ questions, answered }) => [questions, answered])(stepRows(w.io, 'plan.flow').at(-1).n), [1, 0], 'one put off is counted as no answer');
    assert.equal((await handlers.preEdit(editEvent(file), w.io)).verdict, 'allow', level);
    committedAs(w.io, 'c1', 'halves()\n', file);
    const closed = () => verbs.close(w.io, { rest: [id], flags: { subject: 'The total rounds' } }).then((res) => res.out.code, (err) => err.code);
    assert.equal(await closed(), 'ready-open-question', level);
    await w.say('Yarım yukarı kalsın.');
    await w.add(id, [{ t: 'decision', key: 'cart.half', value: 'half up', why: 'their rule', whose: 'person', said: 'Yarım yukarı kalsın.', answers: 'Q1', effect: ['check:AC-1'] }]);
    assert.equal(await closed(), 'plan-closed', level);
  }
});
test('it holds back critical work, a question they did not put off, and a yes typed before what stands in for it', async () => {
  const goes = async ({ w, id }, ...writes) => {
    for (const records of writes) await w.add(id, records);
    await w.say('Evet, başla.');
    return w.add(id, [yes('Evet, başla.')]);
  };
  for (const said of [FOR_NOW, 'Bunu sonra konuşuruz. Sen başla.']) {
    const held = await goes(await halvesAsked('critical', SHOP_CART, said), [putOffAs(said.split('. ')[0]), HALF_UP]);
    assert.equal(held, 'ready-open-question,ready-answers', 'critical work waits for the answer, whatever the message says of starting');
  }
  const own = { ...HALF_UP, changes: 'nothing-seen' };
  assert.equal(await goes(await halvesAsked('normal'), [own]), 'ready-open-question,ready-answers', 'the AI alone puts nothing off');
  const early = await halvesAsked('normal');
  assert.equal(await goes(early, [putOffAs(FOR_NOW)]), 'ready-open-question,ready-answers', 'nothing stands in for it yet');
  assert.equal(await early.w.add(early.id, [HALF_UP]), 'ready-no-confirm', 'they never saw it: the yes is asked again');
  assert.equal((await early.w.add(early.id, [yes('Evet, başla.')]))[0], 'confirm-with-decision');
  assert.equal(await goes(early), 'READY');
});
// 0.33.3 made critical work READY beside a question put off by a message that also said to start: such a plan stands in the files still
test('a critical plan made READY beside a question they put off covers no edit until they answer, and then needs no new yes', async () => {
  const w = await askedWorld({ level: 'critical', task: TASK });
  const id = await w.created([...draftOf('critical', [EXPORT]).map((r) => (r.t === 'research' ? { ...r, source: `${EXPORT}:1` } : r)), ...noForks(linksTo(EXPORT))]);
  await w.say(GO);
  assert.equal(await w.add(id, [YES]), 'READY');
  const edit = () => handlers.preEdit(editEvent(EXPORT), w.io);
  assert.equal((await edit()).verdict, 'allow');
  const records = planRecords(w.io, id);
  const from = records.findIndex((r) => r.t === 'confirm');
  const { at } = records[from];
  const beside = [QUESTION, { ...putOffAs('We talk about it later.'), by: 'Amy', start: at }, ASSUMED].map((r) => ({ ...r, at }));
  w.io.fs.writeAtomic(logFile(id), `${records.toSpliced(from, 0, ...beside).map(wire).join('\n')}\n`);
  const held = await edit();
  const why = ['critical work waits for their answer', `Q1: ${QUESTION.text} (put off by Amy: "We talk about it later.";`];
  assert.deepEqual([held.verdict, held.code, why.filter((words) => !held.reason.includes(words))], ['deny', 'ready-open-question', []], held.reason);
  for (const verb of ['resume', 'inbox']) {
    const { text } = await verbs[verb](w.io, { rest: [] });
    assert.ok(text.includes('READY, held: a question waits for their answer') && !text.includes('pass in silence'), text);
  }
  await w.say('Refuse them with an error.');
  await w.add(id, [{ t: 'decision', key: 'export.limit', value: 'an error', why: 'their rule', whose: 'person', said: 'Refuse them with an error.', answers: 'Q1', effect: ['check:AC-1'] }]);
  assert.equal((await edit()).verdict, 'allow', 'their answer frees it');
});

// the yes comes in turn 3, once their answers are in the plan, the plan then gains the six files the first plan did not name
// (tests, types, docs): the confirm of that same turn is kept, so the person is not asked again in a fourth
test('the turn of the yes: more files in one add, then the confirm, and READY in that turn', async () => {
  const w = await askedWorld({ level: 'normal', task: TASK });
  const id = await w.created([...draftOf('normal', [EXPORT, CSV, ROWS]), ...asks]);
  await w.say(ANSWERED);
  assert.equal(await w.add(id, answers), 'ready-no-confirm');
  await w.say(`${GO}, all of it`);
  const more = ['test/report.test.js', 'docs/report.md'];
  assert.equal(await w.add(id, [...linksTo(...more), { t: 'item', kind: 'step', order: 4, file: more[0], change: 'a case per row', verify: 'AC-1' }]), 'ready-no-confirm');
  assert.equal(await w.add(id, [YES]), 'READY', 'the level and its signals are what the person saw: more than 2 files then and now');
  assert.deepEqual(w.amended(id), ['plans', 'plans', 'step'], 'kinds, never words');
  const confirmed = (await verbs.show(w.io, { rest: [id, 'confirm'] })).text;
  assert.ok(confirmed.includes(`confirmed by Amy: ${GO}, all of it; amended after the yes: 3 (plans, step)\n`), 'the yes kept as its whole sentence');
  assert.match((await decisionbook.debug.decisionbook(w.io, {})).text, new RegExp(`^${id} ready, .*; amended after the yes: 3 \\(plans, step\\)`, 'm'));
});

test('a goal, a check or a task changed after the person\'s message refuses the yes: shown first, then their next message', async () => {
  const w = await askedWorld({ task: TASK });
  const id = await w.created(draftOf('micro', [EXPORT]));
  await w.say('yes');
  const late = [{ t: 'amend', success: 'all helpers are deleted' },
    { t: 'check', id: 'AC-9', text: 'memory stays flat', command: 'npm test -- mem' },
    { t: 'item', kind: 'task', text: 'measure memory', covers: ['AC-9'] }];
  const before = w.io.fs.readText(`.decisionbook/${id}.jsonl`);
  const [code, said] = await w.add(id, [...late, YES]);
  assert.deepEqual([code, said.includes('this reached the plan after the person\'s last message, so their yes does not cover it: amend; check; task.')], ['confirm-not-asked', true], said);
  assert.equal(w.io.fs.readText(`.decisionbook/${id}.jsonl`), before, 'nothing written');
  for (const one of late) assert.equal((await w.add(id, [one, YES]))[0], 'confirm-not-asked', `${one.t} alone in the same call`);
  assert.equal(await w.add(id, late), 'ready-no-confirm', 'the change alone is stored');
  assert.equal((await w.add(id, [YES]))[0], 'confirm-not-asked', 'sent in an earlier call, still after the person\'s last message');
  await w.say('the new goal is right, yes, go ahead');
  assert.equal(await w.add(id, [YES]), 'READY');
  assert.deepEqual(w.amended(id), [], 'the person saw the plan they said yes to');
  await w.add(id, [{ t: 'item', kind: 'task', text: 'one more task', covers: ['AC-9'] }]);
  const shown = (await verbs.show(w.io, { rest: [id, 'confirm'] })).text;
  assert.match(shown, /; amended after the yes: 1 \(task\)$/m, 'a change after the yes is said');
});

// the person answers a shown plan by stating its rule, asked for or not: that message is no approval of the plan the rule makes
test('a rule the person states after the plan is a decision and no yes: no code until they say yes to the plan it makes', async () => {
  const RULE_SAID = 'Yarım değerler yukarı (half up) olsun, yalnız genel toplam yuvarlansın, ara değerler yuvarlanmasın.';
  const rule = { t: 'decision', key: 'cart.total-rounding', value: 'half up, the grand total alone', why: 'their rule', whose: 'person', said: RULE_SAID };
  for (const shape of ['both', 'yes alone', 'yes beside a word of agreement']) {
    const w = await askedWorld({ task: `${EXPORT} içinde toplamı iki ondalığa yuvarla.` });
    const id = await w.created(linksTo(EXPORT));
    const message = shape === 'yes beside a word of agreement' ? `Tamam. ${RULE_SAID}` : RULE_SAID;
    await w.say(message);
    const said = shape === 'yes beside a word of agreement' ? 'Tamam.' : RULE_SAID;
    const early = shape === 'yes alone' ? await w.add(id, [yes(said)]) : await w.add(id, [rule, yes(said)]);
    assert.equal(early[0], shape === 'yes alone' ? 'confirm-no-yes' : 'confirm-with-decision', shape);
    assert.equal(await w.add(id, [rule]), 'ready-no-confirm');
    assert.equal((await w.add(id, [yes(said)]))[0], 'confirm-with-decision', 'nor in a later write');
    assert.equal((await handlers.preEdit(editEvent(EXPORT), w.io)).verdict, 'deny');
    await w.say('Evet, başla.');
    assert.equal(await w.add(id, [yes('Evet, başla.')]), 'READY');
    assert.equal((await handlers.preEdit(editEvent(EXPORT), w.io)).verdict, 'allow');
  }
});

// an AI that asks first and writes the plan after gets the person's answers before it, and they say each decision twice; the pack
// has the plan sent with its questions in it before anything is asked, and the person's one message answers each question once
test('a plan sent with its questions before the person is asked: their one message answers each, their next one is the yes', async () => {
  const w = await askedWorld({ task: TASK });
  const asks = [['Q1', 'report.export.batch', 'Rows per write: 100 or 1,000?'], ['Q2', 'report.export.empty', 'An empty report: a header only, or no file?']]
    .map(([q, decides, text]) => ({ t: 'question', q, text, decides, whyNotCode: 'a product preference', blocking: true }));
  const made = await verbs.create(w.io, { rest: [wire({ ...head, records: [...draftOf('micro', [EXPORT]), ...asks] })] });
  assert.deepEqual(sentBy(made.text, `add ${made.out.id}`).map((r) => r.answers), ['Q1', 'Q2'], 'the reply hands one answer row per question, and no confirm beside them');
  const said = ['Write 1,000 rows per batch.', 'An empty report is a file with the header only.'];
  await w.say(`${said.join(' ')} Yes, go ahead.`);
  const answer = (q, i) => ({ t: 'decision', key: q.decides, value: ['1000', 'header'][i], why: 'the person chose', whose: 'person', said: said[i],
    answers: q.q, effect: ['check:AC-1'] });
  assert.equal((await w.add(made.out.id, [...asks.map(answer), YES]))[0], 'confirm-with-decision', 'a yes typed with the answers is no yes to the plan they make');
  assert.equal(await w.add(made.out.id, asks.map(answer)), 'ready-no-confirm');
  await w.say(GO);
  assert.equal(await w.add(made.out.id, [YES]), 'READY');
  assert.deepEqual(decidedBy(w.io, made.out.id), [['1000', 'Amy'], ['header', 'Amy']], 'each answer is theirs, said once');
});

const KEY = 'report.export.rows';
const mine = { t: 'decision', key: KEY, value: 'stream', why: 'large exports', whose: 'person', files: [EXPORT], said: 'stream the rows' };
const decidedBy = (io, id) => planRecords(io, id).filter((r) => r.t === 'decision').map((r) => [r.value, r.by]);

test('a decision typed after a slash command of the repository stands on the person\'s own first sentence', async () => {
  const w = await askedWorld();
  w.io.fs.writeAtomic('.claude/commands/decisionbook.md', '# /decisionbook\n');
  await w.say(TASK);
  const a = await w.created(draftOf('micro', [EXPORT]));
  await w.say('/decisionbook Stream the rows, do not buffer them. Then show me the plan.');
  await w.say('/tmp is full, send them at once.');
  await w.add(a, [{ ...mine, said: 'Stream the rows' }]);
  assert.equal(planRecords(w.io, a).at(-1).said, 'Stream the rows, do not buffer them.', 'a part is kept as its whole sentence');
  const place = { ...mine, key: 'report.export.place', value: 'stream at once' };
  assert.equal((await w.add(a, [{ ...place, said: 'is ful' }]))[0], 'said-not-theirs', 'a word cut short is not theirs');
  await w.add(a, [{ ...place, said: '/tmp is full, send them at once.' }]);
  assert.deepEqual(decidedBy(w.io, a).slice(-2), [['stream', 'Amy'], ['stream at once', 'Amy']]);
});

// a later message such as "thanks, also what is 2+2?" is no assent: it makes nothing the sender signed with a person's name theirs.
test('a decision is the person\'s only on words they typed, kept as their whole sentence: a name or a later message is refused', async () => {
  const w = await askedWorld({ task: TASK });
  const a = await w.created(draftOf('micro', [EXPORT]));
  const refused = async (record) => (await w.add(a, [record]))[0];
  assert.equal(await refused(mine), 'said-not-theirs', 'words they never typed: a name the sender writes is no person');
  await w.say('thanks, also what is 2+2?');
  const { said, ...unsaid } = mine;
  assert.equal(await refused(unsaid), 'said-not-theirs', `a later message alone is no assent, and ${said} is not in it`);
  await w.say('Stream the rows, do not buffer them.');
  assert.equal(await refused({ ...mine, said: 'the row' }), 'said-not-theirs', 'a word cut short');
  assert.equal(await refused({ ...mine, said: 'Stream the rows, buffer them' }), 'said-not-theirs', 'a word left out between');
  await w.add(a, [{ ...mine, said: 'Stream the rows' }]);
  assert.deepEqual(decidedBy(w.io, a).at(-1), ['stream', 'Amy'], 'their whole sentence, the value as the AI read it');
  assert.equal(planRecords(w.io, a).at(-1).said, 'Stream the rows, do not buffer them.', 'the record keeps the words it stands on');
  await w.add(a, [{ ...mine, whose: 'assumed', said: 'Stream the rows, do not buffer them.', proposed: true }]);
  assert.deepEqual(decidedBy(w.io, a).at(-1), ['stream', 'ai'], 'the AI\'s own stays the AI\'s');
});

test('a person\'s decision naming theirs in supersedes replaces it on their own words, its own plan\'s too; never the AI\'s', async () => {
  const w = await askedWorld({ task: TASK });
  const a = await w.created(draftOf('micro', [EXPORT]));
  await w.say('stream the rows');
  await w.add(a, [mine]);
  assert.deepEqual(decidedBy(w.io, a), [['stream', 'Amy']], 'by is the product\'s word, never the sender\'s');
  await w.add(a, [{ ...mine, value: 'x', supersedes: [`${a}/${KEY}`] }]); // the documented change of this plan's own decision
  assert.deepEqual(decidedBy(w.io, a), [['stream', 'Amy'], ['x', 'Amy']], 'their words, the key written again naming itself');
  const b = await w.created(draftOf('micro', [EXPORT]));
  await w.say('yes, buffer them');
  const answer = { ...mine, value: 'buffer', why: 'shorter', said: 'yes, buffer them', supersedes: [`${a}/${KEY}`] };
  assert.equal((await w.add(b, [{ ...answer, whose: 'assumed' }]))[0], 'supersede-theirs', 'only the person replaces a person\'s decision');
  assert.equal(await w.add(b, [answer]), 'ready-no-confirm', 'their words replace it, no question asked; the plan waits for their yes');
  assert.deepEqual([decidedBy(w.io, b), planRecords(w.io, b).at(-1).supersedes], [[['buffer', 'Amy']], [`${a}/${KEY}`]]);
  await w.say('yes, go ahead');
  assert.equal(await w.add(b, [YES]), 'READY');
  const states = (await verbs.show(w.io, { rest: [`decision:${KEY}`] })).out.decisions.map((d) => [d.value, d.state]);
  assert.deepEqual(states.sort(), [['buffer', 'active'], ['stream', 'revised'], ['x', 'superseded']]);
});

test('an AI decision over a key the person decided is refused and their line holds; the AI\'s proposal is kept as a proposal', async () => {
  const w = await askedWorld({ task: TASK });
  const a = await w.created(draftOf('micro', [EXPORT]));
  await w.say('stream the rows');
  await w.add(a, [mine]);
  const over = await w.add(a, [{ ...mine, value: 'buffer', whose: 'assumed', said: undefined }]);
  assert.equal(over[0], 'decision-theirs', 'a plain rewrite of their key by the AI');
  assert.match(over[1], /only the person changes their decision: ask them/);
  await w.add(a, [{ ...mine, value: 'buffer', whose: 'assumed', said: undefined, proposed: true }]);
  const states = (await verbs.show(w.io, { rest: [`decision:${KEY}`] })).out.decisions.map((d) => [d.value, d.by, d.state]);
  assert.deepEqual(states, [['stream', 'Amy', 'active'], ['buffer', 'ai', 'proposed']]);
});

test('a small fix that grew into normal work after the person\'s prompt is refused: they saw a smaller plan',
  async () => {
  const w = await askedWorld({ task: TASK });
  const id = await w.created(draftOf('micro', [EXPORT]));
  await w.say('yes, go ahead');
  const before = w.io.fs.readText(`.decisionbook/${id}.jsonl`);
  assert.deepEqual(await w.add(id, [...linksTo(CSV, ROWS), YES]), ['confirm-not-asked', 'confirm-not-asked: nothing written: record 4 of 4: '
    + `${id}: ${grew('normal work, was small fix; more than 2 source files (3)')}`]); // 2 added to 1 is under the floor; the count says why it rose
  assert.equal(w.io.fs.readText(`.decisionbook/${id}.jsonl`), before, 'nothing written');
  assert.equal(await w.add(id, [...linksTo(CSV), YES]), 'READY', 'two plain files are still the small fix the person approved');
  assert.deepEqual(w.amended(id), ['plans']);
});

// a plan of 3 files at the person's prompt gains 6 in the same turn, one of 2 gains 6:
// the tests, docs and types of the planned change, ordinary work that rides in the same turn. A yes
// covers up to max(GROWN_FACTOR x held, GROWN_FLOOR) added files; past that, and any other raising signal whatever the count, needs the next message.
const SIX = ['test/export.test.js', 'test/report.test.js', 'test/csv.test.js', 'test/rows.test.js', 'docs/report.md', 'docs/csv.md'];
async function heldThen(files) {
  const w = await askedWorld({ level: 'normal' });
  writeConfig(w.io, { protect: ['src/**'], danger: ['docs/pay/**'] });
  await w.say(TASK);
  const id = await w.created([...draftOf('normal', files), ...asks]);
  await w.say(ANSWERED);
  await w.add(id, answers);
  await w.say(GO);
  return { w, id, before: w.io.fs.readText(`.decisionbook/${id}.jsonl`) };
}

test('these shapes ride on the yes: 3 held + 6 added, 2 held + 6 added, 0 held + its first file', async () => {
  for (const [held, added] of [[[EXPORT, CSV, ROWS], SIX], [[EXPORT, CSV], SIX], [[], SIX.slice(0, 1)]]) {
    const { w, id } = await heldThen(held);
    assert.equal(await w.add(id, [...linksTo(...added), YES]), 'READY', `${held.length} held + ${added.length} added`);
    assert.deepEqual(w.amended(id), added.map(() => 'plans'), 'kept on the yes as kinds');
  }
});

test('past max(3 x held, 6) added files, or a danger zone path whatever the count, the yes is refused and nothing is written', async () => {
  const ten = [...SIX, 'test/a.test.js', 'test/b.test.js', 'docs/a.md', 'docs/b.md'];
  const big = await heldThen([EXPORT, CSV, ROWS]);
  assert.deepEqual(await big.w.add(big.id, [...linksTo(...ten), YES]), ['confirm-not-asked', `confirm-not-asked: nothing written: record 12 of 12: ${big.id}: `
    + `${grew('10 files added to the 3 the person saw')}`], '3 held + 10 added');
  assert.equal(big.w.io.fs.readText(`.decisionbook/${big.id}.jsonl`), big.before, 'nothing written');
  const zone = await heldThen([EXPORT, CSV, ROWS]);
  const [code, message] = await zone.w.add(zone.id, [...linksTo('docs/pay/rules.md'), YES]);
  assert.equal(code, 'confirm-not-asked', '3 held + 1 added in a danger zone');
  assert.match(message, /^confirm-not-asked: nothing written: record 3 of 3: .*the plan grew past what the person saw \(critical work, was normal work; a danger zone .*\(docs\/pay\/rules\.md\)\)/);
  assert.equal(zone.w.io.fs.readText(`.decisionbook/${zone.id}.jsonl`), zone.before, 'nothing written');
});

test('a raising signal added after the person\'s prompt is refused though the files are the same', async () => {
  const w = await askedWorld({ level: 'normal', task: TASK });
  const id = await w.created([...draftOf('normal', [EXPORT]), ...asks]);
  await w.say(ANSWERED);
  await w.add(id, answers); // the person's answers come after their message: a `new` holds none
  await w.say(GO);
  const glob = { t: 'link', rel: 'plans', to: 'file:src/report/**', why: 'every report file' };
  assert.deepEqual(await w.add(id, [glob, YES]), ['confirm-not-asked', `confirm-not-asked: nothing written: record 2 of 2: ${id}: ${grew('a glob (src/report/**)')}`]);
  const callers = ['src/mail/digest.js', 'src/jobs/nightly.js', 'src/api/download.js'].map((text) => ({ t: 'item', kind: 'consumer', text }));
  assert.deepEqual(await w.add(id, [...callers, YES]), ['confirm-not-asked', 'confirm-not-asked: nothing written: '
    + `record 4 of 4: ${id}: ${grew('critical work, was normal work; 3+ shared consumers (3)')}`]);
  assert.equal(await w.add(id, [glob]), 'ready-no-confirm', 'the change alone is stored');
  assert.deepEqual(await w.add(id, [YES]), notAsked(id,grew('a glob (src/report/**)')), 'still the turn the person has not seen it in');
  await w.say('yes, go ahead, the whole folder');
  assert.equal(await w.add(id, [YES]), 'READY');
  assert.deepEqual(w.amended(id), [], 'the person saw this plan');
});

// "could not tell" is never a yes: else an AI that sets the session variable to a fresh value, or removes the session's rows in
// the home, records the person's confirm itself
const UNSEEN = `the product could not see a person's message in this session: ${NOT_ASKED}`;
test('in a session a confirm needs a positive row of that session; without one it is refused and nothing is written', async () => {
  const w = await askedWorld({ task: TASK });
  const id = await w.created(draftOf('micro', [EXPORT]));
  await w.say('yes, go ahead');
  const before = w.io.fs.readText(`.decisionbook/${id}.jsonl`);
  w.io.session = 'never-seen-session-xyz';
  assert.deepEqual(await w.add(id, [YES]), notAsked(id, UNSEEN), 'a fresh session id');
  w.io.session = 's1';
  w.io.home.remove(kit.paths.hereKey(w.io.root, 'decisionbook', `recall-${kit.hash.sha256('s1').slice(0, 16)}.jsonl`));
  assert.deepEqual(await w.add(id, [YES]), notAsked(id, UNSEEN), 'the session\'s rows deleted');
  assert.equal(w.io.fs.readText(`.decisionbook/${id}.jsonl`), before, 'nothing written');
  await handlers.recall(readOf(EXPORT), w.io); // its reading went with its rows
  await w.say('yes, go ahead');
  assert.equal(await w.add(id, [YES]), 'READY', 'the person\'s next message is a row again');
  const homeless = await askedWorld({ home: null });
  await homeless.say(TASK);
  const made = await homeless.created(draftOf('micro', [EXPORT]));
  assert.deepEqual(await homeless.add(made, [YES]), notAsked(made, UNSEEN), 'no home: no row can be kept, so no yes can be told');
  assert.match((await decisionbook.debug.decisionbook(homeless.io, {})).text, new RegExp(`^${made} .*; a person's prompt after its plan in session s1: could not tell$`, 'm'));
});

test('outside an AI session a confirm needs a person\'s terminal: with none it is refused, at one it is accepted', async () => {
  const bare = await askedWorld();
  delete bare.io.session;
  bare.io.terminal = false; // stdin is no terminal
  const none = await bare.create([...draftOf('micro', [EXPORT]), YES]);
  assert.equal(none[0], 'confirm-not-asked', String(none));
  assert.deepEqual(bare.planned(), [], 'a refused new writes nothing');
  const id = await bare.created(draftOf('micro', [EXPORT]));
  await readFor(bare.io, id, []); // the session that read the file worked on the plan too
  const before = bare.io.fs.readText(`.decisionbook/${id}.jsonl`);
  assert.equal((await bare.add(id, [YES]))[0], 'confirm-not-asked');
  assert.equal(bare.io.fs.readText(`.decisionbook/${id}.jsonl`), before, 'nothing written');
  Object.assign(bare.io, { terminal: true, above: null }); // a terminal whose ancestors could not be read is no person's
  assert.equal((await bare.add(id, [YES]))[0], 'confirm-not-asked');
  bare.io.above = [['-zsh']];
  assert.equal(await bare.add(id, [YES]), 'READY', 'a person at their own terminal');
});

test('debug decisionbook says, for the session, whether a person\'s prompt came after each plan\'s new', async () => {
  const w = await askedWorld({ task: TASK });
  const id = await w.created(draftOf('micro', [EXPORT]));
  const line = async () => (await decisionbook.debug.decisionbook(w.io, {})).text.split('\n').find((l) => l.startsWith(`${id} `));
  assert.match(await line(), /; a person's prompt after its plan in session s1: no$/);
  await w.say('yes');
  assert.match(await line(), /; a person's prompt after its plan in session s1: yes$/);
  assert.deepEqual((await decisionbook.debug.decisionbook(w.io, {})).out.plans.map((i) => i.asked), ['yes'], 'the flag as data');
});
