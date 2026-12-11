// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The capture of a finding's evidence, for any browser tool: the steps `bug shot <id>` says (the HUD put in with the tool's own
// evaluate, the marks, the card, its lint, a small screenshot, an item from inside the app, each file kept with its sha256; HUD off: a
// plain screenshot is still owed; a bug with no screen: a log, trace, REPL transcript or response and why no one sees it), and who
// captures a screen: the screen runner alone (its answer and its run are judged at its stop: core/screen).
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');

const W = WORDS.bug;
const HOW = { screen: 'browser', none: 'trace' };

/** The steps that capture finding `bug` (`hud`: the switch is on; `script`: where hud.js is), as lines to follow in order. */
function shotSteps(bug, { hud, script }) {
  const say = (line) => filled(line, { bug: bug.id, script });
  const screen = bug.surface === 'screen'
    ? [...(hud ? W.shot.hud : W.shot.plain), W.shot.shoot, W.shot.inApp, ...(hud ? [W.shot.clear] : [])] : W.shot.none;
  return [filled(W.shot.head, { bug: bug.id, title: bug.title, surface: bug.surface, hud: hud ? 'on' : 'off' }),
    ...[...screen, filled(W.shot.verify, { bug: bug.id, how: HOW[bug.surface] })].map((line, i) => `${i + 1}. ${say(line)}`), W.shot.answer];
}

module.exports = { shotSteps };
