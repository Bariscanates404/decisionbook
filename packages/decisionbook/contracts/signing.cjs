// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the person's contract verbs build before anything is written: the trust anchor with one more key or policy, the four
// signed records of a revision, the pin a consumer accepts. Data in, data out; the step (steps/owner) reads and writes the files.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, source: { FORMS }, canonical: { canonical }, text: { lines: { filled } }, hash, sign } = require('@atlasbound/kit');
const { WORDS, ruleOf } = require('./codes.cjs');
const { orRefused } = require('../base/refusal.cjs');

const { LAYOUT, READ } = treaty;
const ADDRESS = /^sha256:[0-9a-f]{64}$/;
const isAddress = (word) => ADDRESS.test(String(word));
const isPlainName = (word) => typeof word === 'string' && FORMS.name.test(word); // a flag given no value is no name
const flagList = (words) => String(words).split(',').filter(Boolean);
/** A time cut to its second, as a record and a pin carry it. */
const secondOf = (now) => `${now.slice(0, 19)}Z`;
/** What did not verify, as a verb's refusal: the reading's code, treaty's own code as its detail, what to do as the next step (`types`:
 * codes ruleOf). */
const unreadFail = ({ code, why, next }, types) => Object.assign(
  fail(code, why ?? WORDS.contract.asked), { routes: [next ?? ruleOf(code, types)] });

/** Treaty's refusal as a verb's: the reading code `code`, treaty's own code as its why. */
const unreadAs = (code) => (err) => {
  throw unreadFail({ code, why: err.code });
};
const policyAsked = ({ seat, key, policy, remove }) => (seat === undefined && key === undefined && !remove && ADDRESS.test(String(policy))
  ? { policy } : null);
/** Whether `signer` is one seat's key as an anchor holds it: { seat, kind, key }, each in its form. */
const isSigner = (signer) => isPlainName(signer?.seat) && treaty.ENUMS.seatKind.includes(signer.kind) && sign.isPublicKey(signer.key);
/** What `contract trust` was asked: { seat, key, kind, remove }, { policy } or { source, keys } (the link of a file Team relayed here and
 * the public keys its provider said outside Team); null where the flags are none of these forms. */
function trustAsked(flags) {
  const { seat, key, kind = 'person', remove, source } = flags;
  if (source !== undefined) {
    const keys = flagList(key ?? '');
    const alone = [seat, flags.policy, remove].every((flag) => flag === undefined) && typeof source === 'string';
    return alone && keys.length && keys.every((one) => sign.isPublicKey(one)) ? { source, keys } : null;
  }
  if (flags.policy !== undefined) return policyAsked(flags);
  return isSigner({ seat, kind, key }) ? { seat, key, kind, remove: Boolean(remove) } : null;
}
/** The anchor with that added once (a policy, or a seat's key: a known seat keeps its kind), or with `remove` that key taken out. */
function anchorWith(held, { seat, key, kind, policy, remove }) {
  if (policy) return { ...held, policies: [...new Set([...held.policies, policy])] };
  const keys = (held.seats[seat]?.keys ?? []).filter((one) => one !== key); // with `remove`: the seat's keys but that one
  if (remove) return held.seats[seat] ? { ...held, seats: { ...held.seats, [seat]: { ...held.seats[seat], keys } } } : held;
  const known = held.seats[seat] ?? { kind, keys: [] };
  return { ...held, seats: { ...held.seats, [seat]: { ...known, keys: [...new Set([...known.keys, key])] } } };
}

/** The anchor with each signer and policy of `trust` ({ signers, policies }) added once (anchorWith). */
const anchorWithAll = (held, { signers, policies }) => [...signers, ...policies.map((policy) => ({ policy }))].reduce(anchorWith, held);
/** What a consumer's anchor needs to verify the contract file `text` as the provider's `anchor` verifies it: { signers: each record's
 * seat with the kind `anchor` gives it and the key that signed, policies: the address of each policy snapshot a record carries }, once
 * each, in one order. A signer `anchor` does not hold: contract-record-refused (the file does not verify there either). */
