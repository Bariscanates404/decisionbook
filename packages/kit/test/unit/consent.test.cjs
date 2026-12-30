// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a whole message agrees to: the few shapes that do, and every way one is held back or said by someone else. When the product cannot
// tell, the answer is no agreement, and the person is asked.
const test = require('node:test');
const assert = require('node:assert/strict');
const { said: { agreementOf, saysYes, putsOff, answersNothing, sentencesOf } } = require('@atlasbound/kit');

const FILE = 'src/report/plan.js';
const RULE = `In ${FILE} an unknown column gives an empty cell.`;
const kindOf = (message) => agreementOf(message)?.kind ?? null;

test('a typed line that asks for one thing and approves it whole is an approval, in the three languages of the lists', () => {
  const approving = [['Bilinmeyen kuponda indirim 0 olsun. Bu benim kararım, onaylıyorum.', 'Bu benim kararım, onaylıyorum.'],
    [`${RULE} That is my decision, I approve it, go ahead.`, 'That is my decision, I approve it, go ahead.'], [`${RULE} Yes. I approve.`, 'Yes. I approve.'],
    ...['That is my decision, I approve.', 'My decision, I approve.', 'The decision is mine, I approve.', 'It\'s my decision and I approve.'].map((yes) => [`${RULE} ${yes}`, yes]),
    [`${FILE} で不明な列は空にしてください。承認します。`, '承認します。'], [`${FILE} içinde bilinmeyen kolon boş hücre versin. Onay veriyorum.`, 'Onay veriyorum.']];
  assert.deepEqual(approving.map(([message]) => agreementOf(message)), approving.map(([, said]) => ({ kind: 'approves', said, asks: true })));
});

test('a word to begin counts only beside a question the same message puts off, and is no approval by itself', () => {
  const starting = ['Sınır 99 olsun. Aşılınca ne olacağından emin değilim, sonra konuşuruz. Sen başla.', 'Sınır 99 olsun. Aşılınca ne olacağına sonra karar veririz. Başla.',
    'A cart line may hold at most 99 pieces. I am not sure yet what happens above it, we talk about that later. You start.', '上限は99にしてください。超えた場合は後で決めます。始めてください。'];
  assert.deepEqual(starting.map((message) => [kindOf(message), agreementOf(message)?.asks]), starting.map(() => ['starts', true]));
  assert.deepEqual(agreementOf('I am not sure, we talk about it later. OK, start.'), { kind: 'starts', said: 'OK, start.', asks: false }, 'an answer to a question');
  const none = [`${RULE} Go ahead.`, `${RULE} You start.`, 'Bilinmeyen kuponda indirim 0 olsun. Sen başla.', `${FILE} で不明な列は空にしてください。進めてください。`,
    'We talk about it later.', 'The limit is 99 with an error. We talk about it later. I approve it.', 'No, do not start before I answer the limit question.',
    'We talk about it later. Do not start.', 'Do it before 5 and not later. Start.', 'Sort them later than the header row. You start.',
    // the work itself put off, and no question of it
    'Set the limit to 99. Change src/cart.js later. Start.', 'Set the limit to 99. Edit the code later. Start.', 'Set the limit to 99. Do it later. Start.', 'Set the limit to 99. Apply it later. Start.',
    'Set the limit to 99. Ship that later. Go ahead.', 'Sınır 99 olsun. Sonra. Sen başla.', '上限は99にしてください。反映は後で。始めてください。',
    'Sınır 99 olsun. Kodu sonra konuşuruz. Sen başla.', 'Sınır 99 olsun. src/cart.js için sonra karar veririz. Başla.', '上限は99にしてください。コードは後で決めます。始めてください。',
    'I am not sure the file is right, check it. Start.', 'Show me the change, we decide the rest later. Start.', 'We do not decide it later. Start.'];
  assert.deepEqual(none.filter(kindOf), []);
});

