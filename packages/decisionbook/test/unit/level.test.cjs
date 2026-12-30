// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The level a planned path gives, as a table: a risk area is a folder or a file named for money or for who gets in, whole; a word
// inside a name, a test or a doc is none. A repository's own `risk` list stands in place of the built-in one, and the level says so. A small
// fix is one of the kind that changes nothing anyone sees, whatever its path is named.
const test = require('node:test');
const assert = require('node:assert/strict');
const { planLevel } = require('../../core/level.cjs');
const { foldPlan } = require('../../core/fold.cjs');
const { webOf } = require('../../core/web.cjs');

const levelOf = (file, proposed, risk = null, kind = 'refactor') => planLevel(foldPlan([{ id: 'p', level: proposed, kind },
  { t: 'link', rel: 'plans', to: `file:${file}` }]), [], risk);

// [a planned path, the level of normal work on it, the level of a rename on it]
const PATHS = [
  ['src/pricing/quote.ts', 'normal', 'micro'], ['src/pricing/README.md', 'normal', 'micro'], ['test/pricing/quote.test.ts', 'normal', 'micro'],
  ['src/orders/price-label.ts', 'normal', 'micro'], ['src/ui/SessionList.tsx', 'normal', 'micro'], ['src/session/store.ts', 'normal', 'micro'],
  ['docs/pricing.md', 'normal', 'micro'], ['.github/workflows/ci.yml', 'normal', 'micro'], ['src/precision/x.ts', 'normal', 'micro'],
  ['src/services/authors.ts', 'normal', 'micro'], ['src/prices.ts', 'normal', 'micro'], ['src/Pricing.ts', 'normal', 'micro'],
  ['src/dicing/x.ts', 'normal', 'micro'], ['src/author/x.ts', 'normal', 'micro'], ['src/cicd/x.ts', 'normal', 'micro'],
  ['src/pipeline/x.ts', 'normal', 'micro'], ['src/orders/priceLabel.ts', 'normal', 'micro'], ['src/orders/price_label.ts', 'normal', 'micro'],
  ['src/orders/pricelabel.ts', 'normal', 'micro'], ['src/PRICING/x.ts', 'normal', 'micro'], ['src/orders/authToken.ts', 'normal', 'micro'],
  ['src/ci.ts', 'normal', 'micro'], ['src/lib/session.test.ts', 'normal', 'micro'], ['src/pricing/quote.spec.ts', 'normal', 'micro'],
  ['src/pricing/__fixtures__/q.json', 'normal', 'micro'], ['src/webhooks/README.md', 'normal', 'micro'], ['src/deploy.config.ts', 'normal', 'micro'],
  ['src/orders/XMLPrice.ts', 'normal', 'micro'], ['src/orders/price2.ts', 'normal', 'micro'], ['scripts/ci/run.sh', 'normal', 'micro'],
  ['src/orders/list.ts', 'normal', 'micro'], ['src/pricing/**', 'normal', 'normal'], ['src/orders/**', 'normal', 'normal'],
  ['src/pricing rules/x.ts', 'normal', 'micro'],
  // money, and who gets in: a folder or a file named so, whole
  ['src/auth/token.ts', 'critical', 'critical'], ['src/auth.ts', 'critical', 'critical'], ['src/Auth/Guard.ts', 'critical', 'critical'],
  ['lib/billing/charge.js', 'critical', 'critical'], ['app/payments/refund.rb', 'critical', 'critical'], ['src/checkout/**', 'critical', 'critical'],
  ['app/models/invoice.rb', 'critical', 'critical'], ['services/login/handler.go', 'critical', 'critical'], ['src/permissions.config.ts', 'critical', 'critical'],
  // another word inside a name, a test, a doc: none
  ['src/authors/list.ts', 'normal', 'micro'], ['src/orders/billingAddress.ts', 'normal', 'micro'], ['app/models/LoginSession.rb', 'normal', 'micro'],
  ['src/auth-ui/Button.tsx', 'normal', 'micro'], ['test/auth/login.test.js', 'normal', 'micro'], ['docs/billing.md', 'normal', 'micro'],
  // payments, refunds, invoices and authorisation: as a word inside a name too, never a part of one
  ['src/payment_methods.ts', 'critical', 'critical'], ['src/settlement/payout-record.ts', 'critical', 'critical'], ['src/reservations/payment-handlers.ts', 'critical', 'critical'],
  ['src/x/replayRefunds.ts', 'critical', 'critical'], ['lib/invoice_pdf.rb', 'critical', 'critical'], ['app/authorise-user.py', 'critical', 'critical'],
  ['src/repayment.ts', 'normal', 'micro'], ['src/invoiced.ts', 'normal', 'micro'], ['test/payment-flow.test.ts', 'normal', 'micro'],
  // a price path is no risk area
  ['src/cart.js', 'normal', 'micro'], ['lib/tax.py', 'normal', 'micro'], ['app/discounts/rule.rb', 'normal', 'micro'], ['test/cart.test.js', 'normal', 'micro'],
  ['docs/tax.md', 'normal', 'micro'], ['src/taxonomy.ts', 'normal', 'micro'], ['src/feed.ts', 'normal', 'micro'],
  // a schema or a migration is critical whatever the list says
  ['db/schema.rb', 'critical', 'critical'], ['src/migrations/001_add.sql', 'critical', 'critical'],
];

