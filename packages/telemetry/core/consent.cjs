// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whether a namespace reports to one data home, pure, first match wins: an environment switch -> no readable choice -> your off -> the
// namespace's off -> its on under the current (core, namespace) policy pair -> nobody chose (on only as the beta's default, after its
// notice, with an address); the last two only for a data home the person was told of. Env can only close. And what each command writes: a
// command never turns on a namespace it did not name or list.
const { closedState, choiceEntry, onUnderPair, noticeCovers, homeTold, refusedAt } = require('../contracts/helpers.cjs');

const OFF_WORDS = ['0', 'off', 'false', 'no'];
// An environment switch, as its value reads (trimmed, lower case): the process it is set in makes and sends nothing.
const SWITCHES = {
  DO_NOT_TRACK: (value) => !['', '0'].includes(value),
  ATLASBOUND_TELEMETRY: (value) => OFF_WORDS.includes(value),
  CI: (value) => !['', '0', 'false'].includes(value),
  MCP_OBS_DISABLED: (value) => !['', ...OFF_WORDS].includes(value),
  ATLASBOUND_PUMP: (value) => OFF_WORDS.includes(value),
};
const SWITCH_NAMES = Object.keys(SWITCHES);
const NONE = Object.freeze({ all: null, modules: {}, noticed: null, told: {}, refused: {} });

/** The switch that closes this process, or null. `words`: each switch's value as the environment holds it. */
const switchOf = (words) => SWITCH_NAMES.find((name) => SWITCHES[name](words[name] ?? '')) ?? null;

/** A stored record as a choice: ab-consent/2 as it is; 0.25.1's ab-consent/1 off as your off, its on as no choice (it was given for
 * another collection). */
const choiceRead = (record, schema) => (record.schema === schema.consentOld ? { ...NONE, all: record.on === false ? 'off' : null }
  : { all: record.all === 'off' ? 'off' : null, modules: record.modules, noticed: record.noticed ?? null, told: record.told ?? {}, refused: record.refused ?? {} });

// What closes a namespace before any on is looked at: a switch, a record that does not read, your off, its own off, a no for this place.
const isOff = (choice, entry, { home, space }) => choice.all === 'off' || entry?.on === false || refusedAt(choice, home).includes(space.ns);
const closedBy = ({ killed, choice, refused }, entry, at) => (killed && closedState('telemetry-killed', killed))
  || (refused && closedState(refused))
  || (isOff(choice, entry, at) && closedState('telemetry-off')) || null;
const byDefault = ({ noticed }, at) => at.wire.unchosen === 'on' && Boolean(at.wire.url) && at.wire.betaModules.includes(at.space.ns)
  && at.today <= at.wire.betaUntil && noticeCovers(noticed, at);

/** The beta's namespaces here the person did not turn off, while its default holds (`unchosen: on`, through betaUntil), and whether the
 * notice a person saw covers them all and this data home (`shown`; with none, nothing is left to show). */
function betaNotice(choice, { wire, spaces, today, home }) {
  const isBeta = (space) => wire.betaModules.includes(space.ns) && choiceEntry(choice, space.ns)?.on !== false
    && !refusedAt(choice, home).includes(space.ns);
  const beta = wire.unchosen === 'on' && today <= wire.betaUntil ? spaces.filter(isBeta) : [];
  const covered = beta.every((space) => noticeCovers(choice.noticed, { wire, space }));
  return { beta, shown: !beta.length || (homeTold(choice, home) !== null && covered) };
}

/** One namespace's state: `{ on, code, source, since, why }`, on from the later of the choice and of the word of this data home. `held`:
 * { killed, choice, refused }; `at`: { wire, space, today, home: the data home by the name it is told by }. */
function reportingState(held, at) {
  const entry = choiceEntry(held.choice, at.space.ns);
  const closed = closedBy(held, entry, at);
  if (closed) return closed;
  const told = homeTold(held.choice, at.home);
  if (onUnderPair(entry, at) && !told) return closedState('telemetry-home-untold');
  if (onUnderPair(entry, at)) return { on: true, code: 'telemetry-on', source: 'person', since: [entry.at, told].sort().at(-1), why: null };
  if (!told || !byDefault(held.choice, at)) return closedState('telemetry-not-chosen');
  return { on: true, code: 'telemetry-default', source: 'default', since: [held.choice.noticed.at, told].sort().at(-1), why: null };
}

