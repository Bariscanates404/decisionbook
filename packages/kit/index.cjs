// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// @atlasbound/kit, the public entry: the only file another package can reach; `io` is created once per process by the composition root.
const { createValidate } = require('./contracts/validate.cjs');
const { traced } = require('./run/traced.cjs');
const { createFs, scratch } = require('./io/fs.cjs');
const { createGit } = require('./io/git.cjs');
const { createTrace } = require('./io/trace.cjs');
const { createTracker, GH_ENV, ghEnvOn } = require('./io/tracker.cjs');

module.exports = {
  hash: require('./base/hash.cjs'),
  canonical: require('./base/canonical.cjs'),
  sign: require('./base/sign.cjs'),
  keylock: require('./base/keylock.cjs'),
  errors: require('./base/errors.cjs'),
  paths: require('./base/paths.cjs'),
  source: require('./base/source.cjs'),
  glob: require('./base/glob.cjs'),
  createValidate,
  codes: require('./contracts/codes.cjs'),
  trace: require('./contracts/trace.cjs'),
  // the data home: a company's own Team server in place of AtlasBound's services, by its mark or by a clone's connection
  home: { ...require('./contracts/home.cjs'), ...require('./io/connected.cjs') },
  receive: require('./contracts/receive.cjs'),
  host: require('./contracts/host.cjs'),
  transcript: require('./contracts/transcript.cjs'),
  traced,
  lock: require('./run/lock.cjs'),
  child: require('./run/child.cjs'),
  person: { ...require('./run/person.cjs'), ...require('./text/typed.cjs') },
  colour: require('./run/colour.cjs'),
  names: require('./io/names.cjs'),
  update: require('./run/update.cjs'),
  version: require('./base/version.cjs'),
  store: require('./run/store.cjs'),
  scripts: require('./run/scripts.cjs'),
  said: { ...require('./text/said.cjs'), ...require('./text/said-words.cjs'), ...require('./text/unspaced.cjs'),
    ...require('./text/consent.cjs') },
  repo: require('./repo/file-role.cjs'),
  text: { lines: require('./base/text.cjs'), safe: require('./text/safe.cjs'), secrets: require('./text/secrets.cjs'),
    shell: { ...require('./text/shell.cjs'), ...require('./text/shell-named.cjs'), ...require('./text/shell-reads.cjs'),
      ...require('./text/shell-writer.cjs') } },
  debug: { load: require('./debug/load.cjs'), render: require('./debug/render.cjs') },
  // pure: a moment in ms written as an ISO time, and as this machine's local day and minute, for code that is handed no clock
  time: { isoAt: require('./io/clock.cjs').isoAt, localAt: require('./io/clock.cjs').localAt },
  io: { createFs, scratch, createGit, createTrace, createTracker, clock: require('./io/clock.cjs'), env: require('./io/env.cjs'),
    proc: { ...require('./io/proc.cjs'), ...require('./io/ps.cjs') }, ghEnv: GH_ENV, ghEnvOn,
    checkoutsBeside: require('./io/checkouts.cjs').checkoutsBeside },
  get testing() {
    return { ...require('./testing/fake-io.cjs'), ...require('./testing/trash.cjs'), ...require('./testing/real-time.cjs'),
      ...require('./testing/world.cjs') };
  },
};
