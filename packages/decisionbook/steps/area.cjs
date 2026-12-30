// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The work's area (files a text names, files the branch changed, one import step of each) and core/recall's cards cut to the hook's bound.
const { paths: { repoRel, join }, text: { lines: { filled } }, said: { SPACED } } = require('@atlasbound/kit');
const { decisionRef } = require('../contracts/line.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { awaitedOrRefused } = require('../base/refusal.cjs');
const { isBookFile } = require('../contracts/shapes.cjs');
const { promptWords } = require('../base/words.cjs');
const { byTime } = require('../base/time.cjs');
const { relatedOf } = require('../core/recall.cjs');
const { sinceHead, builtOf } = require('../core/close.cjs');
const { recallSay } = require('../core/text/recall.cjs');
const { sessionRead, sessionRows } = require('./here.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { closeAsShipped } = require('./close.cjs');
const { sharedLine } = require('./branchof.cjs');
const { walk: WALK, says: { recall: { cards: RECALL_CARDS }, related: { cards: RELATED_CARDS } } } = require('../contracts/bounds.json');

// words holding a `/` or `.`, unquoted; where a script without spaces goes on beside a path, the path is a word too (`とsrc/a.jsを直す`)
const BETWEEN = new RegExp(`\\s+|(?<=\\.[a-z0-9]+)(?!${SPACED})(?=[\\p{L}、。」』）])|(?<=(?!${SPACED})\\p{L})(?=[a-z0-9])`, 'iu');
const wordsApart = (text) => String(text).split(BETWEEN);
const bareWords = (words) => words.map((word) => word.replace(/^[^\p{L}\p{N}_./~-]+|[^\p{L}\p{N}_~-]+$/gu, ''))
  .filter((word) => /[/.]/.test(word));
const namedFiles = (io, text) => bareWords([...new Set([...String(text).split(/\s+/), ...wordsApart(text)])]).map((word) => (word.startsWith('/') ? repoRel(io.root, word) : join('', word)))
  .filter((key) => key && io.fs.exists(key) && io.fs.list(key) === null);

// DecisionBook's own records are the history, not the work: never a seed
async function branchFiles(io, web, branch) {
  const [first] = web.views.filter((v) => v.branch === branch && v.head).sort(byTime);
  // a head this clone does not hold: the uncommitted only
  const committed = first ? ((await io.git.commits(first.head)) ?? []).flatMap((c) => c.files) : [];
  return [...(await io.git.statusZ()).map((row) => row.key), ...committed].filter((key) => key && !isBookFile(key));
}

/** The files a prompt's work starts from: the ones it names, the session touched (newest first), the branch changed. */
const workFiles = async (io, web, { text, session, branch }) => [...new Set([...namedFiles(io, text),
  ...sessionRows(io, session).filter((row) => row.t === ROW.file).map((row) => row.file).reverse(),
  ...(await branchFiles(io, web, branch))])].slice(0, WALK.seeds);

const neighbours = (edgesOf, file) => {
  const { imports, importers } = edgesOf(file);
  const out = imports.map(({ to }) => ({ file: to, how: filled(WORDS.recallImports, { file, to }) }));
  const into = importers.map(({ from }) => ({ file: from, how: filled(WORDS.recallImportedBy, { file, from }) }));
  return [...out, ...into].slice(0, WALK.importStep);
};

async function importStep(io, files) {
  if (!files.length) return { near: [], n: {} }; // nothing to step from: the import graph is not opened
  return awaitedOrRefused(async () => {
    const edgesOf = typeof io.imports === 'function' ? await io.imports() : null;
    if (!edgesOf) return { near: [], n: { noImportGraph: 1 } }; // no import graph is handed here: unread
    const near = files.slice(0, WALK.importSeeds).flatMap((file) => neighbours(edgesOf, file));
    return { near, n: { near: near.length } };
  }, () => ({ near: [], n: { noImportGraph: 1, importGraphUnread: 1 } }));
}

// what each shown card built: a closeout as its readers take it; HEAD's branch's unclosed one as close reads it; another branch's: no read
async function withBuilt(io, web, { cards, room, branch }) {
  const reads = new Map();
  const heldOf = (view, key = `${view.openedOn} ${sinceHead(view)}`) => reads.get(key) || reads.set(key, sharedLine(io, view, branch)).get(key);
  const built = await Promise.all(cards.slice(0, room).map(async (card) => {
    const view = web.views.find((v) => v.id === card.id);
    if (view.closed) return { ...card, built: builtOf(web, { ...view, closed: await closeAsShipped(io, view) }) };
    const held = view.branch === branch && sinceHead(view) ? await heldOf(view) : null;
    return held?.line ? { ...card, built: builtOf(web, view, held) } : card;
  }));
  return [...built, ...cards.slice(room)];
}

/** The area of the work: core/recall's walk from its files, their import step and the words of its `text` (a file it names is walked as
 * a file, never as words), each card with what it built within `room`; `whole` (a verb asked it): the branch's READY plan is a card too. */
async function areaOf(io, web, { files, text = '', branch, whole = false }, room) {
  const { near, n } = await importStep(io, files);
  const words = promptWords(String(text).split(BETWEEN).filter((word) => !namedFiles(io, word).length).join(' '), WALK.wordMin);
  const walked = relatedOf(web, { files: files.map((file) => ({ file, how: file })), near, words, branch, whole });
  return { cards: await withBuilt(io, web, { cards: walked, room, branch }), n: { seeds: files.length, ...n, found: walked.length } };
}

// a pushed card does not say again a decision `said` names (the pack's, steps/here saidByPack); a verb passes none and answers whole
async function cardsFor(io, web, { files, text, branch, session, said = new Set() }, max = null) {
  const { cards: walked, n } = await areaOf(io, web, { files, text, branch, whole: !max }, max ? RECALL_CARDS : RELATED_CARDS);
  const isNew = (card) => (d) => !said.has(decisionRef({ plan: card.id, key: d.key }));
  const cards = walked.map((card) => ({ ...card, decisions: card.decisions.filter(isNew(card)) }));
  const say = max && cards.length ? recallSay(cards, max) : [];
  const shown = cards.slice(0, max ? Math.max(say.length - 1, 0) : RELATED_CARDS);
  sessionRead(io, session, shown.map((card) => card.id), max ? 'card' : 'related');
  const built = max && shown.length ? { built: shown.filter((card) => card.built && card.built.own.length).length } : {};
  return { cards, say, n: { ...n, cards: Math.max(say.length - 1, 0), ...built } };
}

module.exports = { wordsApart, bareWords, namedFiles, workFiles, areaOf, cardsFor };
