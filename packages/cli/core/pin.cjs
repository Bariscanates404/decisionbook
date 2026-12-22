// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE: THE version pin of a repository that no team holds: one committed file at its top (the store beside it is git's to ignore)
// naming the one AtlasBound release the repository stays on. It warns, in the update notice and doctor, and never blocks a verb. The word
// `pin` takes, the file's text read and written, and what it holds an install to.
const { errors: { fail }, version: { versionRead }, update: { installLine } } = require('@atlasbound/kit');
const { PRODUCT } = require('../contracts/verbs.cjs');

const PIN_FILE = '.atlasbound-version';
const OFF = 'off';

/** A pin file's text -> its release version (x.y.z, no prerelease), a line end around it aside; null where it holds none. */
const pinRead = (text) => (versionRead(text.trim())?.prerelease.length === 0 ? text.trim() : null);
const pinText = (version) => `${version}\n`;

/** The words after `pin` -> null (none: say what holds the version), OFF, or a release version; anything else is pin-invalid. */
function pinWord(words) {
  if (!words.length) return null;
  const [word] = words;
  if (words.length === 1 && (word === OFF || pinRead(word) === word)) return word;
  throw fail('pin-invalid', words.join(' '));
}

/** What a pin of `version` holds an install at `installed` to: kit run/update's `held`. */
const pinHeld = (version, installed) => ({ by: 'repository', mode: 'stable', version, outside: version !== installed,
  install: installLine([PRODUCT], version), said: '' });

/** The release held for an install at `installed` by what holds the version here ({ team: an add-on's answer, or null; pin: a pin file's
 * { version } or { unread }, or null}), as kit run/update takes it: the team's, else the pin's; null: none. */
const pinnedOrHeld = ({ team, pin }, installed) => team ?? (pin?.version ? pinHeld(pin.version, installed) : null);

module.exports = { PIN_FILE, OFF, pinWord, pinRead, pinText, pinHeld, pinnedOrHeld };
