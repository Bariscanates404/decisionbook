// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE copies of contract files Team relayed to this machine: one file per address (host, owner, repo, commit, path) under the product's
// own store in the person's home, kept by Team's client and read by every reading here (steps/relied) where the clone's git objects
// lack the commit. A copy is what a courier handed over: a reading judges its bytes as any (digest, records, revision), and the signers
// it names count only once the person trusts them (`contract trust --source`), where the file verifies under them.
const treaty = require('@atlasbound/treaty');
const { reads: { relayedBytes: COPY_BYTES } } = require('../contracts/bounds.json');
const { bound: { jsonOrNull } } = require('../contracts/shapes.cjs');
const { trustNeeded, anchorWithAll } = require('../contracts/signing.cjs');
const { SCHEMA, relayedFolder, relayedKey, isCopyOf } = require('../contracts/relayed.cjs');
const { termsSaid } = require('../contracts/reading.cjs');
const { WORDS: { contract: W } } = require('../contracts/codes.cjs');
const { readingLines } = require('../core/text/contract.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { trustHere, EMPTY } = require('./trustlist.cjs');

const { READ } = treaty;

/** relayedKept(home, copy) -> the copy Team's client hands this machine ({ contract, source, revision, signers, policies, file }),
 * written whole as the copy of its address and digest; one that is not of its form is copy-invalid and nothing is written. */
function relayedKept(home, copy) {
  const kept = { schema: SCHEMA, ...copy };
  if (!isCopyOf(kept, copy.source ?? {})) return { code: 'copy-invalid' };
  home.writeAtomic(relayedKey(copy.source), `${JSON.stringify(kept)}\n`);
  return { code: 'copy-kept', source: copy.source };
}

/** The one copy of the address `source` names with no digest (a link typed): its key, null where none is kept, or a refusal where several
 * are (two offers of one address with other bytes): the person names the digest, or a pin does. */
function looseKey(home, source) {
  const kept = home.list(relayedFolder(source)) ?? [];
  if (kept.length > 1) return { code: READ.invalid, why: 'copies-several' };
  return kept.length ? relayedKey({ ...source, digest: `sha256:${kept[0].slice(0, -'.json'.length)}` }) : null;
}

/** relayedAt(home, source) -> the copy of the file at `source` kept here, of `source.digest` where it names one (a pin): { contract,
 * bytes, signers, policies }; null where none is (or no host names the file), so a reading goes on to the host; one that does not read
 * as a copy of that address and digest, or several of one link: { code: contract-file-invalid, why }. */
function relayedAt(home, source) {
  if (!home || source.host === null) return null;
  const key = source.digest ? relayedKey(source) : looseKey(home, source);
  if (key === null || key.code) return key;
  const text = orRefused(() => home.readText(key, { noLink: true, maxBytes: COPY_BYTES }), (refusal) => refusal);
  if (text === null) return null;
  const copy = typeof text === 'string' ? jsonOrNull(text) : null; // a copy past its bytes, or one no read takes, is no copy of it
  if (!isCopyOf(copy, source)) return { code: READ.invalid, why: 'copy-invalid' };
  return { contract: copy.contract, bytes: Buffer.from(copy.file, 'base64'), signers: copy.signers, policies: copy.policies };
}

/** relayedRead({ bytes, contract, signers, policies, source }, provider) -> what a copy holds as the signers and policies it names verify
 * it, and only they: { code, why, revision, level, terms, frame } (all but the first two where verified; `frame`: the terms in the ONE
 * data frame every contract text is said in, headed by `provider` { repository, module }). A reading of a repository's own trusts its own
 * anchor (steps/relied); this one says what a file holds and who signed it, and trusts nobody. */
function relayedRead({ bytes, contract, signers, policies, source }, provider = { repository: null, module: null }) {
  const judged = treaty.fileReading(bytes, anchorWithAll(EMPTY, { signers, policies }), { contract });
  if (judged.code !== READ.verified) return { code: judged.code, why: judged.why ?? null };
  const terms = termsSaid(judged);
  return { code: judged.code, why: null, revision: judged.revision, level: judged.level, terms,
    frame: readingLines({ state: 'verified', pin: W.relayedCopy, provider, contract, source, terms }) }; // a copy, never a pin of a reader
}

/** relayedOffered(io, source) -> what a provider's offer of its own file at `source` carries: the bytes this clone's git objects hold at
 * that commit as base64, and what a consumer's anchor needs to verify it as this repository's anchor does (signing trustNeeded); else
 * { code }: the commit or the file not here, the anchor not read, a signer it does not hold. */
async function relayedOffered(io, source) {
  const local = await io.git.fileAt(source.commit, source.path);
  if (!local.bytes) return { code: local.missing === 'file' ? 'contract-file-missing' : 'contract-not-local' };
  const { anchor, failed } = trustHere(io);
  if (failed) return { code: failed.code };
  const needed = orRefused(() => trustNeeded(String(local.bytes), anchor), (refusal) => ({ code: refusal.code }));
  return needed.code ? needed : { file: local.bytes.toString('base64'), ...needed };
}

module.exports = { relayedKept, relayedAt, relayedRead, relayedOffered };