test('an approval held back anywhere in the message, or that another may have said, is none', () => {
  const asks = (limit, yes = 'I approve it.') => `${RULE} ${limit} ${yes}`;
  const inOne = (ask, yes = 'I approve it.') => `${ask} ${yes}`;
  const none = [
    // to see, check or wait first, in a sentence of its own or in the one that asks
    asks('Show me the plan before you edit anything.'), asks('Write no code yet, only a plan.'), asks('Wait for Emma\'s OK before the edit.'),
    asks('I do not approve any code change yet, only research.'), asks('Is that right?'), asks('Emma sees it on Monday.'), asks('', 'I approve it. But show me the plan first.'),
    inOne(`Show me the change of ${FILE}.`), inOne(`Sketch the change of ${FILE}.`), inOne(`Change nothing in ${FILE}, it is right as it is.`),
    inOne('The export gives an empty cell if the tests pass.'), inOne('The export gives an empty cell once Emma agrees.'), inOne('The text to Emma is fine.'),
    `${FILE} içinde bilinmeyen kolon boş hücre olsun. Önce planı bana göster. Onaylıyorum.`, `${FILE} testler geçerse boş hücre versin. Onaylıyorum.`,
    `${FILE} bana göstermeden değişmesin. Onaylıyorum.`, `${FILE} dışında bir dosyaya dokunma. Onaylıyorum.`,
    `${FILE} で不明な列は空にしてください。編集の前に計画を見せてください。承認します。`, `${FILE} の計画を見せてください。承認します。`,
    // the approval negated, asked, taken back, before what it approves, or alone
    asks('', 'I do not approve it.'), asks('', 'Not that I approve it.'), asks('', 'I approve it?'), asks('', 'I approve it. Hmm.'), `I approve it. ${RULE}`,
    'I approve it.', 'That is my decision, I approve.', asks('', 'My decision.'), asks('', 'Not my decision, I approve.'), asks('', 'That is my decision, I approve?'), asks('Show me the plan first.', 'My decision, I approve.'),
    'Onaylıyorum.', `${FILE} içinde bilinmeyen kolon boş hücre olsun. Onaylamıyorum.`, `${FILE} で不明な列は空にしてください。まだ承認しません。`,
    asks('', 'I approve it if the tests pass.'), asks('', 'Go ahead, but show me the plan first.'),
    // struck out
    'Fix src/cart.js. ~~I approve it~~', 'Fix src/cart.js. ~I approve it~.', 'src/cart.js içinde sınır 99 olsun. ~~Onaylıyorum~~',
    // quoted, pasted, sampled, or said by a named speaker
    `The mail about ${FILE} says: "Fix it. I approve it."`, `Is this about ${FILE}?\n"${RULE} I approve it."`, `Look at ${FILE}.\n> I approve it.`,
    `Emma wrote:\n> ${RULE} I approve it.`, `Look at ${FILE}.\nEmma: I approve it.`, `Emma: ${RULE} I approve it.`, `Read the ticket.\n\nTicket 12\n${RULE}\n\nI approve it.`,
    `What does ${FILE} do with this?\n\`\`\`\nApproved\n\`\`\``, `Explain ${FILE}.\n<doc>\nI approve it.\n</doc>`, `In ${FILE} write the status label. Approved`,
    `In ${FILE} write the status.\n\nApproved`, `${FILE} ＂直す＂。承認します。`, `In ${FILE} the text is 'x'. I approve it.`,
    // a limit in a language the lists do not know, or not the approval's own
    `Mostrami prima il piano per ${FILE}. I approve it.`, `Najpierw pokaż mi zmianę w ${FILE}. I approve it.`, `Zeig mir erst den Plan für ${FILE}. I approve it.`];
  assert.deepEqual(none.filter(kindOf), []);
});

