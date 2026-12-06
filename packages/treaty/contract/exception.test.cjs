// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The ended exception. An acceptance may rest on an override; when a record ends that override, the acceptance is neither
// silently kept nor silently undone: the proposal is `exception-ended`, the answer names the parties whose approval the override stood in for, and a pin on that
// line says so. Their approval (or a new override) heals it. Black box: only the public entry and kit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { treatyWorld, treaty, PARTY, TERMS, termWith, pinOn: pinOf } = require('./world.cjs');

const SCALED = termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } });
const BOTH = [PARTY.shop, PARTY.depot];

/** A change that the shop and the depot were asked about, accepted on the provider's yes and one override that covers both. */
function forcedChange() {
  const w = treatyWorld();
  const { first, records } = w.accepted();
  const second = w.revision([SCALED, TERMS.writer], { replaces: first });
  const change = w.proposal(second, { replaces: first, approvers: [PARTY.provider, ...BOTH] });
  const yes = w.approval(change, PARTY.provider, 'ada');
  const over = w.override(change, BOTH);
  const accept = w.acceptance(change, second, [yes, over]);
  const pinOn = (revision) => pinOf(revision, ['tm-price']);
  return { w, first, second, change, over, accept, pinOn, forced: [...records, second, change, yes, over, accept] };
}

test('[I-18] exception: when a record ends the override an acceptance rests on, the proposal names whose approval is needed', () => {
  const { w, first, second, change, over, accept, pinOn, forced } = forcedChange();
  const read = (history) => { const { state, approvalNeeded, acceptance, exception } = treaty.proposalState(history, w.id(change)); return { state, approvalNeeded, acceptance, exception }; };
  const kept = { acceptance: w.id(accept), exception: true };
  // while the override stands the acceptance is an exception, and nothing more is needed
  const before = w.review(forced);
  assert.deepEqual([before.refused, read(before)], [[], { state: 'accepted', approvalNeeded: [], ...kept }]);
  assert.deepEqual(treaty.pinState(before, pinOn(second)), { state: 'current', changed: [] });

  const ended = w.review([...forced, w.expiry(over)]);
  assert.deepEqual(read(ended), { state: 'exception-ended', approvalNeeded: BOTH, ...kept }); // not silently kept: said, with who is needed
  assert.equal(treaty.proposalState(ended, w.id(change)).exceptions[0].ended, true);
  // a pin on that line says so, and still says where it stands on the line
  const needs = [{ proposal: w.id(change), approvalNeeded: BOTH }];
  assert.deepEqual(treaty.pinState(ended, pinOn(second)), { state: 'exception-ended', otherwise: 'current', changed: [], exceptionEnded: needs });
  assert.deepEqual(treaty.pinState(ended, pinOn(first)), { state: 'exception-ended', otherwise: 'drifted', changed: ['tm-price'], exceptionEnded: needs });
  // not silently undone: the revision is still the accepted one, so the next change replaces IT, and a late rival of the change is still superseded
  const third = w.revision([SCALED], { replaces: second });
  const again = w.proposal(third, { replaces: second });
  const rivalRevision = w.revision([TERMS.price], { replaces: first, name: 'rival' });
  const rival = w.proposal(rivalRevision, { replaces: first });
  const on = w.review([...forced, w.expiry(over), third, again, ...w.acceptedBy(again, third), rivalRevision, rival, ...w.acceptedBy(rival, rivalRevision)]);
  assert.deepEqual([on.refused.map((row) => row.code), treaty.proposalState(on, w.id(again)).state, treaty.proposalState(on, w.id(rival)).state, read(on).state],
    [['acceptance-unfounded'], 'accepted', 'superseded', 'exception-ended']);
  // the pin that was taken on the forced revision still says so after the line moved on; a pin on the new head has nothing ended on its line
  assert.deepEqual(treaty.pinState(on, pinOn(second)), { state: 'exception-ended', otherwise: 'drifted', changed: [], exceptionEnded: needs });
  assert.deepEqual(treaty.pinState(on, pinOn(third)), { state: 'current', changed: [] });
});

