// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The open items (steps/touch openItems) as every reader says them, in the same words: the plan files not read whole (unknown, never
// absent), the trust list where it does not read, then each built plan whose decision lost a conflict after it edited.
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, SHOWN: { open: shown } } = require('../../contracts/codes.cjs');
const { says: { unread: { files: FILES_SHOWN } } } = require('../../contracts/bounds.json');

const NONE = { unread: [], trust: [], lost: [] };
/** The first files of a list and how many more. */
const leadingFiles = (files) => `${files.slice(0, FILES_SHOWN).join(', ')}${files.length > FILES_SHOWN
  ? filled(WORDS.moreOfThem, { n: files.length - FILES_SHOWN }) : ''}`;
/** THE refusal of a plan file (`file`, or its `line`) that does not read, its detail the one sentence all say: by `way`, what to do. */
const planUnread = (way, slots) => fail(slots.code, filled(WORDS.unread.said, { ...slots, way: filled(WORDS.unread[way], slots),
  at: slots.line ? `${slots.file}:${slots.line}` : slots.file }));
/** The plan files of which nothing reads that can be this work's (`ours`: steps/store): they hold a new plan and an edit, no other does. */
const unreadOurs = (unread) => unread.filter((one) => one.ours && !one.line);
// a teammate's plan's item (`author`: steps/touch) says who clears it, never the record to write here
const lostLine = (l) => filled(`${WORDS.lostAfter} ${l.author ? WORDS.lostTheirs : WORDS.lostMine}`, { ...l,
  files: shown.files(l.files.join(', ')), value: shown.value(String(l.value)), now: shown.value(String(l.now)),
  author: shown.author(l.author ?? '') });
/** `ids`: the plans a reader is about (none given: every plan's); a file not read is every reader's (what it holds is not known). */
const openLines = ({ unread, trust, lost }, ids = null) => [...unread.map((one) => one.why), ...trust,
  ...lost.filter((l) => !ids || ids.includes(l.plan)).map(lostLine)];

module.exports = { NONE, lostLine, leadingFiles, planUnread, unreadOurs, openLines };
