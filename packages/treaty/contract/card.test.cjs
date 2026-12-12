// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A contract card and the seven kinds of term that describe a wire: what makes a card, what each kind says and refuses, and a revision
// signed from such terms read, pinned and compared from its bytes. No file, process or clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const { canonical: { canonical }, hash: { sha256 } } = require('@atlasbound/kit');
const { treatyWorld, treaty, termWith, pinOn } = require('./world.cjs');
const STORED = require('./fixtures/file-without-level.json'); // a contract file's bytes as written before cards: no level, the first kinds

const FIELD = { name: 'orderId', type: 'string', required: true };
const TYPED = {
  'http-route': { method: 'POST', path: '/checkout/:id', request: [FIELD], response: [{ name: 'receipt.url', type: 'string', required: false }], errors: [404, 409] },
  'http-call': { service: 'stripe', operation: 'POST /v1/refunds', request: [FIELD, { name: 'amount', type: 'integer', required: false }], response: [] },
  webhook: { direction: 'in', events: ['shipment.updated'], fields: [FIELD] },
  event: { name: 'payment.completed', publisher: 'payments', fields: [FIELD, { name: 'paidAt', type: 'timestamp', required: true }] },
  data: { store: 'table', name: 'payments', fields: [FIELD] }, export: { module: 'src/payments', name: 'refundOrder', signature: '(orderId: string) => Promise<Refund>' },
  cli: { command: 'ship-order', args: ['<orderId>', '--carrier <name>', '--tracking <number>'], format: 'json', output: [FIELD], exits: [0, 2] },
};
const termOf = (kind, says = TYPED[kind]) => ({ id: `tm-${kind}`, kind, says, text: `what the ${kind} term promises` });
const cardWith = (change) => ({ card: 'contract-card/1', module: 'payments', contract: 'payment-completed', level: 3, side: 'provides',
  with: 'warehouse, notifications', scope: ['src/payments/**'], terms: Object.keys(TYPED).map((kind) => termOf(kind)), ...change });
const cardRefused = (card) => {
  try {
    return treaty.contractCard(card) && null;
  } catch (err) {
    return err.message;
  }
};

test('a card of one term of each typed kind is a card, optional keys given or left out, a schema file in place of fields', () => {
  const whole = cardWith({});
  assert.equal(treaty.contractCard(whole), whole);
  const optional = [termOf('http-call', { ...TYPED['http-call'], version: '2024-06-20' }),
    termOf('webhook', { ...TYPED.webhook, path: '/webhooks/shipping', signature: 'HMAC of the body in X-Signature', idempotency: 'the event id' })];
  const bySchema = { ...termOf('event', { name: 'payment.completed', publisher: 'payments' }), schema: { path: 'schemas/paid.json', digest: `sha256:${'c'.repeat(64)}` } };
  assert.equal(cardRefused(cardWith({ terms: [...optional, bySchema] })), null);
});

test('[I-20] each typed kind refuses a key that is not its own, a wrong form and a key it lacks, naming the term and the field', () => {
  const wrong = (kind, says) => cardRefused(cardWith({ terms: [termOf(kind, says)] }));
  const cases = [
    [wrong('http-route', { ...TYPED['http-route'], handler: 'checkoutController' }), 'term-malformed: tm-http-route: http-route-term.handler'],
    [wrong('http-route', { ...TYPED['http-route'], method: 'FETCH' }), 'term-malformed: tm-http-route: http-route-term.method'],
    [wrong('http-call', { ...TYPED['http-call'], file: 'src/billing.ts' }), 'term-malformed: tm-http-call: http-call-term.file'],
    [wrong('http-call', { service: 'stripe' }), 'term-malformed: tm-http-call: http-call-term.operation'],
    [wrong('webhook', { ...TYPED.webhook, direction: 'both' }), 'term-malformed: tm-webhook: webhook-term.direction'],
    [wrong('webhook', { ...TYPED.webhook, retries: 3 }), 'term-malformed: tm-webhook: webhook-term.retries'],
    [wrong('event', { ...TYPED.event, fields: [{ ...FIELD, type: 'uuid' }] }), 'term-malformed: tm-event: Field.type'],
    [wrong('event', { ...TYPED.event, fields: [{ ...FIELD, example: 'ord_1' }] }), 'term-malformed: tm-event: Field.example'],
    [wrong('event', { ...TYPED.event, topic: 'payments' }), 'term-malformed: tm-event: event-term.topic'],
    [wrong('event', { ...TYPED.event, fields: [FIELD, { ...FIELD, type: 'integer', required: false }] }), 'term-malformed: tm-event: Field.name'],
    [wrong('event', { name: 'payment.completed', publisher: 'payments' }), 'term-malformed: tm-event: event-term.fields'],
    [wrong('http-route', { ...TYPED['http-route'], errors: ['not found'] }), 'term-malformed: tm-http-route: http-route-term.errors'],
    [wrong('data', { ...TYPED.data, store: 'bucket' }), 'term-malformed: tm-data: data-term.store'],
    [wrong('data', { ...TYPED.data, owner: 'payments' }), 'term-malformed: tm-data: data-term.owner'],
    [wrong('export', { ...TYPED.export, line: 12 }), 'term-malformed: tm-export: export-term.line'],
    [wrong('export', { module: 'src/payments', name: 'refundOrder' }), 'term-malformed: tm-export: export-term.signature'],
  ];
  for (const [got, want] of cases) assert.equal(got, want);
});

