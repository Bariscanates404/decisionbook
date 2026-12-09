// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/owner's helper module: the two files its verbs read more than once, each read in one place: this device's key as said beside it
// (in the person's home, never in a repository), and this repository's trust anchor.
const treaty = require('@atlasbound/treaty');
const { paths: { OWN_STORE } } = require('@atlasbound/kit');
const { device: DEVICE } = require('../contracts/home.json');
const { bound: { jsonOrNull } } = require('../contracts/shapes.cjs');
const { anchorOf } = require('../contracts/signing.cjs');
const { AS_DATA } = require('./relied.cjs');

const KEY = { pem: `${OWN_STORE}${DEVICE.key}`, said: `${OWN_STORE}${DEVICE.said}` }; // kit's own store in the person's home

/** This device's key as said ({ seat, publicKey }), or null where none is. */
const keySaid = (io) => jsonOrNull(io.home.readText(KEY.said, { noLink: true }) ?? '');
/** This repository's trust anchor; none there: an empty one. */
const anchorHere = (io) => anchorOf(io.fs.readText(treaty.LAYOUT.trust, AS_DATA), { seats: {}, administrators: [], policies: [] });

module.exports = { KEY, keySaid, anchorHere };
