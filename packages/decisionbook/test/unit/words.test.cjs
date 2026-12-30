// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// How two texts are compared: as their words, never as the characters that happen to stand in them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sameWords, namesId, mentions, numbersIn, sameName, wordCut, asciiFolded, promptWords, wordCount } = require('../../base/words.cjs');
const { isTaskPrompt } = require('../../core/prompts.cjs');
const { asksLeave } = require('../../core/text/refused.cjs');
const { namedFiles } = require('../../steps/area.cjs');

const misread = (table, read) => table.filter(([a, b, want]) => read(a, b) !== want).map(([a, b]) => `${a} | ${b}`);

test('two texts are the same words whatever their case and punctuation, and two texts of no word are compared as they are', () => {
  assert.deepEqual(misread([['50 rows', '50 Rows!', true], ['Fifty rows', 'fifty, rows', true], ['50 rows', '500 rows', false], ['a b', 'ab', false],
    ['\u{1F44D}', '\u{1F44E}', false], ['!!!', '???', false], ['\u{1F44D}', ' \u{1F44D} ', true], ['', 'x', false], ['null', '!', false]], sameWords), []);
});

test('a text names an id only whole: a longer word that begins like it is another word, a word of another script is none of it', () => {
  assert.deepEqual(misread([['test("contract ct-price.amount", run)', 'ct-price.amount', true], ['const idle = true;', 'id', false],
    ['the ids of all', 'id', false], ['row.id === 3', 'id', true], ['', 'id', false],
    ['event.refundedが返る', 'event.refunded', true], ['Event_Refunded', 'event.refunded', true]], namesId), []);
});

test('a question asks leave for a planned file only where it names that very file', () => {
  assert.deepEqual(misread([['May I edit src/a.js?', 'src/a.js', true], ['may I edit src/a.json?', 'src/a.js', false], ['may I edit "src/a.js".', 'src/a.js', true],
    ['which colour has src/a.js?', 'src/a.js', false]], asksLeave), []);
});

test('only a question about the AI\'s own leave to edit that file asks leave; one on the product\'s permissions is asked', () => {
  const asks = ['May I change src/a.js?', 'Do I have your permission to edit `src/a.js`?', 'Am I allowed to update "src/a.js"?', 'Is it OK if I modify src/a.js now?',
    'src/a.js dosyasını değiştirebilir miyim?', 'src/a.js dosyasını düzenleyebilir miyim?'];
  const forks = ['Should src/a.js tell a viewer that they have no permission to export, or say nothing?', 'Is it ok to show a negative total in src/a.js?',
    'The rounding in src/a.js may increase a total by a cent: old or new total?', 'Do you allow guests to comment in src/a.js, or only members?',
    'What should src/a.js say when a guest asks "May I export this?"', 'Should src/a.js show "I have permission" or "Access granted"?',
    'Which of these in src/a.js may I assume is the default role?', 'src/a.js: müşteri \'rolümü değiştirebilir miyim\' diye sorunca talep kime gitsin?', '管理者がsrc/a.jsを変更してもいいですか？'];
  assert.deepEqual([...asks, ...forks].filter((text) => asksLeave(text, 'src/a.js')), asks);
});

test('a script without spaces is read by its words: an id beside it, a name with さん, a cut, a search, the length of a task', () => {
  assert.deepEqual(misread([['src/料金.jsを直す', '料金.js', true], ['#42を直す', '#42', true], ['#420を直す', '#42', false], ['q10は', 'q1', false]], mentions), []);
  assert.deepEqual(misread([['田中さん', '田中', true], ['田中', '田中山', false], ['Emma', 'emma ', true], ['Emma', 'Emma Stone', false]], sameName), []);
  assert.deepEqual([sameWords('上限は１００件', '上限は、100件。'), ...['他に選択肢はありません', '特になし', 'none of it, none'].map(wordCount)], [true, 4, 2, 3]);
  assert.deepEqual([wordCut('OK 上限は百件です', 9), wordCut('OK then go on', 9), asciiFolded('ＣＳＶ')], ['OK 上限は百件~', 'OK then~', 'csv']);
  assert.deepEqual(promptWords('エクスポートの上限を付けてください', 4), ['エクスポート', '上限', '付け']);
  const io = { root: '/r', fs: { exists: (key) => ['src/a.js', 'src/料金.js'].includes(key), list: () => null } };
  assert.deepEqual(namedFiles(io, 'src/a.js、「src/料金.js」を直す'), ['src/a.js', 'src/料金.js']);
  assert.deepEqual(misread([['エクスポートに上限を付けて', null, true], ['はい、お願いします。', null, false], ['それでOKです', null, false]], isTaskPrompt), []);
});

test('the numbers a text sets are read as written, never the digits of a name, a place or a path', () => {
  const texts = ['set it to 0 on cancel', '10.08 (was 10.07)', '税率8%を使う', 'up to $5, 30s', '/v1/cancel for Q4 and AC-1', 'src/a.js:12 at 10:30', 'x2 #3 step-4', 'no number'];
  assert.deepEqual(texts.map(numbersIn), [['0'], ['10.08', '10.07'], ['8'], ['5', '30'], [], ['10'], [], []]);
});
