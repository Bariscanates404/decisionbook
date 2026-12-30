// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE verdicts DecisionBook answers a write or a turn's end with. A Verdict is { verdict, code } and what its code names (file, plan,
// files, reason, context); its verb is never written where it is given: it is the code's, in contracts/verdicts.json. A ladder is
// rungs in order, the first that holds its answer.
const { person: { asksPerson } } = require('@atlasbound/kit');
const TABLE = require('./verdicts.json');

const PERSON = 'person'; // the table's word for a code only the person may allow
const tabled = (on) => new Map(Object.entries(TABLE[on]).flatMap(([verb, codes]) => codes.map((code) => [code, verb])));
const VERBS = { write: tabled('write'), stop: tabled('stop') };

/** The verb the table gives `code` where it answers `on` (`write`, `stop`). A code it does not hold is a fault of the product, thrown:
 * the hook port then asks in the handler's place, it never passes. */
function verbFor(on, code) {
  const verb = VERBS[on].get(code);
  if (!verb) throw new TypeError(`no verdict for ${on} ${code}`);
  return verb;
}

/** Whether only the person may allow `code` on a write. */
const personsOnly = (code) => VERBS.write.get(code) === PERSON;

/** THE one maker of a Verdict: `code` with its verb and what it names. Only the person may allow some codes: such a one asks, and
 * denies where the host asks no one in `mode` (its permission mode). */
function verdictBy(on, code, named = {}, mode = undefined) {
  const verb = verbFor(on, code);
  const persons = asksPerson(mode) ? 'ask' : 'deny'; // an ask no one sees would pass unasked
  return { verdict: verb === PERSON ? persons : verb, code, ...named };
}

/** Of several verdicts the first of the gravest verb, or none. */
const gravestOf = (verdicts) => TABLE.rank.map((verb) => verdicts.find((one) => one.verdict === verb)).find(Boolean) ?? null;

/** A ladder: its rungs in order, each { code, holds(at), plan?(at), why?(at), byReady? }, every code with a verb for `on`, checked here. */
function ladder(on, rungs) {
  rungs.forEach((rung) => verbFor(on, rung.code));
  return rungs;
}

/** The first rung of a ladder that holds for `at` -> the cause { code, plan, why, byReady? } it answers with. */
function firstHeld(rungs, at) {
  const rung = rungs.find((one) => one.holds(at));
  return rung ? { code: rung.code, plan: rung.plan?.(at) ?? null, why: rung.why?.(at), ...(rung.byReady && { byReady: true }) } : null;
}

module.exports = { verdictBy, personsOnly, gravestOf, ladder, firstHeld };
