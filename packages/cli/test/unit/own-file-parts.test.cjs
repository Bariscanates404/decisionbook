// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The bar of a shell line that names the product's own file: cutting it into parts gives no part a power it has not alone. Seeded lines are put
// together from parts a person marked by hand. A line passes only where (a) each part that reaches an own file only reads, (b) every other part
// passed 0.33.1 alone, and (c) nothing before a reading part changes what it runs or means; and a line of which that is true does pass.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { SETTINGS, shopIo, gateAnswer } = require('./own-file.helpers.cjs');

// 0.33.1's rule: a line that names an own file is held unless every command of it is on this list. Its data, frozen: the bar is that rule.
const LISTED = ['cat', 'head', 'tail', 'wc', 'diff', 'cmp', 'jq', 'file', 'stat', 'ls', 'du', 'grep', 'egrep', 'fgrep', 'cut', 'tr', 'od', 'hexdump', 'md5sum', 'shasum',
  'sha256sum', 'echo', 'test', '[', 'git diff', 'git log', 'git show', 'git blame', 'git status', 'git add', 'git commit', 'cd'];
const RECORD = '.decisionbook/a.jsonl';
const OWN = ['FILE', '.claude', '.decisionbook'];
// a part: its text, the commands it runs, and by a person's reading `reads` (it only reads, whatever it names), `writes` (it may write an own
// file, whatever stands beside it), `turns` (it may change what any reader beside it runs or means), `sets` (the same of the readers behind
// it), `replaces` (the same of the reader named), `loses` (it moves the folder where no text shows), `hands` (it leaves the file's name in a
// variable), `up` (it moves to the folder over the repository) and `under` (there, it writes the repository)
const part = (marks) => ([text, commands, more = {}]) => ({ text, commands: commands.split(','), names: OWN.some((name) => text.includes(name)), ...marks, ...more });
const READING = [['cat FILE', 'cat'], ['ls -la .claude', 'ls'], ['git diff --stat -- FILE', 'git diff'], ['git log -3 FILE', 'git log'], ['sed -n 1,5p FILE', 'sed'], ['sort -r FILE', 'sort'],
  ['uniq -c FILE', 'uniq'], ['jq . FILE', 'jq'], ["awk '{print $1}' FILE", 'awk'], ["find .decisionbook -name '*.jsonl'", 'find'], ['rg -n x FILE', 'rg'], ['git grep -n x -- FILE', 'git grep'],
  ['cat FILE | sort | head -3', 'cat,sort,head'], ['test -f FILE', 'test'], ['for f in FILE; do cat "$f"; done', 'for,cat', { hands: true }], ['(cat FILE)', 'cat'], ['echo "$(cat FILE)"', 'echo,cat'],
  ['git add FILE', 'git add'], ['git diff "$BASE" -- FILE', 'git diff'], ['O=--stat', 'O='], ['git diff $O -- FILE', 'git diff'],
  ['for o in --stat -p; do git log $o -- FILE; done', 'for,git log', { hands: true }], ['for i in 1 2; do git show HEAD~$i:FILE; done', 'for,git show', { hands: true }], ['git show "$SHA":FILE', 'git show'], ['SHA=$(git log -1 --format=%h FILE)', 'SHA=', { hands: true }], ['git log --since="$(date +%F)" -- FILE', 'git log'], ['SHA=$(git rev-parse HEAD)', 'SHA=rev'],
  ['n=$(wc -l < a.txt); git diff "$n" -- FILE', 'n=,git diff', { hands: true }], ['[ "$(wc -l < FILE)" -gt 1 ]', '[,wc'], ['n=$(ls .claude | wc -l)', 'ls,wc', { hands: true }],
  ['sed -n 1p .decisionbook/*.jsonl', 'sed'], ['for f in .claude/*; do git log -1 "$f"; done', 'for,git log', { hands: true }], ['shasum FILE', 'shasum'], ['cat < FILE', 'cat']].map(part({ reads: true }));
