// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE states a plan is in, read through these names alone. Its `stage` is what its own records say (core/fold): draft, ready, closed
// or aside. Its `state` is where that puts it among every plan here (core/web): a READY one behind a newer of its branch is parked, one a
// later plan replaces is superseded, one closed whose record no commit holds yet is unsealed while no READY plan of its branch took the
// work over (steps/closing says which wait), any other stands as its records say.
const PLAN = Object.freeze({ draft: 'draft', ready: 'ready', parked: 'parked', unsealed: 'unsealed', closed: 'closed', aside: 'aside',
  superseded: 'superseded' });
const isOneOf = (field, ...states) => (plan) => states.includes(plan[field]);

// among the plans here
const isDraft = isOneOf('state', PLAN.draft);
const isReady = isOneOf('state', PLAN.ready); // its branch's READY plan: one at most
const isUnsealed = isOneOf('state', PLAN.unsealed); // the work goes on under it, and the next close takes the place of this one
const isBuilding = isOneOf('state', PLAN.ready, PLAN.unsealed); // the work is built under it
const isMadeReady = isOneOf('state', PLAN.ready, PLAN.parked, PLAN.unsealed); // the same, one behind a newer of its branch too
const isAtWork = isOneOf('state', PLAN.draft, PLAN.ready, PLAN.unsealed); // what a message of the person may still decide for
const isClosed = isOneOf('state', PLAN.closed, PLAN.unsealed);
const isDone = isOneOf('state', PLAN.closed); // closed, and no work goes on under it
const isAside = isOneOf('state', PLAN.aside);
const isGone = isOneOf('state', PLAN.aside, PLAN.superseded); // no work goes on under it, and none shipped
const isBuilt = isOneOf('state', PLAN.ready, PLAN.parked, PLAN.unsealed, PLAN.closed); // its decisions govern the files it names
/** Whether a plan of this state is open: a draft, READY, READY and parked behind a newer one of its branch, or unsealed. */
const isOpenState = (state) => [PLAN.draft, PLAN.ready, PLAN.parked, PLAN.unsealed].includes(state);

// by its own records alone, wherever the others stand
const isDraftFiled = isOneOf('stage', PLAN.draft);
const isClosedFiled = isOneOf('stage', PLAN.closed);
const isAsideFiled = isOneOf('stage', PLAN.aside);
const isOpenFiled = isOneOf('stage', PLAN.draft, PLAN.ready);
const isBuiltFiled = isOneOf('stage', PLAN.ready, PLAN.closed);

module.exports = { PLAN, isDraft, isReady, isUnsealed, isBuilding, isMadeReady, isAtWork, isClosed, isDone, isAside, isGone, isBuilt,
  isOpenState, isDraftFiled, isClosedFiled, isAsideFiled, isOpenFiled, isBuiltFiled };
