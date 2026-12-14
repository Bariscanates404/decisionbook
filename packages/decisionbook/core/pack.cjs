// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE; the plan pack, what planning needs of the area's earlier plans in one text within its budget: the decisions that bind the area
// (active, the plans as the walk ranked them), the assumptions no person confirmed, how the area is checked, its files, what was not
// found, the level this task runs at with what READY needs there, the two calls. This module chooses and cuts; core/text/pack writes.
const { pack: PACK } = require('../contracts/bounds.json');
const { isAnswered, isLive } = require('../contracts/line.cjs');
const { byTime } = require('../base/time.cjs');
const { foldPlan, scopeOf } = require('./fold.cjs');
const { planLevel } = require('./level.cjs');
const { skeletonOf } = require('./skeleton.cjs');
const { areaLines, levelLines } = require('./text/pack.cjs');
const { unreadableLine } = require('./text/start.cjs');
const { refOf } = require('../contracts/shapes.cjs');

// replaced, revised, proposed: never; the plans in the walk's order (what the task names before a neighbour), each plan's newest first
const bindingOf = (views) => views.flatMap((v) => v.decisions.filter(isLive).sort((a, b) => byTime(b, a))
  .map((d) => ({ ...d, from: { id: v.id, at: v.at, picked: v.picked } })));
const assumedOf = (views) => views.flatMap((v) => v.assumptions.filter((a) => !a.q || !isAnswered(v, { q: a.q }))
  .map((a) => ({ ...a, id: v.id })))
  .sort((a, b) => byTime(b, a));

/** The level the gate's own rule gives a plan of these files (proposed as small, the lowest a plan may ask) and a blank plan's fill-in
 * there, from the same rubric rows (core/skeleton): core/level and core/ready, never a second rule. The level comes from the planned
 * paths, so a prompt naming no file is laid out as normal work, with the small form beside it. */
function levelNeeds({ files, danger = [], risk = null }) {
  const links = files.map((file) => ({ t: 'link', rel: 'plans', to: refOf('file', file) }));
  const judged = planLevel(foldPlan([{ id: 'pack', level: 'micro' }, ...links]), danger, risk);
  const unnamed = !files.length;
  const level = unnamed ? 'normal' : judged.level;
  const blankAt = (at) => skeletonOf(foldPlan([{ id: 'pack', level: at }]), at, { files, danger });
  const [fill, small] = (unnamed ? [level, 'micro'] : [level]).map(blankAt);
  return { level, signals: judged.signals, named: !unnamed, fill, small: small || null };
}

/** Each key with the count of lists holding it, most first; a tie keeps the first seen. */
const heldCounts = (lists) => [...lists.flatMap((list) => [...new Set(list)])
  .reduce((m, key) => m.set(key, (m.get(key) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);

/** The pack's lists, `cut` steps dropped: the files line first, then assumptions, then decisions from their ends; the two calls are never
 * cut. */
function listsOf({ views, first, checks, files, absent }, cut) {
  const decided = bindingOf(views);
  const shown = decided.slice(0, Math.max(PACK.decisions - Math.max(cut - 1 - PACK.assumptions, 0), 0));
  const assumed = assumedOf(views).slice(0, Math.max(PACK.assumptions - Math.max(cut - 1, 0), 0));
  const more = decided.length > shown.length && first ? first : null; // where the decisions not shown are
  return { lines: areaLines({ decisions: shown, more, assumed, checks, files: cut ? [] : files, absent }), refs: shown.map((d) => d.ref) };
}

/** The pack: `views` the area's earlier plans with `built` (none: a first task, the level line and calls only) and `picked`; `seeds` the
 * work's files; `named` the prompt's; `policy` as steps/store reads it (unreadable: the level is judged without it, and the pack says
 * so); `first` where research is sent first (none: ''); `absent` what was not found; `open` the open items' lines (the lists give way);
 * `session` whose drafts its calls name -> { text, refs, ids } (refs: `<id>/<key>`). */
function packOf({ views, seeds = [], named = [], policy, first, absent = [], open = [], session }) {
  const commands = views.map((v) => v.checks.map((c) => c.command).filter(Boolean));
  const paths = views.map((v) => [...scopeOf(v), ...v.built]);
  const [checks, files] = [[commands, PACK.checks], [paths, PACK.files]].map(([lists, most]) => heldCounts(lists).slice(0, most));
  const tail = [...levelLines(levelNeeds({ files: named, ...policy.config }), first, session),
    ...(policy.unreadable ? [unreadableLine(policy.unreadable)] : []), ...open];
  const fit = (cut) => {
    const { lines, refs } = listsOf({ views, first: seeds[0], checks, files, absent }, cut);
    const text = [...lines, ...tail].join('\n');
    return text.length <= PACK.budget || cut > PACK.decisions + PACK.assumptions ? { text, refs } : fit(cut + 1);
  };
  return { ...fit(0), ids: views.map((v) => v.id) };
}

module.exports = { packOf };
