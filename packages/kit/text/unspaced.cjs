// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE one owner of the scripts written without spaces between words (Japanese, Chinese, Thai): a space beside one says
// nothing, a run of one is cut into words by the platform's own dictionary, and a full-width form reads as the plain one.
const SCRIPTS = [['\u0e00', '\u0e7f'], // Thai
  ['々', '〇'], ['ぁ', 'ヿ'], ['ｦ', 'ﾟ'], ['\u3400', '\u9fff'], ['\uf900', '\ufaff'], ['\u{20000}', '\u{3ffff}']]; // kana and Han
const SPACED = `(?:(?![${SCRIPTS.map((range) => range.join('-')).join('')}])[\\p{L}\\p{N}])`; // a letter or digit of any other script
const inRanges = (ranges) => (char) => ranges.some(([from, to]) => char >= from && char <= to);
const isLetter = inRanges(SCRIPTS);
const isWide = inRanges([['！', '～']]);
const WIDE_AT = '！'.charCodeAt(0) - '!'.charCodeAt(0); // how far a full-width form stands after its plain one
const isHiragana = inRanges([['ぁ', 'ゟ']]);
/** Whether a space beside `char` says nothing: an unspaced letter, or a mark of theirs (。「」・，：（）). */
const isLoose = inRanges([...SCRIPTS, ['、', '〿'], ['！', '／'], ['：', '＠'], ['｛', '･']]);

/** `text` with no space beside an unspaced letter or mark, whether one was typed there or not. */
function tight(text) {
  const chars = [...text];
  const loose = chars.map(isLoose);
  return loose.includes(true) ? chars.filter((char, i) => char.trim() || !(loose[i - 1] || loose[i + 1])).join('') : text;
}
/** Full-width letters, digits and marks as their plain form, one for one: `１００（件）` is `100(件)`. */
const halfWidth = (text) => [...text].map((char) => (isWide(char) ? String.fromCharCode(char.charCodeAt(0) - WIDE_AT) : char)).join('');
/** `text` up to its last whole word: before its last space, or after its last unspaced letter or mark; whole where it has neither. */
function cutBack(text) {
  const chars = [...text.toWellFormed()]; // a letter of two halves cut between them is none
  const at = chars.findLastIndex((char) => !char.trim() || isLoose(char));
  return chars.slice(0, (at >= 0 && chars[at].trim() ? at + 1 : Math.max(at, 0)) || chars.length).join('').trimEnd();
}
/** How long a text reads: an unspaced letter says what about two others do. */
const lengthRead = (text) => text.length + [...text].filter(isLetter).length;
/** How much a word says on its own: its length read; hiragana alone is an ending or a particle and says nothing. */
const weightOf = (word) => ([...word].every(isHiragana) ? 0 : lengthRead(word));
/** A run of letters as its words: the run itself where no letter of it is unspaced. */
const dictionaryWords = (run) => ([...run].some(isLetter)
  ? [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(run)].map((one) => one.segment) : [run]);

module.exports = { SPACED, isHiragana, isLoose, tight, halfWidth, cutBack, lengthRead, weightOf, dictionaryWords };
