// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE reading of the policy file's text: its JSON and its shape, for the judgement of an edit of it (core/personwrite) as for every
// reader; then its words, each one this version reads, and its paths as the product compares them.
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { SHAPES, bound } = require('./shapes.cjs');
const { WORDS, SHOWN: { store: shown } } = require('./codes.cjs');
const { bareWord } = require('../base/glob.cjs');
const { LEVELS } = require('./rubric.cjs');
const METHOD = require('./method.json');
const FINDINGS = require('./bug.json');

/** `text` as a policy (null: no file, so one that says nothing); no JSON or another shape is refused by its name. */
const policyShape = (text) => bound.shape('Config', text === null ? {} : bound.json(text, 'policy-unreadable'));
const WORDS_READ = Object.keys(SHAPES.Config);

// the first word the policy holds that it does not read, where it stands: its top, its method section, a method path rule
const strayWord = (said) => [[said, 'Config', ''], [said.method, 'MethodPolicy', 'method.'],
  ...(said.method?.paths ?? []).map((one) => [one, 'MethodPath', 'method.paths.'])]
  .map(([value, shape, at]) => [Object.keys(value ?? {}).find((word) => !Object.hasOwn(SHAPES[shape], word)), at]).find(([word]) => word);

// each word of the policy that is one of a list (its HUD, contracts/bug.json hud; the model of the built-in methods, contracts/method
// models; each level its method section names a method for): any other is refused by its name
function listedWordsRead({ hud, method }) {
  [['hud', hud, FINDINGS.hud], ['method.model', method?.model, METHOD.models],
    ...Object.keys(method?.levels ?? {}).map((level) => ['method.levels', level, LEVELS])].forEach(([name, word, list]) => {
    if (word === undefined || list.includes(word)) return;
    throw fail('policy-word-unknown', filled(WORDS.policyWords, { stray: shown.stray(`${name} ${word}`), words: list.join(', ') }));
  });
}

// the policy's method section, beyond its shape: what an earlier version's may still hold is refused by its name with what to write
// now, never read as something else (the bug-hunt switch, a method id that is gone)
function goneRefused(section) {
  const { bugHunt, default: fallback, paths, levels, allow } = section ?? {};
  if (bugHunt !== undefined) throw fail('policy-word-unknown', WORDS.policyBugHuntGone);
  const named = [fallback, ...(paths ?? []).map((one) => one.method), ...Object.values(levels ?? {}), ...(allow ?? [])];
  const id = named.find((one) => METHOD.gone.includes(one));
  if (id) throw fail('method-renamed', filled(WORDS.methodGone, { id }));
}

/** What a policy holds (`said`: its shape), as the product compares it; `risk` null: it names no risk area, so the built-in ones stand. */
const heldInPolicy = (said) => ({ protect: (said.protect || []).map(bareWord), danger: (said.danger || []).map(bareWord),
  risk: said.risk ? said.risk.map((area) => area.trim().toLowerCase()).filter(Boolean) : null, answer: said.answer || null,
  method: said.method ?? null, hud: said.hud ?? null });

/** What the policy file says (`text`; null: no file), every word of it one it can hold; else refused by its name. */
function policyHeld(text) {
  const said = policyShape(text);
  goneRefused(said.method);
  const [stray, at] = strayWord(said) ?? [];
  if (stray) throw fail('policy-word-unknown', filled(WORDS.policyWords, { stray: shown.stray(`${at}${stray}`), words: WORDS_READ.join(', ') }));
  listedWordsRead(said);
  return heldInPolicy(said);
}

module.exports = { policyShape, heldInPolicy, policyHeld };
