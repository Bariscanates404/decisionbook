// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. How DecisionBook reads and compares words: a whole mention, a name case aside, a `said` cut, a text in ASCII, its words, two
// texts alike, a prompt's words and its kept sentences.
const { text: { lines: { escapedRe, unmarked }, secrets: { scrub } }, said: { sentencesOf } } = require('@atlasbound/kit');

const TOKEN = '[\\p{L}\\p{N}_-]'; // an id's characters, of any script
// Whole: no id character beside it, nor a `.` joining it to one, so `#142`, `1.42`, `<id>-2` are not `42`, `<id>`.
const mentions = (text, word) => new RegExp(`(?<!${TOKEN}|${TOKEN}\\.)${escapedRe(word)}(?!${TOKEN}|\\.${TOKEN})`, 'u').test(text);
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); // one person's name, case aside
/** `said` as stored: whole, or cut back to its last whole word under `max` characters and marked `~` (kit's clip mark). */
const wordCut = (said, max, head = said.slice(0, max - 1)) => (said.length <= max ? said
  : `${head.slice(0, Math.max(head.search(/\s\S*$/u), 0) || head.length).trimEnd()}~`);
// a text with each letter of a mark in its plain ASCII form (ç c, ử u, ß ss): a plan id and a search read alike; PLAIN: no mark to take off
const PLAIN = { đ: 'd', ð: 'd', ħ: 'h', ı: 'i', ŀ: 'l', ł: 'l', ŉ: 'n', ø: 'o', ŧ: 't', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' };
const asciiFolded = (text) => unmarked(String(text).toLowerCase()).replace(/[^\p{ASCII}]/gu, (c) => PLAIN[c] ?? c);
const wordSet = (text) => new Set(String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
// the same words in the same order, whatever the case and the punctuation between them: one value said twice
const sameWords = (a, b) => `${String(a).toLowerCase().match(/[\p{L}\p{N}]+/gu)}` === `${String(b).toLowerCase().match(/[\p{L}\p{N}]+/gu)}`;
const jaccard = (x, y, shared = [...x].filter((w) => y.has(w)).length) => (shared ? shared / (x.size + y.size - shared) : 0);
const alike = (a, b, min) => jaccard(wordSet(a), wordSet(b)) >= min;
/** A prompt's words of `min` letters or more, each once (no stop list of one human language: shorter words say nothing on their own). */
const promptWords = (text, min) => [...new Set(String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u)
  .filter((word) => [...word].length >= min))];
/** A prompt's sentences as its row keeps them in the person's home (kit's, after the secret screen): [text, head, lead], ends left off. */
const keptSaid = (text) => sentencesOf(scrub(text))
  .map(({ text: words, head, lead }) => [words, head, lead].slice(0, lead ? 3 : 1 + Boolean(head)));

module.exports = { mentions, sameName, wordCut, asciiFolded, wordSet, sameWords, alike, promptWords, keptSaid };
