// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `bug-hunt [off | asked | critical | always]`, the person's, at their own terminal (the manifest's `by`): the repository's bug-hunt
// switch (its policy's method.bugHunt, contracts/method bugHunt) and what each method here runs under it; with a word, the switch is
// written to the policy as protect writes it, and the READY plans it moves are named: each is held until `ready` binds it again.
const { errors: { fail } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const METHOD = require('../contracts/method.json');
const { withBugHunt, methodMoved } = require('../core/method.cjs');
const { methodsHere, methodCheck } = require('./method.cjs');
const store = require('./store.cjs');

const readyIds = (io) => store.readWeb(io).views.filter((v) => v.state === 'ready').map((v) => v.id);

// the person's word written to the policy; the READY plans it moved, each held until `ready` binds it again
function setTo(io, config, word) {
  const before = readyIds(io);
  store.writeConfig(io, { ...config, method: { ...(config.method ?? {}), bugHunt: word } });
  return store.readWeb(io).views.filter((v) => before.includes(v.id) && methodMoved(v)).map((v) => v.id);
}

async function bugHunt({ rest: [word, ...more] }, io) {
  const setting = word !== undefined;
  if (more.length || ![undefined, ...METHOD.bugHunt.words].includes(word)) throw fail('plan-args', WORDS.usage.bugHunt);
  const config = store.bookConfig(io);
  const held = setting ? setTo(io, config, word) : [];
  const set = setting ? word : config.method?.bugHunt ?? null;
  const methods = Object.values(methodsHere(io).methods).map(({ id, method }) => ({ id, ...withBugHunt(method, set).hunt }));
  const out = { word: set ?? METHOD.bugHunt.default, from: set ? 'policy' : 'default', methods, held, set: setting };
  const code = setting ? 'bughunt-set' : 'bughunt-shown';
  return { out: { ...out, code }, code, codes: { [`bughunt-${out.word}`]: 1 } };
}

/** `method check <file>` with what the repository's bug-hunt switch makes of the method it takes (core/method withBugHunt). */
async function methodCheckHunt(args, io) {
  const judged = await methodCheck(args, io);
  if (!judged.out.method) return judged;
  const { hunt } = withBugHunt(judged.out.method.method, store.bookConfig(io).method?.bugHunt ?? null);
  return { ...judged, out: { ...judged.out, hunt } };
}

module.exports = { bugHunt, methodCheckHunt };