test('a sentence that asks for no plain change, or holds a second thought, carries no approval: only listed forms of asking do', () => {
  const english = [`The cell of ${FILE} must be empty, pending the tests.`, `Use the csv module instead of ${FILE}.`, `Imagine the cell of ${FILE} is empty.`,
    `Keep ${FILE} as it is and add the header.`, `Tomorrow change ${FILE} to give an empty cell.`, `Fix the cell in ${FILE} on Friday.`, `Fix ${FILE}, my colleague objects.`,
    `Fix the cell in ${FILE} with Emma's blessing.`, `Change ${FILE}, minus the header.`, `Set ${FILE} aside.`, `Give your opinion on ${FILE}.`, `Make a dry run of ${FILE}.`,
    `Put the change of ${FILE} on a branch for Emma.`, `Change your mind about ${FILE}.`, `Look into ${FILE} and the cell.`, 'The header is bold.', `Rather than editing ${FILE}, fix the ticket.`];
  const turkish = [`${FILE} içinde hücre yarın boş olsun.`, `${FILE} aynen kalsın ve csv boş hücre versin.`, `${FILE} dosyasını elleme ve hücre boş olsun.`, `${FILE} için rapor yaz.`,
    `${FILE} hücresini Emma isterse boş yap.`, `${FILE} içinde hücre boş olsun, Emma onaylarsa.`];
  const japanese = [`${FILE} はそのままにしてください。`, `${FILE} の空の列は明日直してください。`, `${FILE} の一覧にしてください。`, `${FILE} は触らず csv を空にしてください。`];
  const none = [...english.map((ask) => `${ask} I approve it.`), ...turkish.map((ask) => `${ask} Onaylıyorum.`), ...japanese.map((ask) => `${ask}承認します。`)];
  assert.deepEqual(none.filter(kindOf), []);
  const plain = [`Round the total in ${FILE} to two decimals. I approve it.`, `${FILE} içinde toplam iki basamağa yuvarlansın. Onaylıyorum.`, `Rename the header in src/a.js, src/b.js and src/c.js. I approve it.`];
  assert.deepEqual(plain.map(kindOf), ['approves', 'approves', 'approves']);
});

test('make the, return a and their Turkish like ask for a change; as a noun, a report, a question or a condition they do not', () => {
  const plain = [...[`Make the discount in ${FILE} 0.`, 'Make the discount 0 for an unknown coupon.', `Return an empty cell for an unknown column in ${FILE}.`, 'Return a rounded total.'].map((ask) => `${ask} I approve it.`),
    ...['Bilinmeyen kuponda 0 döndür.', `${FILE} bilinmeyen kolonda boş hücre döndürsün.`, `${FILE} içinde oranı 0.19 olarak güncelle.`, `${FILE} içindeki oran güncellensin.`].map((ask) => `${ask} Onaylıyorum.`)];
  assert.deepEqual(plain.filter((message) => kindOf(message) !== 'approves'), []);
  const english = ['Make target broken.', `Make targets of ${FILE} fail.`, 'Return value is wrong.', `Return type of ${FILE} is wrong.`, 'The return a caller gets is wrong.', 'I make the total 0 each time.', `Made the discount 0 in ${FILE}.`,
    'I returned an empty cell.', 'Returned a rounded total yesterday.', 'Should I make the discount 0?', 'Should we return an empty cell?', 'Make the discount 0 if the tests pass.', 'Return an empty cell once Emma agrees.',
    'Make the discount 0, my colleague objects.', 'Make the change only in a draft.', 'Do not make the discount 0.', 'The header is bold.',
    // left out, for the same words ask for something else
    'Use case 3 fails.', `Use the file ${FILE} as a template.`, 'Update script fails.', `Update the team on ${FILE}.`];
  const turkish = ['Bilinmeyen kuponda 0 döndürdüm.', 'Oranı dün güncelledim.', 'Güncelle düğmesi bozuk.', 'Oranı güncelleme.', 'Bilinmeyen kuponda 0 döndürsün mü?', 'Testler geçerse oranı güncelle.', 'Önce planı güncelle.', `${FILE} için yorum yap.`,
    `${FILE} dosyasını örnek olarak kullan.`];
  assert.deepEqual([...english.map((ask) => `${ask} I approve it.`), ...turkish.map((ask) => `${ask} Onaylıyorum.`)].filter(kindOf), []);
});

