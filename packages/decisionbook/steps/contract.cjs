// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract ...`, verbs that look (ADR I-34; the list and show are steps/contractviews): every pin checked with an exit
// code, what moved between a pin and another version of its file, the offline switch. Each reads through steps/relied; none writes
// a pin, a receipt or the work tree; a refusal never says back a typed address or a file's words.
const treaty = require('@atlasbound/treaty');
const { errors: { fail } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { VERIFIED, SAID: shown, termsSaid } = require('../contracts/reading.cjs');
const { pinsAsked, placeAsked, createReader, readingsCounted, keepOffline } = require('./relied.cjs');
const { scopeOf } = require('../core/fold.cjs');
const store = require('./store.cjs');

/** The reader a looking verb reads with: offline where `--offline` says so for this run, else as the clone's switch says. */
const readerOf = (io, flags) => createReader(io, flags.offline ? { offline: true } : {});
/** The pins a looking verb names (none: every one), those applying to the paths of `--plan` where it names one, each read. */
function pinsRead(io, { rest, flags }) {
  const planned = flags.plan ? scopeOf(store.readPlan(io, flags.plan)) : null;
  return readerOf(io, flags).pins(pinsAsked(io, rest, planned));
}

async function contractCheck(args, io) {
  const readings = (await pinsRead(io, args)).map((read) => read.reading);
  const code = readings.every((one) => one.code === VERIFIED) ? 'contracts-checked' : 'contracts-unverified';
  return { out: { code, readings }, code, ...readingsCounted(readings) };
}

async function contractDiff({ rest: [name], flags }, io) {
  if (!name || !(flags.source || flags.local)) throw fail('plan-args', WORDS.usage.contractDiff);
  const [one] = pinsAsked(io, [name]);
  const reader = createReader(io);
  const from = await reader.pin(one);
  const to = from.reading.code === VERIFIED ? await reader.loose(placeAsked(flags, one.pin.source.path), one.pin.contract) : null;
  const unread = (to ?? from).reading;
  const which = to ? WORDS.contract.other : shown.name(name);
  if (unread.code !== VERIFIED) throw Object.assign(fail(unread.code, which), { routes: [unread.next] });
  const moved = treaty.termsMoved(from.judged.terms, to.judged.terms, one.pin.terms);
  const out = { code: 'contract-diffed', pin: name, provider: one.pin.provider, contract: one.pin.contract,
    from: { commit: one.pin.source.commit, revision: one.pin.revision },
    to: { commit: to.reading.source.commit, revision: to.reading.revision, digest: to.reading.source.digest }, ...moved,
    terms: { from: termsSaid(from.judged), to: termsSaid(to.judged) } };
  return { out, code: out.code, n: { added: moved.added.length, changed: moved.changed.length, removed: moved.removed.length } };
}

async function contractOffline({ rest: [word] }, io) {
  if (!['on', 'off'].includes(word)) throw fail('plan-args', WORDS.usage.contractOffline);
  keepOffline(io, word === 'on');
  return { out: { code: 'contract-offline-set', offline: word === 'on' }, code: 'contract-offline-set', n: {} };
}

module.exports = { contractCheck, contractDiff, contractOffline, readerOf, pinsRead };
