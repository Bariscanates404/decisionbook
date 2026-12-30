// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The one reader and writer of the choice (~/.atlasbound/telemetry-consent.json, in the home from the password database: HOME cannot
// redirect it, a link is not followed), and what is said about it: setup's question, notice or hint, and the notice a session start
// hands the host to show. What a record means is core/consent.
const { errors: { fail, isFail }, text: { lines: { dayOf } }, time: { localAt }, person: { personLine, typedFor } } = require('@atlasbound/kit');
const { NONE, SWITCH_NAMES, switchOf, choiceRead, reportingState, unanswered, choiceAfter, betaNotice, broughtOn } = require('../core/consent.cjs');
const { PATHS, SCHEMA, WIRE, validate } = require('../contracts/shapes.cjs');
const { TEXT, sentence, questionBlock } = require('../contracts/codes.cjs');
const { writeRecord, commandAt, isSilent } = require('../contracts/helpers.cjs');
const { goesLine, toldName } = require('./home.cjs');
const { placeKept, heldDaysLine } = require('./place.cjs');

const KNOWN = [SCHEMA.consent, SCHEMA.consentOld];
const recordRead = (record) => KNOWN.includes(record?.schema)
  && (record.schema === SCHEMA.consentOld ? typeof record.on === 'boolean' : validate.refusal('Consent', record) === null);
const NOTHING = { out: { line: null }, n: {}, codes: {} };

/** What holds this process: the environment switch, the choice as stored, and why none could be read. A record of a schema this client
 * does not know (a newer one) reads as off. */
function consentHeld(io) {
  const killed = switchOf(Object.fromEntries(SWITCH_NAMES.map((name) => [name, String(io.env.get(name) ?? '').trim().toLowerCase()])));
  if (!io.home) return { killed, choice: NONE, refused: 'telemetry-no-home' };
  try {
    const text = io.home.readText(PATHS.consent, { noLink: true });
    const record = text === null ? null : validate.jsonOrNull(text);
    if (text !== null && !recordRead(record)) return { killed, choice: NONE, refused: 'telemetry-consent-unreadable' };
    return { killed, choice: record ? choiceRead(record, SCHEMA) : NONE, refused: null };
  } catch (err) {
    if (!isFail(err)) throw err;
    return { killed, choice: NONE, refused: 'telemetry-consent-unreadable' };
  }
}

/** Each registered namespace with its state for this repository's data home (steps/home homeOf). */
const namespaceStates = (io, { spaces, home, held = consentHeld(io) }) => spaces.map((space) => ({ space,
  ...reportingState(held, { wire: WIRE, space, today: dayOf(io.clock.now()), home: toldName(home) }) }));

async function read({ spaces, home }, io) {
  const held = consentHeld(io);
  const states = namespaceStates(io, { spaces, home, held });
  const codes = states.reduce((all, state) => ({ ...all, [state.code]: (all[state.code] ?? 0) + 1 }), {});
  const stored = held.killed ? namespaceStates(io, { spaces, home, held: { ...held, killed: null } }) : null; // once the switch is unset
  return { out: { states, stored, killed: held.killed, address: Boolean(WIRE.url) },
    n: { on: states.filter((state) => state.on).length }, codes };
}

/** The namespaces that report to the data home `home` once the command `act` of `names` is written. */
function onAfter(io, command) {
  const choice = choiceAfter(consentHeld(io).choice, commandAt(command, io.clock.now(), toldName(command.home)));
  const held = { killed: null, refused: null, choice };
  return namespaceStates(io, { ...command, held }).filter((state) => state.on).map(({ space }) => space);
}

/** A command's choice: off is anyone's and never refused; a record that does not read is written anew. */
async function writeChoice(command, io) {
  if (!io.home) throw fail('telemetry-no-home');
  const choice = choiceAfter(consentHeld(io).choice, commandAt(command, io.clock.now(), toldName(command.home)));
  writeRecord(io.home, PATHS.consent, { schema: SCHEMA.consent, at: io.clock.now(), ...choice });
  return read(command, io);
}

// Under `unchosen: on`, the notice once per data home and (core, namespace) policy pair of the beta's namespaces; it is said, and
// `noticed` and `told` written with what it covered, only here: where a person reads the line itself (their plain terminal, or the host's
// own message at a session start), never where an AI session would have to pass it on.
async function noticeOnce(io, { spaces, beta, home }) {
  const command = { act: 'notice', names: beta.map((space) => space.ns), spaces, home };
  const covered = broughtOn(beta, namespaceStates(io, command), onAfter(io, command));
  await writeChoice(command, io);
  const goes = goesLine(home, typedFor(io));
  const line = questionBlock(sentence('notice', { until: WIRE.betaUntil }), covered, { goes, home });
  return { out: { line }, n: { noticed: 1 }, codes: {} };
}