test('[I-18] exception: the approvals the override stood in for heal it, and a no keeps it open', () => {
  const { w, second, change, over, pinOn, forced } = forcedChange();
  const end = w.expiry(over);
  const [shopYes, depotYes, depotNo] = [w.approval(change, PARTY.shop, 'ben'), w.approval(change, PARTY.depot, 'cem'), w.rejection(change, PARTY.depot, 'cem')];
  const stateOf = (records) => { const { state, approvalNeeded } = treaty.proposalState(w.review(records), w.id(change)); return [state, approvalNeeded]; };
  assert.deepEqual(stateOf([...forced, end, shopYes]), ['exception-ended', [PARTY.depot]]);
  assert.deepEqual(stateOf([...forced, end, shopYes, depotNo]), ['exception-ended', [PARTY.depot]]); // dissent: the depot's approval is still what is needed
  assert.deepEqual(stateOf([...forced, end, shopYes, depotNo, depotYes]), ['exception-ended', [PARTY.depot]]); // a no stays a no, whatever else the depot said
  assert.deepEqual(stateOf([...forced, end, shopYes, depotYes]), ['accepted', []]);
  assert.deepEqual(stateOf([...forced, shopYes, depotYes, end]), ['accepted', []]); // approvals that came before the end count the same
  assert.deepEqual(treaty.pinState(w.review([...forced, end, shopYes, depotYes]), pinOn(second)), { state: 'current', changed: [] });
  // the escalation role may stand in again, by a new override: an exception once more, said as one
  const renewed = treaty.proposalState(w.review([...forced, end, shopYes, w.override(change, [PARTY.depot], { why: 'one more week' })]), w.id(change));
  assert.deepEqual([renewed.state, renewed.approvalNeeded, renewed.exceptions.map((row) => row.ended)], ['accepted', [], [true, false]]);

  // the other side: with no override under it, an acceptance is simply final, and a later no is dissent after acceptance
  const plain = treatyWorld();
  const { asked, records } = plain.accepted();
  const afterNo = treaty.proposalState(plain.review([...records, plain.rejection(asked, PARTY.provider, 'ada')]), plain.id(asked));
  assert.deepEqual([afterNo.state, afterNo.approvalNeeded, afterNo.dissentAfter.length], ['accepted', [], 1]);
  // and an override that was ended BEFORE the acceptance is not one it rests on: the shop approved instead, so nothing is needed when it shows as ended
  const v = treatyWorld();
  const { first, records: start } = v.accepted();
  const next = v.revision([SCALED], { replaces: first });
  const asking = v.proposal(next, { replaces: first, approvers: [PARTY.provider, PARTY.shop] });
  const [early, yes, shop] = [v.override(asking, [PARTY.shop]), v.approval(asking, PARTY.provider, 'ada'), v.approval(asking, PARTY.shop, 'ben')];
  const unforced = [...start, next, asking, early, v.expiry(early), yes, shop, v.acceptance(asking, next, [yes, shop])];
  const history = v.review(unforced);
  const state = treaty.proposalState(history, v.id(asking));
  assert.deepEqual([history.refused, state.state, state.approvalNeeded, state.exception, state.exceptions[0].ended], [[], 'accepted', [], false, true]);
  // even when the shop says no afterwards: its yes was what the acceptance rested on, so this is dissent after acceptance, not an ended exception
  const regret = treaty.proposalState(v.review([...unforced, v.rejection(asking, PARTY.shop, 'ben')]), v.id(asking));
  assert.deepEqual([regret.state, regret.approvalNeeded, regret.dissentAfter.length], ['accepted', [], 1]);
});

test('[I-18] exception: in any order of late answers, the proposal is ended exactly while a covered party has not approved', () => {
  const { w, change, over, accept, forced } = forcedChange();
  const OWNER = { [PARTY.shop]: 'ben', [PARTY.depot]: 'cem' };
  const seen = { 'exception-ended': 0, accepted: 0 };
  let seed = 17;
  const draw = (below) => { seed = (seed * 48271) % 2147483647; return seed % below; };
  for (let round = 0; round < 12; round += 1) {
    const said = { [PARTY.shop]: [], [PARTY.depot]: [] }; // the test's own book of what each covered party said
    const records = [...forced];
    const endAt = draw(6);
    for (let step = 0; step < 6; step += 1) {
      if (step === endAt) records.push(w.expiry(over));
      const [party, type] = [BOTH[draw(2)], draw(3) ? 'approval' : 'rejection'];
      records.push(w[type](change, party, OWNER[party], { time: `2026-11-11T09:${String(59 - step).padStart(2, '0')}:${String(round).padStart(2, '0')}Z` }));
      said[party].push(type);
      const needed = step < endAt ? [] : BOTH.filter((one) => !said[one].includes('approval') || said[one].includes('rejection'));
      const got = treaty.proposalState(w.review(records), w.id(change));
      assert.deepEqual([got.state, got.approvalNeeded, got.acceptance], [needed.length ? 'exception-ended' : 'accepted', needed, w.id(accept)]);
      seen[got.state] += 1;
    }
  }
  assert.equal(Object.values(seen).every((count) => count > 5), true, JSON.stringify(seen));
});
