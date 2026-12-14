// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE evidence registry's writer, the plan's own records (one registry): `bug evidence` keeps one file of this repository beside its plan
// (contracts/bug evidenceFolder: copied in, the file given stays where it is) and appends its evidence record, with its sha256, kind and
// the step it proves; a stub, a file past its cap, a text that holds a secret, a file outside this repository, a file of DecisionBook's
// own folder that is not the finding's or a name the repository ignores is refused and nothing is kept. `bug verify` appends what one
// try in the running app made of the finding: reproduced only where its evidence holds the rule for its surface, not reproduced drops
// it, not run blocks it on a why.
const { errors: { fail }, text: { lines: { filled }, secrets }, paths: { resolveFrom, nameOf } } = require('@atlasbound/kit');
const { BUG, NAME, evidenceFolder, saysWhy } = require('../contracts/bug.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { evidenceUnsound, evidenceRow, bugProven } = require('../core/evidence.cjs');
const { bugTried } = require('../core/bug.cjs');
const { findingOf, findingPut, findingFiles, findingAgain } = require('./bug.cjs');
const { evidenceNumbers, triedNumbers } = require('../core/bugcount.cjs');

const W = WORDS.bug;

/** The file `given` names, as this repository's key, read whole, its name in the finding's folder: outside, absent or unfit, refused. */
function evidenceGiven(io, given, kind) {
  const key = io.fs.keyAt(resolveFrom(io.start ?? io.root, String(given)));
  if (key === null) throw fail('evidence-refused', filled(W.evidence.outside, { given }));
  const bytes = io.fs.readBytes(key);
  if (bytes === null) throw fail('evidence-refused', filled(W.evidence.missing, { file: key }));
  const name = nameOf(key);
  const unfit = !NAME.test(name) || name.length > BUG.bounds.name ? filled(W.evidence.name, { file: key })
    : evidenceUnsound(key, kind, bytes);
  const leaked = kind === 'screen' ? [] : secrets.find(bytes.toString('utf8'));
  if (unfit || leaked.length) throw fail('evidence-refused', unfit ?? filled(W.evidence.secret, { file: key, labels: leaked.join(', ') }));
  return { key, bytes, name };
}

/** The step `--step` names, a number of one of `bug`'s steps, or null where none is named. */
function evidenceStep(word, bug) {
  const step = word === undefined ? null : Number(word);
  if (step !== null && !(Number.isInteger(step) && step >= 1 && step <= bug.steps.length)) {
    throw fail('plan-args', filled(W.stepOut, { n: bug.steps.length }));
  }
  return step;
}
/** Where the file at `key` is kept for finding `id` of `plan`, or refused: a file of DecisionBook's own folder that is not this
 * finding's (a plan's record, another finding's file) is never evidence; a name the repository ignores would be held by no commit. */
async function evidencePlace(io, key, plan, id) {
  const folder = evidenceFolder(plan, id);
  const to = `${folder}/${nameOf(key)}`;
  if (key.startsWith(`${folder.split('/')[0]}/`) && key !== to) throw fail('evidence-refused', filled(W.evidence.own, { file: key }));
  if (!(await io.git.unignored([to])).some((row) => row.key === to)) throw fail('evidence-refused', filled(W.evidence.ignored, { file: to }));
  return to;
}

/** `bytes` copied to `to` in the finding's folder with `put()`, the write of its record. Copied in, never moved: the file given (at
 * `key`) stays where it is (a spec, a file of the work). A record that is not written leaves the folder as it was: no copy, and the
 * bytes an earlier record keeps under that name back in their place. */
function copiedWith(io, { key, to, bytes }, put) {
  if (key === to) return put(); // the file given is the kept one: nothing to copy
  const earlier = io.fs.readBytes(to);
  io.fs.writeAtomic(to, bytes);
  try {
    return put();
  } catch (err) {
    if (earlier === null) io.fs.remove(to);
    else io.fs.writeAtomic(to, earlier);
    throw err;
  }
}

/** `bug evidence <id> --file <path> --kind <kind> [--step <n>] [--by <who>]`: one file kept beside the finding's plan, and registered. */
async function bugEvidence({ rest: [id, ...more], flags }, io) {
  if (!id || more.length || !flags.file || !BUG.enums.EvidenceKind.includes(flags.kind)) throw fail('plan-args', W.usage.evidence);
  const { plan, bug } = findingOf(io, id);
  const step = evidenceStep(flags.step, bug);
  const { key, bytes, name } = evidenceGiven(io, flags.file, flags.kind);
  const to = await evidencePlace(io, key, plan, id);
  const row = evidenceRow({ bug: id, file: name, kind: flags.kind, step, by: flags.by ? String(flags.by) : null, bytes });
  copiedWith(io, { key, to, bytes }, () => findingPut(io, plan, row));
  return { out: { bug: id, plan, file: to, row }, code: 'evidence-kept', ...evidenceNumbers(bug, row, io.clock.now()) };
}

/** What `bug verify` was asked: a result and how, and why (a not run one says it in BUG.bounds.reason characters). */
function triedAsked(id, more, { result, how, why: said }) {
  if (!id || more.length || !BUG.enums.BugResult.includes(result) || !BUG.enums.BugHow.includes(how)) throw fail('plan-args', W.usage.verify);
  const why = said === undefined ? null : String(said).trim();
  if (result === 'not-run' && !saysWhy(why)) throw fail('bug-invalid', filled(W.whyShort, { min: BUG.bounds.reason }));
  return { result, how, why };
}

/** `bug verify <id> --result <word> --how <word> [--why <reason>]`: reproduced holds only with its evidence on disk as kept; not run says
 * why (a missing test user names the user). */
async function bugVerify({ rest: [id, ...more], flags }, io) {
  const { result, how, why } = triedAsked(id, more, flags);
  const { plan, bug } = findingOf(io, id);
  const { problems } = result === 'reproduced' ? bugProven(bug, findingFiles(io, plan, bug), true) : { problems: [] };
  if (problems.length) throw fail('bug-unproven', problems.join('; '));
  const tried = bugTried(bug, { result, how, why, now: io.clock.now() });
  findingAgain(io, plan, tried);
  const code = { reproduced: 'bug-reproduced', 'not-reproduced': 'bug-dropped', 'not-run': 'bug-blocked' }[result];
  return { out: { bug: id, plan, result, state: tried.outcome.state, why }, code, n: triedNumbers(bug, io.clock.now()) };
}

module.exports = { bugEvidence, bugVerify };
