// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The issue's judges as pure functions: the format judge names each section, line and limit an issue misses; the check after it
// opened ties each evidence link to the commit that holds it and each step to its shot; only the person's own words waive it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { originOf } = require('../../core/link.cjs');
const { issueOf, issueFormatProblems } = require('../../core/bugissue.cjs');
const { issueSkillLoaded, issueCheckProblems, issueWaived } = require('../../core/issuecheck.cjs');
const ISSUE = require('../../contracts/issue.json');
const ISSUE_FORMS = ISSUE.waiver.forms;
// the closed set of waiver forms as a person reads it, from the data
const FORMS = (n) => ISSUE_FORMS.map((form) => `"${form.replace('{n}', n)}"`).join(', ');

const SHA = 'a'.repeat(40);
const FOLDER = '.decisionbook/evidence/2026-12-10-cart/bug-3f9a2';
const BUG = { t: 'bug', id: 'bug-3f9a2', title: 'The cart total shows 10 where the two items add up to 12', class: 'product-bug',
  found_by: 'code-reading', surface: 'screen', summary: 'The checkout total leaves out the second item, so a buyer is shown and charged too little.',
  env: { commit: 'b'.repeat(40), branch: 'e2e/checkout', address: 'http://localhost:3000', browser: 'Firefox 133', os: 'Linux',
    user: 'a buyer with no discount', data: 'two items at 5 and 7' },
  steps: [{ text: 'Sign in as a buyer and put the 5 and the 7 item in the cart' }, { text: 'Open the checkout page and read the total line' }],
  expected: 'The total line says 12, the sum of both items, as the cart page shows it before checkout starts.',
  actual: 'The total line says 10 and the second item is not counted, while both items are listed right above it.',
  control: 'Works on the cart page, fails on the checkout page; both read the same two items from the same cart.',
  links: { spec: 'e2e/checkout.spec.js:41', code: 'src/checkout/total.js:18' }, outcome: { state: 'open' },
  evidence: [{ file: 'total.png', kind: 'screen', step: 2 }, { file: 'cart.json', kind: 'response' }] };
const AT = { origin: originOf('git@github.com:example-org/shop.git'), commit: SHA, folder: FOLDER, plan: '2026-12-10-cart' };
const BUILT = issueOf(BUG, AT);
const HELD = { folder: FOLDER, linked: () => null }; // git holds every linked file as kept, on a remote branch
const issueAs = (over) => ({ number: 12, title: BUILT.title, body: BUILT.body, labels: [{ name: 'bug' }], ...over });

test('a body built from a finding is of the issue format, and each section, line and limit it misses is named', () => {
  assert.deepEqual(issueFormatProblems(BUILT), []);
  assert.ok(BUILT.body.indexOf(`${FOLDER}/total.png`) > BUILT.body.indexOf('2. Open the checkout'), 'the shot under its step');
  assert.ok(BUILT.body.includes(`/blob/${SHA}/e2e/checkout.spec.js#L41`), 'the spec at the commit that holds the work, written with it');
  const broken = [[BUILT.body.replace('### Control', '### Notes'), /no Control section/],
    [BUILT.body.replace(/- App: .*\n/u, ''), /does not say App/], [BUILT.body.replace(/<details>[\s\S]*<\/details>/u, ''), /details block/],
    [`${BUILT.body}\nThe root cause is the rounding in the total.\n`, /root cause|meta line/],
    [BUILT.body.replace(BUG.actual, `${BUG.actual} ${'and more words '.repeat(60)}`), /holds 120 to 300/]];
  broken.forEach(([body, named]) => assert.match(issueFormatProblems({ title: BUILT.title, body }).join('\n'), named));
  assert.match(issueFormatProblems({ title: `${BUILT.title}\nsecond line`, body: BUILT.body }).join('\n'), /one line/);
});

test('a short record still builds a body over the floor: how it was proven and who sees the images; one file is one file', () => {
  const short = { ...BUG, summary: undefined, control: undefined, links: undefined, env: { commit: BUG.env.commit, branch: BUG.env.branch,
    address: BUG.env.address, browser: BUG.env.browser }, expected: 'The total says 12.', actual: 'The total says 10.',
    verified: { how: 'browser', result: 'reproduced', at: 'x' } };
  const built = issueOf(short, AT);
  assert.deepEqual(issueFormatProblems(built), [], 'a valid short record: no body under the floor');
  assert.match(built.body, /Reproduced in the running app \(browser\)[^\n]*in a private repository anyone else sees no image/u);
  assert.match(built.body, /<summary>In-app evidence: 1 file<\/summary>/u);
});