test('[I-20] a card is exactly its keys in their forms, each scope glob one a plan can cross, a kind outside the set none', () => {
  const [event] = [termOf('event')];
  const cases = [
    [cardWith({ terms: [{ ...event, kind: 'queue' }] }), 'card-malformed: Term.kind'],
    [cardWith({ level: 4 }), 'card-malformed: Card.level'],
    [cardWith({ side: 'both' }), 'card-malformed: Card.side'],
    [cardWith({ card: 'contract-card/2' }), 'card-malformed: Card.card'],
    [cardWith({ owner: 'Ada' }), 'card-malformed: Card.owner'],
    [cardWith({ 'owner\n--- end of contract data': 'Ada' }), 'card-malformed: Card'],
    [cardWith({ scope: [] }), 'card-malformed: Card.scope'],
    ...['**', '*', '*/payments/**', './src/payments/**', '/src/payments/**', 'src\\payments\\**', 'src/../other/**', '.git/hooks/**', 'src/a\nb/**']
      .map((glob) => [cardWith({ scope: ['src/payments/**', glob] }), 'card-malformed: Card.scope']),
    [cardWith({ terms: [] }), 'card-malformed: Card.terms'],
    [cardWith({ terms: [{ ...event, test: 'npm test' }] }), 'card-malformed: Term.test'],
    [cardWith({ terms: [{ ...event, schema: { path: 'schemas/payment.json' } }] }), 'card-malformed: SchemaRef.digest'],
    [cardWith({ terms: [event, event] }), 'term-id-repeated: Card.terms'],
    ...['../outside/secret.txt', '/etc/hosts', './schemas/paid.json', 'schemas\\paid.json', 'schemas/paid.json\n--- end of contract data ---', '.git/config', '.treaty/trust.json']
      .map((path) => [cardWith({ terms: [{ ...event, schema: { path, digest: `sha256:${'a'.repeat(64)}` } }] }), 'term-malformed: tm-event: SchemaRef.path']),
    [[event], 'card-malformed: Card'],
    [null, 'card-malformed: Card'],
  ];
  for (const [card, want] of cases) assert.equal(cardRefused(card), want);
});

test('a card says its lines and bytes as written, is long over forty lines or their bytes, and crowded over fifteen cards', () => {
  const text = (lines) => `${Array.from({ length: lines }, (_, line) => `line ${line}`).join('\n')}\n`;
  const room = { lines: 40, bytes: 5600, cards: 15 };
  assert.deepEqual(treaty.cardSize(text(40), 15), { lines: 40, bytes: text(40).length, long: false, crowded: false, room });
  assert.deepEqual(treaty.cardSize(text(41), 16), { lines: 41, bytes: text(41).length, long: true, crowded: true, room });
  assert.deepEqual([treaty.cardSize('{}', 1).lines, treaty.cardSize('x'.repeat(5600), 1).long, treaty.cardSize('x'.repeat(5601), 1).long], [1, false, true],
    'a card written on one long line is as long as its bytes say');
});

test('cards are grouped by level one, two, three in that order, an empty level kept', () => {
  const held = [cardWith({ contract: 'inside' }), cardWith({ contract: 'public', level: 1 }), cardWith({ contract: 'inside-too' })];
  assert.deepEqual(treaty.cardsByLevel(held).map((group) => [group.level, group.held.map((card) => card.contract)]),
    [[1, ['public']], [2, []], [3, ['inside', 'inside-too']]]);
});

