// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one answer to "who is acting". A person sits at a terminal no AI host stands above. Inside an AI session the AI acts, and what
// stands behind it is the person's last prompt of that session (its time and its words) when the session's rows hold one. Anything
// else is the AI alone: "could not tell" is the AI, never a yes. The host's own ask is the person's third way (`asksPerson`).
// Every package asks through the composition root's `io.actor`; what marks an AI host is data (contracts/person.json).
// A person types into a shell: a terminal with no shell a person types into, from this process up to the terminal's session leader
// (it was opened for this command alone, or for a command string or a script), is no person's, for every verb. A person's terminal
// may still be WRAPPED: a program of the list stands above it (a terminal multiplexer, a tool that opens a pseudo-terminal, a script
// runner) and can type for them; a grave act (one that takes a protection away) is refused there. Named limits: no signal on the
// machine proves a person; a terminal window, or a typing shell on a pseudo-terminal, that another program opened and typed into
// reads as theirs; a shell the list does not name is seen only as a login shell.
const RULES = require('../contracts/person.json');
const { programOf } = require('../base/paths.cjs');
const { shellLang } = require('../text/shell-win.cjs');
const { startedAs } = require('./started.cjs');

// Windows keeps no terminal sessions (the walk says `sessions: false`): there the terminal's side ends at the farthest shell of the list;
// with none (-1) that side is empty, which holds no typing shell
const leaderOf = (walk) => (walk.sessions === false ? walk.chain.findLastIndex((words) => startedAs(words).shell) : walk.leader);
/** The nearest shell a person types into, from this process up to its terminal's leader; undefined: none, or one that is the root and may
 * have been given this process by a parent that ended (`adopted`). */
function shellTyped(walk) {
  const leader = leaderOf(walk);
  const typed = leader === null ? undefined : walk.chain.slice(0, leader + 1).find((words) => startedAs(words).typed);
  return walk.adopted && typed === walk.chain.at(-1) ? undefined : typed;
}
const POWERSHELL = 'powershell'; // the shell owner's name for its language
const SHOWN = 6; // how many ancestors' programs the root's row names: the shell, the terminal and what stands between

/** PURE. Where a process sits. `tty`: its input is a terminal; `marks`: the AI session variables its environment holds; `walk`: its
 * ancestors ({ chain: their command words, nearest first; leader: the place in it of the terminal's session leader, -1 this process,
 * null not seen; adopted: the root may be no true ancestor }), or null where that walk could not be done whole. -> { person, why }, a
 * person's with `above` (its nearest ancestors' programs), `wrapped` (the first of them that can type for a person) where one is there,
 * and `shell` where the nearest shell typed into is PowerShell (a quoted program starts there only behind its call operator). */
function seatOf({ tty, marks, walk }) {
  if (marks.length) return { person: false, why: 'ai-session-mark' };
  if (!tty) return { person: false, why: 'no-terminal' };
  if (walk === null) return { person: false, why: 'ancestry-unknown' };
  if (walk.chain.some((words) => startedAs(words).host)) return { person: false, why: 'ai-host-above' };
  const typed = shellTyped(walk);
  if (!typed) return { person: false, why: 'no-typing-shell' };
  const above = walk.chain.map((words) => programOf(words[0]));
  const wrapped = above.find((program) => RULES.wrappers.includes(program));
  return { person: true, why: 'own-terminal', above: above.slice(0, SHOWN), ...(wrapped ? { wrapped } : {}),
    ...(shellLang(programOf(typed[0])) === POWERSHELL ? { shell: POWERSHELL } : {}) };
}

/** PURE. Who acts from a seat. `prompts`: the person's prompts the session's rows hold, oldest first ({ at, text? }); null where
 * there is no session. -> { who: terminal | prompt | ai, why }, a prompt with its time and its words; a session whose rows hold no
 * prompt is the AI (`no-prompt-row`: it could not tell). */
function whoActs(seat, prompts) {
  if (seat.person) return { who: 'terminal', why: seat.why, ...(seat.wrapped ? { wrapped: seat.wrapped } : {}),
    ...(seat.shell ? { shell: seat.shell } : {}) };
  if (!prompts) return { who: 'ai', why: seat.why };
  const last = prompts.at(-1);
  if (!last) return { who: 'ai', why: 'no-prompt-row', seat: seat.why };
  return { who: 'prompt', why: 'prompt-row', seat: seat.why, at: last.at, text: last.text ?? null };
}

