// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The sources a team names: one committed file of cards the person's words stand behind, never a secret in it, and never read as fewer
// than it holds.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { verbs } = require('@atlasbound/decisionbook');
const { PERSON, wire, writeConfig, refusalOf } = require('./world.cjs');
const { CONFIG, SOURCES, HANDBOOK, FIGMA, NAMED, sourcesWorld, noneKept, cardsKept, addsSources } = require('./sources-world.cjs');

const NEXT = 'connect it to this AI tool (its MCP server, or the login), then atlasbound sources bind payments-kb <via>; until then a plan that must look there says it could not use it';
test('[I-48] a card is kept with the person\'s own sentence, their name and the time, and listed whole', async () => {
  const io = await sourcesWorld({ said: [`The export needs a cap. ${NAMED}`] });
  const res = await addsSources(io, [{ ...HANDBOOK, said: 'refund and rounding rules are in our Confluence' }]);
  const [kept] = cardsKept(io);
  assert.deepEqual({ ...kept, at: null }, { ...HANDBOOK, when: { paths: ['src/payments/**'], prefixes: ['PAY-'] }, by: PERSON, at: null, said: NAMED });
  assert.ok(res.text.startsWith(`kept in ${SOURCES} (commit it: your team shares it): payments-kb\n`), res.text);
  assert.equal((await verbs.sourcesList(io)).text, ['payments-kb: Payments handbook (confluence)', '  where: https://acme.example/wiki, space PAY', '  holds: refund and rounding rules',
    '  asked of: a plan that changes src/payments/**; work that names an id of PAY-', `  named by: Amy, 2026-11-02: "${NAMED}"`, '  here: not set up on this machine',
    `  next: ${NEXT}`, ''].join('\n'));
});

test('[I-48] how a machine reaches a source stays in its own home: the team\'s file never holds it, each clone says its own', async () => {
  const io = await sourcesWorld({ said: [NAMED], files: { 'docs/rules/refunds.md': 'x' } });
  const hereSaid = async (world) => (await verbs.sourcesList(world)).text.split('\n').filter((line) => line.startsWith('  here: '));
  const res = await addsSources(io, [{ ...HANDBOOK, said: NAMED, via: 'mcp:atlassian' }, { ...FIGMA, said: NAMED, setup: 'ask Emma for a seat' }]);
  assert.deepEqual(res.out.cards.map((card) => card.via), ['mcp:atlassian', null]);
  assert.equal(io.fs.readText(SOURCES).includes('atlassian'), false);
  assert.deepEqual(await hereSaid(io), ['  here: not set up on this machine: ask Emma for a seat', '  here: through the MCP server atlassian']);
  const teammates = await sourcesWorld({ files: { [SOURCES]: io.fs.readText(SOURCES), 'docs/rules/refunds.md': 'x' } });
  const bound = await verbs.sourcesBind(teammates, { rest: ['payments-kb', 'person'] });
  assert.ok(bound.text.endsWith('\n  here: in the person\'s own browser alone: ask them to paste the passage, and quote it in "said"\n'), bound.text);
  await verbs.sourcesBind(teammates, { rest: ['checkout-design', 'folder:./docs/rules/'] });
  assert.deepEqual(await hereSaid(teammates), ['  here: in the folder docs/rules', '  here: in the person\'s own browser alone: ask them to paste the passage, and quote it in "said"']);
  assert.equal((await verbs.sourcesList(teammates)).text.includes('  next: '), false, 'no step is left where each is reached');
  assert.equal(teammates.fs.readText(SOURCES), io.fs.readText(SOURCES), 'the card is as the team wrote it');
  for (const via of ['atlassian', 'mcp:', 'url:https://acme.example', 'ftp:x', 'cli:gh api', 'folder:docs/none', 'folder:/etc']) {
    assert.equal((await refusalOf(verbs.sourcesBind(io, { rest: ['payments-kb', via] }))).code, 'source-via', via);
    assert.equal((await refusalOf(addsSources(io, [{ ...HANDBOOK, said: NAMED, via }]))).code, 'source-via', via);
  }
  await verbs.sourcesRemove(io, { rest: ['payments-kb'], flags: { said: NAMED } });
  assert.equal((await addsSources(io, [{ ...HANDBOOK, said: NAMED }])).out.cards[0].via, null, 'a source taken out takes its way with it');
});