/** Whether setup puts its question for a namespace: no entry, or an on under an older pair or for other data homes. An off of any stands,
 * and a no for this place. */
const unanswered = (choice, at) => {
  const entry = choiceEntry(choice, at.space.ns);
  if (refusedAt(choice, at.home).includes(at.space.ns)) return false;
  return !entry || (entry.on === true && !(onUnderPair(entry, at) && homeTold(choice, at.home)));
};

// Which namespaces a command writes off and on, and what it does to `all`; `on m` after a bare off first writes off the others here.
function writesOf(choice, { act, names, yes = false, here }) {
  const bare = !names.length;
  const unwritten = Object.keys(here).filter((ns) => !Object.hasOwn(choice.modules, ns));
  const WRITES = {
    off: () => ({ all: bare ? 'off' : choice.all, off: bare ? [...new Set([...Object.keys(here), ...Object.keys(choice.modules)])] : names, on: [] }),
    on: () => ({ all: null, off: !bare && choice.all === 'off' ? unwritten : [], on: bare ? Object.keys(here) : names }),
    answer: () => ({ all: choice.all, off: [], on: yes ? names : [] }),
    notice: () => ({ all: choice.all, off: [], on: [] }),
  };
  return WRITES[act]();
}

// the no's by place after a command: a no to setup's question adds its modules to this place's, an on takes what it names out of them
function refusedAfter(choice, { act, names, yes, at, home, on }) {
  const was = refusedAt(choice, home);
  const said = act === 'answer' && !yes ? names : [];
  const modules = [...new Set([...was, ...said])].filter((ns) => !on.includes(ns));
  return modules.length === was.length && !said.length ? choice.refused : { ...choice.refused, [home]: { at, modules } };
}

/** What a command writes. `act`: off | on | answer (setup's) | notice (`names`: those it covered); `names`: the namespaces it names;
 * `here`: { ns: policy } of the namespaces registered now; `core`: wire.policy; `at`: now; `home`: the data home it was said for. What
 * holds already keeps its time, so another data home told of later costs the first one no day. A bare off (and reset --forget) closes every
 * entry the record holds, so no entry of another install comes back. */
function choiceAfter(choice, { act, names = [], yes, here, core, at, home }) {
  const writes = writesOf(choice, { act, names, yes, here });
  const modules = { ...choice.modules };
  const holds = (ns) => act === 'answer' && onUnderPair(modules[ns], { wire: { policy: core }, space: { policy: here[ns] } });
  const put = (on) => (ns) => {
    if (on && holds(ns)) return;
    modules[ns] = { on, core, policy: here[ns] ?? modules[ns]?.policy ?? 0, at };
  };
  writes.off.forEach(put(false));
  writes.on.forEach(put(true));
  const policies = Object.fromEntries(names.map((ns) => [ns, here[ns]]));
  const isNew = act === 'notice' && !names.every((ns) => noticeCovers(choice.noticed, { wire: { policy: core }, space: { ns, policy: here[ns] } }));
  const isTold = act !== 'off' && yes !== false && homeTold(choice, home) === null;
  return { all: writes.all, modules, noticed: isNew ? { core, at, policies } : choice.noticed,
    told: isTold ? { ...choice.told, [home]: { at } } : choice.told,
    refused: refusedAfter(choice, { act, names, yes, at, home, on: writes.on }) };
}

/** The namespaces a question or a notice names: those it is about (`asked`), and each other one a yes brings on for the place that does not
 * report there now (`states`; `after`: those on once it is written). */
const broughtOn = (asked, states, after) => states.filter(({ space, on }) => asked.includes(space) || (!on && after.includes(space)))
  .map(({ space }) => space);

module.exports = { NONE, SWITCH_NAMES, switchOf, choiceRead, reportingState, unanswered, choiceAfter, betaNotice, broughtOn };
