// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a person reads: on or off per namespace and the rule that decided, where reports go (or that this build sends nothing), what waits
// here, the exact request the next attempt would post, every report kept here with its state, and each verb's answer in its code's words.
const { text: { lines: { dayOf } } } = require('@atlasbound/kit');
const { shortOf, TEXT, sentence } = require('../contracts/codes.cjs');
const { WIRE } = require('../contracts/shapes.cjs');
const { homeSaid } = require('../steps/home.cjs');

const spaceName = ({ space }) => (space.packages.length === 1 && space.packages[0] !== space.ns ? `${space.ns} (${space.packages[0]})` : space.ns);
const WHEN = { 'telemetry-on': (state) => `, ${dayOf(state.since)}`, 'telemetry-default': () => ` until ${WIRE.betaUntil}` };
const whyOf = (state, killed) => (state.code === 'telemetry-killed' ? `${killed} is set in this process`
  : `${shortOf(state.code)}${WHEN[state.code]?.(state) ?? ''}`);
/** One line per rule that holds, after `what`: ON for the namespaces on, OFF for the rest, each with why (a why belongs to one of them). */
const ruleLines = (what, states, killed) => [...Map.groupBy(states, (state) => whyOf(state, killed))]
  .map(([why, alike]) => `${what}: ${alike[0].on ? 'ON' : 'OFF'} for ${alike.map(spaceName).join(', ')} (${why})`);

/** What holds in this process, and under an environment switch the stored choice beside it. */
const stateLines = ({ states, stored, killed }) => (states.length
  ? [...ruleLines('telemetry', states, killed), ...ruleLines(TEXT.stored, stored ?? [])] : [TEXT.noModule]);

function hereLines({ here }) {
  if (!here) return [TEXT.noRepo];
  const last = here.last ? `; last attempt ${dayOf(here.last.at)}: ${here.last.code}` : '';
  return [`here: ${here.waiting} reports wait, ${here.received} were received${last}`,
    ...(here.forget ? [sentence('forgetWaits', { n: here.forget })] : []),
    ...(here.expired ? [shortOf('forget-expired')] : [])];
}

/** Where the reports go: the clone's Team server, held here with why, AtlasBound's address, or nowhere in a build with none. */
function goesLine({ home, address }) {
  const server = home.server ?? 'unknown';
  if (home.to === 'team') return sentence('goesTeam', { server });
  if (home.to === 'held') return sentence('held', { server, why: TEXT.heldWhy[home.off] });
  if (home.to === 'conflict') return homeSaid(home, {});
  return address ? sentence('goes', { url: WIRE.url }) : TEXT.noAddress;
}

const statusLines = (view) => [...(view.changed ? [view.changed] : []), ...stateLines(view), goesLine(view), ...hereLines(view), TEXT.see];

const nextLines = (view) => [...statusLines(view), ...(view.body ? [sentence('wouldPost', { bytes: Buffer.byteLength(view.body, 'utf8') }), view.body]
  : [TEXT.noneWaits]), TEXT.staysHere];

const historyLines = ({ reports }) => (reports.length
  ? reports.flatMap((one) => [`${one.day} ${one.ns} ${one.state}, attempts ${one.attempts}:`, one.line]) : [TEXT.noHistory]);

const resetLines = ({ code, deleted, forget }) => [`${forget ? 'telemetry is off; ' : ''}${deleted === null ? TEXT.noRepo : `${deleted} waiting reports deleted here`}; ${shortOf(code)}`];

/** The view of any telemetry verb, as lines. */
function renderTelemetry(view) {
  if (view.reports) return historyLines(view).join('\n');
  if (view.body !== undefined) return nextLines(view).join('\n');
  if (view.states) return statusLines(view).join('\n');
  if (view.deleted !== undefined) return resetLines(view).join('\n');
  return `telemetry: ${view.code}: ${shortOf(view.code) ?? 'failed'}`;
}

/** doctor's line: the state; a stored choice that cannot be read is a problem (the person chose, and it no longer holds). */
const doctorOf = (view) => ({ ok: view.home.to !== 'conflict' && !view.states.some((state) => state.code === 'telemetry-consent-unreadable'),
  says: [homeSaid(view.home, { on: view.states.some((state) => state.on) }), ...stateLines(view)].join('; ') });

module.exports = { renderTelemetry, doctorOf };
