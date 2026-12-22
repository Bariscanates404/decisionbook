// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What holds this repository's AtlasBound version, as the update notice, `pin` and doctor read it: the team, where an add-on answers
// `releaseHeld` here (in its own words, the release and its install line among them), else the repository's own pin (core/pin). `pin`
// (a person's own act) writes or removes the pin; where the team holds the version it changes nothing, and a pin file left beside it is
// ignored, named, and still removed by `pin off`.
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS: { pin: W } } = require('../contracts/codes.cjs');
const { PIN_FILE, OFF, pinWord, pinRead, pinText, pinHeld } = require('../core/pin.cjs');

/** The pin file here -> { version } | { unread: true }: a file that holds no release; null: none (or no repository). */
function pinHere(io) {
  const text = io.root === null ? null : io.fs.readText(PIN_FILE);
  if (text === null) return null;
  const version = pinRead(text);
  return version ? { version } : { unread: true };
}

/** What holds the version here -> { team: the add-on's answer, null where none answers; pin: pinHere }: core/pin heldOf reads it for the
 * update notice. */
const heldHere = async (io) => ({ team: io.root === null ? null : await io.answer('releaseHeld', {}), pin: pinHere(io) });

/** What `pin` says holds the version here, for an install at `installed`. */
function heldLines({ team, pin }, installed) {
  if (team) {
    const outside = team.outside ? [filled(W.teamOutside, team)] : [];
    return [team.holds, ...outside, ...(pin ? [filled(W.leftover, { file: PIN_FILE })] : [])];
  }
  if (!pin) return [W.none];
  return [pin.unread ? filled(W.unread, { file: PIN_FILE }) : filled(W.pinned, { version: pin.version, installed })];
}

/** `pin`: what holds the version here; `pin <x.y.z>`: the repository's pin written, unless its team holds the version (pin-held, in the
 * add-on's words); `pin off`: the pin file removed, under a team too. */
async function pin(args, io) {
  const word = pinWord(args.rest);
  const here = await heldHere(io);
  const said = (lines, codes = {}) => ({ out: { team: here.team, pin: here.pin }, n: {}, codes, text: `${lines.join('\n')}\n` });
  if (word === null) return said(heldLines(here, io.version));
  if (word === OFF) {
    if (!here.pin) return said([W.noneToRemove]);
    io.fs.remove(PIN_FILE);
    return said([filled(W.removed, { file: PIN_FILE })], { 'pin-removed': 1 });
  }
  if (here.team) throw fail('pin-held', here.team.holds);
  io.fs.writeAtomic(PIN_FILE, pinText(word));
  const held = pinHeld(word, io.version);
  const differs = held.outside ? [filled(W.differs, { ...held, installed: io.version })] : [];
  return said([filled(W.kept, { version: word, file: PIN_FILE }), ...differs], { 'pin-kept': 1 });
}

/** doctor's row: what holds the version here, failed where this install is outside it (with the line that fixes it), or the pin file
 * does not read. */
async function pinProbe(io) {
  const { team, pin } = await heldHere(io);
  if (team) {
    const says = team.outside ? filled(W.probeTeamOutside, team) : filled(W.probeTeam, team);
    return { state: team.outside ? 'failed' : 'measured', says: pin ? `${says}; ${filled(W.leftover, { file: PIN_FILE })}` : says };
  }
  if (!pin) return { state: 'measured', says: W.probeNone };
  if (pin.unread) return { state: 'failed', says: filled(W.unread, { file: PIN_FILE }) };
  const held = pinHeld(pin.version, io.version);
  return held.outside ? { state: 'failed', says: filled(W.probeDiffers, { ...held, installed: io.version }) }
    : { state: 'measured', says: filled(W.probeSame, held) };
}

module.exports = { pin, pinProbe, heldHere };