test('[I-48] a card on words the person did not type here is refused, and so is taking one out; nothing is written', async () => {
  const io = await sourcesWorld({ said: ['Add the export cap.'] });
  const refused = await refusalOf(addsSources(io, [HANDBOOK, { ...FIGMA, said: 'use our Figma' }]));
  assert.equal(refused.code, 'source-not-said');
  assert.ok(refused.message.includes('nothing written: record 1 of 2: ') && refused.message.includes('record 2 of 2: '), refused.message);
  assert.equal(io.fs.exists(SOURCES), false);
  const named = await sourcesWorld({ said: [NAMED], cards: [HANDBOOK, FIGMA] });
  for (const flags of [{}, { said: 'drop the handbook' }]) {
    assert.equal((await refusalOf(verbs.sourcesRemove(named, { rest: ['payments-kb'], flags }))).code, 'source-not-said');
  }
  assert.equal(cardsKept(named).length, 2);
});

test('[I-48] a source is taken out on the person\'s words, or at their terminal by the command alone; the last takes the file', async () => {
  const io = await sourcesWorld({ said: ['We left Confluence, drop the handbook.'], cards: [HANDBOOK, FIGMA] });
  await verbs.sourcesRemove(io, { rest: ['payments-kb'], flags: { said: 'drop the handbook' } });
  assert.deepEqual(cardsKept(io).map((card) => card.id), ['checkout-design']);
  io.session = null; // their own terminal
  await verbs.sourcesRemove(io, { rest: ['checkout-design'] });
  assert.equal(io.fs.exists(SOURCES), false, 'a repository that names no source holds no file');
  assert.equal((await verbs.sourcesList(io)).text, 'no grounding source named yet: in your AI session, /sources finds what is connected here and asks you which to use. '
    + 'Where your team has none, say that to your AI, or type atlasbound sources none in a terminal of your own (a shell you type into, that no AI tool started)\n');
  assert.equal((await refusalOf(verbs.sourcesRemove(io, { rest: ['checkout-design'] }))).code, 'source-unknown');
});

const NONE_HERE = 'We have no such place, every rule of ours is in the code.';
test('[I-48] that there is no outside source is the person\'s word: a session records it in their own words alone, with no time', async () => {
  const io = await sourcesWorld({ said: ['Add the export cap.'] });
  for (const flags of [{}, { said: NONE_HERE }]) assert.equal((await refusalOf(verbs.sourcesNone(io, { rest: [], flags }))).code, 'source-not-said');
  assert.equal(io.fs.exists(CONFIG), false, 'silence is never a "none", nor is an answer the AI gave itself');
  const told = await sourcesWorld({ said: [NONE_HERE] });
  const res = await verbs.sourcesNone(told, { rest: [], flags: { said: NONE_HERE } });
  assert.deepEqual(noneKept(told), { answer: 'none', by: PERSON, door: 'sources-command', said: NONE_HERE }, 'two teammates write the same bytes: no time');
  assert.equal(res.text, `kept in ${CONFIG} (commit it: your team shares it): ${PERSON} said this repository has no outside source, so nobody is asked again. To name one after all: /sources in your AI session\n`);
  assert.equal((await verbs.sourcesList(told)).text, `no outside source: ${PERSON} said so ("${NONE_HERE}"). To name one after all: /sources in your AI session\n`);
});

