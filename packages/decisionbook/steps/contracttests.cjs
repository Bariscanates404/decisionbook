// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE keeper of the file of bound tests (contracts/contracttests) and its two verbs. `contract test`, a session's, once a term, proposes
// a binding that counts once the person confirms it (steps/contractconfirm). `contract unbind` is the person's alone: replacing a binding
// is never a session's, or one with a red test would bind its way out. What a binding owes is steps/contractowed's.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, person: { typedFor } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { TESTS, isPlainWord, testsRead } = require('../contracts/contracttests.cjs');
const { SAID: shown } = require('../contracts/reading.cjs');
const { commandSpelled } = require('../core/check.cjs');
const { boundCardName, bindingAsked, commandNamesTest, testsUnbound } = require('../core/contracttests.cjs');
const { unbindCall } = require('../core/text/contractconfirm.cjs');
const { cardTyped } = require('./contractcards.cjs');
const { typedFile, cardNameAt, ownerKeyTyped, ownerWordOf, orTaught, testFileRead, testsKept } = require('./contracttests.helpers.cjs');
const { pinsHere } = require('./relied.cjs');
const { namesId } = require('../base/words.cjs');
const store = require('./store.cjs');

const SAYS = WORDS.contractTests;

/** The tests bound in this repository, as its committed file holds them -> { rows, refused: the numbers of its lines that are no
 * rows }; it never refuses: a line that does not read costs no other, and whoever needs every row says the lines (steps/contractowed). */
const testsHere = (io) => testsRead(store.textAt(io, TESTS));

/** Whose terms a typed word names: a card file at its place under contracts/, judged as every verb that reads a typed card judges it
 * (steps/contractcards cardTyped: a card, with its schema files' bytes as it says them, so no test is bound to a card a draft would
 * refuse), else a pin here by name -> { of: what its rows say, terms: the ids it holds, revision: a pin's }. */
function boundOwnerAsked(io, word) {
  if (cardNameAt(typedFile(io, word))) {
    const { card } = cardTyped(io, word);
    return { of: { card: boundCardName(card) }, terms: card.terms.map((term) => term.id) };
  }
  const one = pinsHere(io).find((pin) => pin.name === word);
  if (!one) throw fail('contract-none-here');
  if (!one.pin) throw fail(treaty.READ.pinInvalid);
  return { of: { pin: one.name }, terms: one.pin.terms, revision: one.pin.revision };
}
/** The command typed as one spelling: one plain line that names its test file as one of its words, else refused (`true` and `echo
 * <term id>` exit 0 on every tree); what it runs is the person's to confirm. */
function boundCommandAsked(typed, test) {
  const command = commandSpelled(typed);
  const oneLine = ![...typed.trim()].some((char) => char < ' ') && isPlainWord(command);
  if (!oneLine || !commandNamesTest(command, test)) throw fail('contract-test-command', SAYS.commandWhy[oneLine ? 'unnamed' : 'line']);
  return command;
}
/** The files typed (`--file <test file>[,<file>...]`), as paths in the repository: the test file, whose text holds the term's id, and
 * the other files its run reads (its helpers, fixtures, config), each a file of the repository; else refused with what it is instead. */
function boundFilesAsked(io, typed, term) {
  const [file, ...uses] = typed.split(',').map((word) => typedFile(io, word.trim()));
  const reads = [file, ...uses].map((one) => testFileRead(io, one));
  const why = reads.find((read) => read.why)?.why;
  if (why) throw fail('contract-test-file', SAYS.fileWhy[why]);
  if (!namesId(reads[0].text, term)) throw fail('contract-test-unnamed', shown.id(term));
  return { file, ...(uses.length && { uses: [...new Set(uses)] }) };
}
// the row a call of the verb asks for, each typed word judged in turn, and how it stands among the rows kept
function bindingJudged({ rest: [word, term], flags }, io) {
  if (![word, term, flags.command, flags.file].every((typed) => typeof typed === 'string')) throw fail('plan-args', SAYS.usage);
  const { of, terms, revision } = boundOwnerAsked(io, word);
  if (!terms.includes(term)) throw fail('contract-term-unknown', terms.map(shown.id).join(', ') || WORDS.contract.noTerms);
  const files = boundFilesAsked(io, flags.file, term);
  const row = { ...of, term, command: boundCommandAsked(flags.command, files), ...files, ...(revision && { revision }) };
  const { rows, refused } = testsHere(io);
  const how = bindingAsked(rows, row);
  if (how === 'taken') throw fail('contract-test-taken', unbindCall(word, term, typedFor(io)));
  return { row, rows, refused, how };
}

async function contractTest(args, io) {
  const { row, rows, refused, how } = orTaught(io, () => bindingJudged(args, io));
  if (how === 'new') testsKept(io, [...rows, row]);
  const code = how === 'new' ? 'contract-test-bound' : 'contract-test-held';
  // lines that were no rows (a merge's marks) go with the write: said, never silent; `whose`: what the person types to confirm it
  const out = { code, ...row, whose: ownerWordOf(row), store: TESTS, dropped: how === 'new' ? refused.length : 0 };
  return { out, code, n: { tests: rows.length + Number(how === 'new') } };
}

async function contractUnbind({ rest: [word, term] }, io) {
  if (![word, term].every((typed) => typeof typed === 'string')) throw fail('plan-args', SAYS.unbindUsage);
  const { rows, refused } = testsHere(io);
  const left = testsUnbound(rows, ownerKeyTyped(io, word), term);
  orTaught(io, () => {
    if (left.length === rows.length) throw fail('contract-test-unbound');
  });
  testsKept(io, left);
  const out = { code: 'contract-unbound', term, removed: rows.length - left.length, store: TESTS, dropped: refused.length };
  return { out, code: out.code, n: { tests: left.length } };
}

module.exports = { contractTest, contractUnbind, testsHere, boundOwnerAsked };
