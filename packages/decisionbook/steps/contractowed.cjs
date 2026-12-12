// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What the bound tests make a work owe, and the runs kept for them. A work crosses a card or a pin by the files it CHANGED: one its scope
// or consumer paths cover, the card or pin file itself (changed, removed or broken: it still owes its tests), or a file a bound run
// reads; it then owes the distinct bound commands of its terms, whatever its method asks (steps/check joins them), and the person's
// confirmation of each binding (steps/contractconfirm); a plan's paths are the early hint. A card that is no card, torn lines and a binding
// not confirmed hold the work in words. A bound command's end the host reported is kept with the tree its binding covers, from the root.
const { hash: { sha256 }, paths: { resolveFrom }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { TESTS } = require('../contracts/contracttests.cjs');
const { files: { tested: TESTED }, rows: { session: ROW } } = require('../contracts/home.json');
const { reads: { testedBytes: TESTED_BYTES } } = require('../contracts/bounds.json');
const { SAID: shown } = require('../contracts/reading.cjs');
const { isBookFile } = require('../contracts/shapes.cjs');
const { globCovers } = require('../base/glob.cjs');
const { boundCardName, boundOwnerKey, boundTestsOf } = require('../core/contracttests.cjs');
const { pinsFor } = require('../core/pins.cjs');
const { cardsHere, cardsCrossed } = require('./contractcards.cjs');
const { testsHere } = require('./contracttests.cjs');
const { confirmsHeld } = require('./contractconfirm.cjs');
const { filesRead } = require('../core/contractconfirm.cjs');
const { cardNameAt, pinFileOf, pinNameAt } = require('./contracttests.helpers.cjs');
const { hereAdd, hereRows } = require('./here.cjs');
const { pinsHere } = require('./relied.cjs');
const { entriesOf } = require('./tree.helpers.cjs');

const SAYS = WORDS.contractTests;
const NEWEST = { maxBytes: TESTED_BYTES, tail: true }; // a check reads the newest runs only: an older one counts as not run

/** The keys (core/contracttests boundOwnerKey) of the cards and pins a work crosses: by the files it changed (`names`, as above, the card
 * or pin file whatever it is now), and as the early hint by the paths its plan names (`planned`: overlap, as READY reads a pin). */
function contractsCrossed(io, { names = [], planned = [] }) {
  const tested = testsHere(io).rows.filter((row) => filesRead(row).some((file) => names.includes(file))).map(boundOwnerKey);
  const covers = (globs) => globs.some((glob) => names.some((file) => globCovers(glob, file)));
  const cards = [...cardsCrossed(io, planned), ...cardsHere(io).filter((one) => one.card && covers(one.card.scope))]
    .map((one) => boundOwnerKey({ card: boundCardName(one.card) }));
  const touched = [...names.map(cardNameAt).filter(Boolean).map((card) => ({ card })),
    ...names.map(pinNameAt).filter(Boolean).map((pin) => ({ pin }))];
  const pins = pinsHere(io).filter((one) => one.pin);
  const relied = [...pins.filter((one) => covers(one.pin.consumer.paths)), ...pinsFor(pins, planned)].map((one) => ({ pin: one.name }));
  return [...new Set([...cards, ...[...touched, ...relied].map(boundOwnerKey), ...tested])];
}
/** What the bound tests make a work that changed `names` owe -> { commands: the distinct bound commands of the cards and pins it
 * crosses, held: what holds it in words (torn lines of the binding file, a card file that is no card, a binding not confirmed) }. */
function contractsOwed(io, names, added = []) {
  const { rows, refused } = testsHere(io);
  const broken = cardsHere(io).filter((one) => !one.card && names.includes(one.file)).map((one) => filled(SAYS.heldCard,
    { file: shown.text(one.file), code: one.refusal.code, detail: shown.text(one.refusal.detail ?? '') }));
  const torn = refused.length ? [filled(SAYS.heldFile, { file: TESTS, lines: refused.join(', ') })] : [];
  const crossed = boundTestsOf(rows, contractsCrossed(io, { names }));
  return { commands: [...new Set(crossed.map((row) => row.command))], held: [...torn, ...broken, ...confirmsHeld(io, crossed, added)] };
}
/** Whether this repository binds any test at all (or holds a binding file with a line that is no row): a work then has to be read. */
const contractsBound = (io, { rows, refused } = testsHere(io)) => rows.length + refused.length > 0;

/** What each binding stands on, as globs: its card's scope and file with the schema files its terms name, or its pin's consumer paths
 * and file -> (row) => globs, every file the row's run reads among them (core/contractconfirm filesRead), alone where its card is gone. */
function boundCovers(io) {
  const cards = cardsHere(io).filter((one) => one.card).map(({ card, file }) => [boundOwnerKey({ card: boundCardName(card) }),
    [...card.scope, file, ...card.terms.filter((term) => term.schema).map((term) => term.schema.path)]]);
  const pins = pinsHere(io).filter((one) => one.pin)
    .map(({ name, pin }) => [boundOwnerKey({ pin: name }), [...pin.consumer.paths, pinFileOf(name)]]);
  const covers = new Map([...cards, ...pins]);
  return (row) => [...(covers.get(boundOwnerKey(row)) ?? []), ...filesRead(row)];
}
/** Each of `rows` with `tree`: one digest of the contract's files its binding covers as the work tree holds them now (tracked or
 * new, by their bytes; the store's never), the same before and after the commit of the same bytes. An edit of any of them moves it;
 * an edit of any other file does not. */
async function boundTrees(io, rows) {
  const coversOf = boundCovers(io);
  const covered = (row) => (file) => coversOf(row).some((glob) => globCovers(glob, file));
  const named = [...(await io.git.lsFiles()), ...(await io.git.statusZ())].map((one) => one.key).filter(Boolean);
  const stands = (file) => !isBookFile(file) && io.fs.exists(file) && rows.some((row) => covered(row)(file));
  const files = [...new Set(named)].filter(stands).sort();
  const parts = (await entriesOf(io, files)).map(([file, part]) => [file, sha256(JSON.stringify(part))]);
  return rows.map((row) => ({ ...row, tree: sha256(JSON.stringify(parts.filter(([file]) => covered(row)(file)))) }));
}
/** The runs kept here for bound commands, oldest first: { command, green, tree }. */
const testRunsHere = (io) => hereRows(io, TESTED, NEWEST);

/** A shell command's end (`cwd`: the folder it ran in, as the host says it), kept where it is a bound test's command run from the
 * repository's root: one row for each tree a binding of it covers now, plan or no plan. A run from another folder is another run of
 * other tests, and counts nothing. -> how many bindings name this command from the root (0: nothing kept). */
async function testRunKept(io, { command, green }, cwd) {
  const rows = testsHere(io).rows.filter((row) => row.command === command);
  if (!rows.length || resolveFrom(io.root, String(cwd || '.')) !== resolveFrom(io.root, '.')) return 0;
  const trees = [...new Set((await boundTrees(io, rows)).map((row) => row.tree))];
  trees.forEach((tree) => hereAdd(io, TESTED, { t: ROW.check, command, green, tree }));
  return rows.length;
}

module.exports = { contractsCrossed, contractsOwed, contractsBound, boundTrees, testRunsHere, testRunKept };
