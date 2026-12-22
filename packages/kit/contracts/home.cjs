// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE data home mark: a company's word that its data goes to its own Team server, never to AtlasBound's services. A repository's committed
// `.team/home.json` (io/connected homeMarked writes it), else the machine's ATLASBOUND_DATA_HOME, names that server. Pure: the caller reads
// the file and the variable at its entry. A mark that does not read is a mark all the same, its server unknown: it fails closed.
const { jsonOrNull } = require('./validate.cjs');

// `connection`: a clone's own file of its connection, there from its connect on, on or off; `commit`: said where the mark is new
const HOME = Object.freeze({ file: '.team/home.json', connection: '.team/connection.json',
  env: 'ATLASBOUND_DATA_HOME', schema: 'data-home/1',
  commit: 'One person, not an AI session, commits .team/home.json, once for the repository (git add -f .team/home.json, also where git ' +
    'ignores it): until then a clone that is not connected yet sends its usage reports to AtlasBound.' });

const serverOrNull = (text) => (typeof text === 'string' && URL.canParse(text) && ['https:', 'http:'].includes(new URL(text).protocol)
  ? text : null);

/** The mark `fileText` (the committed file's text, null where there is none) and `envValue` (the variable's, null where unset) say ->
 * { server: a URL or null, from: 'repository' | 'machine' } | null where neither marks a home. */
function dataHomeOf(fileText, envValue) {
  if (fileText !== null) {
    const held = jsonOrNull(fileText); // not JSON: still a mark, its server unknown
    return { server: held?.schema === HOME.schema ? serverOrNull(held.server) : null, from: 'repository' };
  }
  return envValue ? { server: serverOrNull(envValue), from: 'machine' } : null;
}

/** The text of the committed mark naming `server`. */
const homeText = (server) => `${JSON.stringify({ schema: HOME.schema, server }, null, 2)}\n`;

module.exports = { HOME, dataHomeOf, homeText };
