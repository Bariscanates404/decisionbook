// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/text/contract's helper module: whose contract a pin or a reading names, at which commit.
const { WORDS: { contract: W }, shortCommit } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');

/** `<provider repository>/<provider module> <contract id> @<first 12 of the commit> `; a pin file that is no pin names none. */
const whichOf = ({ provider, contract, source }) => (source ? `${shown.repository(provider.repository ?? W.here)}/${
  shown.name(provider.module ?? W.anyModule)} ${shown.name(contract)} @${shortCommit(source.commit)} ` : '');

module.exports = { whichOf };
