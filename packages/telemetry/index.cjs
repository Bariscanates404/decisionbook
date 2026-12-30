// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// @atlasbound/telemetry: every verb is `(io, args)`; `net` defaults to the one real port and `machine` to this machine's facts. A module
// registers by its descriptor and the counts its steps trace: it gets no handle of its own, no id, address, network client or free JSON.
// `latestRelease` is the update notice's one ask (kit run/update), through the same port, because no other open file dials.
const { update: { registryAsk, releaseAnswered }, person } = require('@atlasbound/kit');
const { isCode } = require('./contracts/codes.cjs');
const { ENUMS, WIRE, PATHS, validate } = require('./contracts/shapes.cjs');
const run = require('./run/telemetry.cjs');
const { homeOf } = require('./steps/home.cjs');
const { renderTelemetry, doctorOf } = require('./debug/telemetry.cjs');
const { createNet } = require('./adapters/net.cjs');
const { machineFacts } = require('./adapters/machine.cjs');

const ctxOf = (io, args = {}) => ({ run: args.run ?? io.run, version: args.version ?? io.version,
  net: args.net ?? createNet(WIRE.limits, io), machine: machineFacts(WIRE.os), home: () => homeOf(io) });
const verb = (fn) => (io, args = {}) => fn(io, ctxOf(io, args), args);
/** A verb that answers a view: each namespace by its name and packages, its whole declaration (each count it may send) by --catalogue. */
const viewed = (fn) => async (io, args = {}) => {
  const view = await verb(fn)(io, args);
  const short = (states) => states && states.map((state) => ({ ...state, space: { ns: state.space.ns, packages: state.space.packages } }));
  return args.flags?.catalogue ? view : { ...view, states: short(view.states), stored: short(view.stored) };
};
/** The release the npm registry names as the package `name`'s latest, or a coded failure (kit run/update). */
async function latestRelease(io, name) {
  const { url, timeoutMs } = registryAsk(name, io.env);
  const { status, text } = await createNet({ ...WIRE.limits, timeoutMs }, io).get(url);
  return releaseAnswered(status, validate.jsonOrNull(text));
}

module.exports = {
  vocabulary: { steps: ENUMS.step, isCode },
  status: viewed(run.consentStatus), optIn: viewed(run.turnOn), optOut: viewed(run.turnOff), next: viewed(run.nextShown),
  history: verb(run.historyKept), reset: verb(run.resetNow), send: verb(run.sendNow), due: verb(run.dueNow), hint: verb(run.hintSaid),
  notice: verb(run.noticeSaid), placed: verb(run.placeSeen), choiceWaits: verb(run.choiceWaiting), latestRelease,
  doctor: async (io) => doctorOf(await run.consentStatus(io, ctxOf(io)), person.typedFor(io)),
  debug: { telemetry: viewed(run.lookOnly), render: renderTelemetry },
  spareStores: () => [PATHS.store],
};
