// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The files DecisionBook keeps in the person's home, as rows: where one lies and the names kept per session or plan (contracts/home.json),
// its lines as read, one line as a row of this version or none, and a row as written.
const { paths: { hereKey }, hash: { sha256 } } = require('@atlasbound/kit');
const { bound: { jsonOrNull } } = require('../contracts/shapes.cjs');
const { version: VERSION, folder: FOLDER, hashed: HASHED, perId: PER_ID } = require('../contracts/home.json');

const HEX = '0123456789abcdef';

/** The key of `names` in this repository's home folder (none: the folder itself). */
const bookHomeKey = (io, ...names) => hereKey(io.root, FOLDER, ...names);
/** The names of this repository's home folder; no home: none. */
const homeNames = (io) => (io.home ? io.home.list(bookHomeKey(io)) || [] : []);
/** The file kept per session or plan, by its kind in contracts/home.json `perId`: fileFor.session(session), .start(session), .close(id). */
const fileFor = Object.fromEntries(Object.entries(PER_ID)
  .map(([kind, { prefix, suffix }]) => [kind, (id) => `${prefix}${sha256(String(id)).slice(0, HASHED)}${suffix}`]));
/** Whether `name` is a session's file: its prefix, HASHED lowercase hex, its suffix. */
function isSessionName(name) {
  const { prefix, suffix } = PER_ID.session;
  const hashed = name.slice(prefix.length, name.length - suffix.length);
  return name.startsWith(prefix) && name.endsWith(suffix) && hashed.length === HASHED && [...hashed].every((char) => HEX.includes(char));
}
/** The endings of the files kept here: a file of another ending (a lock) holds no rows. */
const ENDINGS = [...new Set(Object.values(PER_ID).map(({ suffix }) => suffix))];

/** The lines of home file `name` (`bound`: the newest bytes only, where a reader says so; its first line may then be cut). */
function homeLines(io, name, bound = {}) {
  const text = io.home && io.home.readText(bookHomeKey(io, name), { noLink: true, ...bound });
  return text ? text.split('\n') : [];
}
/** One line as a row of this version, else null: torn, no JSON row, another version or none (nothing older is migrated). */
function homeRow(line) {
  const row = jsonOrNull(line);
  return row?.v === VERSION ? row : null;
}
/** `row` as one line of a home file, stamped with this version first. */
const homeLine = (row) => `${JSON.stringify({ v: VERSION, ...row })}\n`;

module.exports = { bookHomeKey, homeNames, fileFor, isSessionName, ENDINGS, homeLines, homeRow, homeLine, VERSION };
