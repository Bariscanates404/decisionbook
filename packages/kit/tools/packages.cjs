// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The one reader of packages/*/owners.json for every dev tool: a directory holding an owners.json is a package. Sorted, so kit's
// generators emit the same rules on every machine. Dev only.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
// The numbers every tool shares are kit's own data: the width of a line, a file's slack, the length of a why and of a test title.
const CAPS = require('../owners.json').caps;

const readJson = (...parts) => JSON.parse(fs.readFileSync(path.join(...parts), 'utf8'));

// git hands a hook GIT_DIR and its kind, and a git started with them reads that repository and index, not `cwd`'s
const gitEnv = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
/** What git answers in `cwd`; `reason`: what it said where it could not. */
function gitRead(cwd, ...args) {
  const { status, stdout, stderr, error } = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, env: gitEnv() });
  return { ok: status === 0, out: stdout ?? '', reason: String(stderr || error?.message || `exit ${status}`).trim() };
}
/** The same for a tool that cannot go on without the answer: a git that fails ends it by name, and never reads as "nothing there". */
function gitOut(cwd, ...args) {
  const { ok, out, reason } = gitRead(cwd, ...args);
  if (!ok) throw new Error(`git ${args[0]} in ${cwd}: ${reason}`);
  return out;
}

function loadPackages(root = ROOT) {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== 'node_modules' && fs.existsSync(path.join(root, e.name, 'owners.json')))
    .map((e) => e.name).sort()
    .map((name) => ({ name, dir: path.join(root, name), owners: readJson(root, name, 'owners.json') }));
}

/** A package's `files`, walked: what a tarball carries of it, tests and dev tools left out by the manifest itself. */
function shippedOf(dir, entries = readJson(dir, 'package.json').files || []) {
  return entries.flatMap((entry) => {
    const at = path.join(dir, entry);
    if (!fs.existsSync(at)) return [];
    return fs.statSync(at).isDirectory() ? shippedOf(at, fs.readdirSync(at)).map((inner) => path.join(entry, inner)) : [entry];
  });
}

// a folder of files a tool wrote from another package's: their source is budgeted, linted and walled, the copy is not
const GENERATED = 'generated';
const NOT_PRODUCT = ['test', 'contract', 'testing', 'tools', 'node_modules', 'fixtures', 'seeds', GENERATED];
const TEXTS = ['.md', '.cjs', '.mjs', '.js', '.json', '.sql', '.py', '.rb', '.go', '.java'];
/** Every text file of the packages under `root` that is no test and no dev tool, as `<package>/<file>`; an owners.json ships nowhere. */
const productFiles = (root, dir = '') => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
  const rel = path.posix.join(dir, entry.name);
  if (entry.isDirectory()) return NOT_PRODUCT.includes(entry.name) ? [] : productFiles(root, rel);
  return dir && entry.name !== 'owners.json' && TEXTS.includes(path.extname(entry.name)) ? [rel] : [];
});

/** The value after a flag on a dev tool's command line, or undefined; a flag given without its value ends the tool. */
function flagOf(name, argv = process.argv.slice(2)) {
  if (!argv.includes(name)) return undefined;
  const value = argv[argv.indexOf(name) + 1];
  if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value`);
  return value;
}

/** A file may grow to its budget plus the slack, never past the cap every file has. */
const roomOf = (budget) => Math.max(budget, Math.min(CAPS.file, Math.ceil(budget * (1 + CAPS.slack / 100))));

const isCapital = (letter) => letter !== undefined && letter !== letter.toLowerCase();
/** Whether a concern names the function `name`: one of its `names` alone, one of its `nameStarts` alone or before a capital, or one of its
 * `nameVerbs` before a capital (`checkRow`; `check` alone names no concern's work). */
const namesFunction = ({ names = [], nameStarts = [], nameVerbs = [] }, name) => [...names, ...nameStarts].includes(name)
  || [...nameStarts, ...nameVerbs].some((start) => name.startsWith(start) && isCapital(name[start.length]));

module.exports = { ROOT, CAPS, GENERATED, readJson, gitRead, gitOut, flagOf, loadPackages, shippedOf, productFiles,
  roomOf, namesFunction };
