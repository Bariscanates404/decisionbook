// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What protection a person is offered, from the tracked paths alone: the narrowest folders that hold the project's source and tests
// (roles are kit's data, no language named here), and beside them, by name and never chosen, what matters and is in none of them.
const { repo: { fileRole }, paths: { nameOf, dirOf } } = require('@atlasbound/kit');
const { globCovers } = require('../base/glob.cjs');
const { offerOf, offersIn, byGlob } = require('./protect.helpers.cjs');

// a root file is offered only as the one file a site or a program starts from, never every loose file at the top
const ENTRIES = ['index', 'main', 'app', 'server'];
// what runs a project's checks, releases and servers, config or unclassified by kit's roles: a folder (at the root; the `server` one at any
// depth), a file by its first word, a YAML file by its name, a word after it or none (`compose.prod.yml`), or by how its name ends
const PIPELINE = { root: ['.github/workflows', '.github/actions', '.circleci', '.husky'], server: 'nginx',
  files: ['jenkinsfile', 'dockerfile', 'makefile'],
  yaml: ['.gitlab-ci', '.travis', 'cloudbuild', 'docker-compose', 'compose'], yamlEnd: '-pipelines' };

/** A tracked file as a row: `inTool`, in a tool's own folder (`.claude`, `.vscode`), no part of the project's source; `isEntry`, a
 * root file a site or a program starts from. */
function pathRow(key) {
  const [first, ending, ...more] = key.toLowerCase().split('.');
  // kit's roles leave a web page unclassified, yet a site's pages are its source
  const role = ['html', 'htm'].includes(nameOf(key).toLowerCase().split('.').at(-1)) ? 'source' : fileRole(key).role;
  const inTool = key.startsWith('.') && key.includes('/');
  // kit's roles call every file of some tool folders config (`.github`, `.vscode`): there a script is one by its path inside the folder
  const inside = inTool && role === 'config' ? fileRole(key.slice(key.indexOf('/') + 1)).role : role;
  return { key, role, isCode: inside === 'source' || inside === 'test', inTool,
    isEntry: role === 'source' && ENTRIES.includes(first) && Boolean(ending) && !more.length };
}

/** The glob that names the pipeline file `key`: its folder whole, or the file itself; null where it is none. */
function pipelineGlob(key) {
  const root = PIPELINE.root.find((folder) => key.startsWith(`${folder}/`));
  if (root) return `${root}/**`;
  const dirs = dirOf(key).split('/');
  if (dirs.includes(PIPELINE.server)) return `${dirs.slice(0, dirs.indexOf(PIPELINE.server) + 1).join('/')}/**`;
  const name = nameOf(key).toLowerCase();
  const isNamed = (word) => name.startsWith(`${word}.`) || name.startsWith(`${word}-`);
  const named = name.endsWith('.yml') || name.endsWith('.yaml')
    ? PIPELINE.yaml.some(isNamed) || name.split('.')[0].endsWith(PIPELINE.yamlEnd) : PIPELINE.files.includes(name.split('.')[0]);
  return named ? key : null;
}

/** Why a file matters where no offer covers it -> { glob, why } | null: it runs the pipeline, it is a tool folder's script (its folder; the
 * file alone where it lies beside the tool's settings), or it is a loose code file at the root. */
function matterOf({ key, role, isCode, inTool }) {
  const pipeline = role === 'config' || role === 'unclassified' ? pipelineGlob(key) : null;
  if (pipeline) return { glob: pipeline, why: 'pipeline' };
  if (!isCode) return null;
  if (!inTool) return key.includes('/') ? null : { glob: key, why: 'root' }; // code in a folder is always in an offer
  return { glob: dirOf(key).includes('/') ? `${dirOf(key)}/**` : key, why: 'tool' };
}

/** What `protect` offers of the tracked paths, and what matters and is left out of it and of what is protected already (`held`). */
function candidatesOf(tracked, held = []) {
  const rows = tracked.map(pathRow);
  const folders = Map.groupBy(rows.filter(({ key, inTool }) => key.includes('/') && !inTool), ({ key }) => key.split('/')[0]);
  const candidates = [...[...folders].flatMap(([top, own]) => offersIn(top, own)),
    ...rows.filter(({ isEntry }) => isEntry).map((row) => offerOf(row.key, [row]))].sort(byGlob);
  const covered = [...candidates.map(({ glob }) => glob), ...held];
  const matters = rows.map((row) => ({ key: row.key, matter: matterOf(row) }))
    .filter(({ key, matter }) => matter && !covered.some((glob) => globCovers(glob, key)));
  const named = [...new Map(matters.map(({ matter }) => [matter.glob, matter])).values()]; // each once
  const within = (glob) => named.some((other) => other.glob !== glob && globCovers(other.glob, glob));
  return { candidates, leftOut: named.filter(({ glob }) => !within(glob)).sort(byGlob) };
}

module.exports = { candidatesOf };