test('everyday Turkish imperatives ask for a change, last in their sentence; where the same words ask for none, they do not', () => {
  const asks = ['src/catalog.js içinde lineFor fonksiyonunun adını lineOf yap.', 'src/cart.js içinde cartTotal fonksiyonunun adını computeCartTotal yap.', `${FILE} içindeki lineFor fonksiyonunu lineOf olarak yeniden adlandır.`, `${FILE} içindeki lineFor lineOf olarak adlandırılsın.`,
    `${FILE} içindeki toplamı sayıya çevir.`, `${FILE} içindeki fonksiyonu src/total.js dosyasına taşı.`, `${FILE} içinde sınırı 99 olarak ayarla.`, `${FILE} içinde başlığa Toplam yaz.`,
    `${FILE} içindeki toplam sayıya çevrilsin.`, `${FILE} içindeki fonksiyon src/total.js dosyasına taşınsın.`, `${FILE} içinde sınır 99 olarak ayarlansın.`, `${FILE} içinde başlığa Toplam yazılsın.`];
  assert.deepEqual(asks.map((ask) => `${ask} Onaylıyorum.`).filter((message) => kindOf(message) !== 'approves'), []);
  const none = [...['yorum yap', 'analiz yap', 'test yap', 'deneme yap', 'commit yap', 'özet yap', 'özet yaz', 'not yaz', 'mesaj yaz', 'kontrol et', 'test et', 'deploy et', 'refactor et', 'rename et', 'hata çıkar'].map((ask) => `${FILE} için ${ask}.`),
    `${FILE} içinde adı lineOf yapma.`, `${FILE} içinde adı lineOf yap mı?`, `${FILE} içinde adı lineOf yaptım.`, `Testler geçerse ${FILE} içinde adı lineOf yap.`, `Önce göster, sonra adı lineOf yap.`,
    `Sadece ${FILE} içinde adı lineOf yap.`, `${FILE} içinde adı lineOf yap. Testleri de düzelt.`, 'src/catalog.js içinde bilinmeyen ürün hata mesajını "unknown product id: <id>" yap.',
    'src/cart.js içinde yalnız genel toplamı iki ondalığa yuvarla, yarım değerler yukarı (10.075 → 10.08).'];
  assert.deepEqual(none.map((ask) => `${ask} Onaylıyorum.`).filter(kindOf), []);
});

test('an approval that ends a message and does not count says why; a message no one approves in says nothing', () => {
  const missed = (message) => agreementOf(message)?.missed ?? null;
  const rows = [['marked', 'src/catalog.js içinde bilinmeyen ürün hata mesajını "unknown product id: <id>" yap. Onaylıyorum.'], ['marked', `Is it right in ${FILE}? I approve it.`], ['marked', `${RULE}\n\nI approve it.`], ['marked', `Look at ${FILE}.\n> I approve it.`],
    ['sentences', `${RULE} Show me the plan before you edit anything. I approve it.`], ['sentences', `Fix the cell in ${FILE}. Fix the header. That is my decision, I approve it.`],
    ['request', 'src/cart.js içinde yalnız genel toplamı iki ondalığa yuvarla, yarım değerler yukarı (10.075 → 10.08). Onaylıyorum.'], ['request', 'In src/catalog.js rename lineFor to lineOf. I approve it.'],
    ['request', `Fix the cell in ${FILE} if the tests pass. I approve it.`], ['request', `Show me the change of ${FILE}. I approve it.`],
    [null, 'I approve it.'], [null, RULE], [null, `${RULE} Go ahead.`], [null, `${RULE} I approve it.`], [null, `${RULE} I do not approve it.`], [null, `Look at ${FILE}.\nEmma: I approve it.`],
    [null, 'We talk about it later. You start.'], [null, `I approve it. ${RULE}`]];
  assert.deepEqual(rows.map(([, message]) => missed(message)), rows.map(([why]) => why));
});

// The core of the words that tie a request to a condition, a time or another's word. It is no whole list: the prompt's own text tells the AI
// to ask where it misses one, and a word that plain requests use stays out of it, for each such word asks a person who has approved.
test('the plainest conditions inside the sentence that asks hold the approval back, and a plain request keeps its approval', () => {
  const english = ['following Emma\'s sign-off', 'upon my return', 'with Emma\'s consent', 'on condition of green tests', 'eventually'];
  const turkish = ['Emma\'nın izniyle', 'Testler geçtiği takdirde', 'Testlerin geçmesi şartıyla', 'Emma\'nın oluruyla', 'Toplantının ardından'];
  const japanese = ['テスト合格を条件に', '田中さんの許可のもと', '田中さんの指示で'];
  const tied = [...english.map((one) => `Set the limit in src/cart.js to 99 ${one}. I approve it.`), ...turkish.map((one) => `${one} src/cart.js içinde sınır 99 olsun. Onaylıyorum.`),
    ...japanese.map((one) => `${one}src/cart.jsの上限を99にしてください。承認します。`), 'Emma\'nın izniyle sınır 99 olsun. Aşılınca ne olacağını sonra konuşuruz. Sen başla.'];
  assert.deepEqual(tied.filter(kindOf), []);
  const plain = ['Fix the rounding in src/cart.js. I approve it.', 'Set the limit in src/cart.js to 99. I approve it.', 'Change the text of the button in src/cart.js to Save. I approve it.',
    'The total in src/cart.js must be rounded to two digits. I approve it.', 'Replace the old rate in src/cart.js by 0.19. I approve it.', 'Round the total in src/cart.js as an integer. I approve it.',
    'An unknown coupon gives 0. That is my decision, I approve it.', 'Add a tooltip on the button in src/cart.js. I approve it.', 'src/cart.js içinde sınır 99 olsun. Onaylıyorum.',
    'Bilinmeyen kuponda indirim 0 olsun. Bu benim kararım, onaylıyorum.', 'Buton metni Kaydet olsun. Onaylıyorum.', 'src/cart.jsの上限を99にしてください。承認します。'];
  assert.deepEqual(plain.filter((message) => kindOf(message) !== 'approves'), []);
});

