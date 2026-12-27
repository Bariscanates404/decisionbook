// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// what the shell gate does for a protected source file and must go on doing (test/fixtures/locked-lines.json): the write forms no row of the
// shell tables holds (truth-shell*.test.cjs), and every plain read, through the real hook. The same lines asked of the product's own file
// are the port's: test/unit/own-file-lines.test.cjs.
const test = require('node:test');
const { tableWorld, againstHuman } = require('./truth-world.cjs');
const { policy } = require('../test/fixtures/shell-commands.json');
const LINES = require('../test/fixtures/locked-lines.json');

const FILE = 'app/models/user.rb'; // a danger path of the table's policy, outside its plan
const askedRows = (lines, human) => lines.map(({ form, line }) => ({ from: form, cwd: '', command: line.replaceAll('{file}', FILE), human }));

test('[I-73] each more write form of a protected source file is asked by its name, and each plain read of it is silent', async () => {
  const { repo, env } = tableWorld(policy);
  await againstHuman(repo, env, [...askedRows(LINES.filter((one) => one.asked === 'source'), { verdict: 'ask', file: FILE }),
    ...askedRows(LINES.filter((one) => one.answer === 'passes'), { verdict: 'allow' })]);
});

test('[I-73] an editor or awk -i inplace on a protected file is asked by name; awk that prints, a startup file, are silent', async () => {
  const { repo, env } = tableWorld(policy);
  const rows = (lines) => lines.map((line) => ({ form: line, line }));
  await againstHuman(repo, env, [...askedRows(rows(["awk -i inplace '{print}' {file}", "gawk --include=inplace -f x.awk {file}", 'vim -c wq {file}', "vi -es -c '%d' -c wq {file}",
    "ex -sc '%d|x' {file}", 'nano {file}', "printf 'w\\nq\\n' | ed -s {file}"]), { verdict: 'ask', file: FILE }),
  ...askedRows(rows(["awk '{print}' {file}", "awk -F: -v n=1 '{print $1}' {file}", 'source ~/.bashrc', '. "$HOME/.zshrc" && ls']), { verdict: 'allow' })]);
});
