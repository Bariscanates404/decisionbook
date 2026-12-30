// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The two verbs that write records, `new` and `add`: each reads its words, refuses what must never reach the store, and
// hands its write (steps/held) to the one write of a batch (steps/batch).
const { errors: { fail }, host: { draftsOf }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { SCHEMA, bound, argOf, refuseSecrets, isPlanLink, plannedPath, planFile } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { planIdOf } = require('../core/id.cjs');
const { ungrounded } = require('../core/ready.cjs');
const { writeBatch } = require('./batch.cjs');
const { writeNew, writeTo, hold } = require('./held.cjs');
const { newBesideOpen } = require('./open.cjs');
const { ruleOwed } = require('./here.cjs');
const store = require('./store.cjs');
const { placesNow } = require('./branchof.cjs');

/** `new`: the plan record and its records are one batch, written by one exclusive create only when every record holds, so a refused
 * new leaves nothing and its refusal names every problem; beside a plan an earlier session left open it is refused first (steps/open).
 * Where another process made the file of that id meanwhile, nothing was written: the batch is judged again under the next free id. */
async function create({ rest }, io) {
  const { records = [], ...asked } = argOf(rest[0], filled(WORDS.usage.new, { drafts: draftsOf(io.session) }));
  const values = [].concat(records);
  refuseSecrets([asked, ...values], (i) => (i ? filled(WORDS.recordOf, { n: i, count: values.length }) : WORDS.thePlan));
  const { branch, branches } = await placesNow(io, store.plansOf(io).views);
  await newBesideOpen(io, branch, values.filter(isPlanLink).map(plannedPath), values);
  const head = await io.git.head();
  for (;;) { // ends: each turn another process took an id, and `taken` then hands a later one
    const id = planIdOf(String(asked.title || ''), io.clock.now(), store.taken(io), branch);
    const plan = { ...asked, schema: SCHEMA, t: 'plan', id, branch, head };
    const untitled = typeof plan.title === 'string' && !/[\p{L}\p{N}]/u.test(plan.title);
    const bad = [...bound.problems('plan', plan), ...(untitled ? [WORDS.titleEmpty] : [])];
    const problems = [bad.length > 0 && ['record-invalid', bad.join(', ')], ungrounded(values)].filter(Boolean);
    const refusedHead = problems.length ? [{ place: WORDS.thePlan, problems }] : [];
    const write = writeNew(id, branches);
    hold(io, write, plan);
    const written = await writeBatch(io, write, values, refusedHead);
    if (written) return { out: { ...written.out, code: 'plan-created', file: planFile(id), rule: ruleOwed(io) }, code: 'plan-created', n: written.n };
  }
}

/** `add`: refused before any record is read when the batch holds a secret or names no plan here. */
async function addRecords({ rest }, io) {
  const [id, json] = rest;
  const usage = filled(WORDS.usage.add, { drafts: draftsOf(io.session) });
  const values = id ? [].concat(argOf(json, usage)) : [];
  if (!values.length) throw fail('plan-args', usage);
  refuseSecrets(values, (i) => filled(WORDS.recordOf, { n: i + 1, count: values.length }));
  const { branches } = await placesNow(io, store.plansOf(io).views);
  return writeBatch(io, writeTo(io, id, branches), values, []);
}

module.exports = { create, addRecords };
