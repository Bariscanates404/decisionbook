// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The acceptance loop's promises as pure rules. Silence never approves; an approval binds to one proposal; dissent and
// abstention are kept; an override is an exception; no time is ever compared: what ends, ends by a record. Black box: only the public entry and kit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { treatyWorld, treaty, PARTY, TERMS, T0, AFTER, termWith, pinOn } = require('./world.cjs');

const EARLIER = '2026-11-01T00:00:00Z';
const ANCIENT = '1026-01-01T00:00:00Z';
const CHEAPER = termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } });

/** An accepted first revision the shop relies on, and a pending change to the price that the provider and the shop must approve. */
function changeAsked(w = treatyWorld(), proposalOptions = {}) {
  const { first, records } = w.accepted();
  const relied = w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price)]);
  const second = w.revision([CHEAPER, TERMS.writer, TERMS.omitted], { replaces: first });
  const change = w.proposal(second, { replaces: first, approvers: [PARTY.provider, PARTY.shop], affected: [PARTY.shop], ...proposalOptions });
  const stateOf = (extra, of = change) => treaty.proposalState(w.review([...records, relied, second, change, ...extra]), w.id(of));
  return { w, first, second, change, relied, base: [...records, relied, second, change], stateOf };
}

test('[I-6] silence never approves: a proposal waits for every party it needs, and past its deadline it is expired', () => {
  const { w, change, base, stateOf } = changeAsked();
  const providerOnly = [w.approval(change, PARTY.provider, 'ada')];
  const waiting = stateOf(providerOnly);
  assert.deepEqual([waiting.state, waiting.needs, waiting.approved, waiting.waitingOn, waiting.escalate], ['pending', [PARTY.provider, PARTY.shop], [PARTY.provider], [PARTY.shop], null]);
  assert.equal(stateOf([]).state, 'pending'); // nobody said anything
  assert.equal(changeAsked(treatyWorld(), { deadline: ANCIENT }).stateOf([]).state, 'pending'); // no clock is read: a deadline long gone, with no record that says so, still waits
  for (const by of ['eve', 'bot', 'ada']) { // the escalation owner, or a proposer: the service seat that has a clock, the provider's owner
    const late = stateOf([...providerOnly, w.expiry(change, by)]);
    assert.deepEqual([late.state, late.waitingOn, late.escalate], ['expired', [PARTY.shop], { role: 'escalation', seats: ['eve'] }]);
  }
  const notTheirs = w.expiry(change, 'cem'); // the depot's owner neither proposes nor escalates
  assert.equal(stateOf([...providerOnly, notTheirs]).state, 'pending');
  assert.deepEqual(w.refusalsOf(w.review([...base, notTheirs]), notTheirs), ['role-missing author']);
  const answered = stateOf([...providerOnly, w.expiry(change), w.approval(change, PARTY.shop, 'ben')]); // an answer is an answer, late or not
  assert.deepEqual([answered.state, answered.waitingOn, answered.escalate, answered.exception], ['approved', [], null, false]);
});

test('[I-6] an approval binds to one proposal: a changed proposal is a new proposal, and the old approvals do not count for it', () => {
  const { w, first, second, change, stateOf } = changeAsked();
  const approvals = [w.approval(change, PARTY.provider, 'ada'), w.approval(change, PARTY.shop, 'ben')];
  const changed = w.proposal(second, { replaces: first, approvers: [PARTY.provider, PARTY.shop], affected: [PARTY.shop], deadline: AFTER }); // the same revision, another deadline
  assert.notEqual(w.id(changed), w.id(change));
  assert.equal(stateOf([changed, ...approvals]).state, 'approved');
  const other = stateOf([changed, ...approvals], changed);
  assert.deepEqual([other.approvals, other.approved, other.waitingOn], [[], [], [PARTY.provider, PARTY.shop]]);
  assert.deepEqual([other.state, other.supersededBy], ['pending', []]); // the approved one is its competitor, and an approval supersedes nobody
  const lost = stateOf([changed, ...approvals, w.acceptance(change, second, approvals)], changed);
  assert.deepEqual([lost.state, lost.supersededBy], ['superseded', [w.id(change)]]); // the accepted one does
  const alone = stateOf([changed], changed);
  assert.deepEqual([alone.state, alone.approved], ['pending', []]);
});

