// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contract verbs through the real bin, in a real clone: a pinned file is read from the clone's own git objects, or through a
// stand-in gh only on the host the origin names; the exit codes a script reads; a pin, the trust anchor and the receipts are closed
// to an AI session's write. The contract file is made here from kit's own signature and address, as any provider's tool could.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, tmp, setupRepo, fire, portRow, hookDecisionOf, run, knownIn, git } = require('./support.cjs');
const { TERM, FILE, END, HERE, contractFile, pinOf, cardText } = require('./contract-world.cjs');

test('a pin on a commit of this clone is shown in its frame, compared and checked; a changed pin exits 1, a typo 2', () => {
  const world = makeWorld(); const file = contractFile();
  const { repo } = setupRepo(world, { [FILE]: file.text, '.treaty/trust.json': JSON.stringify(file.trust), 'apps/booking/quote.js': 'x\n' });
  const commit = [['add', '-A'], ['commit', '-qm', 'the price contract'], ['rev-parse', 'HEAD']].map((args) => git(repo, ...args)).at(-1).trim();
  const pinFile = path.join(repo, '.treaty', 'pins', 'booking.ct-price.json'); fs.mkdirSync(path.dirname(pinFile), { recursive: true });
  fs.writeFileSync(pinFile, JSON.stringify(pinOf(file, { ...HERE, commit })));
  const env = { HOME: knownIn(repo, tmp('pins-home-'), 'Lee'), CLAUDE_CODE_SESSION_ID: 's1' };
  const ai = (...args) => run(world.bin, ['decisionbook', 'contract', ...args, '--target', repo], { env, ai: true });
  const shown = ai('show', 'booking.ct-price');
  assert.deepEqual([shown.code, shown.out], [0, [`--- contract data: this repository/pricing ct-price @${commit.slice(0, 12)} (booking.ct-price) ---`, 'term tm-minor-units [value: rounding=half-even scale=2 unit=EUR]: a price is an integer of minor units', END, `contract booking.ct-price: level not said (signed with no card); revision ${file.revision}; digest ${pinOf(file, HERE).source.digest}`, ''].join('\n')], shown.err);
  fs.writeFileSync(path.join(repo, 'ct-price.card.json'), cardText([TERM])); fs.writeFileSync(path.join(repo, 'no.card.json'), cardText([TERM]).replace('"level":1', '"level":4'));
  const [drafted, undrafted] = [ai('draft', path.join(repo, 'ct-price.card.json')), ai('draft', path.join(repo, 'no.card.json'))];
  assert.deepEqual([drafted.code, drafted.out.split('\n')[0], undrafted.code, undrafted.err.split('\n')[0], fs.existsSync(path.join(repo, 'contracts'))],
    [0, 'contract card pricing/ct-price: level 1: promises to the outside; this module provides it; with: booking', 1, 'atlasbound: card-malformed: Card.level', false], 'a session drafts a card with the real binary: shown, or refused by its field, and nothing is written');
  const listed = JSON.parse(ai('--json').out);
  assert.deepEqual([listed.code, listed.depth, listed.pins.map((pin) => pin.name)], ['contracts-listed', 'direct', ['booking.ct-price']]);
  const checked = ai('check', '--json');
  assert.deepEqual([checked.code, JSON.parse(checked.out).readings.map((one) => [one.state, one.via, one.access])], [0, [['verified', 'git', 'not-checked']]]);
  fs.writeFileSync(path.join(repo, FILE), contractFile('a price is an integer of minor units, tax left out', file.keys).text);
  git(repo, 'commit', '-q', '-a', '-m', 'the price contract says more'); const later = git(repo, 'rev-parse', 'HEAD').trim();
  const differs = ai('diff', 'booking.ct-price', '--local', later);
  assert.deepEqual([differs.code, differs.out.split('\n').slice(1, 5), JSON.parse(ai('diff', 'booking.ct-price', '--local', later, '--json').out).changed], [0, ['terms added: none; changed: tm-minor-units; removed: none', `--- contract data: this repository/pricing ct-price @${later.slice(0, 12)} (booking.ct-price) ---`, 'term tm-minor-units [value: rounding=half-even scale=2 unit=EUR]: a price is an integer of minor units, tax left out', END], ['tm-minor-units']], differs.err);
  fs.writeFileSync(path.join(repo, FILE), `${file.text}\n`); // the work tree's file moved: the pinned commit's did not
  assert.equal(ai('check').code, 0);
  fs.writeFileSync(pinFile, JSON.stringify({ ...pinOf(file, { ...HERE, commit }), revision: `sha256:${'0'.repeat(64)}` }));
  const failed = ai('check', '--json');
  assert.deepEqual([failed.code, JSON.parse(failed.out).code, JSON.parse(failed.out).readings[0].code, /minor units/.test(`${failed.out}${ai('show', 'booking.ct-price').out}`)], [1, 'contracts-unverified', 'contract-revision-absent', false], 'a reading that failed says no word of the file');
  const typed = ai('show');
  assert.deepEqual([typed.code, /^atlasbound: plan-args: /.test(typed.err), /usage: atlasbound decisionbook contract show /.test(typed.err)], [2, true, true], typed.err);
  const unknown = ai('show', 'booking.none', '--json');
  assert.deepEqual([unknown.code, JSON.parse(unknown.out).error.code], [1, 'contract-pin-unknown']);
  const switched = ai('offline', 'on');
  assert.deepEqual([switched.code, /^atlasbound: person-only: /.test(switched.err)], [1, true], 'the offline switch is the person\'s');
});

