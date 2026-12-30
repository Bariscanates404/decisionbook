// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contract verbs a person runs: this device's key is made once and never said; the trust anchor is written whole; a publish
// appends four signed records that stand under treaty's own review; a pin is written only for exactly the bytes and the revision
// its owner named, read and verified on this machine, and a moved pin continues the line it was on.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, relayed } = require('@atlasbound/decisionbook');
const { typedSecret } = require('./confirming.cjs');
const kit = require('@atlasbound/kit');
const treaty = require('@atlasbound/treaty');
const { HOST, TERMS, commitOf, providerOf, pinnedAt, relayedOf, pinnedWorld, contractCardOf } = require('./pinned.cjs');
const { READING, PERSON, handed } = require('./world.cjs');

const ORIGIN = 'https://git.platewise.invalid/platewise/platewise-core.git';
const PEM = '.atlasbound/treaty/key.pem';
const FILE = '.treaty/provided/pricing/ct-price.jsonl';
const PIN = '.treaty/pins/booking.ct-price.json';
const stopped = (run) => run.then(() => null, (err) => [err.code, ...(err.routes ?? [])]);
const recordsIn = (io, file) => io.fs.readText(file).trim().split('\n').map((line) => JSON.parse(line));
/** The card pricing publishes: its contract ct-price, a promise to the outside, with `terms`. */
const priceCard = (terms, change = {}) => JSON.stringify(contractCardOf({ module: 'pricing', contract: 'ct-price', level: 1, with: 'booking',
  scope: ['apps/pricing/**'], terms, ...change }));
/** A provider's clone whose owner made their key and typed their own seat and policy into its trust anchor. */
async function providerClone(origin = ORIGIN) {
  const io = pinnedWorld({ origin, files: { 'terms.json': priceCard([TERMS.minor, TERMS.writer]), '.gitattributes': '*.png binary' } });
  const key = (await verbs.contractKey(io, { flags: { seat: 'emma' }, secret: typedSecret })).out;
  const untrusted = await stopped(verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret }));
  await verbs.contractTrust(io, { flags: { seat: 'emma', key: key.publicKey } });
  await verbs.contractTrust(io, { flags: { policy: untrusted[1].split(' ')[5] } });
  return { io, key, untrusted };
}

test('an origin that is a path on disk signs the repository\'s name as the organisation, and says so', async () => {
  const { io } = await providerClone('/srv/demo-world/remotes/platewise-core.git');
  const out = (await verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret })).out;
  assert.deepEqual([...new Set(recordsIn(io, FILE).map((record) => record.signed.organisation))], ['platewise-core']);
  assert.equal(out.onDisk, 'platewise-core', 'the publish line says the origin is a path on disk, and which name was signed');
});

test('[I-34] key makes this device\'s signing key once, says the public half only, and never makes another', async () => {
  const io = pinnedWorld();
  const made = await verbs.contractKey(io, { flags: { seat: 'emma' }, secret: typedSecret });
  const pem = io.home.readText(PEM);
  assert.deepEqual([made.out.code, made.out.seat, /^[A-Za-z0-9_-]{43}$/.test(made.out.publicKey), kit.keylock.isLocked(pem)],
    ['contract-key-made', 'emma', true, true]);
  const again = await verbs.contractKey(io, { flags: { seat: 'another' }, secret: typedSecret });
  assert.deepEqual([again.out, io.home.readText(PEM)], [{ code: 'contract-key-held', seat: 'emma', publicKey: made.out.publicKey }, pem]);
  io.home.remove('.atlasbound/treaty/key.json'); // only the key itself is left: its public half is said again from it
  assert.equal((await verbs.contractKey(io, { flags: { seat: 'emma' }, secret: typedSecret })).out.publicKey, made.out.publicKey);
  const body = pem.trim().split('.').at(-1); // the sealed key itself
  const said = `${JSON.stringify([made, again])}${io.fs.readText('.atlasbound/trace/r1.ndjson')}`;
  assert.equal(said.includes(body), false, 'the private key is in no answer, text or trace row');
  assert.deepEqual(await stopped(verbs.contractKey(io, { flags: {} })), ['plan-args']);
});