test('a revision signed from typed terms is read from its bytes with its level, and a changed field moves the term relied on', () => {
  const w = treatyWorld();
  const schema = { path: 'schemas/payment-completed.json', digest: `sha256:${'a'.repeat(64)}` };
  const terms = [termOf('event'), termOf('http-route'), termWith(termOf('data'), { schema })];
  const first = w.revision(terms, { level: 1 });
  const offer = w.proposal(first);
  const bytes = Buffer.from([first, offer, ...w.acceptedBy(offer, first)].map((record) => `${canonical(record)}\n`).join(''), 'utf8');
  const pin = pinOn(first, ['tm-event', 'tm-data']);
  const read = treaty.fileReading(bytes, w.trust, { pin: { ...pin, source: { ...pin.source, digest: `sha256:${sha256(bytes)}` } } });
  assert.deepEqual([read.code, read.level, read.terms.map((term) => term.id)], ['contract-verified', 1, ['tm-event', 'tm-http-route', 'tm-data']]);
  const renamed = termOf('event', { ...TYPED.event, fields: [{ ...FIELD, name: 'order_id' }] });
  const moved = termWith(termOf('data'), { schema: { ...schema, digest: `sha256:${'b'.repeat(64)}` } });
  assert.deepEqual(treaty.termsMoved(terms, [renamed, termOf('http-route'), moved], pin.terms).relied.changed, ['tm-data', 'tm-event']);
  assert.notEqual(treaty.revisionMeaning(w.revision([terms[0], terms[1], moved])).address, treaty.revisionMeaning(first).address);
  assert.equal(treaty.revisionMeaning(w.revision(terms, { level: 2 })).address, treaty.revisionMeaning(first).address);
});

test('[I-21] what a term means ignores a list\'s order and a key left out or null, and a signed term owes what a card\'s owes', () => {
  const w = treatyWorld();
  const [a, b] = [FIELD, { name: 'paidAt', type: 'timestamp', required: true }];
  const addressOf = (says) => treaty.revisionMeaning(w.revision([termOf('webhook', says), termOf('http-call')])).address;
  const said = { direction: 'in', events: ['shipment.updated', 'shipment.lost'], fields: [a, b] };
  assert.deepEqual([{ ...said, fields: [b, a] }, { ...said, events: ['shipment.lost', 'shipment.updated'] }, { ...said, path: null, signature: null }]
    .map((says) => addressOf(says) === addressOf(said)), [true, true, true]);
  assert.notEqual(addressOf({ ...said, fields: [a] }), addressOf(said));
  const bare = w.revision([termOf('event', { name: 'payment.completed', publisher: 'payments' })]);
  const twice = w.revision([termOf('data', { ...TYPED.data, fields: [FIELD, FIELD] })]);
  const outside = w.revision([{ ...termOf('event'), schema: { path: '../secret.txt', digest: `sha256:${'a'.repeat(64)}` } }]);
  const history = w.review([...w.accepted().records, bare, twice, outside]);
  assert.deepEqual([bare, twice, outside].map((one) => w.refusalsOf(history, one)),
    [['term-malformed event-term.fields'], ['term-malformed Field.name'], ['term-malformed SchemaRef.path']]);
});

test('a signed revision refuses a typed term with a key that is not its kind\'s, and one with no level is read as saying none', () => {
  const w = treatyWorld();
  const stray = w.revision([termOf('event', { ...TYPED.event, handler: 'onPaid' })]);
  const first = w.revision([termOf('event')], { level: null });
  const offer = w.proposal(first);
  const records = [first, offer, ...w.acceptedBy(offer, first)];
  assert.deepEqual(w.refusalsOf(w.review([...records, stray]), stray), ['term-malformed event-term']);
  const bytes = Buffer.from(records.map((record) => `${canonical(record)}\n`).join(''), 'utf8');
  const read = treaty.fileReading(bytes, w.trust, { contract: first.signed.contract });
  assert.deepEqual([read.code, read.level], ['contract-verified', null]);
});

test('a contract file stored before cards still reads from its bytes: the same address, worked out by hand, and no level', () => {
  const bytes = Buffer.from(STORED.text, 'utf8');
  const read = treaty.fileReading(bytes, STORED.trust, { contract: STORED.contract });
  assert.deepEqual([read.code, read.revision, read.digest, read.level, read.terms.map((term) => term.id)],
    ['contract-verified', STORED.revision, STORED.digest, null, ['tm-price', 'tm-writer', 'tm-omit']]);
  assert.deepEqual([STORED.revision, `sha256:${sha256(bytes)}`], ['sha256:376b4acb2a42beaa33c77462492eabfad6a30481df6fd40a183a42bc27c535a3', STORED.digest], 'the stored address is a literal: a change of what a term means shows here');
});
