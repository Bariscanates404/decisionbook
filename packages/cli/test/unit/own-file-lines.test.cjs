// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A shell line that names the product's own file, judged by the part of it that can reach the file (test/fixtures/own-file-lines.json, one
// named case a line); and every plain write and read form, locked as it is (locked-lines.json, and the forms the plan gate is held to for a
// source file, shell-forms.json). The port's gate and `debug shell` are both asked, and their answers are one.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { debugShell } = require('../../debug/shell.cjs');
const { SETTINGS, shopIo, gateAnswer } = require('./own-file.helpers.cjs');
const LINES = require('../fixtures/own-file-lines.json');
const LOCKED = require('../fixtures/locked-lines.json');
const FORMS = require('../fixtures/shell-forms.json');

const shop = shopIo({ sealed: ['.decisionbook/'] });
const PLACES = { '{shop}': path.basename(shop.root), '{root}': shop.root, '{home}': shop.env.userHome() };
// what the refusal says of the part that is held, by a row's `says`: the kind, and the command it names
const SAYS = { apart: (command) => ` and also runs \`${command}\`, which I cannot tell only reads. Run the two parts as separate commands. Nothing was changed.`,
  over: () => ', and another part of it may change that file too. Run the parts as separate commands. Nothing was changed.',
  part: (command) => `. The part I cannot tell only reads is \`${command}\`. Nothing was changed. It holds hook rows`,
  code: (command) => `. I cannot tell what the text handed to \`${command}\` does to it. To read a record, use \`atlasbound decisionbook show\`. Nothing was changed.`,
  codeWrites: (command) => `. The text handed to \`${command}\` holds code that writes to it. To read a record, use \`atlasbound decisionbook show\`. Nothing was changed. It holds hook rows`,
  rule: () => ' its hooks off. It holds hook rows' };
/** The gate's answer to `line`, held to `answer`; debug shell gives the same one. */
async function answeredAs(line, answer) {
  const gate = gateAnswer(line, shop);
  assert.equal(gate?.key ?? null, answer === 'passes' ? null : 'cli.own-file');
  const { out, text } = await debugShell({ rest: [line] }, shop);
  assert.deepEqual(out.gate, gate && { verdict: gate.verdict, reason: gate.reason });
  assert.equal(text.includes(gate ? gate.reason : 'own-file'), Boolean(gate));
  return gate;
}

test('[I-73] a line that names the product\'s own file is held for the part that can reach it; debug shell answers the same', async (t) => {
  for (const { line: written, answer, why, says } of LINES) {
    const line = Object.entries(PLACES).reduce((text, [place, name]) => text.replaceAll(place, name), written);
    await t.test(`${answer}: ${why}: ${JSON.stringify(written)}`, async () => {
      const gate = await answeredAs(line, answer);
      const [kind, command] = says?.split(': ') ?? [];
      if (kind) assert.ok(gate.reason.includes(SAYS[kind](command)), gate.reason);
    });
  }
});

test('[I-73] every plain write form is held for a settings file and a record, and every plain read of one passes', async (t) => {
  for (const { form, line, answer } of LOCKED) {
    for (const file of [SETTINGS, '.decisionbook/a.jsonl']) await t.test(`${answer}: ${form}: ${file}`, () => answeredAs(line.replaceAll('{file}', file), answer));
  }
});

test('[I-73] every form that writes a protected source file is held where the file is the product\'s own', async (t) => {
  const own = (command) => command.replaceAll('app/models/user.rb', SETTINGS).replaceAll('app/models', '.claude').replaceAll('user.rb', 'settings.json');
  const written = FORMS.rows.filter(({ human, command }) => human.verdict === 'ask' && own(command) !== command && own(command).includes('.claude'));
  assert.equal(written.length, 107);
  for (const { from, command } of written) await t.test(from, () => answeredAs(own(command), 'refused'));
});

test('the trust list is judged by the same rule: a program beside a read of it passes, a part that can reach it is refused', () => {
  const io = shopIo({ sealed: [], keys: [], trustFiles: ['.treaty/trust.json'] });
  const answers = (lines) => lines.map((line) => gateAnswer(line, io)?.key ?? 'passes');
  assert.deepEqual(answers(['cat .treaty/trust.json; node -v', 'date -u; jq . .treaty/trust.json | sort', 'curl https://docs.treaty.dev/x', 'node -e "a.treatyOf(1)"']),
    Array(4).fill('passes'));
  assert.deepEqual(answers(['cat .treaty/trust.json; ed "$_"', 'ls .treaty | xargs rm', 'cd .treaty; npm test', 'f=.treaty/trust.json; ed "$f"', 'git stash; ls .treaty',
    'cd .[t]reaty; echo x > trust.json; ls ../.treaty', 'uniq .treaty/*', 'ln -s . l; cat .treaty/trust.json',
    'node -e \'f.rmSync(".treaty\\x2ftrust.json")\'', 'x=.treatyOf; rm -rf "${x%Of}"']), Array(10).fill('cli.trust-sealed'));
});