test('trust adds a seat\'s key or a policy to the anchor and writes it whole; a file that is no anchor is refused as it is', async () => {
  const io = pinnedWorld();
  const key = kit.sign.keyPair().publicKey;
  const first = await verbs.contractTrust(io, { flags: { seat: 'emma', key } });
  const policy = `sha256:${'a'.repeat(64)}`;
  await verbs.contractTrust(io, { flags: { seat: 'emma', key } });
  const second = await verbs.contractTrust(io, { flags: { policy } });
  assert.deepEqual([first.out, second.out], [{ code: 'contract-trust-kept', seats: 1, policies: 0, added: [{ seat: 'emma', kind: 'person', key }] },
    { code: 'contract-trust-kept', seats: 1, policies: 1, added: [] }]);
  assert.deepEqual(JSON.parse(io.fs.readText(treaty.LAYOUT.trust)), { seats: { emma: { kind: 'person', keys: [key] } }, administrators: [], policies: [policy] });
  for (const flags of [{ seat: 'emma' }, { seat: 'emma', key: 'short' }, { policy: 'sha256:xyz' }, { seat: 'emma', key, policy }, { seat: 'emma', key, kind: 'robot' }]) {
    assert.deepEqual(await stopped(verbs.contractTrust(io, { flags })), ['plan-args'], JSON.stringify(flags));
  }
  io.fs.writeAtomic(treaty.LAYOUT.trust, '{"seats":[]}');
  assert.deepEqual((await stopped(verbs.contractTrust(io, { flags: { policy } }))).slice(0, 1), ['contract-record-refused']);
  assert.equal(io.fs.readText(treaty.LAYOUT.trust), '{"seats":[]}');
});

test('trust --source adds a relayed copy\'s signers only for the keys its person typed, under them alone, joining no seat held', async () => {
  const [pricing, forger] = [providerOf(), providerOf()]; // the forger re-signs the same terms under the seat emma with its own key
  const [first, forged] = [pricing.revise([TERMS.minor]), forger.revise([TERMS.minor])];
  const io = pinnedWorld();
  const linkAt = (digit) => `https://${HOST}/platewise/platewise-core/blob/${commitOf(digit)}/${pricing.path}`;
  const trust = (flags) => verbs.contractTrust(io, { flags });
  const kept = (signers) => relayed.kept(io.home, relayedOf(pricing, first, { signers }));
  const [emma] = relayedOf(pricing, first).signers;
  const [fake] = relayedOf(forger, forged).signers;
  const refusedAs = async (flags) => [(await stopped(trust(flags)))[0], io.fs.readText(treaty.LAYOUT.trust)];
  assert.deepEqual(await refusedAs({ source: linkAt(1), key: emma.key }), ['contract-copy-missing', null], 'no copy here');
  kept(null);
  relayed.kept(io.home, relayedOf(forger, forged, { commit: commitOf(2) }));
  assert.deepEqual(await stopped(trust({ source: linkAt(1) })), ['plan-args'], 'the provider\'s key is typed, never taken from the courier');
  for (const flags of [{ source: linkAt(1), key: fake.key }, { source: linkAt(2), key: emma.key }]) {
    assert.deepEqual(await refusedAs(flags), ['contract-key-other', null], 'a key the person did not type, a re-signed forgery too');
  }
  const other = { ...emma, key: kit.sign.keyPair().publicKey };
  for (const [signers, why] of [[[other], 'signer-unknown'], [[emma, { ...other, seat: 'mallory' }], 'signers-other']]) {
    kept(signers);
    assert.deepEqual(await refusedAs({ source: linkAt(1), key: signers.map((one) => one.key).join(',') }), ['contract-record-refused', null], why);
  }
  kept(null);
  assert.deepEqual((await trust({ source: linkAt(1), key: emma.key })).out, { code: 'contract-trust-kept', seats: 1, policies: 1, added: [emma] });
  const anchor = io.fs.readText(treaty.LAYOUT.trust);
  assert.deepEqual(JSON.parse(anchor), { ...pricing.trust, administrators: [] });
  assert.deepEqual(await refusedAs({ source: linkAt(2), key: fake.key }), ['contract-seat-held', anchor], 'a forger\'s key never joins a seat trusted here');
  assert.deepEqual(await stopped(trust({ source: linkAt(1), key: emma.key, seat: 'emma' })), ['plan-args'], 'a link names its seats');
});

