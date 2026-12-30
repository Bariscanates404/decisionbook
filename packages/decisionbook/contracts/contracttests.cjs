// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE file that binds a contract's term to its test, committed in DecisionBook's store, never signed nor a card's term (a signature must
// not make a consumer run text). A row a line: whose term (card <module>/<contract>, pin name), the term's id, the command as one
// spelling, the test file, a pin's revision, the digests the person confirmed (steps/contractconfirm). git joins rows by line (MERGED in
// .gitattributes); a line that is no row is named and costs no other. Its name is not a plan's: the store reads every such file as one.
const { createValidate } = require('@atlasbound/kit');
const { isCode } = require('./codes.cjs');
const { SAID: shown } = require('./reading.cjs');
const { DIR } = require('./shapes.cjs');

const TESTS = `${DIR}/contract-tests.ndjson`;
const MERGED = `${TESTS} merge=union`;
const SCHEMA = 'decisionbook-contract-test/1';
// a row: whose term, the term, the command, its test file and the other files it reads (`uses`), a pin's revision, and the person's
// signed confirmation (steps/contractconfirm): their seat, the signature, and the files it covers with each one's digest then
const SHAPES = { ContractTest: { schema: 'testSchema', card: 'str?', pin: 'str?', term: 'str', command: 'str', file: 'str',
  uses: 'str[]?', revision: 'str?', confirmed: 'Confirmation?' },
Confirmation: { seat: 'str', signature: 'str', contract: 'Digested', files: 'Digested[]' },
Digested: { path: 'str', digest: 'str?' } }; // a runner's file the table lists and the confirmation found absent: null
const WORDS_OF = Object.keys(SHAPES.ContractTest).filter((word) => word !== 'schema'); // a row's own words
const bound = createValidate({ shapes: SHAPES, enums: { testSchema: [SCHEMA] }, refuse: {}, isCode });

/** A card's name: <module>/<contract>. */
const cardName = ({ module, contract }) => `${module}/${contract}`;
/** Whose term a row binds, as THE one key of a card or a pin among the rows: `card <module>/<contract>`, `pin <name>`. */
const boundOwnerKey = (row) => (row.card ? `card ${row.card}` : `pin ${row.pin}`);
/** Whether a value of a row is said as it is written: one line of plain characters inside a contract text's bound, so no row a hand or
 * a merge wrote prints another line than its own. */
const isPlainWord = (value) => value.length > 0 && shown.text(value) === value;
// every text a value holds, in a list or a record at any depth
const textsIn = (value) => (typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(textsIn));
// a row as the product reads it: its own words only, of a card or of a pin (never both, never neither), every text in it plain
function rowOrNull(read) {
  const row = Object.fromEntries(WORDS_OF.filter((word) => (read[word] ?? null) !== null).map((word) => [word, read[word]]));
  return (row.card === undefined) !== (row.pin === undefined) && textsIn(row).every(isPlainWord) ? row : null;
}
/** The rows the file's text holds (no file: none; a row written twice is one) and the numbers of the lines that are no rows. */
function testsRead(text) {
  const { rows, refused } = bound.kept(text ?? '', 'ContractTest');
  const lines = String(text ?? '').split('\n').flatMap((line, at) => (line.trim() ? [at + 1] : []));
  const read = rows.map(rowOrNull);
  const unfit = lines.filter((line) => !refused.some((one) => one.line === line)).filter((_, at) => read[at] === null);
  const distinct = new Map(read.filter(Boolean).map((row) => [JSON.stringify(row), row]));
  return { rows: [...distinct.values()], refused: [...refused.map((one) => one.line), ...unfit].sort((one, other) => one - other) };
}
/** The file's text for `rows`: one row a line. */
const testsText = (rows) => rows.map((row) => `${JSON.stringify({ schema: SCHEMA, ...row })}\n`).join('');

module.exports = { TESTS, MERGED, cardName, boundOwnerKey, isPlainWord, testsRead, testsText };
