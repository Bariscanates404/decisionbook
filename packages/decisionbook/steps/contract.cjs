// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract ...`, the verbs that look: this repository's pins as a list, a reading shown with its relied terms, every pin
// checked with an exit code, what moved between a pin and another version of its file, and this clone's offline switch. Each reads
// through the one reader (steps/relied); none writes a pin, a receipt or the work tree, and a refusal never says back what was typed
// as an address or what a file holds.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, source: { FORMS } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { scopeOf } = require('../core/fold.cjs');
const store = require('./store.cjs');
const { VERIFIED, SAID: shown } = require('../contracts/reading.cjs');
const { pinsHere, pinsAsked, placeAsked, termsSaid, createReader, readingsCounted, isOffline, keepOffline } = require('./relied.cjs');

async function contractList(_args, io) {
  const pins = pinsHere(io).map(({ name, pin, key }) => (pin ? { ...pin, name, key } : { name, key, code: treaty.READ.pinInvalid }));
  const out = { code: 'contracts-listed', depth: 'direct', offline: isOffline(io), pins };
  return { out, code: out.code, n: { pins: pins.length } };
}

async function contractShow({ rest, flags }, io) {
  const loose = Boolean(flags.source || flags.local);
  if (loose ? !FORMS.name.test(String(flags.contract)) : !rest.length && !flags.plan) throw fail('plan-args', WORDS.usage.contractShow);
  const reader = createReader(io, flags.offline ? { offline: true } : {});
  const read = loose ? [await reader.loose(placeAsked(flags), flags.contract)]
    : await reader.pins(pinsAsked(io, rest, flags.plan ? scopeOf(store.readPlan(io, flags.plan)) : null));
  const readings = read.map((made) => made.shown);
  return { out: { code: 'contract-shown', readings }, code: 'contract-shown', ...readingsCounted(readings) };
}

async function contractCheck({ rest, flags }, io) {
  const reader = createReader(io, flags.offline ? { offline: true } : {});
  const asked = pinsAsked(io, rest, flags.plan ? scopeOf(store.readPlan(io, flags.plan)) : null);
  const readings = (await reader.pins(asked)).map((read) => read.reading);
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

module.exports = { contractList, contractShow, contractCheck, contractDiff, contractOffline };