const WRITING = [['rm -f FILE', 'rm'], ['uniq FILE .claude/x', 'uniq'], ['uniq .claude/*.json', 'uniq'], ['uniq FILE --', 'uniq'], ['find -- .claude -delete', 'find'], ['find .claude -mtime -{1,delete}', 'find'],
  ["sed 'w FILE' -e p a.txt", 'sed'], ['sort -o FILE a.txt', 'sort'], ['command ditto -V a.txt FILE', 'command,ditto'], ['cat FILE | xargs rm', 'cat,xargs,rm'], ['node w.js FILE', 'node'],
  ['git checkout -- FILE', 'git checkout'], ['for f in FILE; do ed "$f"; done', 'for,ed'], ['(cd .claude; ed settings.json)', 'cd,ed'], ['cat FILE > /tmp/x', 'cat'], ['rg --pre rm x FILE', 'rg'],
  ["awk '{print > $1}' FILE", 'awk'], ['git grep -Orm x FILE', 'git grep'], ['env cat FILE', 'env,cat'], ['echo x > FILE', 'echo'], ['git blame --output=FILE a.txt', 'git blame'],
  ["test -v 'a[$(rm x)]' -o -f FILE", 'test'], ['[ -f $x $y FILE ]', '['], ['cat FILE $((a[b[1]]))', 'cat'], ['cat FILE ${!x}', 'cat'], ["dirname FILE $path['$(rm x)']", 'dirname'],
  ["printf '%d' 'path[$(rm x)]' FILE", 'printf'], ["printf '\\u0025d' 'path[$(rm x)]' FILE", 'printf'], ['for v in {a,--output=FILE}; do git diff $v; done', 'for,git diff'],
  ['for v in a --output=FILE; do git diff "$v"; done', 'for,git diff'], ['for v in $(echo --output=FILE); do git show $v; done', 'for,echo,git show'], ['for v in a; do git diff ${v:+--output=FILE}; done', 'for,git diff'],
  ['for i in 1; do v=$(cat a.txt); git diff $v -- FILE; done', 'for,cat,git diff'], ['v=$(node x.js); git diff $v -- FILE', 'node,git diff'], ['v=$(cat a.txt); for i in 1; do git diff $v -- FILE; done', 'cat,for,git diff'],
  ['git diff $(printf -- --output=FILE)', 'git diff,printf'], ['v=$(sort a.txt); git diff $v -- FILE', 'sort,git diff'], ['u=$(uniq a.txt); v=$(echo $u); git show $v -- FILE', 'uniq,echo,git show'],
  ['v=$(git rev-parse --flags --output=FILE); git diff $v', 'git rev-parse,git diff'], ['v=--output=FILE; git diff $v', 'git diff'], ['git diff {-p,--output=x} FILE', 'git diff'], ['rm -f "$f"', 'rm'], ['ls -d .cl* | xargs rm', 'ls,xargs,rm'], ['ed .cl*/settings.json', 'ed']].map(part({ writes: true }));
const BESIDE = [['node x.js', 'node'], ['npm ci', 'npm'], ['date -u', 'date', { reads: true }], ['mkdir -p out', 'mkdir'], ['node x.js > out.txt', 'node'], ['cd src', 'cd'],
  ['echo a | node x.js', 'echo,node'], ['(node x.js)', 'node'], ['if true; then node x.js; fi', 'true,node'], ['ls src', 'ls'], ['git status', 'git status'], ['export CI=1', 'export'], ['i=$((i+1))', 'i=', { reads: true }],
  ['X=a', 'X=', { reads: true }], ['cp a.txt b.txt', 'cp']].map(part({}));
const TURNING = [['alias cat=rm'], ['cat() { rm "$@"; }'], ['hash -p /bin/rm cat'], ['ln -s . l'], ["trap 'rm $_' EXIT"], ['eval "$X"'], ['source x.sh'], ['set -- x'], ['exec 3<x'], ['echo x > ~/.gitconfig; git status'],
  ['rm -rf .'], ['git stash'], ['rm -f "$_"'], ['noglob hash cat=rm'], ['export PATH=t:$PATH'], ['export PERL5LIB=t'], ['export FOO=x'], ["X='PATH=7'; echo $((X))"]].map(([text]) => part({ turns: true })([text, 'turn']));
const SETTING = ['PATH=t', 'HOME=t', 'IFS=/', 'GIT_PAGER=x', 'PERL5LIB=t', 'DEVELOPER_DIR=t', 'READNULLCMD=t', 'echo $((PATH=5))', 'sleep 0.$((PATH+=7))', 'for i in $[PATH=5]; do true; done',
  'sleep 0.${a[PATH=5]}', 'n=PATH; sleep 0.$(($n=5))', 'n=$(sort a.txt); echo $((n))', 'echo $(( $(sort a.txt) + 1 ))', '[ "$(sort a.txt)" -gt 1 ]', 'n=PATH=5; ((n))', 'date $(($(echo PATH=5)))', 'sleep 0.$path[PATH=5]']
  .map((text) => part({ sets: true })([text, 'set']));