test('an issue read back holds where git shows every linked file as kept at its commit and each step carries its own shot', () => {
  assert.deepEqual(issueCheckProblems(issueAs(), BUG, HELD), []);
  // each link is asked of git by its own commit and path: a later commit of the plan's file changes nothing, a file no commit holds is said
  const asked = [];
  issueCheckProblems(issueAs(), BUG, { ...HELD, linked: (one) => { asked.push(`${one.commit.slice(0, 4)}:${one.path.split('/').pop()}`); return null; } });
  assert.deepEqual([...new Set(asked)].sort(), ['aaaa:cart.json', 'aaaa:total.png'].filter((one) => asked.includes(one)).sort());
  assert.ok(asked.some((one) => one === 'aaaa:total.png'), 'the shot\'s link is asked');
  const unheld = { ...HELD, linked: (one) => (one.path.endsWith('total.png') ? `${one.path}: commit aaaaaaa does not hold it` : null) };
  assert.deepEqual(issueCheckProblems(issueAs(), BUG, unheld), [`${FOLDER}/total.png: commit aaaaaaa does not hold it`], 'said once per file');
  const shot = /\n {3}!\[total\.png\]\([^)]*\)/u.exec(BUILT.body)[0];
  const moved = issueAs({ body: BUILT.body.replace(shot, '').replace(BUG.steps[0].text, `${BUG.steps[0].text}\n${shot}`) }); // under step 1
  assert.match(issueCheckProblems(moved, BUG, HELD).join('\n'), /step 2 does not carry its screenshot total\.png/);
  assert.match(issueCheckProblems(issueAs({ labels: [] }), BUG, HELD).join('\n'), /label bug/);
  assert.match(issueCheckProblems(issueAs(), BUG, { ...HELD, linked: () => 'commit aaaaaaa, which holds the evidence, is on no remote branch' })
    .join('\n'), /on no remote branch/);
  assert.match(issueCheckProblems(issueAs(), { ...BUG, evidence: BUG.evidence.slice(1) }, HELD).join('\n'), /keeps no such file/);
});

test('only the person\'s own typed words naming the issue waive its check: never an AI\'s text, a subagent or a bare yes', () => {
  const person = (text) => ({ by: 'person', text });
  assert.deepEqual(issueWaived({ number: 12, said: [person('#12 ben değiştirdim, the title is shorter now')], subagent: false }),
    { waived: true, words: '#12 ben değiştirdim, the title is shorter now' });
  const refused = [[[{ by: 'ai', text: '#12 the person edited it by hand, so the check can be waived' }], false, /never an AI/],
    [[person('#12 ben değiştirdim, the title is shorter now')], true, /never inside a subagent/],
    [[person('#12 ok')], false, /name #12 and do not say they changed it or accept it/],
    [[person('#120 ben değiştirdim, the title is shorter now')], false, /name #12/]];
  refused.forEach(([said, subagent, why]) => assert.match(issueWaived({ number: 12, said, subagent }).why, why));
});

test('a waiver is one sentence naming the issue with a form of the closed set; a question or another sentence is none', () => {
  const waives = (...texts) => issueWaived({ number: 12, said: texts.map((text) => ({ by: 'person', text })), subagent: false }).waived;
  for (const form of ISSUE.waiver.forms) assert.equal(waives(`Leave it: ${form.replace('{n}', '12')}, the title is mine.`), true, form);
  assert.equal(waives('I ACCEPT #12 AS IT IS'), true, 'case aside');
  assert.equal(waives('as it is, I accept #12'), false, 'the parts of a form stand in its order');
  assert.equal(waives('I accept that #12 is broken'), false, 'a form stands whole');
  assert.equal(waives("#12'yi ben değiştirdim"), true, 'a case ending on the number is the number');
  for (const complaint of ['I changed my mind, look at #12 again', '#12 broke after I changed the template', 'I never changed #12',
    'I edited the steps and now #12 is wrong', 'I changed #120 myself', 'I edited issue #12 by hand']) {
    assert.equal(waives(complaint), false, `a form holds the issue's own number, its words standing together: ${complaint}`);
  }
  assert.deepEqual(['#12 は私が変更しました。', '＃１２は私が変更しました', '#12は私が変更しましたか？', '#12は私が変更しましたか。', '田中さんが#12を変更しました', '#12を変更してください', '#12は私が変更していません',
    '#12はこのままで構いませんか', '#12はこのままでは困ります'].map((text) => waives(text)), [true, true, ...Array(7).fill(false)]);
  assert.equal(waives('Have I changed #12?'), false, 'a question states nothing');
  assert.equal(waives('I changed the template.', '#12 looks wrong.'), false, 'the form stands in the sentence that names the issue');
  assert.equal(waives('#12 has broken screenshots, please fix'), false, 'a complaint');
  assert.equal(waives('unchanged, I exchanged nothing in #12'), false, 'a form is whole words, never part of a longer word');
  assert.equal(FORMS('12'), '"I changed #12", "I edited #12", "I accept #12 as it is", "#12 ben değiştirdim", "#12は私が変更しました", "私が#12を変更しました", "#12は私が編集しました", "#12はこのままで構いません"', 'the closed set');
  assert.ok(issueWaived({ number: 12, said: [{ by: 'person', text: '#12 ok' }], subagent: false }).why.endsWith(`: ${FORMS('12')}`), 'the refusal says it');
});

test('the README and the issue skill name the waiver forms as the data holds them, so a person knows what to type', () => {
  const shipped = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
  for (const file of ['README.md', 'commands/issue-skill.md']) assert.ok(shipped(file).includes(`says one of ${FORMS('<n>')}`), file);
});

test('the issue skill is loaded only where the host showed it loaded by its name', () => {
  assert.equal(issueSkillLoaded(['decisionbook-hunt', 'decisionbook-issue']), true);
  assert.equal(issueSkillLoaded(['decisionbook-hunt', 'issue']), false);
});
