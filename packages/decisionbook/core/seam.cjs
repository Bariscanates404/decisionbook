// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The seams a plan's work touches, computed from its changed lines (before any is written, from its planned files whole), never
// judged: where a value crosses a contract the plan rests on, a module's exports, a store or a serialiser, a queue, a worker or a later
// time, a dispatch key, or stored data evaluated later. Each seam names the bug-hunt lenses it makes mandatory beside the five every hunt
// runs (contracts/seams.json, data: the patterns of many languages' common forms, erring wide on purpose).
const SEAMS = require('../contracts/seams.json');
const { patternOf } = require('./hunt.helpers.cjs');

const TEST = patternOf(SEAMS.test);
const UI = patternOf(SEAMS.ui);
const TABLE = SEAMS.seams.map((one) => ({ ...one, line: patternOf(one.line), file: patternOf(one.file) }));

// a header line of a diff moves where the next changed lines are: the file before (`was`) and after (`now`), the hunk's first numbers
const HEADS = [[/^diff --git /u, (at) => ({ ...at, was: null, now: null })],
  [/^--- (?:a\/)?(.*?)\t?$/u, (at, m) => ({ ...at, was: m[1] })], [/^\+\+\+ (?:b\/)?(.*?)\t?$/u, (at, m) => ({ ...at, now: m[1] })],
  [/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/u, (at, m) => ({ ...at, old: Number(m[1]), new: Number(m[2]) })]];

/** The changed lines of a `git diff -U0` text: [{ file, line, text }] (an added line by its new number, a removed one by its old). */
function changedRows(diff) {
  const rows = [];
  let at = { was: null, now: null, old: 0, new: 0 };
  for (const raw of String(diff ?? '').split('\n')) {
    const head = HEADS.map(([pattern, move]) => [pattern.exec(raw), move]).find(([m]) => m);
    if (head) at = head[1](at, head[0]);
    else if (raw.startsWith('+')) rows.push({ file: at.now === '/dev/null' ? at.was : at.now, line: at.new++, text: raw.slice(1) });
    else if (raw.startsWith('-')) rows.push({ file: at.was === '/dev/null' ? at.now : at.was, line: at.old++, text: raw.slice(1) });
  }
  return rows;
}

/** A whole file as rows, every line counted as changed (a new file, or a planned file before any work). */
const wholeRows = (file, text) => String(text ?? '').split('\n').map((line, i) => ({ file, line: i + 1, text: line }));

/** The seams of a plan's work: `names` the files it changed (or plans), `rows` their changed lines, `relied` the contract terms the plan
 * rests on (each `<pin>#<term>`). A test file fires no seam (the blast-radius lens counts tests as callers); a file a person sees marks
 * the work user-visible. -> { seams: [{ seam, hits: [where], lenses }], mandatory, base, ui: [file], shown } */
function seamsOf({ names, rows, relied = [] }) {
  const code = rows.filter((row) => row.file && !TEST.test(row.file) && row.text.trim());
  const seams = TABLE.map(({ seam, lenses, line, file }) => {
    const named = file ? names.filter((name) => !TEST.test(name) && file.test(name)) : [];
    const lines = line ? code.filter((row) => line.test(row.text)).map((row) => `${row.file}:${row.line}`) : [];
    const hits = [...(seam === 'contract' ? relied : []), ...named, ...lines];
    return { seam, hits, lenses: hits.length ? lenses : [] };
  });
  return { seams, mandatory: [...new Set(seams.flatMap((one) => one.lenses))], base: SEAMS.base, ui: names.filter(personSees),
    shown: SEAMS.shown };
}

/** Whether a person sees the file `name` (a page, a style, a component, a template: the table's ui patterns). */
const personSees = (name) => UI.test(String(name ?? ''));

/** The seams that fired. */
const firedSeams = (out) => out.seams.filter((one) => one.hits.length);

module.exports = { changedRows, wholeRows, seamsOf, firedSeams, personSees };