test('[I-48] at the person\'s terminal the command alone says there is none; it stands beside what they protect', async () => {
  const io = await sourcesWorld();
  io.session = null;
  writeConfig(io, { protect: ['src/**'], answer: { answer: 'source', door: 'setup-terminal' } });
  await verbs.sourcesNone(io, { rest: [], flags: {} });
  await verbs.protect(io, { rest: ['src/report'], flags: {} });
  const { answer, protect } = JSON.parse(io.fs.readText(CONFIG));
  assert.deepEqual([answer, protect], [{ answer: 'chosen', door: 'protect-command', sources: { answer: 'none', by: PERSON, door: 'sources-command' } }, ['src/**']]);
});

test('[I-48] outside a session, with no person at the terminal, "none" is refused with why nobody is seen and where it counts', async () => {
  const io = Object.assign(await sourcesWorld(), { session: null, terminal: false });
  const WORKS = 'What works: type the command in a terminal of your own (a shell you type into, that no AI tool started), or say it to your AI in a session. ';
  const refused = async () => (await refusalOf(verbs.sourcesNone(io, { rest: [], flags: {} })));
  const none = await refused();
  assert.deepEqual([none.code, none.message.includes(`nothing shows that one typed this: its input is no terminal (a script, a pipe or an AI session's shell). ${WORKS}`)], ['source-not-said', true], none.message);
  Object.assign(io, { terminal: true, above: null });
  assert.ok((await refused()).message.includes(`nothing shows that one typed this: the programs above this terminal could not be read. ${WORKS}`));
  assert.equal(io.fs.exists(CONFIG), false);
});

test('[I-48] the first source a person names ends their "none"; where sources are named, "none" is refused by their names', async () => {
  const io = await sourcesWorld({ said: [NONE_HERE, NAMED] });
  writeConfig(io, { protect: ['src/**'] });
  await verbs.sourcesNone(io, { rest: [], flags: { said: NONE_HERE } });
  await addsSources(io, [{ ...HANDBOOK, said: NAMED }]);
  assert.deepEqual([noneKept(io), JSON.parse(io.fs.readText(CONFIG)).protect], [undefined, ['src/**']]);
  const { code, message } = await refusalOf(verbs.sourcesNone(io, { rest: [], flags: { said: NONE_HERE } }));
  assert.ok(code === 'sources-named' && message.includes('payments-kb: ') && message.includes('atlasbound sources remove <id>'), message);
  assert.deepEqual([noneKept(io), cardsKept(io).length], [undefined, 1]);
});

test('[I-48] a card of an id already here takes its place, and two machines write the same bytes for the same cards', async () => {
  const io = await sourcesWorld({ said: [NAMED], cards: [FIGMA] });
  await addsSources(io, [{ ...HANDBOOK, said: NAMED }]);
  await addsSources(io, [{ ...HANDBOOK, holds: 'refund rules alone', said: NAMED }]);
  assert.deepEqual(cardsKept(io).map((card) => [card.id, card.holds]), [['checkout-design', FIGMA.holds], ['payments-kb', 'refund rules alone']]);
  const text = io.fs.readText(SOURCES);
  const other = await sourcesWorld({ cards: [...cardsKept(io)].reverse() });
  other.session = null;
  await verbs.sourcesAdd(other, { rest: [wire({ ...FIGMA, said: 'x' })] });
  await verbs.sourcesRemove(other, { rest: ['checkout-design'] });
  await verbs.sourcesRemove(io, { rest: ['checkout-design'], flags: { said: NAMED } });
  assert.equal(other.fs.readText(SOURCES), io.fs.readText(SOURCES));
  assert.notEqual(io.fs.readText(SOURCES), text);
});

