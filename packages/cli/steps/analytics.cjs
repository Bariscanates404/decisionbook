// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Local analytics: one switch per clone in the product's config file (`analytics: { on, since }`), and what DecisionBook measured from
// this repository's own plans since a person turned it on (its answer `measures`). Only a person at their own terminal turns it on (the
// verb table's row says so); anyone turns it off. While it is off nothing is measured and no plan is read for it; nothing of it leaves
// this machine.
const { text: { lines: { filled } }, person: { personTypes } } = require('@atlasbound/kit');
const { WORDS: { analytics: W } } = require('../contracts/codes.cjs');
const { CONFIG, CONFIG_FILE } = require('../contracts/shapes.cjs');
const validate = require('../contracts/validate.cjs');

const TIMED_KINDS = [['ready-seconds', 'ready'], ['closed-seconds', 'closed']]; // the measures in seconds, each with the words of its row
const UNITS = [['d', 86400], ['h', 3600], ['min', 60], ['s', 1]];

/** The switch as this clone's config holds it: on only with the time a person turned it on. */
const switchIn = (config) => (config.analytics?.on === true && Number.isFinite(Date.parse(config.analytics.since))
  ? { on: true, since: config.analytics.since } : { on: false, since: null });

/** This clone's config file with `analytics` set, every other key as the person left it. */
function configWith(io, analytics) {
  const text = io.fs.readText(CONFIG_FILE);
  const kept = text === null ? {} : validate.json(text, 'config-invalid');
  return `${JSON.stringify({ schema: CONFIG.schema, ...kept, analytics }, null, 2)}\n`;
}

/** The middle of `values` (of two middle ones their mean, rounded) and how many they are; null where there is none. */
function medianOf(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return { median: sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2), n: sorted.length };
}

/** Seconds as a person reads them: the two largest units it holds. */
function secondsSaid(seconds) {
  const parts = UNITS.reduce(({ left, said }, [unit, size]) => ({ left: left % size, said: [...said, [Math.floor(left / size), unit]] }),
    { left: seconds, said: [] }).said;
  const first = parts.findIndex(([n]) => n > 0);
  if (first < 0) return '0 s'; // READY the second it was opened: measured, so said
  return parts.slice(first, first + 2).filter(([n]) => n > 0).map(([n, unit]) => `${n} ${unit}`).join(' ');
}

/** What the measures say: the plans measured, each timed kind's median (null where none is valid), the distinct gaps and in how many
 * plans (null with no plan measured), and the measures that are not valid, counted apart and never as a value. */
function measuresTold(measures) {
  const valid = measures.filter((m) => m.valid);
  const ofKind = (kind) => valid.filter((m) => m.kind === kind);
  const plans = new Set(ofKind('work').map((m) => m.plan)).size;
  const gaps = ofKind('gap');
  return { plans, ...Object.fromEntries(TIMED_KINDS.map(([kind, name]) => [name, medianOf(ofKind(kind).map((m) => m.value))])),
    gaps: plans ? { n: new Set(gaps.map((m) => m.event)).size, plans: new Set(gaps.map((m) => m.plan)).size } : null,
    invalid: measures.length - valid.length };
}

/** The rows of what was measured: why nothing was (DecisionBook not on here, no plan READY since then), else each number, or that it
 * was not measured. */
function rowsTold(told, absent) {
  if (!told) return [filled(W.noSource, { why: absent === 'off' ? 'off' : 'not installed' })];
  if (!told.plans) return [W.none];
  const timed = TIMED_KINDS.map(([, name]) => (told[name] ? filled(W[name], { median: secondsSaid(told[name].median), n: told[name].n })
    : W[`${name}None`]));
  return [filled(W.plans, { n: told.plans }), ...timed, filled(W.gaps, { ...told.gaps, measured: told.plans }),
    ...(told.invalid ? [filled(W.invalid, { n: told.invalid })] : [])];
}

/** `analytics status`: on or off, since when, where the switch is kept and what it reads; nothing else is read. */
function analyticsStatus(args, io) {
  const { on, since } = switchIn(io.config);
  const lines = [on ? filled(W.on, { since }) : W.off, filled(W.kept, { file: CONFIG_FILE }), on ? W.turnOff : filled(W.turnOn, { typed: personTypes(io, 'analytics on', { under: true }) })];
  return { out: { on, since, file: CONFIG_FILE }, n: {}, codes: { [on ? 'analytics-on' : 'analytics-off']: 1 },
    text: `${lines.join('\n')}\n` };
}

/** `analytics on` (the person's own act) and `analytics off` (anyone's): the switch written into this clone's config; turned on again it
 * keeps the time it was first turned on, so no plan of that window drops out. */
function analyticsSet(args, io) {
  const asked = args.words[1] === 'on';
  const was = analyticsStatus(args, io).out;
  const analytics = asked ? { on: true, since: was.since ?? io.clock.now() } : { on: false };
  if (was.on !== asked) io.fs.writeAtomic(CONFIG_FILE, configWith(io, analytics));
  const now = analyticsStatus(args, { ...io, config: { ...io.config, analytics } });
  return was.on === asked ? { ...now, text: `${filled(W.already, { state: args.words[1] })}\n${now.text}` } : now;
}

/** `analytics`: the switch, and while it is on what DecisionBook measured from the plans opened since then: the plans, the median time
 * to their first READY and to their close, the distinct gaps. Off, DecisionBook is never asked. */
async function analyticsSummary(args, io) {
  const state = analyticsStatus(args, io);
  const { on, since } = state.out;
  const measures = on ? await io.answer('measures', { since }) : null;
  const told = measures ? measuresTold(measures) : null;
  const [head, ...rest] = state.text.trimEnd().split('\n');
  const rows = on ? rowsTold(told, io.absent('measures')) : [];
  return { out: { ...state.out, measures, summary: told }, n: told ? { plans: told.plans, measures: measures.length } : {},
    codes: state.codes, text: `${[head, ...rows, ...rest].join('\n')}\n` };
}

module.exports = { analyticsStatus, analyticsSet, analyticsSummary };