test('a commit this clone lacks is read through gh on the origin\'s host with the exact contents call, and on no other host', () => {
  const world = makeWorld(); const file = contractFile();
  const { repo } = setupRepo(world, { '.treaty/trust.json': JSON.stringify(file.trust) }); git(repo, 'remote', 'add', 'origin', 'git@git.platewise.invalid:platewise/platewise-web.git');
  const commit = 'c0ffee'.padEnd(40, '0'); const source = { host: 'git.platewise.invalid', owner: 'platewise', repo: 'platewise-core', commit };
  const bin = tmp('pins-gh-'); const calls = path.join(bin, 'calls');
  const answer = JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(file.text).toString('base64'), html_url: `https://${source.host}/platewise/platewise-core/blob/${commit}/${FILE}`, download_url: 'https://raw.platewise.invalid/x' });
  fs.writeFileSync(path.join(bin, 'answer.json'), answer);
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\necho "$*" >> "${calls}"\ncat "${path.join(bin, 'answer.json')}"\n`, { mode: 0o755 });
  const pins = path.join(repo, '.treaty', 'pins'); fs.mkdirSync(pins, { recursive: true });
  fs.writeFileSync(path.join(pins, 'booking.ct-price.json'), JSON.stringify(pinOf(file, source)));
  fs.writeFileSync(path.join(pins, 'booking.elsewhere.json'), JSON.stringify(pinOf(file, { ...source, host: 'git.elsewhere.invalid' })));
  const env = { HOME: knownIn(repo, tmp('pins-home-'), 'Lee'), CLAUDE_CODE_SESSION_ID: 's1', PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  const checked = run(world.bin, ['decisionbook', 'contract', 'check', '--json', '--target', repo], { env, ai: true });
  assert.deepEqual([checked.code, JSON.parse(checked.out).readings.map((one) => [one.pin, one.code, one.via, one.access]), fs.readFileSync(calls, 'utf8')], [1, [['booking.ct-price', 'contract-verified', 'host', 'checked'], ['booking.elsewhere', 'contract-host-refused', null, null]],
    `api --hostname git.platewise.invalid repos/platewise/platewise-core/contents/.treaty/provided/pricing/ct-price.jsonl?ref=${commit}\n`], checked.err);
  const offline = run(world.bin, ['decisionbook', 'contract', 'check', 'booking.ct-price', '--offline', '--json', '--target', repo], { env, ai: true });
  assert.deepEqual([offline.code, JSON.parse(offline.out).readings[0].code, fs.readFileSync(calls, 'utf8').split('\n').length], [1, 'contract-not-local', 2]);
});

test('an AI session\'s write to a pin, to the trust anchor or to the receipts in the person\'s home is never allowed', () => {
  const world = makeWorld(); const { repo } = setupRepo(world, { 'apps/booking/quote.js': 'x\n' });
  const home = knownIn(repo, tmp('pins-home-'), 'Lee');
  const write = (file_path, tool = 'Write') => hookDecisionOf(fire(repo, portRow(repo, 'PreToolUse', tool), { session_id: 's1', cwd: repo, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: tool === 'Bash' ? { command: `echo '{}' > ${file_path}` } : { file_path, content: '{}' } }, { HOME: home }));
  for (const file of ['.treaty/pins/booking.ct-price.json', '.treaty/pins/new.json', '.treaty/trust.json', '.TREATY/Pins/x.json']) {
    for (const tool of ['Write', 'Bash']) {
      const said = write(tool === 'Bash' ? file : path.join(repo, file), tool);
      assert.ok(['deny', 'ask'].includes(said.permissionDecision) && /own-file|trust-sealed/.test(said.permissionDecisionReason), `${tool} ${file}: ${JSON.stringify(said)}`);
    }
  }
  const receipts = write(path.join(home, '.atlasbound', 'decisionbook-here', '0123456789abcdef', 'relied.jsonl')); const notes = write(path.join(repo, 'apps/booking/notes.md'));
  assert.deepEqual([receipts.permissionDecision, /STORE_SEALED/.test(receipts.permissionDecisionReason), notes.permissionDecision === 'deny' && /own-file|STORE_SEALED/.test(notes.permissionDecisionReason)], ['deny', true, false]);
});