function trustNeeded(text, anchor) {
  const records = text.split('\n').filter(Boolean).map(treaty.recordFromText);
  const signers = new Map(records.map(({ signed: { author }, key }) => {
    if (!anchor.seats[author]) throw fail('contract-record-refused', author);
    return [`${author} ${key}`, { seat: author, kind: anchor.seats[author].kind, key }];
  }));
  return { signers: [...signers.keys()].sort().map((both) => signers.get(both)),
    policies: [...new Set(records.map(({ signed }) => hash.address(signed.policy)))].sort() };
}

/** Where the contract file a module provides lies in its repository, unless its owner types another path. */
const providedFile = ({ module, contract }) => `${LAYOUT.provided}/${module}/${contract}.jsonl`;
/** The policy every record of a provider's own revision carries: its seat proposes and owns the module, nothing is escalated. */
const signerPolicy = (seat, module) => ({ proposers: [seat], owners: { [module]: [seat] }, escalation: [], lightAdditions: false });
/** The accepted revision record in a verified file's text: the last one whose meaning is `revision`. */
const headRecord = (text, revision) => text.split('\n').filter(Boolean).map(treaty.recordFromText)
  .findLast((record) => record.signed.type === 'contract-revision' && treaty.revisionMeaning(record).address === revision);
/** The four records of one revision as `keys` ({ seat, publicKey, privateKey }) signs them: the revision, its proposal naming only
 * the provider party, its owner's approval, the acceptance. `head`: the accepted revision record it replaces, or null. Terms that
 * are no revision's are refused as a file that holds them would be. -> { records, address } */
function revisionSigned({ module, contract, name, level, terms, organisation, time, head }, keys) {
  const before = head ? [head] : [];
  const common = { schema: treaty.SCHEMA.record, organisation, contract, author: keys.seat, time, policy: signerPolicy(keys.seat, module) };
  const sealed = (type, body, earlier) => treaty.seal({ ...common, type, predecessors: earlier.map(treaty.recordId), body }, keys);
  const said = { name, provider: module, repository: null, path: null, status: 'active', level, terms, decisions: [] };
  const revision = sealed('contract-revision', said, before);
  orRefused(() => treaty.recordFromText(canonical(revision)), unreadAs(READ.invalid));
  const address = treaty.revisionMeaning(revision).address;
  const proposal = sealed('proposal', { revision: treaty.recordId(revision), replaces: before.map(treaty.recordId)[0] ?? null,
    deadline: time, affected: [module], approvers: [module] }, [revision, ...before]);
  const approval = sealed('approval', { proposal: treaty.recordId(proposal), party: module, override: null }, [proposal]);
  const accepted = { proposal: treaty.recordId(proposal), revision: address, approvals: [treaty.recordId(approval)] };
  const acceptance = sealed('acceptance', accepted, [proposal, approval]);
  return { records: [revision, proposal, approval, acceptance], address };
}
/** A contract file's text with `records` appended, each its own canonical line. */
const grownText = (text, records) => [text && !text.endsWith('\n') ? `${text}\n` : text,
  ...records.map((record) => `${canonical(record)}\n`)].join('');
/** Does the accepted revision (`stood`) already say what a publish would sign: the same terms, by their address, at the same level. */
const saysAlready = (stood, address, level) => stood.revision === address && stood.level === level;
/** The refusal of a publish whose card says what the accepted revision of `file` already says: that revision and the file, named. */
const revisionSame = (file, revision) => unreadFail({ code: 'contract-revision-same', why: filled(WORDS.contract.sameRevision, { file, revision }) });
/** What `contract publish` answers: what was signed (`asked`: module, contract, file, level), the revision and what it replaces, the
 * digest a consumer names, and the three values a consumer's owner trusts the signer with (seat, key, policy). Never a term's words. */