test('[I-6] dissent and abstention are kept and returned: a needed party\'s rejection rejects, its abstention leaves it waiting', () => {
  const { w, change, stateOf } = changeAsked();
  const yes = w.approval(change, PARTY.provider, 'ada');
  const no = w.rejection(change, PARTY.shop, 'ben');
  const rejected = stateOf([yes, no]);
  assert.deepEqual([rejected.state, rejected.approved, rejected.rejections], ['rejected', [PARTY.provider], [{ record: w.id(no), party: PARTY.shop, author: 'ben' }]]);
  assert.equal(stateOf([yes, no, w.expiry(change)]).state, 'rejected'); // a rejection does not turn into an expiry

  const pass = w.abstention(change, PARTY.shop, 'ben');
  const abstained = stateOf([yes, pass]);
  assert.deepEqual([abstained.state, abstained.waitingOn, abstained.abstentions], ['pending', [PARTY.shop], [{ record: w.id(pass), party: PARTY.shop, author: 'ben' }]]);
  assert.equal(stateOf([yes, pass, w.expiry(change)]).state, 'expired');

  const shopYes = w.approval(change, PARTY.shop, 'ben');
  const outsider = w.rejection(change, PARTY.depot, 'cem'); // not a party this proposal needs: kept, not deciding
  const kept = stateOf([yes, shopYes, outsider]);
  assert.deepEqual([kept.state, kept.rejections.map((row) => row.party)], ['approved', [PARTY.depot]]);
  // one party saying yes and no: no timestamp settles it, dissent stands
  assert.equal(stateOf([yes, shopYes, w.rejection(change, PARTY.shop, 'ben', { time: EARLIER })]).state, 'rejected');
  assert.equal(stateOf([yes, shopYes, w.rejection(change, PARTY.shop, 'ben', { time: AFTER })]).state, 'rejected');
});

