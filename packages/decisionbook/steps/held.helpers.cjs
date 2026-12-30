// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/held's helper module: the web a write is told, over its own plan as a reader hands it and everything else read once.
const { orRefused } = require('../base/refusal.cjs');
const store = require('./store.cjs');

/** What a write's web is told from beside its own plan, read once: the policy, every other plan file here folded (one that does not
 * read keeps its refusal; a new's own id is no file of its own yet), the readers of what was read here and what they say of those. */
function aroundRead(io, write) {
  const policy = store.readPolicy(io);
  const listed = store.planIds(io);
  const others = new Map(listed.filter((id) => write.fresh || id !== write.id)
    .map((id) => [id, orRefused(() => ({ view: store.readPlan(io, id) }), (refusal) => ({ refusal }))]));
  const receiptsOf = store.receiptsBy(io);
  return { policy, listed, others, receiptsOf, receipts: receiptsOf([...others.values()].flatMap((one) => (one.view ? [one.view] : []))) };
}
/** The web over the plans here, in the folder's order: this write's plan as `own` tells it (a new's after the others), every other as
 * read once; `own` null: the folder alone. `asked`: the standards asked of a plan (steps/ready). */
function webWith(io, write, own, asked) {
  write.around ??= aroundRead(io, write);
  const { policy, listed, others, receiptsOf, receipts } = write.around;
  const ids = own && write.fresh && !listed.includes(write.id) ? [...listed, write.id] : listed;
  const { views, refused } = store.plansRead(ids, (id) => {
    if (own && id === write.id) return own();
    const { view, refusal } = others.get(id);
    if (refusal) throw refusal;
    return view;
  });
  const plans = { views: views.map((view) => store.onItsBranch(view, write.branches)), refused };
  const mine = own ? plans.views.filter((view) => view.id === write.id) : [];
  return store.webOver(plans, policy, { ...receipts, ...receiptsOf(mine) }, asked);
}

module.exports = { webWith };
