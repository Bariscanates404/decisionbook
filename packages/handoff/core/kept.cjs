// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE: a kept line against what moved since it was kept. Each carries the commits made since (`ago`, counted by steps/facts); a line
// kept under a plan that has ended since (closed, set aside, superseded) leaves for the dropped list with that reason, so no note says
// an ended plan's line as current and a handoff of the next plan starts from the lines of plans still open.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { BOUNDS } = require('../contracts/shapes.cjs');
const WORDS = require('../contracts/words.json');

const ENDED = ['closed', 'aside', 'superseded']; // a plan's states (DecisionBook's) after which its work no longer stands open

/** The branch's open plan a line is kept under, as DecisionBook names it: the READY one, else the newest draft; none: undefined. */
function openPlanOf(plans) {
  const here = plans ?? [];
  return (here.find((p) => p.state === 'ready') ?? here.filter((p) => p.state === 'draft').at(-1))?.id;
}

/** The note's kept lines as they stand now. `plans`: the branch's plans (null: not read, nothing moves); `agos`: per kept line the
 * commits made since it was kept, null where not known; `at`: now. -> the note with its kept and dropped lines */
function keptNow(note, { plans, agos, at }) {
  const ended = new Set((plans ?? []).filter((p) => ENDED.includes(p.state)).map((p) => p.id));
  const stays = (line) => !ended.has(line.plan);
  const gone = note.kept.filter((line) => !stays(line))
    .map((line) => ({ text: line.text, at, why: filled(WORDS.planEnded, { plan: line.plan }) }));
  const kept = note.kept.map((line, i) => ({ ...line, ago: agos[i] ?? undefined })).filter(stays);
  return { ...note, kept, dropped: [...note.dropped, ...gone].slice(-BOUNDS.dropped) };
}

module.exports = { openPlanOf, keptNow };
