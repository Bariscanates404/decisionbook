// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The plan pack's lines: the decisions that bind the area, each plan's under where it came from, the assumptions no person confirmed,
// how the area is checked, its files, what was not found; then the level, what READY needs there, and the two calls to fill and send.
const { text: { lines: { filled, counted } } } = require('@atlasbound/kit');
const { WORDS, SHOWN: { pack: shown } } = require('../../contracts/codes.cjs');
const { RUBRIC, UNCHANGING_KIND } = require('../../contracts/rubric.cjs');
const { dayHere } = require('../../base/time.cjs');
const { RAISERS } = require('../level.cjs');
const { draftedCall, addCall, showCall, shapesLine, replaceLine } = require('./calls.cjs');
const { whoseOf, agedOf, lineAs } = require('./records.cjs');

const RAISED_BY = `${RAISERS.slice(0, -1).join(', ')}${WORDS.orWord}${RAISERS.at(-1)}`;

/** A decision in the pack (records lineAs), its day said where its plan's line does not say it. */
const PACK_DECISION = {
  head: (d) => shown.key(d.key),
  line: (d) => `${shown.key(d.key)} = ${shown.value(d.value)} (${whoseOf(d)}${agedOf(d, dayHere(d.from.at))})`,
};
const sourceLine = ({ id, at, picked }) => filled(WORDS.packSource, { id, day: dayHere(at), picked: shown.picked(picked),
  call: showCall(id, 'decisions') });
/** The decisions shown, each plan's under the line of its id, day, why the walk picked it and the call that shows it whole; where the rest
 * are when some were cut (`more`: the work's first file); how a person replaces one. */
function decidedLines(decisions, more) {
  const rest = more ? [filled(WORDS.packMore, { file: shown.more(more) })] : [];
  if (!decisions.length) return rest;
  const rows = decisions.flatMap((d, i) => [...(d.from.id === decisions[i - 1]?.from.id ? [] : [sourceLine(d.from)]),
    `- ${lineAs(d, PACK_DECISION)}`]);
  return [WORDS.packDecided, ...rows, ...rest, `${replaceLine(WORDS.packRef)} ${WORDS.packRefAt}`];
}

function checkedLine(checks) {
  const commands = checks.map(([command, plans]) => `\`${command}\` (${counted(plans, WORDS.planUnit)})`);
  return `${WORDS.packChecked} ${shown.commands(commands.join(', '))}`;
}

function areaFilesLine(files) {
  const held = files.map(([file, plans]) => `${file} (${plans})`);
  return `${WORDS.packFiles} ${shown.held(held.join(', '))}`;
}

/** What the area's earlier plans hold, then what was not found; each list comes already cut to what the pack's budget leaves. */
function areaLines({ decisions, more, assumed, checks, files, absent }) {
  return [...decidedLines(decisions, more),
    ...assumed.map((a) => filled(WORDS.packAssumed, { text: shown.text(a.text), id: a.id })),
    ...(checks.length ? [checkedLine(checks)] : []),
    ...(files.length ? [areaFilesLine(files)] : []), ...absent];
}

/** The rubric rows a blank plan at a level asks for, each with its count where it asks more than one. */
function needsOf({ rows, level }) {
  const countOf = (id) => RUBRIC.find((row) => row.id === id).floor[level];
  return rows.map((id) => (countOf(id) > 1 ? `${id} ${countOf(id)}` : id)).join(', ');
}

/** The level line, the small form in one line beside a higher layout where one may still be taken, what to do (`first`: where another
 * package sends the research before this pack), the shapes of the blanks, then the `new` and the person's `add` as fill-in JSON. */
function levelLines(judged, first, session) {
  const { level, signals, fill, small } = judged;
  const layouts = [{ rows: fill.rows, level }, ...(small ? [{ rows: small.rows, level: 'micro' }] : [])];
  const [needs, smallNeeds] = layouts.map(needsOf);
  const slots = {
    level: WORDS.levels[level],
    from: judged.named ? WORDS.packFrom.files : WORDS.packFrom.unnamed, // the files the prompt names, or the layout where it names none
    signals: signals.length ? `: ${shown.signals(signals.join(', '))}` : '',
    needs,
  };
  // beside the files a prompt names, a small form means one thing: a price path, in a plan that changes no amount
  const smallLine = small ? [filled(judged.named ? WORDS.packUnchanging : WORDS.packSmall,
    { raisers: RAISED_BY, kind: UNCHANGING_KIND, needs: smallNeeds })] : [];
  // the success row's amend is the head's own fields in a new
  const head = Object.assign({ title: '', why: '' }, ...fill.ai.filter((r) => r.t === 'amend'), { level });
  delete head.t;
  const records = fill.ai.filter((r) => r.t !== 'amend');
  const shapes = shapesLine([{ t: 'plan', ...head }, ...fill.ai, ...fill.person]);
  return [filled(WORDS.packLevel, slots), ...smallLine, filled(WORDS.packCalls, { first: first ? filled(WORDS.packThen, { first }) : '' }),
    WORDS.packStated, ...[shapes].filter(Boolean), draftedCall('new', { ...head, records }, session),
    addCall('<id>', fill.person, session)];
}

module.exports = { areaLines, levelLines };
