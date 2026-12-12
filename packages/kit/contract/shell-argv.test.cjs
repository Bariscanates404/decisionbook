// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Black box: inline code reads the words its command line gives after the code as its own arguments (`node -e '<code>' a b` holds a
// and b in process.argv[1] and [2]); a write to one of them is placed at that word, as a write to the literal word would be. Where the
// word cannot be told (it expands, it is not there, an option before it shifts what the program hands over) the write stays unplaced.
const test = require('node:test');
const assert = require('node:assert/strict');
const kit = require('@atlasbound/kit');

const { writtenBy } = kit.text.shell;
const placedAt = (command) => [writtenBy(command).writes.map(({ path }) => path), writtenBy(command).unplaced];
const writeCall = (target) => `require("fs").writeFileSync(${target}, "x")`;
// a multi-line command that splits a draft: refused before as a write the gate could not place
const SPLIT = `f=.atlasbound/drafts/s/plan.json && node -e '\nconst fs=require("fs");const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
fs.writeFileSync(process.argv[2],JSON.stringify(a.filter(r=>r.t!=="decision"),null,1))' $f .atlasbound/drafts/s/part1.json && atlasbound decisionbook add p --file .atlasbound/drafts/s/part1.json 2>&1 | head -30`;

test('a write to an argument of inline code is placed at the word its command line gives there', () => {
  for (const [command, files] of [
    [SPLIT, ['.atlasbound/drafts/s/part1.json']],
    [`node -e '${writeCall('process.argv[1]')}' app/a.js`, ['app/a.js']],
    [`node -e '\nconst out = process.argv[2];\n${writeCall('out')}' app/a.js tmp/b.js`, ['tmp/b.js']],
    [`python3 -c 'import sys; open(sys.argv[2], "w")' app/a.py tmp/b.py`, ['tmp/b.py']],
    [`ruby -e 'File.write(ARGV[0], "x")' app/a.rb`, ['app/a.rb']],
  ]) assert.deepEqual(placedAt(command), [files, false], command);
});

test('an argument the command line does not tell stays unplaced: an expansion, a missing word, the runtime, an option', () => {
  for (const target of ['process.argv[1]', 'process.argv[3]', 'process.argv[0]']) {
    assert.deepEqual(placedAt(`node -e '${writeCall(target)}' $F app/a.js`), [[], true], target);
  }
  assert.deepEqual(placedAt(`node -e '${writeCall('process.argv[1]')}' -- app/a.js`), [[], true], 'node drops the --, so the word is not told');
  assert.deepEqual(placedAt(`python3 -c 'open(sys.argv[1], "w")' -x app/a.py`), [[], true]);
});