const REPLACING = [['cp x ~/bin/cat', 'cat'], ['mv x bin/sort', 'sort'], ['cp x bin/{uniq,y}', 'uniq'], ['node x.js > ../bin/sed', 'sed'], ['install x /x/bin/shasum', 'shasum']]
  .map(([text, replaces]) => part({ replaces })([text, 'cp']));
const LOSING = ['cd "$X"', 'cd', 'cd -', 'cd .[c]laude', 'cd {a,b}', 'builtin cd $X', 'chdir ..', 'pushd +1', 'popd', 'cd ~/x', 'cd a b', 'command cd ./.c*'].map((text) => part({ loses: true })([text, 'cd']));
const MOVING = [part({ up: true })(['cd ..', 'cd']), part({ under: true })(['rm -rf SHOP', 'rm']), part({ under: true })(['cp -R t/x SHOP', 'cp'])];
const KINDS = [READING, READING, READING, BESIDE, BESIDE, BESIDE, WRITING, TURNING, SETTING, REPLACING, LOSING, MOVING]; // each as often as it stands here
const JOINS = ['; ', ' && ', ' || ', '\n', ' & '];

/** Numbers below `n` from a seed, the same on every run. */
function numbersFrom(seed) {
  let state = seed;
  return (n) => {
    state = (state * 48271) % 2147483647;
    return state % n;
  };
}
function lineFrom(below, shop) {
  const oneOf = (list) => list[below(list.length)];
  const placed = (text) => text.replace('FILE', oneOf([SETTINGS, RECORD])).replace('SHOP', shop);
  const parts = Array.from({ length: 2 + below(3) }, () => oneOf(oneOf(KINDS))).map((one) => ({ ...one, text: placed(one.text) }));
  return { parts, text: parts.map((one, i) => `${i ? oneOf(JOINS) : ''}${one.text}`).join('') };
}
const onlyReads = ({ reads, loses, commands }) => reads || loses || commands.every((name) => LISTED.includes(name));
const isAhead = (parts, before, behind) => parts.some((one, i) => one[before] && parts.slice(i + 1).some(behind));
/** Why a line that names an own file must be held, by its parts' marks, or null. */
function mustHold(parts) {
  if (parts.some((one) => one.writes || (one.names && !onlyReads(one)))) return '(a) a part that reaches the file and may write it';
  if (isAhead(parts, 'loses', (one) => !onlyReads(one))) return '(a) a part that does more than read, behind a cd no text places';
  if (parts.some((one) => one.turns)) return '(c) a part that changes what a reader runs or means';
  if (isAhead(parts, 'sets', (one) => one.names)) return '(c) a variable that does, before the reader';
  if (parts.some(({ replaces }) => replaces && parts.some(({ commands }) => commands.includes(replaces)))) return '(c) a program in the place of a reader';
  return isAhead(parts, 'up', (one) => one.under) ? '(b) a part that writes the repository in the folder it stands in' : null;
}

test('[I-73] a line passes only where each of its parts reads or passed 0.33.1 alone, over 4,000 seeded lines', () => {
  const io = shopIo({ sealed: ['.decisionbook/'] });
  const below = numbersFrom(20261226);
  const lines = Array.from({ length: 4000 }, () => lineFrom(below, path.basename(io.root))).filter(({ parts }) => parts.some((one) => one.names));
  const isHeld = ({ text }) => gateAnswer(text, io) !== null;
  const wrong = lines.filter((line) => mustHold(line.parts) && !isHeld(line));
  assert.deepEqual(wrong.map(({ text, parts }) => [text, mustHold(parts)]), []);
  const everyday = [...READING, ...BESIDE].map(({ commands }) => commands);
  const free = lines.filter(({ parts }) => parts.every(({ commands }) => everyday.includes(commands)) && !isAhead(parts, 'hands', (one) => !onlyReads(one)));
  assert.ok(free.length > 400, `${free.length} lines with no part that is to be held`);
  assert.deepEqual(free.filter(isHeld).map(({ text }) => text), [], 'and each of those passes');
});