test('words that put a question off, wait, ask or only go on answer none; a decision that names a later time is an answer', () => {
  assert.deepEqual(['We talk about it later.', 'Yes, as a todo.', 'Tamam tamam, sonra.', 'Not sure yet.', '後で決めます。'].map(putsOff), [true, true, true, true, true]);
  assert.deepEqual(['Not later.', 'Doing it later in the sprint is fine, use 7 days.', 'Not sure about the name, but the limit is 100.', 'Yes.'].map(putsOff), [false, false, false, false]);
  const isNothing = (said) => answersNothing(sentencesOf(said).map(({ text }) => text));
  const nothing = ['OK, start.', 'Sen başla.', 'Thanks, what time is it?', 'Saat kaç？', 'No, do not start before I answer.', 'Not now, wait for Emma.', 'I do not know yet.', 'Thanks.', 'Şimdi değil, Emma\'yı bekle.',
    'Hayır, ben cevap vermeden başlama.', '田中さんを待ってください。', 'まだ分かりません。', 'No. Do not start before I answer.', 'Yes. Wait for Emma.', 'Thanks. Thank you.'];
  assert.deepEqual(nothing.filter((said) => !isNothing(said)), []);
  const answers = ['Yes.', 'No.', 'Hayır.', 'Cut it to 99.', 'No, do not refuse it, only warn.', 'Not sure about the name, but the limit is 100.', 'Thanks, refuse it with an error.',
    'Show an error above 99.', 'Reddetme, uyar.', 'エラーを表示しない。',
    'Yes, thanks.', 'No, thanks.', 'Yes. Thanks.', 'Tamam, teşekkürler.', 'Hayır, teşekkürler.', 'はい、ありがとう。', 'Yes. Go ahead.', 'Refuse them. Wait for Emma.'];
  assert.deepEqual(answers.filter(isNothing), []);
});

test('a yes is heard in a clause that opens with one or closes in one; a rule, a question, a wait or a no holds none', () => {
  const holds = (message) => saysYes(sentencesOf(message));
  const yes = ['Yes.', 'yes, the whole folder', 'OK 👍', '👍', 'Sure, do it.', 'The new goal is right, go ahead.', 'The plan looks good', 'Read it once more and go on.', 'Approved.', 'Evet, başla.', 'Olur.',
    'Hepsi olur, devam et.', 'Önerilerini kabul ediyorum.', 'Onaylıyorum.', 'はい、進めてください。', '計画を承認します。', '問題ありません。', 'Ja, mach weiter.', 'Sí, adelante.', "D'accord.", 'Да, начинай.', '可以', 'Vâng.'];
  const none = ['Half values go up, only the grand total is rounded.', 'Yarım değerler yukarı (half up) olsun, yalnız genel toplam yuvarlansın, ara değerler yuvarlanmasın.', 'Bilinmeyen kuponda indirim 0 olur.',
    '切り上げでお願いします。', 'The limit is 100.', 'What does it change?', 'Not yet, wait for Emma.', 'No.', 'Hayır, eski karar kalsın.', 'Yesterday it was 5.', 'Başlamadan önce sor.', ''];
  assert.deepEqual([yes.filter((message) => !holds(message)), none.filter(holds)], [[], []]);
});
