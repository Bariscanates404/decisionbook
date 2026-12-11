// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The use-case map (contracts/usecases.json) is held to the code: every gate it names that is not planned refuses with its code in its
// file on its event, every gate serves a use case, every number it names is measured; the README's table is made from it.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const path = require('node:path');
const { isCode } = require('../../contracts/codes.cjs');
const MAP = require('../../contracts/usecases.json');
const { metrics } = require('../../contracts/telemetry.json');
const MANIFEST = require('../../package.json').atlasbound;

const PACKAGES = path.join(__dirname, '..', '..', '..');
const README = path.join(__dirname, '..', '..', 'README.md');
const [OPEN, END] = ['<!-- use cases: made from contracts/usecases.json -->', '<!-- use cases end -->'];
const PORT_EVENTS = ['PreToolUse']; // the port's own gate (the seal, the person's verbs) answers before any package's hook

// a number or code traced on this machine only: the file it names says it as a word of its own
const localTraced = ({ name, local }) => nodeFs.existsSync(path.join(PACKAGES, local))
  && new RegExp(`(?<![\\w-])${name}(?![\\w-])`, 'u').test(nodeFs.readFileSync(path.join(PACKAGES, local), 'utf8'));

/** Every way `map` does not hold to the code; [] when it does. */
function usecaseProblems(map) {
  const served = new Set(map.usecases.flatMap((one) => one.gates));
  const events = new Set([...MANIFEST.hooks.map((hook) => hook.event), ...PORT_EVENTS]);
  const verbs = new Set(MANIFEST.verbs.map((row) => row.words.join(' ')));
  const gateWrong = ([id, gate]) => {
    if (gate.planned) return [];
    const file = path.join(PACKAGES, gate.file);
    const text = nodeFs.existsSync(file) ? nodeFs.readFileSync(file, 'utf8') : null;
    return [...(text === null ? [`${id}: ${gate.file} does not exist`] : []),
      ...(text !== null && !text.includes(`'${gate.code}'`) ? [`${id}: ${gate.file} never refuses with ${gate.code}`] : []),
      ...(gate.file.startsWith('decisionbook/') && !isCode(gate.code) ? [`${id}: ${gate.code} is no code`] : []),
      ...(gate.event === 'verb' ? (verbs.has(gate.verb) ? [] : [`${id}: no verb ${gate.verb}`])
        : (events.has(gate.event) ? [] : [`${id}: no hook answers ${gate.event}`]))];
  };
  return [...map.usecases.flatMap((one) => [...one.gates, ...(one.heart ?? [])].filter((id) => !map.gates[id] || !one.gates.includes(id))
    .map((id) => `${one.id}: names ${id}, a gate it does not hold or that does not exist`)),
  ...Object.entries(map.gates).flatMap(gateWrong),
  ...Object.keys(map.gates).filter((id) => !served.has(id)).map((id) => `${id}: serves no use case`),
  ...map.usecases.flatMap((one) => one.telemetry.filter((n) => !n.planned && !(n.local ? localTraced(n) : metrics[n.name]))
    .map((n) => `${one.id}: ${n.name} is not measured`))];
}

/** The README's table of the map: a row per use case, its heart's gates in bold, the planned ones said so. */
function usecaseTable(map) {
  const planned = (word, one) => (one.planned ? `${word} (planned)` : word);
  const gateSaid = (one, id) => {
    const gate = map.gates[id];
    const said = planned(`${gate.event === 'verb' ? `\`${gate.verb}\`` : gate.event}: ${gate.code}`, gate);
    return (one.heart ?? []).includes(id) ? `**${said}**` : said;
  };
  return ['| Use case | What it is responsible for | Gates (event: code) | Measured by |', '|---|---|---|---|',
    ...map.usecases.map((one) => `| ${one.name} | ${one.responsibility} | ${one.gates.map((id) => gateSaid(one, id)).join('; ') || 'none'} | ${
      one.telemetry.map((n) => planned(n.local ? `${n.name} (local)` : n.name, n)).join(', ')} |`)].join('\n');
}

test('every gate the use-case map names refuses with its code in its file on its event, or is marked planned', () => {
  assert.deepEqual(usecaseProblems(MAP), []);
  assert.ok(MAP.usecases.find((one) => one.id === 'evidence-capture').heart.length === 3, 'record, prove and evidence are its heart');
});

test('a gate that does not exist, a gate that serves no use case and an unmeasured number are each named', () => {
  const gates = { ...MAP.gates, 'hunt-answer': { ...MAP.gates['hunt-answer'], code: 'hunt-gone' },
    stray: { event: 'Stop', file: 'decisionbook/steps/stop.cjs', code: 'stop-unrecorded' } };
  const usecases = MAP.usecases.map((one, i) => (i ? one : { ...one, gates: [...one.gates, 'no-such-gate'],
    telemetry: [{ name: 'never_measured' }, { name: 'never_traced', local: 'decisionbook/core/bugcount.cjs' }] }));
  const said = usecaseProblems({ gates, usecases }).join('\n');
  ['hunt-answer: decisionbook/steps/hunt.cjs never refuses with hunt-gone', 'stray: serves no use case', 'names no-such-gate',
    'never_measured is not measured', 'never_traced is not measured'].forEach((line) => assert.ok(said.includes(line), line));
});

test('the README\'s use-case table is the one the map makes', () => {
  const text = nodeFs.readFileSync(README, 'utf8');
  const block = text.slice(text.indexOf(OPEN) + OPEN.length, text.indexOf(END)).trim();
  assert.ok(text.includes(OPEN) && text.includes(END), 'the README holds the table\'s marks');
  assert.equal(block, usecaseTable(MAP), `put this table between the marks:\n${usecaseTable(MAP)}`);
});