/** PURE. Whether a person stands behind an act on something made at `at`: at their terminal, yes; in an AI session only when their
 * last prompt is later than `at`; the AI alone is unknown, which no caller reads as a yes. -> yes | no | unknown */
function saidAfter(actor, at) {
  if (actor.who !== 'prompt') return actor.who === 'terminal' ? 'yes' : 'unknown';
  return Date.parse(actor.at) > Date.parse(at) ? 'yes' : 'no';
}

/** Why `actor` is no person at a terminal, in words, by its seat; OWN_TERMINAL, said beside it: where they are one. */
const noPersonWhy = ({ why, seat = why }) => RULES.noPerson[seat];
const OWN_TERMINAL = RULES.ownTerminal;

/** Whether `name` is one the AI's own records are signed with, in any case: never a person's. */
const isAiName = (name) => RULES.aiNames.includes(String(name).trim().toLowerCase());

/** Is a hook's ask put to a person in this permission mode? In any other it passes with no one asked, so its gate must deny. */
const asksPerson = (mode) => RULES.askingModes.includes(mode || 'default');

/** The AI session variables `env` (kit's env) holds: any one marks a process of an AI session. */
const aiSessionMarks = (env) => RULES.aiSessionEnv.filter((name) => env.get(name) !== null);

/** The actor of this process, for the composition root: the seat is read once, and the ancestors only where a terminal with no mark
 * is there (it costs one listing of the machine's processes). `said`: called with each answer, for the root's trace row. */
function createActor({ env, proc, input, said }) {
  let seat = null;
  function seated() {
    if (seat) return seat;
    const marks = aiSessionMarks(env);
    const tty = Boolean(input.isTTY);
    const walk = tty && !marks.length ? proc.ancestry(RULES.aiHosts.levels) : null;
    seat = { ...seatOf({ tty, marks, walk }), ...(walk?.listed ? { listed: walk.listed } : {}) };
    return seat;
  }
  return (prompts = null) => {
    const actor = whoActs(seated(), prompts);
    said({ ...actor, ...(seat.above ? { above: seat.above } : {}), ...(seat.listed ? { listed: seat.listed } : {}) });
    return actor;
  };
}

const JUDGED = RULES.hostCall.judged;
/** PURE. Whether a hook call is the AI host's own: only then are a prompt's words the person's. The host hands its hook one end of a
 * socket pair as standard output and keeps the other end itself; a process the AI starts from its shell tool gets a file there, and
 * whatever socket it makes for itself has another process, or no path-less pair, at its other end. `caller` (io/proc callerOf): the
 * kernel's word on who holds that end (`peer`, `pair`), whether that output is no file (`stream`), this process's parent and the
 * parent's command words. By platform (data: `hostCall.judged`) the first is asked, or the second alone where nothing says who holds the
 * other end. -> { host, why }: `host-socket`, `host-parent`; `peer-not-parent`, `output-a-file`, `parent-not-host`, `caller-unread` (it
 * could not be read: never a yes); on a platform with no reader `unjudged`, heard as any other caller. Named limits: a program that
 * stands in for the whole host (it is named as one, starts the hook itself and keeps the pair's other end) reads as the host; where the
 * parent alone is asked, so does a call that takes the place of the shell the host started, its output a pipe of its own. */
function hostCalled(caller) {
  const by = JUDGED[caller.platform];
  if (!by) return { host: true, why: 'unjudged' };
  if (!caller.read) return { host: false, why: 'caller-unread' };
  const refused = by === 'peer' ? (caller.peer !== caller.parent || !caller.pair) && 'peer-not-parent' : !caller.stream && 'output-a-file';
  if (refused) return { host: false, why: refused };
  return startedAs(caller.words).host ? { host: true, why: by === 'peer' ? 'host-socket' : 'host-parent' } : { host: false, why: 'parent-not-host' };
}

module.exports = { saidAfter, noPersonWhy, OWN_TERMINAL, isAiName, asksPerson, aiSessionMarks, createActor, hostCalled };