// The question once per data home and namespace without a choice under the current pair: Enter or y: on; n: off; anything else is asked
// once more, then said as no choice (nothing written); no answer at all (no terminal to read) is silent.
const YES = { '': true, y: true, yes: true, n: false, no: false };
async function askOnce(io, { held, spaces, ask, home }) {
  const open = spaces.filter((space) => unanswered(held.choice, { wire: WIRE, space, home: toldName(home) }));
  if (!open.length) return NOTHING;
  const reply = async (text) => String(await ask(text) ?? 'unsaid').trim().toLowerCase();
  const command = { act: 'answer', names: open.map((space) => space.ns), yes: true, spaces, home };
  const covered = broughtOn(open, namespaceStates(io, command), onAfter(io, command));
  const first = await reply(`${questionBlock(TEXT.question, covered, { goes: goesLine(home, typedFor(io)), home })}\n${TEXT.yes}`);
  const answer = Object.hasOwn(YES, first) || first === 'unsaid' ? first : await reply(TEXT.yesAgain);
  const yes = Object.hasOwn(YES, answer) ? YES[answer] : undefined;
  if (yes !== undefined) await writeChoice({ act: 'answer', names: open.map((space) => space.ns), yes, spaces, home }, io);
  const line = yes === undefined && answer !== 'unsaid' ? personLine(io, TEXT.unchosen, 'telemetry on|off') : null;
  return { out: { line }, n: { asked: open.length, yes: Number(yes === true) }, codes: {} };
}

// The line for a reader who is no person at a plain terminal, said at most once a day in a repository: while the beta's notice is still
// to be shown, the words an AI session passes on to its person (nothing is turned on by them); else, while a namespace waits for a
// choice, the hint.
function hintOnce(io, states, relay) {
  const today = dayOf(io.clock.now());
  const waiting = relay || states.some((state) => ['telemetry-not-chosen', 'telemetry-home-untold'].includes(state.code));
  if (!waiting || (io.fs.readText(PATHS.hinted) || '').trim() === today) return NOTHING;
  io.fs.writeAtomic(PATHS.hinted, `${today}\n`);
  return { out: { line: relay ? TEXT.relay : personLine(io, TEXT.hint, 'telemetry on') }, n: { hinted: 1 }, codes: { 'telemetry-hint': 1 } };
}

const plainPerson = (io, ask) => Boolean(ask) && io.actor().who === 'terminal' && !io.actor().wrapped;
/** What is said of the choice, only where an address is set and no switch holds. While the beta's default holds (`unchosen: on`, through
 * betaUntil) and its notice is still to be shown: the notice, to a person at a plain terminal (setup: `ask` given, not wrapped) or as
 * the line a session start hands the host (`host`); to anyone else the words to pass on. Else: setup's question to a person at a
 * plain terminal, for anyone else, or doctor, the hint; a session start says nothing more. `home`: where this clone's reports go
 * (steps/home homeOf): what is said holds for that place, and is said again for another. */
async function choiceSaid({ spaces, home, ask = null, host = false }, io) {
  const held = consentHeld(io);
  if (isSilent(held)) return NOTHING;
  const here = await home();
  const place = placeKept(io, here);
  const person = host || plainPerson(io, ask);
  const line = person && heldDaysLine(io, place); // before the first held day leaves
  return line ? { out: { line }, n: { noticed: 1 }, codes: {} } : choiceOpen({ held, spaces, here, ask, host, person }, io);
}
async function choiceOpen({ held, spaces, here, ask, host, person }, io) {
  const { beta, shown } = betaNotice(held.choice, { wire: WIRE, spaces, today: dayOf(io.clock.now()), home: toldName(here) });
  if (person && !shown) return noticeOnce(io, { spaces, beta, home: here });
  if (host) return NOTHING;
  if (!person) return hintOnce(io, namespaceStates(io, { spaces, home: here, held }), !shown);
  return askOnce(io, { held, spaces: spaces.filter((space) => !beta.includes(space)), ask, home: here });
}
/** Whether something waits to be said of the choice here (its notice, its question), and nothing is said or written. */
async function choiceWaits({ spaces, home }, io) {
  const held = consentHeld(io);
  if (isSilent(held)) return { out: false, n: {}, codes: {} };
  const here = toldName(await home());
  const { beta, shown } = betaNotice(held.choice, { wire: WIRE, spaces, today: dayOf(io.clock.now()), home: here });
  const isOpen = (space) => !beta.includes(space) && unanswered(held.choice, { wire: WIRE, space, home: here });
  return { out: !shown || spaces.some(isOpen), n: {}, codes: {} };
}
/** What a setup says of it: the same, else, while the default holds, when its notice for this data home was shown (a silent setup read as a
 * notice missed) and where this clone's reports go: it may have been shown in another repository. */
async function setupSaid(asked, io) {
  const said = await choiceSaid(asked, io);
  if (said.out.line !== null) return said;
  const home = await asked.home();
  const byDefault = namespaceStates(io, { spaces: asked.spaces, home }).find((state) => state.source === 'default');
  if (!byDefault) return said;
  const noticed = sentence('noticed', { day: localAt(Date.parse(byDefault.since)).day });
  return { ...said, out: { line: `${noticed}\n  ${goesLine(home, typedFor(io))}` } };
}

module.exports = { consentHeld, namespaceStates, read, onAfter, writeChoice, choiceSaid, choiceWaits, setupSaid };