test('[I-48] a card that holds a credential, or says what no card holds, is refused by its field and never shown', async () => {
  const io = await sourcesWorld({ said: [NAMED] });
  const secret = ['ghp', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'].join('_');
  const said = (more) => refusalOf(addsSources(io, [{ ...HANDBOOK, said: NAMED, ...more }]));
  const held = await said({ setup: `export TOKEN=${secret}` });
  assert.equal(held.code, 'record-secret');
  assert.ok(held.message.includes('setup') && !held.message.includes(secret), held.message);
  const rows = [[{ token: 'x' }, 'SourceSent.token is not a field'], [{ product: 'wiki' }, 'SourceSent.product is not one of asana, '],
    [{ when: {} }, '"when" names no path and no prefix'], [{ when: { path: ['src/payments'] } }, 'SourceWhen.path is not a field'],
    [{ when: { paths: ['src/billing'] } }, 'payments-kb: src/billing covers no file git tracks'], [{ holds: undefined }, 'SourceSent.holds is not str']];
  for (const [more, says] of rows) {
    const refused = await said(more);
    assert.equal(refused.code, 'source-invalid', says);
    assert.ok(refused.message.includes(says), refused.message);
  }
  const twice = await refusalOf(addsSources(io, [{ ...HANDBOOK, said: NAMED }, { ...HANDBOOK, holds: 'another', said: NAMED }]));
  assert.ok(twice.code === 'source-invalid' && twice.message.includes('two sources have the id payments-kb'), twice.message);
  assert.equal(io.fs.exists(SOURCES), false);
  // the card quotes a few words and the person's whole sentence is kept: a token they typed in it is not
  const typed = await sourcesWorld({ said: [`Our handbook is in Confluence, the token is ${secret} there.`] });
  await addsSources(typed, [{ ...HANDBOOK, said: 'Our handbook is in Confluence' }]);
  assert.equal(cardsKept(typed)[0].said, 'Our handbook is in Confluence, the token is [github-token] there.');
  assert.equal(typed.fs.readText(SOURCES).includes(secret), false);
  const none = Object.assign(await sourcesWorld(), { session: null });
  const refused = await refusalOf(verbs.sourcesNone(none, { rest: [], flags: { said: `None, and the token is ${secret}.` } }));
  assert.deepEqual([refused.code, refused.message.includes(secret), none.fs.exists(CONFIG)], ['record-secret', false, false]);
});

test('[I-48] a sources file that does not read is refused by name and never overwritten as if it named none', async () => {
  const io = await sourcesWorld({ said: [NAMED], cards: [FIGMA] });
  const good = io.fs.readText(SOURCES);
  const twice = JSON.stringify({ ...JSON.parse(good), sources: [...JSON.parse(good).sources, ...JSON.parse(good).sources] });
  for (const [text, says] of [[good.slice(0, 40), 'not valid JSON'], [good.replace('sources/1', 'sources/2'), 'schema decisionbook-sources/2'],
    [good.replace('"holds"', '"hold"'), 'holds'], [twice, 'two sources have the id checkout-design']]) {
    io.fs.writeAtomic(SOURCES, text);
    for (const asked of [verbs.sourcesList(io), addsSources(io, [{ ...HANDBOOK, said: NAMED }])]) {
      const refused = await refusalOf(asked);
      assert.equal(refused.code, 'sources-unreadable');
      assert.ok(refused.message.includes(SOURCES) && refused.message.includes(says), refused.message);
    }
    assert.equal(io.fs.readText(SOURCES), text);
  }
});

test('[I-48] /sources looks in what is written here first, asks with examples by kind, and always for a knowledge base', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'commands', 'sources.md'), 'utf8');
  const inOrder = ['CLAUDE.md, AGENTS.md, README, CONTRIBUTING', 'your own memory of this project', '`atlasbound sources scan`', 'nothing is recorded without the person\'s word', '"Connected here: …"',
    '"Your files mention: …"', 'tasks and issues: Jira, Asana, Linear,', 'documents and knowledge: Confluence, Notion,', 'design: Figma', 'chat: Slack, Teams',
    'Is there a company knowledge base? A search may not find it: give me its name or address. Ask this ALWAYS', 'the ONE next step: connect its MCP server'];
  const at = inOrder.map((words) => text.indexOf(words));
  assert.deepEqual(at.filter((from, i) => from < 0 || from <= (at[i - 1] ?? -1)), [], `${at}`);
});