const publishedAs = ({ module, contract, file, level }, signed) => ({ code: 'contract-published', module, contract, file, level, records: 4,
  ...signed, next: filled(WORDS.contract.publishedNext, { file }) });

/** The flags of `contract accept`, read once: where the pin's file lies (source | local, path), the digest and revision it must have, the
 * terms typed, and the parts a new pin is made of; a name or a part missing: plan-args. */
function acceptAsked(name, flags) {
  const typed = isPlainName(name) && [flags.digest, flags.revision].every((word) => typeof word === 'string')
    && Boolean(flags.source || flags.local);
  if (!typed) throw fail('plan-args', WORDS.usage.contractAccept);
  return { name, source: flags.source, local: flags.local, path: flags.path, digest: flags.digest, revision: flags.revision,
    terms: flags.terms ? flagList(flags.terms) : null, parts: { consumer: flags.consumer, paths: flags.paths && flagList(flags.paths),
      module: flags['provider-module'], contract: flags.contract, repository: flags['provider-repository'] } };
}
const PARTS = { consumer: (pin) => pin.consumer.module, paths: (pin) => pin.consumer.paths, module: (pin) => pin.provider.module,
  contract: (pin) => pin.contract, repository: (pin) => pin.provider.repository };
/** Whose pin the accept `asked` is: the held pin's own parts (a part typed that differs from them: contract-pin-taken), or for a new pin
 * every part typed, its provider's repository the source's unless typed. */
function pinParts({ name, parts: typed }, held, at) {
  if (typed.paths && typed.paths.some((glob) => /[\\'"]/.test(glob))) { // cmd.exe keeps quotes
    const paths = typed.paths.map((glob) => glob.replace(/\\/g, '/').replace(/['"]/g, ''));
    throw Object.assign(fail('contract-paths-invalid', 'paths'), { routes: [filled(WORDS.contract.pathsFix, { paths })] });
  }
  if (!held) return { ...typed, repository: typed.repository ?? (at.host ? `${at.owner}/${at.repo}` : null) };
  const was = Object.fromEntries(Object.keys(PARTS).map((part) => [part, PARTS[part](held)]));
  const same = (part) => typed[part] === undefined || JSON.stringify(typed[part]) === JSON.stringify(was[part]);
  if (!Object.keys(typed).every(same)) throw fail('contract-pin-taken', name);
  return was;
}
/** The pin `asked` (acceptAsked) for, before its file is read and with no stamp yet: a new one, or the held one with its source moved to
 * `at`. `terms`: the ones typed, else null (what the pin relies on there is known once the file is read: steps/owner). */
function pinAsked(asked, held, at) {
  const { consumer, paths, module, contract, repository } = pinParts(asked, held, at);
  if (![consumer, paths, module, contract].every(Boolean)) throw fail('plan-args', WORDS.usage.contractAccept);
  return { schema: treaty.SCHEMA.pin, consumer: { module: consumer, paths }, provider: { repository, module }, contract,
    source: { ...at, digest: asked.digest }, revision: asked.revision, terms: asked.terms };
}
/** What `contract accept` answers for `pin` over what was `held` ({ pin, key }, both null for none), with the terms it relies on now. */
function acceptedAs(name, held, pin) {
  const unchanged = treaty.pinKey(pin) === held.key;
  return { code: 'contract-accepted', pin: name, file: `${LAYOUT.pins}/${name}.json`, moved: Boolean(held.pin) && !unchanged, unchanged,
    from: held.pin ? { commit: held.pin.source.commit, revision: held.pin.revision } : null,
    to: { commit: pin.source.commit, revision: pin.revision, digest: pin.source.digest }, terms: pin.terms };
}

module.exports = { isPlainName, isAddress, isSigner, secondOf, unreadFail, trustAsked, anchorWith, anchorWithAll, trustNeeded, signerPolicy,
  headRecord, revisionSigned, grownText, revisionSame, saysAlready, publishedAs, providedFile,
  acceptAsked, pinAsked, acceptedAs };