test('[I-37] publish appends four signed records that stand under treaty\'s review; a changed term is a new revision of it', async () => {
  const { io, key, untrusted } = await providerClone();
  assert.deepEqual([untrusted[0], untrusted[1] === handed(`decisionbook contract trust --policy ${untrusted[1].split(' ')[5]}`), io.fs.exists(FILE), io.fs.readText('.gitattributes')],
    ['contract-policy-untrusted', true, false, '*.png binary\n.treaty/** -text\n'], 'a policy the anchor does not vouch for writes nothing and says the line that vouches; trust kept .treaty byte-exact once');
  const first = (await verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret })).out;
  const [trust, bytes] = [JSON.parse(io.fs.readText(treaty.LAYOUT.trust)), Buffer.from(io.fs.readText(FILE), 'utf8')];
  const judged = treaty.fileReading(bytes, trust, { contract: 'ct-price' });
  assert.deepEqual([first.code, first.file, first.records, first.replaces, first.revision, first.digest, first.policy],
    ['contract-published', FILE, 4, null, judged.revision, `sha256:${kit.hash.sha256(bytes)}`, trust.policies[0]]);
  const records = recordsIn(io, FILE);
  assert.deepEqual(records.map((record) => [record.signed.type, record.signed.organisation, record.signed.author, record.key]), ['contract-revision', 'proposal', 'approval', 'acceptance'].map((type) => [type, 'platewise', 'emma', key.publicKey]));
  assert.deepEqual([records[1].signed.body.revision, records[1].signed.body.replaces, records[3].signed.body.revision, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(records[0].signed.time)],
    [treaty.recordId(records[0]), null, first.revision, true], 'a proposal names record ids, the acceptance the revision address');
  assert.deepEqual(await verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret }).catch((err) => [err.message, ...err.routes]),
    [`contract-revision-same: ${first.revision} in ${FILE}`, 'A consumer accepts that revision as it is. To publish again, change a term or the level of the card; a name alone is nothing to publish.'],
    'the same terms again are no new revision: the one that stands and its file are named');
  const lf = io.fs.readText(FILE);
  io.fs.writeAtomic(FILE, lf.replace(/\n/g, '\r\n')); io.fs.writeAtomic('.gitattributes', '*.png binary\r\n'); // as git checks it out under core.autocrlf, the line not yet there
  assert.deepEqual([(await stopped(verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret }))).join(' '), io.fs.readText('.gitattributes'), io.fs.writeAtomic(FILE, lf)], [`contract-file-invalid git turned the line ends of ${FILE} into CRLF on checkout (core.autocrlf), so its records no longer read as signed; .gitattributes now keeps .treaty files byte-exact: run git rm --cached -q -- ${FILE}, then git checkout HEAD -- ${FILE}, and publish again`, '*.png binary\r\n.treaty/** -text\r\n', undefined], 'a CRLF checkout is named as the cause, with the one fix; the line is added in the file\'s own line ends');
  io.fs.writeAtomic('terms.json', priceCard([{ ...TERMS.minor, says: { ...TERMS.minor.says, scale: 0 } }, TERMS.writer])); io.fs.remove('.gitattributes'); io.fs.makeDir('.gitattributes'); // a folder where the file belongs: refused by its name, nothing written
  assert.deepEqual([await verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret }).catch((err) => err.message), io.fs.readText(FILE) === lf, io.fs.removeEmpty('.gitattributes')], ['contract-attributes-invalid: .gitattributes', true, true]);
  const second = (await verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json', name: 'price' } , secret: typedSecret })).out;
  const grown = recordsIn(io, FILE);
  assert.deepEqual([second.replaces, second.revision !== first.revision, grown.length, grown[5].signed.body.replaces, grown[4].signed.predecessors],
    [first.revision, true, 8, treaty.recordId(records[0]), [treaty.recordId(records[0])]]);
  assert.equal(treaty.fileReading(Buffer.from(io.fs.readText(FILE), 'utf8'), trust, { contract: 'ct-price' }).revision, second.revision);
  io.fs.writeAtomic('terms.json', priceCard([{ id: 'tm-x', kind: 'no-such-kind', says: {}, text: 'x' }]));
  assert.deepEqual((await stopped(verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret }))).slice(0, 1), ['card-malformed']);
  assert.equal(recordsIn(io, FILE).length, 8, 'a refused publish writes nothing');
  const bare = pinnedWorld({ origin: ORIGIN, files: { 'terms.json': priceCard([TERMS.minor]) } });
  assert.deepEqual(await stopped(verbs.contractPublish(bare, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret })).then((said) => said[0]), 'contract-key-missing');
});

