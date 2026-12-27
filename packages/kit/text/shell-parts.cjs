// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: a sh line cut into the parts a shell runs one after another (`;`, `&&`, `||`, `&`, a line break), outside
// every loop, group and pipe: what stands in one of those is one part. A line that cannot be cut for sure stays whole.
const { lexIn } = require('./shell-words.cjs');
const { skip: SKIP } = require('./shell.json');

const OPENS = { '{': '}', if: 'fi', while: 'done', until: 'done', for: 'done', select: 'done' };
const CLOSES = Object.values(OPENS);
const NAMED_BLOCKS = ['for', 'select']; // the word after them is a variable, no command
const UNCUT = ['case', 'function', 'coproc', 'repeat', 'foreach']; // blocks this cutter does not read
const ENDS = [';', '&&', '||', '&', '\n'];
const HEREDOCS = ['<<', '<<-'];
const SETS_INSIDE = ':='; // an expansion that sets a variable (`${F:=x}`): what it holds is not followed

// what closes each open block is on `open`; a word where a command may begin -> whether one may still begin after it, null: not cut
function freshAfter(open, text) {
  if (UNCUT.includes(text)) return null;
  if (Object.hasOwn(OPENS, text)) {
    open.push(OPENS[text]);
    return !NAMED_BLOCKS.includes(text);
  }
  if (CLOSES.includes(text)) return text === open.pop() ? false : null;
  return SKIP.includes(text);
}
// a `(` or `)` -> the same; a `(` behind a word is a function, an array or a pattern
function freshAfterParen(open, op, fresh) {
  if (op === ')') return open.pop() === ')' ? false : null;
  if (!fresh) return null;
  open.push(')');
  return true;
}

function tokenKind({ piped, ended }, op) {
  if (op === undefined) return 'word';
  if (op === '\n' && (piped || ended)) return 'blank'; // a line break behind a pipe or an end
  if (ENDS.includes(op)) return 'end';
  return { '|': 'pipe', '|&': 'pipe', '(': 'paren', ')': 'paren', ';;': 'uncut' }[op] ?? 'redirect';
}
// a token's kind -> the state after it. `fresh`: a command may begin (null: the line is not cut); `ended`: a part has ended and none has
// begun; `piped`: behind a pipe; `target`: the next word is a redirection's; `heredoc`: a text stands behind the next line break
const STEPS = {
  word: (state, { raw }, open) => ({ ...state, ended: false, piped: false, target: false,
    fresh: state.fresh && !state.target ? freshAfter(open, raw) : state.fresh }),
  blank: (state) => state,
  end: (state, { op }, open) => ({ ended: !open.length, piped: false, target: false, heredoc: state.heredoc && op !== '\n',
    fresh: state.heredoc && op !== '\n' && !open.length ? null : true }), // its text would stand in another part
  pipe: (state) => ({ ...state, fresh: true, piped: true }),
  paren: (state, { op }, open) => ({ ...state, ended: false, fresh: freshAfterParen(open, op, state.fresh) }),
  uncut: (state) => ({ ...state, fresh: null }),
  redirect: (state, { op }) => ({ ...state, ended: false, piped: false, target: true, heredoc: state.heredoc || HEREDOCS.includes(op) }),
};

/** The parts of the sh `line`, each its text, in order; the line itself as the one part where it cannot be cut for sure. */
function shellParts(line) {
  const open = [];
  const starts = [];
  let state = { fresh: true, ended: true, piped: false, target: false, heredoc: false };
  for (const token of lexIn(line, 'sh')) {
    const kind = tokenKind(state, token.op);
    if (state.ended && !['end', 'blank'].includes(kind)) starts.push(token.at);
    state = STEPS[kind](state, token, open);
    if (state.fresh === null) return [line];
  }
  return open.length || line.includes(SETS_INSIDE) ? [line] : starts.map((from, i) => line.slice(from, starts[i + 1]));
}

module.exports = { shellParts };
