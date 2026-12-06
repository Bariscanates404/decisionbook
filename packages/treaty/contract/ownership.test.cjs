// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Who provides a contract, and who may answer for a party. The provider is read from the history, never from what a proposer
// wrote into a revision: it moves only by a transfer the receiving party's owner takes (two records), and only for the records after it. A delegation lends a
// party's voice to a seat for the record types it names, until a record ends it. Black box: only the public entry and kit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { treatyWorld, treaty, CONTRACT, PARTY, TERMS, AFTER, termWith } = require('./world.cjs');

const SCALED = termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } });
const NEW = { contract: 'ct-new' };

test('[I-16] provider: no revision renames the provider; the role moves only by a transfer the receiving party\'s owner takes', () => {
  const w = treatyWorld();
  const { first, asked, records } = w.accepted();
  const next = (name, rest) => w.revision([SCALED], { replaces: first, name, ...rest });
  const byShop = { provider: PARTY.shop, author: 'ben' };
  const grab = next('renamed by a proposer', byShop);
  const second = next('the change');
  const change = w.proposal(second, { replaces: first }); // placed before the transfer: it names the provider of ITS place
  const hand = w.transfer(PARTY.shop);
  const early = next('renamed before the receipt', byShop);
  const take = w.receipt(hand, 'ben');
  const stale = next('names the provider that was');
  const third = next('by the new provider', byShop);
  const understated = w.proposal(third, { replaces: first, author: 'ben' }); // its approvers are the old provider alone
  const named = w.proposal(third, { replaces: first, author: 'ben', approvers: [PARTY.shop] });
  const yes = w.approval(change, PARTY.provider, 'ada'); // the proposal named her party, and she still owns it
  const byOld = w.acceptance(change, second, [yes]);
  const byNew = w.acceptance(change, second, [yes], 'ben');
  // before anything is accepted a contract has no provider yet: a first revision names one (whose owner must accept it), and a redraft keeps it
  const draft = w.revision([TERMS.price], NEW);
  const redraft = w.revision([TERMS.price, TERMS.writer], { ...NEW, replaces: draft, ...byShop });
  const otherFirst = w.revision([TERMS.writer], { ...NEW, ...byShop });

  const cases = [[grab, ['provider-not-transferred body.provider']], [second, []], [change, []], [hand, []], [early, ['provider-not-transferred body.provider']], [take, []],
    [stale, ['provider-not-transferred body.provider']], [third, []], [understated, ['proposal-understates body.approvers']], [named, []], [yes, []],
    [byOld, ['role-missing author']], [byNew, []], [draft, []], [redraft, ['provider-not-transferred body.provider']], [otherFirst, []]];
  const history = w.review([...records, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
  // the line of providers, each with the record that made it so: the first acceptance, then the receipt
  assert.deepEqual(history.providers, { [CONTRACT]: [{ party: PARTY.provider, since: w.id(records[3]) }, { party: PARTY.shop, since: w.id(take) }] });
  // earlier records keep their validity, and each proposal is read with the provider of its own place
  assert.deepEqual([asked, change].map((one) => treaty.proposalState(history, w.id(one)).state), ['accepted', 'accepted']);
  assert.deepEqual([change, named].map((one) => treaty.summons(history, w.id(one)).approvers), [[PARTY.provider], [PARTY.shop]]);
  assert.deepEqual(treaty.proposalState(history, w.id(change)).unconsulted, []);
});

test('[I-16] transfer: the provider\'s owner or the escalation role hands over; only the receiving party\'s owner takes, once', () => {
  const w = treatyWorld();
  const { records } = w.accepted();
  const raw = (kind, author, body, rest) => w.record('ownership', author, { kind, scope: [], expires: null, authorisedBy: author, ...body }, rest);
  const toShop = w.transfer(PARTY.shop, { expires: AFTER });
  const toDepot = w.transfer(PARTY.depot, { author: 'eve' });
  const back = w.transfer(PARTY.provider, { party: PARTY.depot, author: 'cem' });
  const again = (seconds) => ({ time: `2026-11-11T09:00:0${seconds}Z` });
  const cases = [
    [w.transfer(PARTY.shop, NEW), ['transfer-unfounded body.party']], // nothing of that contract is accepted: there is no role to hand over
    [w.transfer(PARTY.depot, { author: 'ben' }), ['role-missing author']],
    [w.transfer(PARTY.depot, { party: PARTY.shop, author: 'ben' }), ['transfer-unfounded body.party']], // the shop is not the provider
    [raw('transfer', 'ada', { party: PARTY.provider, from: PARTY.shop, to: PARTY.depot }), ['transfer-unfounded body.from']],
    [w.transfer(PARTY.provider), ['transfer-unfounded body.to']], // to itself
    [toShop, []],
    [toDepot, []], // the escalation role may hand over: two offers are open
    [w.receipt(toShop, 'ada'), ['role-missing author']], // the giver cannot take for the receiver
    [w.receipt(toShop, 'eve'), ['role-missing author']], // nor can the escalation role: nobody is made a provider by somebody else
    [w.receipt(toShop, 'cem', { party: PARTY.depot }), ['transfer-unfounded body.party']], // the depot takes what was offered to the shop
    [raw('receipt', 'ben', { party: PARTY.shop, from: PARTY.provider, to: PARTY.shop }), ['transfer-unfounded predecessors']], // names no transfer
    [w.expiry(toShop), []], // the offer to the shop stated an end, and a record says it is reached
    [w.receipt(toShop, 'ben'), ['transfer-unfounded predecessors']],
    [w.receipt(toDepot, 'cem'), []],
    [w.receipt(toDepot, 'cem', again(1)), ['transfer-unfounded predecessors']], // once
    [back, []],
    [w.receipt(back, 'ada'), []],
    [w.receipt(toDepot, 'cem', again(2)), ['transfer-unfounded predecessors']], // the provider is again the one that offer named, but the offer was taken
  ];
  const history = w.review([...records, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
  assert.deepEqual(history.providers[CONTRACT].map((row) => row.party), [PARTY.provider, PARTY.depot, PARTY.provider]);
  assert.equal(Object.hasOwn(history.providers, NEW.contract), false);
});

test('[I-16] provider: in any order of offers, receipts and revisions, each stands when its place\'s provider says so', () => {
  const w = treatyWorld();
  const OWNER = { [PARTY.provider]: 'ada', [PARTY.shop]: 'ben', [PARTY.depot]: 'cem' };
  const parties = Object.keys(OWNER);
  const seen = { renamed: 0, moved: 0, closed: 0 };
  let seed = 7;
  const draw = (below) => { seed = (seed * 48271) % 2147483647; return seed % below; };
  for (let round = 0; round < 8; round += 1) {
    const { first, records: start } = w.accepted();
    const book = { provider: PARTY.provider, open: [], offers: [] }; // the test's own book: it shares nothing with the rule
    const [records, want] = [[], []];
    for (let step = 0; step < 36; step += 1) {
      const rest = { time: `2026-11-11T09:${String(59 - step).padStart(2, '0')}:${String(round).padStart(2, '0')}Z` };
      const move = draw(3);
      if (move === 0) {
        const [from, to] = [parties[draw(3)], parties[draw(3)]];
        const offer = w.transfer(to, { party: from, author: OWNER[from], ...rest });
        const bad = from !== book.provider ? 'transfer-unfounded body.party' : to === from ? 'transfer-unfounded body.to' : null;
        records.push(offer);
        want.push(bad);
        if (!bad) [book.open, book.offers] = [[...book.open, offer], [...book.offers, offer]];
      } else if (move === 1 && book.offers.length) {
        const offer = book.offers[draw(book.offers.length)]; // any offer that ever stood: open, taken, or overtaken by another
        const open = book.open.includes(offer);
        records.push(w.receipt(offer, OWNER[offer.signed.body.to], rest));
        want.push(open ? null : 'transfer-unfounded predecessors');
        seen[open ? 'moved' : 'closed'] += 1;
        if (open) [book.provider, book.open] = [offer.signed.body.to, []];
      } else {
        const named = parties[draw(3)];
        records.push(w.revision([SCALED], { replaces: first, provider: named, name: `step ${step}`, ...rest }));
        want.push(named === book.provider ? null : 'provider-not-transferred body.provider');
        seen.renamed += Number(named !== book.provider);
      }
    }
    const history = w.review([...start, ...records]);
    assert.deepEqual(records.map((record) => w.refusalsOf(history, record)[0] ?? null), want);
    assert.equal(history.providers[CONTRACT].at(-1).party, book.provider);
    for (const cut of [9, 20, 31]) {
      const shorter = w.review([...start, ...records.slice(0, cut)]);
      assert.deepEqual(shorter.order, history.order.slice(0, shorter.order.length));
    }
  }
  assert.equal(Object.values(seen).every((count) => count > 5), true, JSON.stringify(seen)); // the draw met a renaming, a transfer taken and a closed offer
});

test('[I-16] delegation: a delegate writes for the party what its scope names, until a record ends it', () => {
  const w = treatyWorld();
  const { first, records } = w.accepted();
  const second = w.revision([SCALED], { replaces: first });
  const change = w.proposal(second, { replaces: first, approvers: [PARTY.provider, PARTY.shop] });
  const lend = w.delegation(PARTY.shop, 'ben', 'mal', ['approval', 'rejection']);
  const yes = w.approval(change, PARTY.shop, 'mal', { time: '2026-11-11T09:00:01Z' });
  const toBot = w.delegation(PARTY.shop, 'ben', 'bot', ['approval', 'reliance']);
  const lendAccept = w.delegation(PARTY.provider, 'ada', 'cem', ['acceptance']);
  const yesProvider = w.approval(change, PARTY.provider, 'ada');
  const cases = [
    [w.approval(change, PARTY.shop, 'mal'), ['role-missing author']], // before the delegation mal is nobody
    [lend, []],
    [yes, []],
    [w.abstention(change, PARTY.shop, 'mal'), ['role-missing author']], // not a type the scope names
    [w.approval(change, PARTY.depot, 'mal'), ['role-missing author']], // not the party that lent
    [w.delegation(PARTY.shop, 'mal', 'bot', ['approval']), ['role-missing author']], // a delegate lends nothing on
    [w.delegation(PARTY.shop, 'ben', 'mal', ['approval', 'ownership']), ['record-body-malformed ownership.scope']], // and no scope can name ownership
    [w.delegation(PARTY.depot, 'cem', 'mal', ['rejection'], { author: 'eve' }), []], // the escalation role may lend a party's voice
    [toBot, []],
    [w.approval(change, PARTY.shop, 'bot'), ['person-needed author']], // a delegation does not make a service seat a person
    [w.reliance(PARTY.shop, 'bot', [w.relies('as-1', TERMS.price)]), []],
    [w.expiry(lend, 'mal'), ['role-missing author']], // the delegate does not decide when it ends
    [w.expiry(lend, 'ben'), []], // the party that lent does, and so may the escalation role
    [w.rejection(change, PARTY.shop, 'mal'), ['role-missing author']], // after the end mal is nobody again
    [lendAccept, []],
    [yesProvider, []],
    [w.acceptance(change, second, [yes, yesProvider], 'cem'), []], // the provider's delegate accepts, and mal's yes from before the end still carries the shop
  ];
  const history = w.review([...records, second, change, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
  const state = treaty.proposalState(history, w.id(change));
  assert.deepEqual([state.state, state.approved, state.approvals.map((row) => row.author).sort()], ['accepted', [PARTY.provider, PARTY.shop], ['ada', 'mal']]);
  // the delegations that are live where the history ends: the ended one is gone
  assert.deepEqual(history.delegations[CONTRACT].map((row) => `${row.party} ${row.to} ${row.scope.join('+')}`),
    [`${PARTY.depot} mal rejection`, `${PARTY.shop} bot approval+reliance`, `${PARTY.provider} cem acceptance`]);
  assert.equal(history.delegations[CONTRACT].every((row) => Object.hasOwn(history.records, row.record)), true);
});