test('publish signs a card: its revision carries the level, the answer says what a consumer trusts, no other file is signed', async () => {
  const { io, key } = await providerClone();
  const published = await verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret });
  const { out } = published;
  assert.deepEqual([out.level, out.seat, out.key, recordsIn(io, FILE)[0].signed.body.level, recordsIn(io, FILE)[0].signed.body.terms.length],
    [1, 'emma', key.publicKey, 1, 2]);
  assert.equal(published.text, [`contract pricing/ct-price published in ${FILE}: level 1: promises to the outside; revision ${out.revision} (replaces none), digest ${out.digest}; commit ${FILE} and .gitattributes; a consumer accepts it with contract accept, naming this digest and revision`,
    `a consumer's owner trusts these records with your seat emma, key ${key.publicKey} and policy ${out.policy}`, ''].join('\n'));
  const lf = io.fs.readText(FILE);
  const refusedWith = async (text) => {
    io.fs.writeAtomic('terms.json', text);
    return stopped(verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret }));
  };
  assert.deepEqual(await refusedWith(JSON.stringify([TERMS.minor, TERMS.writer])), ['card-malformed', 'A card is one JSON object of exactly the keys card ("contract-card/1"), module, contract, level (1, 2 or 3), side (provides or expects), with, scope (globs) and terms; fix the field named and run atlasbound decisionbook contract draft on the file again.'],
    'a bare list of terms is no card, and the refusal says what a card is');
  assert.deepEqual(await refusedWith(priceCard([TERMS.retry], { side: 'expects' })), ['card-expects', 'Commit the card and bind its tests; only a card whose side is provides is signed and published.']);
  assert.deepEqual((await refusedWith(priceCard([TERMS.retry], { contract: 'ct-other' }))).slice(0, 1), ['card-other']);
  io.fs.writeAtomic('schemas/price.json', '{}');
  const bySchema = (digest) => priceCard([{ id: 'route.price', kind: 'http-route', says: { method: 'GET', path: '/price', errors: [404] }, text: 'One price.',
    schema: { path: 'schemas/price.json', digest } }]);
  assert.deepEqual((await refusedWith(bySchema(`sha256:${'0'.repeat(64)}`))).slice(0, 1), ['card-schema-moved'], 'a digest nobody compared is never signed');
  io.fs.writeAtomic('contracts/billing/ct-price.card.json', priceCard([TERMS.retry]));
  assert.deepEqual(await stopped(verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'contracts/billing/ct-price.card.json' } , secret: typedSecret })),
    ['card-misplaced', 'Move the file there, or change module and contract in the card.'], 'a publish judges the card as draft does, its path included');
  assert.deepEqual([await stopped(verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'none.json' } , secret: typedSecret })), io.fs.readText(FILE)], [['card-missing', 'Give the path of the card file, from the folder you are in.'], lf],
    'a refused publish writes nothing');
  const level3 = await refusedWith(priceCard([TERMS.minor, TERMS.writer], { level: 3 })); // null: it was signed
  const again = recordsIn(io, FILE);
  assert.deepEqual([level3, again.length, again[4].signed.body.level, treaty.revisionMeaning(again[4]).address === out.revision,
    treaty.fileReading(Buffer.from(io.fs.readText(FILE), 'utf8'), JSON.parse(io.fs.readText(treaty.LAYOUT.trust)), { contract: 'ct-price' }).level],
  [null, 8, 3, true, 3], 'the same terms at another level are published as a new record of the same revision address, so a pin on it stays');
  assert.equal((await stopped(verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: 'terms.json' } , secret: typedSecret })))[0], 'contract-revision-same');
});

