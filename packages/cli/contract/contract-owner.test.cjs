// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contract verbs that write, through the real bin: only a person at their own terminal runs them (an AI session is refused
// before any of them starts); the signing key is a private file of the person's home that no output, trace or repository file
// holds; and what a provider published and committed is what a consumer accepts, reads and checks.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { AFFECTS, readInSession, makeWorld, tmp, setupRepo, run, knownIn, git, writeFiles, typedYes } = require('./support.cjs');
const { cardText } = require('./contract-world.cjs');

const TERMS = [{ id: 'tm-minor-units', kind: 'value', says: { unit: 'EUR', scale: 2, rounding: 'half-even' }, text: 'a price is an integer of minor units' }];
const FILE = '.treaty/provided/pricing/ct-price.jsonl';
/** Every file under `dir` (the git folder left out) that holds `text`. */
const holding = (dir, text) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name)).filter((file) => !file.includes(`${path.sep}.git${path.sep}`))
  .filter((file) => fs.readFileSync(file).includes(text));

test('key, trust, publish and accept are a person\'s: an AI session is refused each; the private key stays in the home, 0600', () => {
  const world = makeWorld(); const { repo } = setupRepo(world, { 'apps/booking/quote.js': 'x\n' });
  git(repo, 'remote', 'add', 'origin', 'https://git.platewise.invalid/platewise/platewise-core.git'); const home = knownIn(repo, tmp('owner-home-'), 'Lee');
  const terms = path.join(home, 'drafts', 'terms.json'); // the person's own file, in no repository: typed by its whole path
  writeFiles(home, { 'drafts/terms.json': cardText(TERMS) });
  const contract = (args, by = {}) => run(world.bin, ['decisionbook', 'contract', ...args, '--target', repo], { env: { HOME: home, ...by.env }, ai: Boolean(by.ai) });
  const asAi = { ai: true, env: { CLAUDE_CODE_SESSION_ID: 's1' } };
  for (const args of [['key', '--seat', 'lee'], ['trust', '--policy', `sha256:${'a'.repeat(64)}`], ['publish', 'pricing', 'ct-price', '--terms', terms], ['accept', 'booking.ct-price', '--local', '0'.repeat(40), '--digest', `sha256:${'a'.repeat(64)}`, '--revision', `sha256:${'b'.repeat(64)}`]]) {
    const refused = contract(args, asAi);
    assert.deepEqual([refused.code, /^atlasbound: person-only: /.test(refused.err)], [1, true], `${args[0]}: ${refused.err}`);
  }
  assert.deepEqual([fs.existsSync(path.join(home, '.atlasbound', 'treaty')), fs.existsSync(path.join(repo, '.treaty'))], [false, false], 'a refused verb wrote nothing');
  const [key, pem] = [JSON.parse(contract(['key', '--seat', 'lee', '--json']).out), path.join(home, '.atlasbound', 'treaty', 'key.pem')];
  const body = fs.readFileSync(pem, 'utf8').trim().split('.').at(-1); // the sealed key itself
  assert.deepEqual([key.code, key.seat, fs.statSync(pem).mode & 0o777, fs.statSync(path.dirname(pem)).mode & 0o777], ['contract-key-made', 'lee', 0o600, 0o700]);
  const held = contract(['key', '--seat', 'lee']); assert.deepEqual([held.code, held.out.includes(key.publicKey), `${held.out}${held.err}`.includes(body)], [0, true, false]);
  assert.equal(contract(['publish', 'pricing', 'ct-price', '--terms', path.join(repo, 'terms.json')]).code, 1, 'a card file that is not there is refused by its name');
  const untrusted = JSON.parse(contract(['publish', 'pricing', 'ct-price', '--terms', terms, '--json']).out).error; assert.deepEqual([untrusted.code, untrusted.next.length], ['contract-policy-untrusted', 1]);
  fs.symlinkSync(terms, path.join(repo, '.gitattributes')); const linked = contract(['trust', '--seat', 'lee', '--key', key.publicKey]); fs.unlinkSync(path.join(repo, '.gitattributes')); // a link where the file belongs
  assert.deepEqual([linked.code, linked.err, fs.existsSync(path.join(repo, '.treaty')), fs.readFileSync(terms, 'utf8')], [1, 'atlasbound: contract-attributes-invalid: .gitattributes\n', false, cardText(TERMS)], 'refused by its name; nothing written, through it or beside it');
  assert.equal(contract(['trust', '--seat', 'lee', '--key', key.publicKey]).code, 0); assert.equal(contract(['trust', '--policy', untrusted.next[0].split(' ')[5]]).code, 0);
  const published = JSON.parse(contract(['publish', 'pricing', 'ct-price', '--terms', terms, '--json']).out);
  assert.deepEqual([published.code, published.file, published.records, published.replaces], ['contract-published', FILE, 4, null]);
  const commit = [['add', '-A'], ['commit', '-qm', 'the price contract'], ['rev-parse', 'HEAD']].map((args) => git(repo, ...args)).at(-1).trim();
  const accepted = contract(['accept', 'booking.ct-price', '--consumer', 'booking', '--paths', 'apps/booking/**', '--provider-module', 'pricing', '--contract', 'ct-price', '--local', commit, '--path', FILE, '--digest', published.digest, '--revision', published.revision, '--json']);
  assert.deepEqual([accepted.code, JSON.parse(accepted.out).to], [0, { commit, revision: published.revision, digest: published.digest }], accepted.err);
  const pin = JSON.parse(fs.readFileSync(path.join(repo, '.treaty', 'pins', 'booking.ct-price.json'), 'utf8'));
  assert.deepEqual([pin.schema, pin.terms, pin.accepted.by, pin.source.host], ['treaty-pin/1', ['tm-minor-units'], 'Lee', null]);
  const checked = contract(['check', '--json'], asAi);
  assert.deepEqual([checked.code, JSON.parse(checked.out).readings.map((one) => one.state)], [0, ['verified']], 'what was published and accepted is read by anyone');
  assert.deepEqual([holding(repo, body), holding(home, body)], [[], [pem]], 'the private key is in its one file and nowhere else');
  // which term records count (PD95): one written after this clone read the term as it stands, or certified by the plan's READY record
  const ab = (args, at = repo, HOME = home) => run(world.bin, ['decisionbook', ...args, '--target', at], { env: typedYes({ HOME }).env }); const rec = (...ids) => JSON.stringify(ids.map((id) => ({ t: 'assumption', text: `${id}: the quote keeps it`, why: 'the contract ct-price', changes: 'nothing-seen' })));
  const unnamed = (id, at, HOME, j = JSON.parse(ab(['ready', id, '--json'], at, HOME).out)) => (j.ready ? 'READY' : j.unmet.map((row) => row.unnamed ?? row.code)); const READ = { t: 'research', tool: 'grep', asked: 'round(', answer: 'one call', source: 'apps/booking/quote.js:1' };
  const id = ab(['new', JSON.stringify({ title: 'Round the quote once', why: 'totals are off by a cent', kind: 'refactor', level: 'micro', records: [READ, AFFECTS, ...JSON.parse(rec('tm-minor-units'))] })]).out.split(' ')[0]; // a guess: no file planned, nothing of the contract read
  readInSession(world.bin, repo, id, ['apps/booking/quote.js'], { HOME: home });
  ab(['add', id, JSON.stringify([{ t: 'link', rel: 'plans', to: 'file:apps/booking/quote.js', why: 'the rounding' }, { t: 'confirm', by: 'developer', said: 'yes' }])]);
  const release = (list, name = 'ct-price') => { writeFiles(home, { 'drafts/terms.json': cardText(list, name) }); const r = JSON.parse(contract(['publish', 'pricing', name, '--terms', terms, '--json']).out); const at = [['add', '-A'], ['commit', '-qm', 'a release'], ['rev-parse', 'HEAD']].map((args) => git(repo, ...args)).at(-1).trim(); return { r, at, accept: (pin, more = []) => contract(['accept', pin, ...more, '--local', at, '--path', FILE, '--digest', r.digest, '--revision', r.revision]).code }; }; const TAX = { id: 'tm-tax', kind: 'decision', says: { key: 'tax-in-own-field' }, text: 'an amount excludes tax' };
  const [a, a2] = [unnamed(id), ab(['add', id, rec('tm-minor-units')]).out.includes(`${id} READY as small fix`)]; const r2 = release([...TERMS, TAX]); const b = [r2.accept('booking.ct-price'), unnamed(id), ab(['add', id, rec('tm-tax')]).out.includes(`${id} READY as small fix`)];
  const r3 = release([{ ...TERMS[0], text: 'a price is a whole number of minor units' }, TAX]); const c = [r3.accept('booking.ct-price'), unnamed(id), ab(['add', id, rec('tm-minor-units')]).out.includes(`${id} READY as small fix`)];
  const e = [r3.accept('admin.ct-price', ['--consumer', 'admin', '--paths', 'apps/admin/**', '--provider-module', 'pricing', '--contract', 'ct-price']), ab(['add', id, JSON.stringify([{ t: 'link', rel: 'plans', to: 'file:apps/admin/quote.js', why: 'the same rounding' }, { t: 'confirm', by: 'developer', said: 'yes' }])]).code, unnamed(id)];
  [['add', '-A'], ['commit', '-qm', 'the plan']].forEach((args) => git(repo, ...args)); const other = tmp('owner-clone-'); git(path.dirname(other), 'clone', '-q', repo, other); const d = unnamed(id, other, knownIn(other, tmp('owner-home-b-'), 'Ada'));
  assert.deepEqual([a, a2, b, c, e, d], [['ready-gap-unasked', ['booking.ct-price#tm-minor-units']], true, [0, [['booking.ct-price#tm-tax']], true], [0, [['booking.ct-price#tm-minor-units']], true], [0, 0, 'READY'], 'READY'],
    '(a) a guess before any reading names nothing, and shows nothing seen; (b) a moved pin asks only the term it added; (c) a changed term is asked again; (e) a second pin on that source: the records count; (d) another clone: the READY record certifies them');
});
