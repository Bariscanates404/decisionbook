// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A person who writes in a script without spaces between words: their sentences, lists, speakers and words of intent are read as another
// language's are, whether a space was typed beside them or not, and what is kept is what they typed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { said: { sentencesOf, quotedAt, wholeOf, voicedBy, isAbout, intends, tokensOf, halfWidth, cutBack, plainName } } = require('@atlasbound/kit');

const foundAt = (words, message, units = sentencesOf(message)) => ({ units, place: quotedAt(words, units)[0] });
const typedKept = (words, message) => (({ units, place }) => (place ? wholeOf(units, place) : null))(foundAt(words, message));
const isTheirs = (words, message, who) => (({ units, place }) => voicedBy(units, place, who))(foundAt(words, message));
const ANSWER = 'はい。エクスポートではやめてください。';

test('sentences with no space between them are found with one or without, and kept as they were typed', () => {
  const rows = [[ANSWER, ANSWER], ['はい。 エクスポートではやめてください。', ANSWER], [ANSWER, 'はい。 エクスポートではやめてください。'],
    [ANSWER, 'はい。　エクスポートではやめてください。'], ['好的。导出不要超过一百条。', '好的。导出不要超过一百条。'], ['上限は100件です', '上限は 100 件です'],
    ['上限は100件(最大)です', '上限は１００件（最大）です'], ['「上限は100件です」', '上限は100件です'], ['いいですよ！！進めて', 'いいですよ！！進めて！'],
    ['ok。next one', 'OK。Next one'], ['「Cancel」だけにして', 'ボタンは「Save」「Cancel」だけにして'], ['Save', 'use 「Save」 button'], ['人々OK', '人々 OK'], ['𠮷OK', '𠮷 OK'],
    ['ราคา100', 'ราคา 100'], ['わかりました', '・・・わかりました。']];
  for (const [words, message] of rows) assert.equal(typedKept(words, message), message, words);
  assert.equal(typedKept('はい。消してください。', 'はい。'), null, 'words nobody typed');
  assert.equal(typedKept('上限 100', 'the 上限 1000'), null, 'a number is never cut');
  assert.equal(typedKept('1020', '値は「10」「20」のどちらでもいい'), null, 'two words, a number nobody typed');
});

test('a 。 inside a quotation ends no sentence, so what follows it is never lost', () => {
  for (const message of ['「はい。消します。」ではなく残してください。', '『消す。』とは言っていません。', '削除（全部。例外なし）はしないでください。', '削除(全部。例外なし)はしないでください。', '“消す。”ではなく残してください。']) {
    assert.equal(typedKept(message.slice(1, 3), message), message);
  }
  for (const line of ['「消します。」', '「消します！」', '消します｡']) assert.equal(typedKept('残す', `${line}\n残す。`), '残す。', 'one that closes a line ends there');
});

test('a list of ・ or １． goes on from the sentence that opens it; a number with a point is none', () => {
  for (const mark of ['・', '１．', '1．', '２）', '1、']) assert.equal(typedKept('メール送信', `次は不要です\n${mark}PDF出力\n${mark}メール送信`), '次は不要です メール送信', mark);
  assert.equal(typedKept('1．5倍', '上限は\n1．5倍にしない'), '上限は 1．5倍にしない');
});

test('a chat line, a chat header and a mail name a Japanese speaker, with さん or not; another name or prose does not', () => {
  const said = '上限は100件にしてください。';
  const theirs = [`田中：${said}`, `田中さん：${said}`, `田中（BA）：${said}`, `田中  14:07\n${said}`, `田中さん  午後2:07\n${said}`, `[昨日 14:07] 田中\n${said}`,
    `2026年11月23日(月) 10:02 田中 <t@shop.test>:\n> ${said}`];
  for (const message of theirs) for (const who of ['田中', '田中さん']) assert.equal(isTheirs('100件にして', message, who), true, message);
  for (const message of [`佐藤：${said}`, `田中山：${said}`, `田中さんは${said}`, `来店は 21:30\n${said}`, `佐藤：${said}田中：はい`]) assert.equal(isTheirs('100件にして', message, '田中'), false, message);
  for (const who of ['田中山', '田中太郎']) assert.equal(isTheirs('100件にして', `田中：${said}`, who), false, who);
  assert.equal(sentencesOf('午後3：00に開始')[0].head, '', 'a time of day is no speaker');
  assert.deepEqual(['田中さん', ' 田中様 ', 'さん', 'Emma'].map(plainName), ['田中', '田中', 'さん', 'Emma']);
});

test('a sentence in Japanese or Chinese settles a line only where it ends in a settled form; an unclear one settles nothing', () => {
  const settle = ['上限は変更します', 'テストの件はもう不要です。', 'k1は不要ですよ', 'もう要りません', '必要はありません', '取り消してください！', 'k1は完了', '保留にしてください', 'はい。やめます。ありがとうございます。',
    'やめましょう', '已完成', '不用了', 'drop the 上限 rule'];
  const not = ['変更しません', '変更しないでください', '変更なしでお願いします', '変更禁止です', '変更したくないです', '変更していない', '変更されません', '変更する必要はありません', '変更は不要です', '変更は避けて', '変更不可', '未完了です',
    'まだ終わってない', 'まだ不要です', 'やめてはいけない', 'やめちゃだめ', '変えちゃダメ', '忘れないで', '保留にしないで', '落ちたら変更します', 'テスト以外は変更します', '上限はこのままで色だけ変更します', '上限はたぶん変更します', '遅い場合は変更します', '失敗したときは変更します', '承認が出次第変更します', '必要に応じて変更します', 'どう変更します', 'なぜ変更した', '変更しますか', '変更します？', '「変更します。」とは言っていません。',
    '変更します。やっぱり変更しません。', '了解です', 'src/drop.jsはそのまま', 'drop はどう', '不要取消', '別取消', '还没完成'];
  assert.deepEqual([settle.filter((words) => !intends(words)), not.filter((words) => intends(words))], [[], []]);
  assert.deepEqual([intends('上限は変更', '上限は変更しません。'), intends('上限の件', '上限の件は不要です。')], [false, true], 'the sentence decides, never the piece');
});

test('a run with no spaces is read as its words, full-width forms as the plain ones, and is cut at a word', () => {
  assert.deepEqual([isAbout('上限を変更します', 'エクスポートの上限'), isAbout('昼ごはんにしてください', '上限を付けてください'), isAbout('お願いします', '上限をお願い')], [true, false, false]);
  assert.deepEqual([tokensOf('k1は不要'), halfWidth('issue　＃１２（済）'), cutBack('OK 上限は百件'), cutBack('keep the lim'), cutBack('limits'), cutBack('上限\ud842')],
    [['k1', 'は', '不要'], 'issue　#12(済)', 'OK 上限は百件', 'keep the', 'limits', '上限']);
});
