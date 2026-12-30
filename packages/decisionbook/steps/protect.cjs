// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What needs a plan before an AI edits it: what is offered (core/protect), what a person or their AI session typed, and the answer kept.
const { errors: { fail }, paths: { resolveFrom, repoRel, dirOf } } = require('@atlasbound/kit');
const { WORDS, SHOWN: { protect: shown } } = require('../contracts/codes.cjs');
const { globCovers, wordGlob } = require('../base/glob.cjs');
const { candidatesOf } = require('../core/protect.cjs');
const { leftOutLine } = require('../core/text/protect.cjs');
const store = require('./store.cjs');
const { trackedNow } = require('./changed.cjs');

// every word is a path (a shell hands an unquoted `src/*` as its files), a comma list too, read from the folder it was typed in as git does
const typedIn = (io, word, at = resolveFrom(io.start || io.root, word)) => (at === resolveFrom(io.root, '.') ? '.'
  : repoRel(io.root, at) ?? word);
const typedWords = (io, rest) => rest.flatMap((word) => word.split(',')).map((word) => word.trim()).filter(Boolean)
  .map((word) => [word, typedIn(io, word)]);
// files of one folder each named alone: what a shell hands for an unquoted glob
const shellExpanded = (words, tracked) => words.length > 1 && words.every(([, w]) => tracked.includes(w))
  && new Set(words.map(([, w]) => dirOf(w))).size === 1;

function chosenGlobs(words, tracked) {
  const pairs = words.map(([word, path]) => [word, wordGlob(path, tracked)]);
  const whole = pairs.find(([, glob]) => globCovers(glob, 'a') && globCovers(glob, 'a/b/c.d'));
  if (whole) throw fail('protect-refused', `${whole[0]}: ${WORDS.protectWhole}`);
  const empty = pairs.find(([, glob]) => !tracked.some((key) => globCovers(glob, key)));
  if (empty) throw fail('protect-refused', `${empty[0]}: ${WORDS.protectEmpty}`);
  return pairs.map(([, glob]) => glob);
}

const GLOBS = { source: (candidates) => candidates.map((c) => c.glob), none: () => [],
  chosen: (_c, words, tracked) => chosenGlobs(words, tracked) };
const protectAnswer = (flags, rest) => ['source', 'none'].find((name) => flags[name]) || (rest.length && 'chosen');
const coveredAlready = (globs, config) => globs.map((glob) => [glob, config.protect.find((had) => had !== glob && globCovers(had, glob))])
  .filter(([, by]) => by); // a path a glob protected already holds is said, never added again
// `example`: a tracked file the globs protect, or null, for whoever asks the gate about one (the cli's doctor); `leftOutLine`: the one
// line that names what is left out, which setup's question says too
const shownAnswer = (io, config, { candidates, leftOut }, tracked) => ({ code: 'protect-shown', answer: config.answer && config.answer.answer,
  current: config.protect.length ? config.protect : null, candidates, leftOut, leftOutLine: leftOutLine(leftOut, !io.start || resolveFrom(io.start, '.') === resolveFrom(io.root, '.')),
  example: tracked.find((key) => config.protect.some((glob) => globCovers(glob, key))) ?? null });

// taking protection away is the person's grave act (the verb's row says so, and the cli lets no one else through): `ask` shows what
// goes and answers whether they typed the phrase that names the act (the cli's one question of it)
async function personSays(gone, { ask, door }) {
  if (!gone.length) return door;
  const typed = ask ? await ask(`${WORDS.protectTakes} ${shown.ask(gone.join(', '))}: ${WORDS.protectThen}`) : false;
  if (typed !== true) throw fail('protect-person', `${shown.refusal(gone.join(', '))}: ${WORDS.protectNotSaid}`);
  return 'protect-terminal';
}

// `asksSources`: the caller puts the question of the sources next itself, so this answer does not say it waits
async function protect({ rest, flags, door = 'protect-command', ask = null, asksSources = false }, io) {
  const config = store.bookConfig(io);
  const tracked = await trackedNow(io);
  const offered = candidatesOf(tracked, config.protect);
  const { candidates } = offered;
  const answer = protectAnswer(flags, rest);
  if (!answer) return { out: shownAnswer(io, config, offered, tracked), code: 'protect-shown' };
  const words = typedWords(io, rest);
  const typed = GLOBS[answer](candidates, words, tracked);
  if (answer === 'source' && !typed.length) throw fail('protect-refused', WORDS.protectNoSource);
  const held = coveredAlready(typed, config);
  const globs = typed.filter((glob) => !held.some(([had]) => had === glob));
  const guarded = answer === 'none' ? [] : [...new Set([...config.protect, ...globs])];
  const by = await personSays(config.protect.filter((glob) => !guarded.includes(glob)), { ask, door });
  // no time: two teammates write the same bytes; what they answered of the sources beside it stays
  store.writeConfig(io, { ...config, protect: guarded, answer: { ...config.answer, answer, door: by } });
  const said = { held, quote: answer === 'chosen' && shellExpanded(words, tracked) };
  const unanswered = !asksSources && store.sourcesKnown(io, store.bookConfig(io)).unanswered;
  const out = { code: 'protect-answered', answer, current: guarded, candidates, ...said, unanswered };
  return { out, code: out.code, n: { protect: guarded.length } };
}

module.exports = { protect };
