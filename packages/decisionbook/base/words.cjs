// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. How DecisionBook reads and compares words: a whole mention, a name case aside, a `said` cut, a text in ASCII, its words, two
// texts alike, a prompt's words and its kept sentences.
const { text: { lines: { escapedRe, unmarked }, secrets: { scrub } }, said } = require('@atlasbound/kit');

const TOKEN = `(?:${said.SPACED}|[_-])`; // an id's characters, of any script that sets its words apart (`#42を` names `#42`)
// Whole: no id character beside it, nor a `.` joining it to one, so `#142`, `1.42`, `<id>-2` are not `42`, `<id>`.
const mentions = (text, word) => new RegExp(`(?<!${TOKEN}|${TOKEN}\\.)${escapedRe(word)}(?!${TOKEN}|\\.${TOKEN})`, 'u').test(text);
const sameName = (...names) => new Set(names.map((name) => said.plainName(String(name)).toLowerCase())).size === 1; // case and さん aside
/** `said` as stored: whole, or cut back to its last whole word under `max` characters and marked `~` (kit's clip mark). */
const wordCut = (words, max) => (words.length <= max ? words : `${said.cutBack(words.slice(0, max - 1))}~`);
// a text with each letter of a mark in its plain ASCII form (ç c, ử u, ß ss): a plan id and a search read alike; PLAIN: no mark to take off
const PLAIN = { đ: 'd', ð: 'd', ħ: 'h', ı: 'i', ŀ: 'l', ł: 'l', ŉ: 'n', ø: 'o', ŧ: 't', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' };
const asciiFolded = (text) => unmarked(said.halfWidth(String(text)).toLowerCase()).replace(/[^\p{ASCII}]/gu, (c) => PLAIN[c] ?? c);
const plainRuns = (text) => said.halfWidth(String(text)).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const letterWords = (text) => plainRuns(text).flatMap(said.dictionaryWords);
const wordSet = (text) => new Set(letterWords(text));
// its words counted, each once; an unspaced script's by its length, so no dictionary moves a READY
const wordCount = (text) => new Set(plainRuns(text)).size + Math.floor((said.lengthRead(text) - text.length) / 3);
// a text's words in order, or the text itself where it holds none (an emoji): what two texts are the same by
const comparedAs = (text) => letterWords(text).join(' ') || String(text).trim();
const asciiWords = (text) => ` ${String(text).toLowerCase().replace(/[^a-z0-9]+/gu, ' ')} `;
/** Whether `text` names the id `id` whole, case and punctuation aside, beside words of any script: `idle` does not name `id`. */
const namesId = (text, id) => asciiWords(text).includes(asciiWords(id));
const sameWords = (a, b) => comparedAs(a) === comparedAs(b); // the same words in order, case and punctuation aside: one value said twice
const jaccard = (x, y, shared = [...x].filter((w) => y.has(w)).length) => (shared ? shared / (x.size + y.size - shared) : 0);
const alike = (a, b, min) => jaccard(wordSet(a), wordSet(b)) >= min;
/** A prompt's words of `min` letters or more, each once (no stop list of one human language: shorter words say nothing on their own). */
const promptWords = (text, min) => [...wordSet(text)].filter((word) => said.weightOf(word) >= min);
/** A prompt's sentences as its row keeps them in the person's home (kit's, secrets screened): [text, head, lead, gap], ends left off. */
const keptSaid = (text) => said.sentencesOf(scrub(text))
  .map(({ text: words, head, lead, gap }) => [words, head, lead, gap].slice(0, (gap !== undefined && 4) || (lead ? 3 : 1 + Boolean(head))));

module.exports = { mentions, sameName, wordCut, asciiFolded, wordCount, namesId, sameWords, alike, promptWords, keptSaid };
