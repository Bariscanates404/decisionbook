// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `hud [on | off]`, the person's, at their own terminal (the manifest's `by`): the repository's HUD switch (its policy's `hud`, on unless
// the person turned it off) and where the HUD script is (hud/hud.js, plain browser JS a browser tool's evaluate puts in a page, so the
// marks and the card stand on a finding's screenshot). Off, the marks are not drawn; a screenshot is still owed.
const { errors: { fail }, paths: { resolveFrom } } = require('@atlasbound/kit');
const { BUG } = require('../contracts/bug.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const store = require('./store.cjs');

/** Whether the marks are drawn before a screenshot: on, unless the policy's `hud` turned them off. */
const hudOn = (config) => (config.hud ?? 'on') === 'on';
/** Where the HUD script is. */
const HUD_SCRIPT = resolveFrom(__dirname, '../hud/hud.js');

async function hudSwitch({ rest: [word, ...more] }, io) {
  if (more.length || ![undefined, ...BUG.hud].includes(word)) throw fail('plan-args', WORDS.bug.usage.hud);
  const config = store.bookConfig(io);
  if (word !== undefined) store.writeConfig(io, { ...config, hud: word });
  const on = hudOn({ hud: word ?? config.hud });
  return { out: { on, set: word !== undefined, script: HUD_SCRIPT }, code: word ? 'hud-set' : 'hud-shown' };
}

module.exports = { hudSwitch, hudOn, HUD_SCRIPT };