test('one path gives one level: a risk area is a folder or file named so, or holding a word of paid work or authorisation', () => {
  for (const [file, normal, micro] of PATHS) {
    assert.deepEqual([levelOf(file, 'normal').level, levelOf(file, 'micro').level], [normal, micro], file);
  }
});

test('a change of any kind but a refactor, or of none stated, is no small fix on any source file, however it is named', () => {
  const REASON = 'a change someone may see, pay for or lose by (its "kind" is not "refactor")';
  for (const file of ['src/cart.js', 'src/sepet.js', 'src/kargo.js', 'lib/x.py', 'config/limits.yml']) {
    for (const kind of [null, 'feature', 'bug', 'chore']) {
      const { level, code, signals } = levelOf(file, 'micro', null, kind);
      assert.deepEqual([level, code, signals], ['normal', 'level-micro-rejected', [REASON]], `${file} ${kind}`);
    }
    const rename = levelOf(file, 'micro');
    assert.deepEqual([rename.level, rename.code, rename.signals], ['micro', null, []], file);
  }
  assert.equal(levelOf('docs/tax.md', 'micro', null, 'feature').level, 'micro', 'a doc or a test alone');
  assert.equal(levelOf('src/billing/fee.js', 'micro').level, 'critical', 'a risk area asks no kind');
});

test('two source files with every test and doc that goes with them are a small fix; a third source file is not', () => {
  const planOf = (...files) => planLevel(foldPlan([{ id: 'p', level: 'micro', kind: 'refactor' },
    ...files.map((file) => ({ t: 'link', rel: 'plans', to: `file:${file}` }))]), [], null);
  const two = ['src/cart.js', 'src/list.js', 'test/cart.test.js', 'test/list.test.js', 'README.md', 'docs/cart.md'];
  assert.equal(planOf(...two).level, 'micro');
  assert.deepEqual(planOf(...two, 'src/row.js').signals, ['more than 2 source files (3)']);
});

test('a plan made READY before stays as it was judged; a source file that joined it since is judged', () => {
  const frozen = (...files) => planLevel(foldPlan([{ id: 'p', level: 'micro', kind: 'bug' }, ...files.map((file) => ({ t: 'link', rel: 'plans', to: `file:${file}` })),
    { t: 'ready', level: 'micro', scope: ['src/list.js'] }]), [], null).level;
  assert.deepEqual([frozen('src/list.js'), frozen('src/list.js', 'test/list.test.js'), frozen('src/list.js', 'src/row.js')], ['micro', 'micro', 'normal']);
});

test('a second yes keeps a plan at the level its READY judged: a feature raised to normal stays normal, a small fix small', () => {
  const again = (ready) => webOf([foldPlan([{ id: 'p', level: 'micro', kind: 'feature' }, { t: 'link', rel: 'plans', to: 'file:src/cart/total.ts' },
    { t: 'confirm', by: 'Amy', said: 'yes', at: '2026-11-02T07:00:00.000Z' }, { t: 'ready', level: ready, scope: ['src/cart/total.ts'], at: '2026-11-02T07:01:00.000Z' },
    { t: 'confirm', by: 'Amy', said: 'yes, go on', at: '2026-11-02T07:02:00.000Z' }])]).views[0].level.level;
  assert.deepEqual([again('normal'), again('micro')], ['normal', 'micro']);
});

test('a repository\'s own risk list stands in place of the built-in one, and the level says what it decided', () => {
  const own = ['pricing', 'session'];
  const quote = levelOf('src/pricing/quote.ts', 'normal', own);
  assert.equal(quote.level, 'critical');
  assert.deepEqual(quote.signals, ['a risk area in a planned path (pricing: src/pricing/quote.ts, named in this repository\'s `risk` list)']);
  assert.deepEqual(quote.left, []);
  assert.equal(levelOf('src/Pricing.ts', 'micro', own).level, 'critical', 'a file named so, in any case');
  assert.equal(levelOf('src/orders/price-label.ts', 'normal', own).level, 'normal', 'a word inside a name is still none');
  const auth = levelOf('src/auth/token.ts', 'normal', own);
  assert.deepEqual([auth.level, auth.code, auth.left], ['normal', null, ['auth: src/auth/token.ts']], 'left out here: it runs as proposed, and the level says what was left out');
  assert.deepEqual(levelOf('src/auth/token.ts', 'micro', []).left, ['auth: src/auth/token.ts'], 'an empty list switches every area off');
  assert.equal(levelOf('db/schema.rb', 'normal', []).level, 'critical', 'never a schema path');
  assert.deepEqual(levelOf('src/auth/token.ts', 'normal').left, [], 'no list of its own: nothing is left out');
});
