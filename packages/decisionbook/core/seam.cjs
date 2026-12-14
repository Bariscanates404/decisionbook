// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The seams a plan's work touches, computed from its changed lines (before any is written, from its planned files whole), never
// judged: where a value crosses a contract the plan rests on, a module's exports, a store or a serialiser, a queue, a worker or a later
// time, a dispatch key, or stored data evaluated later. Each seam names the bug-hunt lenses it makes mandatory beside the five every hunt
// runs (contracts/seams.json, data: path rules for kit's glob matcher and the names of many languages' common forms, erring wide).
const { glob: { globsOf } } = require('@atlasbound/kit');
const SEAMS = require('../contracts/seams.json');

// a seam's line rule from its name lists: a line fires that holds a name of `holds` anywhere, begins with a name of `opens` after its
// indentation, or begins with a name of `heads` at the margin; each name compared as it is written
const lineRule = ({ holds = [], opens = [], heads = [] } = {}) => (text) => holds.some((name) => text.includes(name))
  || opens.some((name) => text.trimStart().startsWith(name)) || heads.some((name) => text.startsWith(name));

const TEST = globsOf(SEAMS.test);
const UI = globsOf([...SEAMS.ui.endings.map((ending) => `**.${ending}`), ...SEAMS.ui.folders.map((folder) => `**/${folder}/**`)]);
const TABLE = SEAMS.seams.map((one) => ({ ...one, files: globsOf(one.files ?? []), line: lineRule(one.line) }));

/** The seams of a plan's work: `names` the files it changed (or plans), `rows` their changed lines, `relied` the contract terms the plan
 * rests on (each `<pin>#<term>`). A test file fires no seam (the blast-radius lens counts tests as callers); a file a person sees marks
 * the work user-visible. -> { seams: [{ seam, hits: [where], lenses }], mandatory, base, ui: [file], shown } */
function seamsOf({ names, rows, relied = [] }) {
  const tests = new Set([...new Set([...names, ...rows.map((row) => row.file)])].filter((file) => TEST.test(file)));
  const code = rows.filter((row) => !tests.has(row.file) && row.text.trim());
  const seams = TABLE.map(({ seam, lenses, files, line }) => {
    const named = names.filter((name) => !tests.has(name) && files.test(name));
    const lines = code.filter((row) => line(row.text)).map((row) => `${row.file}:${row.line}`);
    const hits = [...(seam === 'contract' ? relied : []), ...named, ...lines];
    return { seam, hits, lenses: hits.length ? lenses : [] };
  });
  return { seams, mandatory: [...new Set(seams.flatMap((one) => one.lenses))], base: SEAMS.base, ui: names.filter(personSees),
    shown: SEAMS.shown };
}

/** Whether a person sees the file `name` (a page, a style, a component, a template: the table's ui rules). */
const personSees = (name) => UI.test(String(name ?? ''));

/** The seams that fired. */
const firedSeams = (out) => out.seams.filter((one) => one.hits.length);

module.exports = { seamsOf, firedSeams, personSees };
