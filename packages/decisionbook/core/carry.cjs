// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What crosses /clear beside the plan itself, as a plan's development method carries it: the shapes its task names (each a line
// of the person's own words, committed with the plan, so a teammate's session gets them too) and the person's task as they wrote it
// (kept in their home at READY, never in the repository). A new session gets both at its start in one frame of data, in its own budget.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, SHOWN: { carry: shown } } = require('../contracts/codes.cjs');
const { says: { carry: { bytes: CARRY_BYTES } } } = require('../contracts/bounds.json');
const { boundedLines } = require('./text/budget.cjs');

/** Whether a shape's text stands word for word (white space aside) in a message the person typed (`heard`: the prompt rows read, each
 * its kept sentences) or in what the product itself read at the shape's source (`read`: { text } | { unread } | null). */
function shapeQuoted(text, heard, read) {
  const [shape, ...said] = [text, ...(heard ?? []).map((row) => (row.said ?? []).map(([one]) => one).join(' ')), read?.text]
    .map((one) => String(one ?? '').replace(/\s+/gu, ' ').trim());
  return shape !== '' && said.some((one) => one.includes(shape));
}

/** The frame a session's start gives of what the plan's method carries (`carry`: its words, contracts/method), within its own bytes:
 * the shapes the plan holds, the task the person wrote and the issue the product read for it (`kept`: the home's, steps/carry); none
 * carried or none kept: no line. A cut list says where the rest is. */
function carryLines(view, kept, carry) {
  const shapes = carry.includes('shapes') ? view.shapes.map((one) => filled(WORDS.carryShape, { text: shown.shape(one.text),
    why: shown.why(one.why) })) : [];
  const told = carry.includes('task') && kept ? [...kept.task.map((text) => filled(WORDS.carryTask, { text: shown.task(text) })),
    ...(kept.issue ? [filled(WORDS.carryIssue, { text: shown.task(kept.issue) })] : [])] : [];
  if (!shapes.length && !told.length) return [];
  const list = [...told, ...(shapes.length ? [WORDS.carryShapes, ...shapes] : [])];
  return boundedLines({ head: [WORDS.carryHead], list, tail: [WORDS.carryEnd], max: CARRY_BYTES,
    more: filled(WORDS.carryMore, { id: view.id }) });
}

module.exports = { shapeQuoted, carryLines };
