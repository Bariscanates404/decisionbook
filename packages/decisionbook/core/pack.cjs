// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE; the plan pack, what planning needs of the area's earlier plans in one text within its budget: the decisions that bind the area
// (active, the plans as the walk ranked them), the assumptions no person confirmed, how the area is checked, its files, what was not
// found, the level this task runs at with what READY needs there, the two calls. This module chooses and cuts; core/text/pack writes.
const { pack: PACK } = require('../contracts/bounds.json');
const { UNCHANGING_KIND } = require('../contracts/rubric.cjs');
const { isLive, isSettled } = require('../contracts/line.cjs');
const { byTime } = require('../base/time.cjs');
const { foldPlan, scopeOf } = require('./fold.cjs');
const { planLevel } = require('./level.cjs');
const { unsettledChoices, choiceText } = require('./choices.cjs');
const { newForm } = require('./skeleton.cjs');
const { areaLines, levelLines } = require('./text/pack.cjs');
const { unreadableLine } = require('./text/start.cjs');
const { refOf } = require('../contracts/shapes.cjs');

// a person's, never replaced, revised or proposed; the plans in the walk's order (what the task names first), each newest first
const bindingOf = (views) => views.flatMap((v) => v.decisions.filter((d) => isLive(d) && isSettled(d)).sort((a, b) => byTime(b, a))
  .map((d) => ({ ...d, from: { id: v.id, at: v.at, picked: v.picked } })));
const assumedOf = (views) => views.flatMap((v) => unsettledChoices(v).map((one) => ({ text: choiceText(one), at: one.at, id: v.id })))
  .sort((a, b) => byTime(b, a));

/** The level the gate's own rule gives a plan of these files (proposed as small, the lowest a plan may ask) and the form of a new plan
 * there, from the same rubric rows (core/skeleton): core/level and core/ready, never a second rule. A prompt naming no file is laid out as
 * normal work. `small`: the small form beside a higher layout, where a plan of these files that changes nothing anyone sees may take it. */
function levelNeeds({ files, danger = [], risk = null }) {
  const links = files.map((file) => ({ t: 'link', rel: 'plans', to: refOf('file', file) }));
  const [judged, unchanging] = [null, UNCHANGING_KIND]
    .map((kind) => planLevel(foldPlan([{ id: 'pack', level: 'micro', kind }, ...links]), danger, risk));
  const level = files.length ? judged.level : 'normal';
  const isSmallToo = level !== 'micro' && unchanging.level === 'micro';
  return { level, signals: judged.signals, named: files.length > 0, form: newForm(level, { files, danger }),
    small: isSmallToo ? newForm('micro', { files, danger }) : null };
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
 * `session` whose drafts its calls name -> { text, level, refs, ids } (level: the one the work's named files give; refs: `<id>/<key>`). */
function packOf({ views, seeds = [], named = [], policy, first, absent = [], open = [], session }) {
  const commands = views.map((v) => v.checks.map((c) => c.command).filter(Boolean));
  const paths = views.map((v) => [...scopeOf(v), ...v.built]);
  const [checks, files] = [[commands, PACK.checks], [paths, PACK.files]].map(([lists, most]) => heldCounts(lists).slice(0, most));
  const judged = levelNeeds({ files: named, ...policy.config });
  const tail = [...levelLines(judged, first, session),
    ...(policy.unreadable ? [unreadableLine(policy.unreadable)] : []), ...open];
  const fit = (cut) => {
    const { lines, refs } = listsOf({ views, first: seeds[0], checks, files, absent }, cut);
    const text = [...lines, ...tail].join('\n');
    return text.length <= PACK.budget || cut > PACK.decisions + PACK.assumptions ? { text, refs } : fit(cut + 1);
  };
  return { ...fit(0), level: judged.level, ids: views.map((v) => v.id) };
}

module.exports = { packOf };