test('the list says cards and pins by level with how each card stands, and show says a card with the pins here that rely on it', async () => {
  const { io } = await providerClone();
  const [PRICE, QUOTES, TAX] = ['ct-price', 'quotes', 'tax-rates'].map((contract) => `contracts/pricing/${contract}.card.json`);
  io.fs.writeAtomic(PRICE, priceCard([TERMS.minor, TERMS.writer]));
  io.fs.writeAtomic(QUOTES, priceCard([TERMS.retry], { contract: 'quotes', level: 3 }));
  io.fs.writeAtomic(TAX, priceCard([TERMS.retry], { contract: 'tax-rates', level: 2, side: 'expects', with: 'the tax service' }));
  const { out: made } = await verbs.contractPublish(io, { rest: ['pricing', 'ct-price'], flags: { terms: PRICE } , secret: typedSecret });
  const version = { digest: made.digest, revision: made.revision, terms: [TERMS.minor, TERMS.writer] };
  io.fs.writeAtomic(PIN, JSON.stringify(pinnedAt({ module: 'pricing', contract: 'ct-price', path: FILE }, version, { here: true })));
  const listed = await verbs.contractList(io);
  assert.deepEqual(listed.text.split('\n').slice(0, 7), ['level 1: promises to the outside',
    `  card pricing/ct-price (published, revision ${made.revision}, digest ${made.digest}): this module provides it, 2 term(s); ${PRICE}`,
    '  contract booking.ct-price: this repository/pricing ct-price @111111111111 relies on tm-minor-units, tm-writer',
    'level 2: we depend on', `  card pricing/tax-rates (committed and tested, never published): this module expects it of another party, 1 term(s); ${TAX}`,
    'level 3: inside', `  card pricing/quotes (draft, not published): this module provides it, 1 term(s); ${QUOTES}`]);
  assert.deepEqual([listed.out.cards.map((one) => one.state), listed.out.pins.map((pin) => pin.level)], [['published', 'draft', 'expects'], [1]]);
  const shown = await verbs.contractShow(io, { rest: ['pricing/ct-price'] });
  assert.deepEqual(shown.text.split('\n'), ['contract card pricing/ct-price: level 1: promises to the outside; this module provides it; with: booking',
    'scope: apps/pricing/**', 'term tm-minor-units [value: unit=EUR scale=2 rounding=half-even]: a price is an integer of minor units',
    'term tm-writer [writers: writer=provider]: only pricing writes a price', `${PRICE}: published, revision ${made.revision}, digest ${made.digest}`,
    'pinned in this repository by: booking.ct-price (module booking, relies on tm-minor-units, tm-writer)',
    'consumers in other repositories are not visible from here', '']);
  io.fs.writeAtomic(PRICE, priceCard([TERMS.minor]));
  const id = (await verbs.create(io, { rest: [JSON.stringify({ title: 'Round once', why: 'totals are off', success: 'one rounding', kind: 'refactor',
    level: 'micro', records: [READING, { t: 'link', rel: 'plans', to: 'file:apps/pricing/round.js', why: 'the rounding' }] })] })).out.id;
  const planned = await verbs.contractShow(io, { flags: { plan: id } });
  assert.deepEqual([planned.out.readings, planned.out.cards.map((one) => [one.card.contract, one.state, one.pins.length])],
    [[], [['ct-price', 'changed', 1], ['quotes', 'draft', 0], ['tax-rates', 'expects', 0]]], 'a plan in a card\'s scope is shown the card, also where no pin applies');
  assert.equal(planned.text.split('\n')[3], `${PRICE}: changed since it was published: the accepted revision ${made.revision} says other terms or another level`);
  io.fs.writeAtomic(PRICE, priceCard([TERMS.minor, TERMS.writer], { level: 2 }));
  io.fs.writeAtomic('.treaty/provided/pricing/quotes.jsonl', 'no record\n');
  assert.deepEqual((await verbs.contractList(io)).out.cards.map((one) => [one.card.contract, one.state, one.code ?? null]),
    [['ct-price', 'changed', null], ['quotes', 'unread', 'contract-file-invalid'], ['tax-rates', 'expects', null]],
    'a card whose level alone moved is no longer the published one, and a contract file that does not read is said with its code');
  io.fs.writeAtomic('contracts/pricing/torn.card.json', '{"card":"contract-card/1"}');
  assert.deepEqual(await stopped(verbs.contractShow(io, { rest: ['pricing/torn'] })), ['card-malformed'], 'a file that is no card says why it is none');
  assert.deepEqual(await stopped(verbs.contractShow(io, { rest: ['pricing/none'] })), ['contract-card-unknown']);
});

