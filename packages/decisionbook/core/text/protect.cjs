// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What `protect` answers and what a session start says of protection: the paths that need a plan, or that
// there are none and who chose that.
const { text: { lines: { counted, filled }, safe, shell } } = require('@atlasbound/kit');
const { WORDS, SHOWN: { protect: shown } } = require('../../contracts/codes.cjs');
const { stateLine } = require('./sources.cjs');

/** One line: the protected paths, or none (a person's answer, or nobody chose yet). */
function protectLine({ protect, answer }) {
  if (protect.length) return filled(WORDS.protectedPaths, { globs: shown.globs(protect.join(', ')) });
  return answer && answer.answer === 'none' ? WORDS.answeredNone : WORDS.unprotected;
}

// a path is said through kit's safe.line, in each line below: a file's name is a stranger's text, so no line end or control character of
// it reaches a line
function candidateLine({ glob, files, testFiles, total }) {
  const size = total > files ? filled(WORDS.protectSize, { files, total }) : counted(files, WORDS.fileUnit);
  const tests = testFiles ? `, ${counted(testFiles, WORDS.testFileUnit)}` : '';
  return `  ${safe.line(glob)}   ${size}${tests}`;
}

// what a double-quoted shell word does not hold as itself; the double ones come first, for cmd.exe knows no single ones
const OPENED = ['"', '`', '$', '\\', '!'];
/** What matters and is in no offer, by name, with the one command that adds it (read from the folder it is typed in, so the line names the
 * root where it was asked elsewhere: `atRoot`). A name the command's words cannot hand back as it is (a comma parts two paths, a first
 * dash is a flag, a hidden character is not shown) stands beside it. null where nothing is left out. */
function leftOutLine(leftOut, atRoot = true) {
  if (!leftOut.length) return null;
  const names = leftOut.map(({ glob }) => safe.line(glob));
  const handed = leftOut.map(({ glob }) => glob).filter((glob) => safe.line(glob) === glob && !glob.includes(',') && !glob.startsWith('-'));
  const beside = names.filter((name) => !handed.includes(name));
  const words = handed.join(',');
  const quoted = OPENED.some((char) => words.includes(char)) ? shell.word(words) : `"${words}"`;
  const adds = filled(WORDS.protectAdds, { where: atRoot ? '' : WORDS.protectAtRoot, words: quoted });
  return filled(WORDS.protectLeftOut, { globs: names.join(', ') }) + (handed.length ? adds : WORDS.protectNotAdded)
    + (handed.length && beside.length ? filled(WORDS.protectBeside, { names: beside.join(', ') }) : '');
}

/** After an answer: what is protected now and what an edit there needs. With no answer: what is protected, the
 * folders a person could choose, and how to choose. */
function protectText(out) {
  if (out.code === 'protect-answered') {
    if (out.answer === 'none') return WORDS.answeredNone;
    const held = (out.held || []).map(([glob, by]) => filled(WORDS.protectHeld, { glob: safe.line(glob), by: safe.line(by) }));
    return [filled(WORDS.protectedPaths, { globs: out.current.map((glob) => safe.line(glob)).join(', ') }), ...held, ...(out.quote ? [WORDS.protectQuote] : []),
      WORDS.protectNext, ...(out.unanswered ? [stateLine({ cards: [] })] : [])].join('\n');
  }
  const now = filled(WORDS.protectedNow, { globs: (out.current || []).map((glob) => safe.line(glob)).join(', ') || WORDS.noneChosen });
  const folders = out.candidates.length ? out.candidates.map(candidateLine) : [WORDS.protectNoFolder];
  return [now, WORDS.protectCould, ...folders, out.leftOutLine, WORDS.protectChoose].filter(Boolean).join('\n');
}

module.exports = { protectLine, protectText, leftOutLine };
