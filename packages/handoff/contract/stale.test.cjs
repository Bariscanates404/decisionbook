// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A kept line against what happened after it was kept: it says how many commits ago it was kept, and once the plan that was open when
// it was kept has ended (another session closed it), the next session's note no longer says it as current: it is in the dropped list,
// with why, and a handoff of the next plan starts from the lines of plans still open.
const test = require('node:test');
const assert = require('node:assert/strict');
const handoff = require('@atlasbound/handoff');
const { world, startEvent, say, keep } = require('./world.cjs');

const PLAN = '2026-11-12-refund-flow-1a2b';
const SAID = 'No code is written yet, we only plan the refund flow.';
const NEXT = 'Keep the CSV format as it is.';
const noteShown = async (w, session) => (await handoff.show(w.io(session), { rest: [] })).text;

test('[I-16] a line kept under a plan another session closed is dropped with why; one kept before commits says how many', async () => {
  const plans = [{ id: PLAN, state: 'draft', level: { level: 'micro' }, unmet: [], decided: [], open: [] }];
  const w = world({ plans });
  await handoff.handlers.start(startEvent('s1'), w.io());
  await say(w, 's1', [SAID]);
  await keep(w, 's1', { kept: [`${SAID} [m1]`] });
  w.git.commit('Refund flow');
  w.git.commit('Refund tests');
  assert.ok(!(await noteShown(w, 's2')).includes('commits ago'), 'counted when the note is built again');
  await handoff.handlers.start(startEvent('s2'), w.io());
  assert.ok((await noteShown(w, 's2')).includes(`k1 ${SAID} [m1, an earlier session, kept 2 commits ago]`));
  plans[0].state = 'closed';
  plans.push({ ...plans[0], id: '2026-11-12-csv-export-3c4d', state: 'draft' });
  await handoff.handlers.start(startEvent('s3'), w.io());
  await say(w, 's3', [NEXT]);
  await keep(w, 's3', { kept: [`${NEXT} [m1]`] });
  const note = await noteShown(w, 's3');
  assert.ok(note.includes(`dropped: ${SAID} (its plan ${PLAN} ended since it was kept)`) && note.includes(`k1 ${NEXT} [m1]`), note);
  assert.ok(!note.includes(`k2 `), note);
});

test('[I-16] a plan set aside or superseded ends its kept lines as a closed one does; a READY plan keeps them', async () => {
  for (const [state, stays] of [['closed', false], ['aside', false], ['superseded', false], ['ready', true]]) {
    const plans = [{ id: PLAN, state: 'draft', level: { level: 'micro' }, unmet: [], decided: [], open: [] }];
    const w = world({ plans });
    await say(w, 's1', [SAID]);
    await keep(w, 's1', { kept: [`${SAID} [m1]`] });
    plans[0].state = state;
    await handoff.handlers.start(startEvent('s2'), w.io());
    const note = await noteShown(w, 's2');
    assert.deepEqual([note.includes(`k1 ${SAID}`), note.includes(`dropped: ${SAID} (its plan ${PLAN} ended`)], [stays, !stays], `${state}: ${note}`);
  }
});