test('accept writes the whole pin only for the version named and read here; moved, it keeps its line and gains the added terms', async () => {
  const pricing = providerOf();
  const first = pricing.revise([TERMS.minor, TERMS.writer]);
  const second = pricing.revise([TERMS.minor, TERMS.writer, TERMS.retry]);
  const third = pricing.revise([{ ...TERMS.minor, text: 'a price is whole cents' }, TERMS.retry]);
  const other = providerOf('pricing', 'ct-price', 'emma');
  const foreign = other.revise([TERMS.retry]);
  const trust = { ...pricing.trust, seats: { ...pricing.trust.seats, emma: { kind: 'person', keys: [...pricing.trust.seats.emma.keys, ...other.trust.seats.emma.keys] } } };
  const objects = { [commitOf(1)]: { [pricing.path]: first.bytes }, [commitOf(2)]: { [pricing.path]: second.bytes }, [commitOf(3)]: { [pricing.path]: foreign.bytes }, [commitOf(4)]: { [pricing.path]: third.bytes } };
  const io = pinnedWorld({ trust, objects });
  const asked = (version, commit, over = {}) => ({ rest: ['booking.ct-price'], flags: { consumer: 'booking', paths: 'apps/booking/**', 'provider-module': 'pricing', contract: 'ct-price', local: commitOf(commit), path: pricing.path, digest: version.digest, revision: version.revision, ...over } });
  const away = { local: undefined, path: undefined, source: `https://${HOST}/platewise/platewise-core/blob/${commitOf(9)}/${pricing.path}` }; // the host hands nothing over
  for (const [over, said] of [[{ digest: second.digest }, /^contract-content-changed /], [{ terms: 'tm-none' }, /^contract-term-missing /], [away, /^contract-unreachable .* can read platewise\/platewise-core there; /], [{ paths: 'apps\\booking\\**' }, /^contract-paths-invalid Type each glob with \/ between its parts and no quote inside it: --paths "apps\/booking\/\*\*"$/], [{ paths: "'apps/booking/**',apps\\web" }, /^contract-paths-invalid .*: --paths "apps\/booking\/\*\*,apps\/web"$/]]) assert.match((await stopped(verbs.contractAccept(io, asked(first, 1, over)))).join(' '), said);
  assert.deepEqual([await stopped(verbs.contractAccept(io, asked(first, 1, { digest: undefined }))), io.fs.exists(PIN), io.fs.exists('.gitattributes')], [['plan-args'], false, false], 'nothing is written for a version that was not read as named, nor for paths no plan holds');
  const made = (await verbs.contractAccept(io, asked(first, 1))).out;
  const pin = JSON.parse(io.fs.readText(PIN));
  assert.deepEqual(made, { code: 'contract-accepted', pin: 'booking.ct-price', file: PIN, moved: false, unchanged: false, from: null, to: { commit: commitOf(1), revision: first.revision, digest: first.digest }, terms: ['tm-minor-units', 'tm-writer'] });
  assert.deepEqual({ ...pin, accepted: { ...pin.accepted, at: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(pin.accepted.at) } }, { ...pinnedAt(pricing, first, { here: true }), terms: ['tm-minor-units', 'tm-writer'], accepted: { by: PERSON, at: true } });
  const written = io.fs.readText(PIN);
  const same = (await verbs.contractAccept(io, { rest: ['booking.ct-price'], flags: { local: commitOf(1), digest: first.digest, revision: first.revision } })).out;
  assert.deepEqual([same.unchanged, same.moved, io.fs.readText(PIN), io.fs.readText('.gitattributes')], [true, false, written, '.treaty/** -text\n'], 'accepting what the pin holds writes nothing; the pin written kept .treaty byte-exact');
  assert.deepEqual(await stopped(verbs.contractAccept(io, asked(second, 2, { consumer: 'admin' }))).then((said) => said[0]), 'contract-pin-taken');
  assert.deepEqual(await stopped(verbs.contractAccept(io, { rest: ['booking.ct-price'], flags: { local: commitOf(3), digest: foreign.digest, revision: foreign.revision, terms: 'tm-retry' } })).then((said) => said[0]), 'contract-line-broken', 'another line of the same contract id is not this pin\'s next version');
  const writeAtomic = io.fs.writeAtomic; io.fs.writeAtomic = () => { throw new Error('killed'); };
  await assert.rejects(verbs.contractAccept(io, { rest: ['booking.ct-price'], flags: { local: commitOf(2), digest: second.digest, revision: second.revision } }), /killed/);
  assert.equal(io.fs.readText(PIN), written, 'a run that dies leaves the whole pin that was'); io.fs.writeAtomic = writeAtomic;
  const moved = await verbs.contractAccept(io, { rest: ['booking.ct-price'], flags: { local: commitOf(2), digest: second.digest, revision: second.revision } });
  assert.deepEqual([moved.out.moved, moved.out.from, moved.out.to.commit, moved.out.terms, JSON.parse(io.fs.readText(PIN)).terms, moved.text], [true, { commit: commitOf(1), revision: first.revision }, commitOf(2), ['tm-minor-units', 'tm-writer', 'tm-retry'], ['tm-minor-units', 'tm-writer', 'tm-retry'],
    `contract booking.ct-price: moved to @${commitOf(2).slice(0, 12)} revision ${second.revision}, relies on tm-minor-units, tm-writer, tm-retry; commit ${PIN} and .gitattributes\n`], 'with no terms typed the pin relies on what it relied on and on every term the version added');
  assert.match((await verbs.contractShow(io, { rest: ['booking.ct-price'], flags: {} })).text, /\nterm tm-retry \[update: omitted=keeps\]: a webhook is sent again/, 'so a session reads the rule the version brought');
  const last = (terms) => verbs.contractAccept(io, { rest: ['booking.ct-price'], flags: { local: commitOf(4), digest: third.digest, revision: third.revision, terms } }).then((said) => said.out.terms);
  assert.deepEqual([await last(), await last('tm-retry')], [['tm-minor-units', 'tm-retry'], ['tm-retry']], 'a changed term stays relied on and a removed one drops out; terms typed are the pin\'s');
  assert.equal((await verbs.contractCheck(io, { rest: [] })).out.code, 'contracts-checked');
});