test('[I-6] override: an approval by the escalation role covers the parties it names and is reported as an exception', () => {
  const { w, change, base, stateOf } = changeAsked();
  const yes = w.approval(change, PARTY.provider, 'ada');
  const no = w.rejection(change, PARTY.shop, 'ben');
  const over = w.override(change, [PARTY.shop], { expires: AFTER, why: 'the release window' });
  const live = stateOf([yes, no, over]);
  assert.deepEqual([live.state, live.exception, live.approved, live.rejections.length], ['approved', true, [PARTY.provider], 1]);
  assert.deepEqual(live.exceptions, [{ record: w.id(over), by: 'eve', why: 'the release window', covers: [PARTY.shop], expires: AFTER, ended: false }]);
  assert.equal(stateOf([yes, no, w.override(change, [PARTY.shop], { expires: ANCIENT })]).state, 'approved'); // no clock is read: only a record ends an override
  const ended = stateOf([yes, no, over, w.expiry(over)]);
  assert.deepEqual([ended.state, ended.exception, ended.exceptions[0].ended], ['rejected', false, true]);
  assert.equal(stateOf([yes, over, w.expiry(over), w.expiry(change)]).state, 'expired'); // silence under an ended override is silence again

  // who may end what: an override is the escalation role's to end; an expiry names a record that states an end, standing before it
  const cases = [
    [w.expiry(over, 'ada'), ['role-missing author']], // a proposer may say a deadline is reached, never that an exception is over
    [w.expiry(yes), ['expiry-nothing-to-end body.ends']], // an ordinary approval states no end
    [w.record('expiry', 'eve', { ends: w.id(over) }, { contract: 'ct-other' }), ['expiry-nothing-to-end body.ends']],
  ];
  const history = w.review([...base, yes, no, over, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
  assert.equal(treaty.proposalState(history, w.id(change)).state, 'approved'); // none of the three ended anything
  const early = w.expiry(over);
  assert.deepEqual(w.refusalsOf(w.review([...base, yes, no, early, over]), early), ['predecessor-missing predecessors']); // placed before what it would end

  const narrow = stateOf([no, w.override(change, [PARTY.shop])]); // the provider is not covered and said nothing
  assert.deepEqual([narrow.state, narrow.waitingOn], ['pending', [PARTY.provider]]);
  const unneeded = stateOf([yes, w.approval(change, PARTY.shop, 'ben'), over]); // everyone approved: the override decided nothing
  assert.deepEqual([unneeded.state, unneeded.exception, unneeded.exceptions.length], ['approved', false, 1]);
  assert.equal(stateOf([yes, w.approval(change, PARTY.shop, 'ben')]).exceptions.length, 0);
});

test('[I-7] competing proposals: both stay visible, a timestamp never picks a winner, accepting one supersedes the other', () => {
  const build = (timeA, timeB) => {
    const { w, first, base } = changeAsked();
    const [revA, revB] = [w.revision([CHEAPER, TERMS.writer], { replaces: first, name: 'a' }), w.revision([TERMS.price], { replaces: first, name: 'b' })];
    const [propA, propB] = [w.proposal(revA, { replaces: first, time: timeA }), w.proposal(revB, { replaces: first, time: timeB })];
    const states = (extra) => {
      const history = w.review([...base, revA, revB, propA, propB, ...extra]);
      return [propA, propB].map((one) => treaty.proposalState(history, w.id(one)));
    };
    return { w, revA, revB, propA, propB, states };
  };
  for (const [timeA, timeB] of [[EARLIER, T0], [T0, EARLIER], [T0, T0]]) {
    const { w, revA, revB, propA, propB, states } = build(timeA, timeB);
    const [openA, openB] = states([]);
    assert.deepEqual([openA.state, openB.state], ['pending', 'pending']);
    assert.deepEqual([openA.competing.includes(w.id(propB)), openB.competing.includes(w.id(propA))], [true, true]);
    // an approval supersedes nobody: both may gather every approval, and no rule prefers one
    const [yesA, yesB] = [w.approval(propA, PARTY.provider, 'ada'), w.approval(propB, PARTY.provider, 'ada')];
    const [bothA, bothB] = states([yesA, yesB]);
    assert.deepEqual([bothA.state, bothA.supersededBy, bothB.state, bothB.supersededBy], ['approved', [], 'approved', []]);
    // a person's signed acceptance picks: the other is superseded from that record on, whichever was written, approved or stamped first
    const [lostA, wonB] = states([yesA, yesB, w.acceptance(propB, revB, [yesB])]);
    assert.deepEqual([lostA.state, lostA.supersededBy, wonB.state], ['superseded', [w.id(propB)], 'accepted']);
    const [wonA, lostB] = states([yesB, yesA, w.acceptance(propA, revA, [yesA])]);
    assert.deepEqual([wonA.state, lostB.state, lostB.supersededBy], ['accepted', 'superseded', [w.id(propA)]]);
    const [goneA, staysB] = states([w.rejection(propA, PARTY.provider, 'ada'), w.expiry(propB)]);
    assert.deepEqual([goneA.state, staysB.state], ['rejected', 'expired']); // a rejected competitor supersedes nobody
  }
});

test('[I-14] acceptance is final: a later no is dissent after acceptance, and a competitor approved later stays superseded', () => {
  const { w, first, second, change, base, stateOf } = changeAsked();
  const [yes, shopYes, no] = [w.approval(change, PARTY.provider, 'ada'), w.approval(change, PARTY.shop, 'ben'), w.rejection(change, PARTY.shop, 'ben')];
  const accept = w.acceptance(change, second, [yes, shopYes]);
  const done = stateOf([yes, shopYes, accept]);
  assert.deepEqual([done.state, done.acceptance, done.restsOn, done.dissentAfter], ['accepted', w.id(accept), [w.id(yes), w.id(shopYes)].sort(), []]);
  assert.equal(stateOf([yes, shopYes, no]).state, 'rejected'); // with no acceptance record, a later no still un-approves: that is what the record ends
  const after = stateOf([yes, shopYes, accept, no]);
  assert.deepEqual([after.state, after.dissentAfter], ['accepted', [{ record: w.id(no), party: PARTY.shop, author: 'ben' }]]);

  // a competitor that gathers every approval after the acceptance stays superseded, and cannot be accepted
  const rivalRevision = w.revision([TERMS.price], { replaces: first, name: 'rival' });
  const rival = w.proposal(rivalRevision, { replaces: first });
  const rivalYes = w.approval(rival, PARTY.provider, 'ada');
  const rivalAccept = w.acceptance(rival, rivalRevision, [rivalYes]);
  const late = w.review([...base, rivalRevision, rival, yes, shopYes, accept, rivalYes, rivalAccept]);
  assert.deepEqual(w.refusalsOf(late, rivalAccept), ['acceptance-unfounded body.proposal']);
  const [mine, theirs] = [change, rival].map((one) => treaty.proposalState(late, w.id(one)));
  assert.deepEqual([mine.state, theirs.state, theirs.supersededBy, theirs.approved], ['accepted', 'superseded', [w.id(change)], [PARTY.provider]]);

  // changing the contract again is a new proposal that replaces the accepted revision
  const third = w.revision([TERMS.price, TERMS.writer], { replaces: second });
  const again = w.proposal(third, { replaces: second });
  const next = w.review([...base, yes, shopYes, accept, no, third, again, ...w.acceptedBy(again, third)]);
  assert.deepEqual([next.refused, treaty.proposalState(next, w.id(again)).state, treaty.proposalState(next, w.id(change)).state], [[], 'accepted', 'accepted']);
  // a proposal that replaces a revision that never was the accepted one can be approved, and is never accepted: the accepted revisions are one line
  const aside = w.revision([TERMS.writer], { replaces: first, name: 'never accepted' });
  const leap = w.revision([TERMS.writer, TERMS.omitted], { replaces: aside });
  const stale = w.proposal(leap, { replaces: aside });
  const staleTry = w.acceptedBy(stale, leap);
  const off = w.review([...base, yes, shopYes, accept, aside, leap, stale, ...staleTry]);
  assert.deepEqual([w.refusalsOf(off, staleTry[1]), treaty.proposalState(off, w.id(stale)).state], [['acceptance-unfounded body.proposal'], 'approved']);
});

test('[I-14] acceptance at its place: it stands only where the proposal is approved', () => {
  const { w, first, second, change, base } = changeAsked();
  const [yes, shopYes, no] = [w.approval(change, PARTY.provider, 'ada'), w.approval(change, PARTY.shop, 'ben'), w.rejection(change, PARTY.shop, 'ben')];
  const accept = w.acceptance(change, second, [yes, shopYes]);
  const refusedIn = (records, one = accept) => w.refusalsOf(w.review([...base, ...records]), one);
  assert.deepEqual(refusedIn([yes, shopYes, accept]), []);
  // the same records, another place: after a needed party's no the proposal is rejected there, and the acceptance does not stand
  assert.deepEqual(refusedIn([yes, shopYes, no, accept]), ['acceptance-unfounded body.proposal']);
  assert.equal(treaty.proposalState(w.review([...base, yes, shopYes, no, accept]), w.id(change)).state, 'rejected');
  const early = w.acceptance(change, second, [yes]); // placed where only the provider has approved
  assert.deepEqual(refusedIn([yes, early, shopYes], early), ['acceptance-unfounded body.proposal']);
  assert.equal(treaty.proposalState(w.review([...base, yes, early, shopYes]), w.id(change)).state, 'approved'); // approved, and still not accepted
  const twice = w.acceptance(change, second, [yes, shopYes], 'ada', { time: AFTER });
  assert.deepEqual(refusedIn([yes, shopYes, accept, twice], twice), ['acceptance-unfounded body.proposal']); // accepted once

  const firstYes = base[2]; // the approval of the FIRST proposal: an approval, but not one this acceptance rests on
  const cases = [
    [w.acceptance(change, first, [yes, shopYes]), ['acceptance-unfounded body.revision']], // another revision's address
    [w.acceptance(change, second, [yes]), ['acceptance-unfounded body.approvals']], // one left out
    [w.acceptance(change, second, [yes, shopYes, firstYes]), ['acceptance-unfounded body.approvals']], // one too many
    [w.acceptance(change, second, [yes, shopYes], 'ben'), ['role-missing author']], // a consumer's owner
    [w.acceptance(change, second, [yes, shopYes], 'eve'), ['role-missing author']], // the escalation role, with no override to rest on
    [w.acceptance(change, second, [yes, shopYes], 'bot'), ['person-needed author']],
    [w.record('acceptance', 'ada', { proposal: w.id(second), revision: treaty.revisionMeaning(second).address, approvals: [] }), ['reference-missing body.proposal']],
  ];
  for (const [record, want] of cases) assert.deepEqual(refusedIn([yes, shopYes, record], record), want);

  // an acceptance that rests on an override is the escalation role's to sign too, names the override, and is an exception
  const over = w.override(change, [PARTY.shop]);
  const forced = w.acceptance(change, second, [yes, over], 'eve');
  const history = w.review([...base, yes, no, over, forced]);
  const state = treaty.proposalState(history, w.id(change));
  assert.deepEqual([history.refused, state.state, state.exception, state.restsOn], [[], 'accepted', true, [w.id(yes), w.id(over)].sort()]);
  const unnamed = w.acceptance(change, second, [yes], 'eve'); // rests on the override and does not say so
  assert.deepEqual(refusedIn([yes, no, over, unnamed], unnamed), ['acceptance-unfounded body.approvals']);
});

test('[I-14] accepted stays: whatever is appended, in any order and with any time, an accepted proposal stays accepted', () => {
  const { w, first, second, change, base } = changeAsked();
  const [yes, shopYes] = [w.approval(change, PARTY.provider, 'ada'), w.approval(change, PARTY.shop, 'ben')];
  const accept = w.acceptance(change, second, [yes, shopYes]);
  const rivalRevision = w.revision([TERMS.price], { replaces: first, name: 'rival' });
  const rival = w.proposal(rivalRevision, { replaces: first });
  const rivalYes = w.approval(rival, PARTY.provider, 'ada', { time: EARLIER });
  const pool = [
    w.rejection(change, PARTY.shop, 'ben', { time: EARLIER }), w.rejection(change, PARTY.provider, 'ada'), w.abstention(change, PARTY.shop, 'ben'), w.expiry(change, 'bot', { time: ANCIENT }),
    rivalRevision, rival, rivalYes, w.acceptance(rival, rivalRevision, [rivalYes], 'ada', { time: ANCIENT }), w.override(rival, [PARTY.provider], { time: EARLIER }),
    w.acceptance(change, second, [yes, shopYes], 'ada', { time: EARLIER }), w.acceptance(change, first, [yes], 'eve'), w.reliance(PARTY.depot, 'cem', [w.relies('as-9', TERMS.price)]), accept, yes,
  ];
  const pin = pinOn(second, ['tm-price']);
  let seed = 31;
  const draw = (below) => { seed = (seed * 48271) % 2147483647; return seed % below; };
  for (let round = 0; round < 60; round += 1) {
    const extra = pool.filter(() => draw(2) === 1).sort(() => draw(3) - 1);
    const history = w.review([...base, yes, shopYes, accept, ...extra]);
    const got = treaty.proposalState(history, w.id(change));
    assert.deepEqual([got.state, got.acceptance, treaty.pinState(history, pin).state], ['accepted', w.id(accept), 'current'], `with ${extra.length} records appended`);
  }
});

test('[I-8] approved stays: appending records, in any order, never takes an approval back to pending', () => {
  const { w, first, change, base } = changeAsked();
  const approvals = [w.approval(change, PARTY.provider, 'ada'), w.approval(change, PARTY.shop, 'ben')];
  const rival = w.revision([TERMS.price, TERMS.writer], { replaces: first, name: 'rival' });
  const elsewhere = w.revision([TERMS.price], { contract: 'ct-other' });
  const late = [
    w.approval(change, PARTY.provider, 'ada', { time: EARLIER }), w.abstention(change, PARTY.shop, 'ben', { time: EARLIER }), w.abstention(change, PARTY.provider, 'ada', { time: EARLIER }),
    w.rejection(change, PARTY.depot, 'cem', { time: EARLIER }), w.reliance(PARTY.depot, 'cem', [w.relies('as-9', TERMS.price)], { time: EARLIER }),
    rival, w.proposal(rival, { replaces: first, time: EARLIER }), elsewhere, w.proposal(elsewhere, { contract: 'ct-other', time: EARLIER }),
    w.override(change, [PARTY.shop], { expires: EARLIER, time: EARLIER }), w.approval(change, PARTY.shop, 'mal', { time: EARLIER }), approvals[0],
    w.expiry(change, 'bot', { time: EARLIER }), w.expiry(change, 'eve', { time: AFTER }),
  ];
  let seed = 7;
  const draw = (below) => { seed = (seed * 48271) % 2147483647; return seed % below; };
  for (let round = 0; round < 60; round += 1) {
    const extra = late.filter(() => draw(2) === 1).sort(() => draw(3) - 1);
    const got = treaty.proposalState(w.review([...base, ...approvals, ...extra]), w.id(change));
    assert.equal(got.state, 'approved', `with ${extra.length} records appended`);
  }
  // the depot relied on the changed term and was not asked: said, never silently bound, and the approval stands
  const history = w.review([...base, ...approvals, late[4]]);
  assert.deepEqual([treaty.proposalState(history, w.id(change)).state, treaty.proposalState(history, w.id(change)).unconsulted], ['approved', [PARTY.depot]]);
  // what does move it: a needed party's dissent (rejected), never back to waiting
  assert.equal(treaty.proposalState(w.review([...base, ...approvals, w.rejection(change, PARTY.shop, 'ben', { time: EARLIER })]), w.id(change)).state, 'rejected');
  assert.throws(() => treaty.proposalState(history, w.id(first)), { code: 'proposal-not-in-history' });
});
