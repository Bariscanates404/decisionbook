// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The form of a copy of a contract file Team relayed to this machine (`contract-copy/1`), shared by Team's client, which keeps
// it, and every reading here, which reads it (steps/relayed): where in the home the copy of one address lies, and whether a value is
// exactly one copy of that address.
const { paths: { OWN_STORE }, hash: { sha256 } } = require('@atlasbound/kit');
const { device: { relayed: FOLDER } } = require('./home.json');
const { isPlainName, isAddress, isSigner } = require('./signing.cjs');

const SCHEMA = 'contract-copy/1';
const PLACE = ['host', 'owner', 'repo', 'commit', 'path'];
const COPY_KEYS = ['schema', 'contract', 'source', 'revision', 'signers', 'policies', 'file'];

/** The home folder of the copies of one address (host, owner, repo, commit, path), and the key of its copy of one digest in it: two
 * offers of one address with other bytes are two copies, and a reading of a pin asks for its digest's. */
const relayedFolder = (source) => `${OWN_STORE}${FOLDER}${sha256(PLACE.map((part) => source[part]).join(' ')).slice(0, 32)}`;
const relayedKey = (source) => `${relayedFolder(source)}/${source.digest.slice('sha256:'.length)}.json`;
const exactly = (value, keys) => Object.keys(Object(value)).sort().join() === [...keys].sort().join();
const everyFits = (value, fits) => Array.isArray(value) && value.every(fits);

const base64Of = (text) => (typeof text === 'string' && Buffer.from(text, 'base64').toString('base64') === text ? Buffer.from(text, 'base64') : null);

/** Whether `copy` is one copy of the file at `source`: { schema, contract, source (that address and the digest of its bytes, the one
 * `source` names where it names one), revision, signers, policies, file (base64 of its bytes) }, exactly these keys, each in its form. */
function isCopyOf(copy, source) {
  const bytes = () => base64Of(copy.file);
  const fits = [() => exactly(copy, COPY_KEYS) && copy.schema === SCHEMA && isPlainName(copy.contract) && isAddress(copy.revision),
    () => exactly(copy.source, [...PLACE, 'digest']) && PLACE.every((part) => copy.source[part] === source[part]),
    () => everyFits(copy.signers, isSigner) && everyFits(copy.policies, isAddress) && bytes() !== null,
    () => copy.source.digest === `sha256:${sha256(bytes())}` && [undefined, null, copy.source.digest].includes(source.digest)];
  return fits.every((fit) => fit());
}

module.exports = { SCHEMA, relayedFolder, relayedKey, isCopyOf };
