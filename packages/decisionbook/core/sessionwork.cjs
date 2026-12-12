// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The protected files a session changed, as git shows them when its turn ends: the files of the commits since its start that
// this clone's own author made, and what git's status names. A commit another author made (a teammate's, pulled or made in this
// checkout while the session ran) is theirs, never held against the session; a file that was changed at the session's start and still
// holds the same bytes is not the session's either.
const { isGuarded } = require('./gate.cjs');

/** Whether `mail`, a commit's or a line's author, is another person than the one this clone commits as (`mine`); either unknown: no. */
const isTeammates = (mail, mine) => Boolean(mail && mine) && mail.toLowerCase() !== mine.toLowerCase(); // git reads a mail in any case

/** `dirty`: file -> digest, the protected files changed when the session began; `commits`: those since then ({ mail, files });
 * `mine`: the mail this clone commits as; `now`: file -> digest, what status names; `config`: the policy that says what is protected.
 * -> { changed, moved: the changed ones that are the session's, theirs: how many commits were a teammate's } */
function sessionWork({ dirty, commits, mine, now, config }) {
  const own = commits.filter((commit) => !isTeammates(commit.mail, mine));
  const changed = [...new Set([...own.flatMap((commit) => commit.files).filter((key) => isGuarded(config, key)), ...Object.keys(now)])];
  const moved = changed.filter((key) => !(Object.hasOwn(dirty, key) && Object.hasOwn(now, key) && dirty[key] === now[key]));
  return { changed, moved, theirs: commits.length - own.length };
}

module.exports = { isTeammates, sessionWork };
