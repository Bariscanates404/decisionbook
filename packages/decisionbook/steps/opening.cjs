// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What core/agreement judges a message by that agrees to a plan of its own: whether the plan being opened is its first, and the files
// the message names for change.
const { paths: { join }, said: { letterRuns } } = require('@atlasbound/kit');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { isAfter } = require('../base/time.cjs');
const { requestAgreement, requestJudged } = require('../core/agreement.cjs');
const { isMade } = require('../core/prompts.cjs');
const { sessionRows, promptsOf } = require('./here.cjs');
const { heldAsRead } = require('./held.cjs');
const { trackedNow } = require('./changed.cjs');
const { wordsApart, bareWords } = require('./area.cjs');
const store = require('./store.cjs');

const LISTED = ['and', 've', 'ile', 'と', 'や', '&', '']; // what may stand between the files of one list
const holdsNoWord = (word) => letterRuns(word).every((run) => Number.isFinite(Number(run)));

/** A word of a message as the file it names: a path as it stands, or a name that one tracked file has -> { word, file } (file: null where
 * it names none or several), or { word } for a word that reads as no file. */
function readAsFile(word, tracked) {
  const having = (name) => tracked.filter((key) => key.split('/').at(-1) === name);
  const [bare] = having(word).length ? [word] : bareWords([word]);
  if (!bare || holdsNoWord(bare)) return { word };
  const path = join('', bare);
  if (tracked.includes(path) || path?.includes('/')) return { word, file: path };
  const same = having(path);
  return { word, file: same.length === 1 ? same[0] : null };
}
/** The files a message names for change. `isClear`: each word that reads as a file is one, and they stand in one list ("a.js and b.js"); in
 * "a.js the way b.js does it" the product cannot tell in which sense a file is named. -> { files, isClear } */
function filesAsked(text, tracked) {
  const words = wordsApart(text).map((word) => readAsFile(word, tracked));
  const isNaming = (one) => one.file !== undefined;
  const list = words.some(isNaming) ? words.slice(words.findIndex(isNaming), words.findLastIndex(isNaming) + 1) : [];
  return { files: list.map((one) => one.file).filter(Boolean), isClear: list.every((one) => one.file || LISTED.includes(one.word)) };
}

const COMPLETES = ['check', 'research', 'pointer', 'item', 'assumption', 'later']; // what a `new` may have left out: no file, no question
/** Whether this `add` completes the plan its `new` just made (`made`: that new's row in the session's `rows`): no turn ended since,
 * nothing was recorded since, and beside the yes it brings only what COMPLETES names. */
function isCompleting({ filed, plan }, rows, made) {
  const isSame = !rows.slice(rows.indexOf(made)).some((row) => row.t === ROW.turn) && !filed.rows.some((row) => isAfter(row.at, made.at));
  return isSame && plan.rows.slice(filed.rows.length).every((row) => COMPLETES.includes(row.t));
}
/** What the newest of the person's prompts (`heard`) may open by itself, or null: { isFirst: `write` makes the first plan of this
 * session since it, or completes that one, and no plan here, set aside or closed ones too, holds a yes given with
 * it; named: the files it names }. */
async function openingOf(io, heard, write) {
  if (!requestAgreement(heard).opens) return null;
  const message = heard.at(-1);
  const rows = sessionRows(io, io.session);
  const made = rows.filter((row) => isMade(row) && isAfter(row.at, message.at));
  const isFirst = write.fresh ? !made.length : made.length === 1 && made[0].id === write.id && isCompleting(write, rows, made[0]);
  const isUsed = store.plansOf(io).views.some((view) => view.confirms.includes(message.at));
  const text = message.said.map(([sentence]) => sentence).join(' ');
  return { isFirst: isFirst && !isUsed, named: filesAsked(text, await trackedNow(io)) };
}

/** Why the agreement in the person's request, an approval or a word to begin, is no yes to the new plan `write` holds, for the reply that
 * asks for one; null: no new plan, no such agreement, or one that covers it. */
async function approvalLeft(io, write) {
  const heard = write.fresh ? promptsOf(io) : null;
  const { opens, missed } = requestAgreement(heard);
  if (!opens) return missed;
  return requestJudged(heldAsRead(io, write), { ...store.bookConfig(io), heard, opening: await openingOf(io, heard, write) }).beyond;
}

module.exports = { openingOf, approvalLeft };
