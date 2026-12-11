// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The evidence registry's rules, over the bytes its reader hands: a file counts only when it is sound (an image is a PNG, JPEG
// or WebP of at least minImageBytes, a text holds minTextChars characters that are not blank and is no placeholder, neither past its
// cap), and a finding's evidence counts only where its bytes on disk still hash to the sha256 its record kept. A reproduced claim holds
// when every group of the rule for its surface is met by a sound file (contracts/bug.json rule) and a bug with no screen says why no
// one sees it. A screenshot of a bug a person sees counts only from the screen runner's own run: its stop writes the line of a file
// that run kept again with `runner` (steps/capture: the one writer of that field). A screenshot line without it counts nowhere and is
// no problem of its own: the finding needs one that carries it, and where it has none every end that reads it says to start the
// runner; the try itself (bug verify, which the runner calls before its own end) reads every line.
const { hash: { sha256 }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { BUG, saysWhy } = require('../contracts/bug.cjs');
const { WORDS } = require('../contracts/codes.cjs');

const W = WORDS.bug.evidence;
const { bounds } = BUG;

/** Why `bytes` of a file of `kind` named `file` are no evidence, in words; null where they count. */
function evidenceUnsound(file, kind, bytes) {
  const cap = kind === 'screen' ? bounds.imageBytes : bounds.textBytes;
  if (bytes.length > cap) return filled(W.tooBig, { file, bytes: bytes.length, cap });
  if (kind === 'screen') {
    if (!Object.values(BUG.images).some((head) => bytes.subarray(0, head.length / 2).toString('hex') === head)) return filled(W.notImage, { file });
    return bytes.length < bounds.minImageBytes ? filled(W.tooSmall, { file, bytes: bytes.length, min: bounds.minImageBytes }) : null;
  }
  const text = bytes.toString('utf8').trim();
  if (BUG.placeholders.includes(text.toLowerCase().replace(/[.!:]+$/u, ''))) return filled(W.placeholder, { file });
  const chars = text.replace(/\s+/gu, '').length;
  return chars < bounds.minTextChars ? filled(W.stubText, { file, chars, min: bounds.minTextChars }) : null;
}

/** The evidence record of a file kept for finding `bug`: its name, the sha256 of its bytes, its kind, the step it proves, who kept it,
 * its size (the store stamps its time). */
const evidenceRow = ({ bug, file, kind, step, by, bytes }) => ({ t: 'evidence', bug, file, sha256: sha256(bytes), kind,
  ...(step && { step }), ...(by && { by }), bytes: bytes.length });

/** The evidence lines of `bug` that count: every one, but a screenshot of a bug a person sees whose line carries no mark of the
 * screen runner's own run counts nowhere (its rule, its issue, its page). */
const evidenceCounted = (bug) => (bug.surface !== 'screen' ? bug.evidence
  : bug.evidence.filter((one) => one.kind !== 'screen' || one.runner === true));

// a group of the rule (`kinds`) no sound file of `rows` meets, in words: where the finding keeps screenshots that do not count, what
// to do about each, by its cause: one no screen runner's run took, or one a run took that this machine could not read (`unread`: the
// sha256 of each such run's file), where starting the runner again changes nothing
function groupLacks(bug, kinds, { rows, unread }) {
  const inert = kinds.includes('screen') ? bug.evidence.filter((one) => one.kind === 'screen' && !rows.includes(one)) : [];
  return inert.length ? inert.map((one) => filled(unread.includes(one.sha256) ? W.unreadRun : W.notRunner, { file: one.file, bug: bug.id }))
    : [filled(W.needs, { surface: W.surface[bug.surface], kinds: kinds.join(', ') })];
}

/** Whether record `bug` holds a reproduced claim with the bytes on disk (`found`: file -> its bytes, null where none is; `atTry`: the
 * try itself, which reads every line: no run has ended yet; `unread`: the sha256 of each screenshot a screen runner's run took here
 * that could not be read): -> { holds, problems, sound } (sound: the kinds of the files that count). */
function bugProven(bug, found, atTry = false, unread = []) {
  const rows = atTry ? bug.evidence : evidenceCounted(bug);
  const sound = [];
  const problems = rows.flatMap(({ file, kind, sha256: kept }) => {
    const bytes = found[file] ?? null;
    if (bytes === null || bytes === false) return [filled(bytes === null ? W.missing : W.unreadable, { file })];
    if (sha256(bytes) !== kept) return [filled(W.changed, { file })];
    const why = evidenceUnsound(file, kind, bytes);
    if (!why) sound.push(kind);
    return why ? [why] : [];
  });
  const groups = BUG.rule[bug.surface].filter((kinds) => !kinds.some((kind) => sound.includes(kind)));
  const kept = new Set(bug.evidence.map((one) => one.file));
  return { sound, problems: [...problems, ...groups.flatMap((kinds) => groupLacks(bug, kinds, { rows, unread })),
    ...(bug.surface === 'none' && !saysWhy(bug.unseen) ? [filled(W.unseen, { min: bounds.reason })] : []),
    ...bug.steps.flatMap((step, i) => (step.evidence ?? []).filter((file) => !kept.has(file))
      .map((file) => filled(W.stepUnknown, { n: i + 1, file }))),
  ], get holds() { return this.problems.length === 0; } };
}

module.exports = { evidenceUnsound, evidenceRow, evidenceCounted, bugProven };
