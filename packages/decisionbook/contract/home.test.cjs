// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The person's home rows (contracts/home.json): each row written with the schema's version, read only at it; a line of no version, of
// another version or no JSON row is never read as a row and is named by debug decisionbook, never migrated. A lock holds no rows.
const test = require('node:test');
const assert = require('node:assert/strict');
const kit = require('@atlasbound/kit');
const decisionbook = require('@atlasbound/decisionbook');
const { bookWorld, ROOT } = require('./world.cjs');

test('a home row carries the schema version; a line of none, of another or no row is not read and is named by debug', async () => {
  const io = bookWorld({ files: { 'src/a.js': 'a\n' } });
  const here = (name) => kit.paths.hereKey(ROOT, 'decisionbook', name);
  io.home.writeAtomic(here('seen.json'), '{"policy":{"protect":["src/**"]},"at":"2026-11-01T00:00:00.000Z"}\n'); // no version
  io.home.append(here('yes.jsonl'), '{"v":1,"kind":"ready","id":"p","key":"k","at":"2026-11-01T00:00:00.000Z"}\n{"v":2,"kind":"ready"}\nnot a row\n');
  io.home.append(here(`recall-${kit.hash.sha256('s9').slice(0, 16)}.jsonl`), '{"t":"prompt"}\n');
  io.home.writeAtomic(here('yes.jsonl.lock'), 'held\n');
  const { out, text } = await decisionbook.debug.decisionbook(io, {});
  assert.deepEqual(out.home.unknown, [{ file: `recall-${kit.hash.sha256('s9').slice(0, 16)}.jsonl`, rows: 1 },
    { file: 'seen.json', rows: 1 }, { file: 'yes.jsonl', rows: 2 }]);
  assert.ok(text.includes('home file yes.jsonl: 2 line(s) not read'), text);
});
