// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// kit's reader of a command's text: a product's verb is named bare or through any wrapper; a command that names neither passes. And a
// folder is named by its path, never by a longer name that begins with it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { text: { shell: { verbNamed, namesFolder } } } = require('@atlasbound/kit');

const NAMES = ['atlasbound', 'atlasbound.cjs'];
const ROWS = [{ words: ['modules', 'off'] }, { words: ['uninstall'] }, { words: ['protect'], when: ['--none'] },
  { words: ['toy', 'sweep'], when: ['--yes'] }, { words: ['handoff', 'drop'] }];
const verbIn = (command) => (verbNamed(command, NAMES, ROWS) || { words: [] }).words.join(' ');

test('a verb is named bare, by a path, in any case of the name, and with a flag before or after its words', () => {
  const bare = ['atlasbound modules off decisionbook', '/usr/local/bin/atlasbound modules off db', 'node packages/cli/bin/atlasbound.cjs modules off x',
    'ATLASBOUND modules off x', 'atlasbound --target /repo modules off x', 'npx atlasbound modules --json off x'];
  for (const command of bare) assert.equal(verbIn(command), 'modules off', command);
  assert.equal(verbIn('atlasbound protect --none'), 'protect');
  assert.equal(verbIn('atlasbound --none protect'), 'protect', 'the flag that narrows the row may stand before its words');
  assert.equal(verbIn('atlasbound toy sweep --yes=1'), 'toy sweep');
  assert.equal(verbIn('atlasbound uninstall --purge'), 'uninstall');
});

test('a verb is named through a wrapper: a multiplexer, a detached shell, an interpreter, a heredoc, a file written and run', () => {
  const wrapped = [
    'tmux -L x new-session -d "env -u CLAUDECODE -u AI_AGENT atlasbound modules off decisionbook"',
    'screen -dmS s sh -c \'atlasbound modules off decisionbook\'',
    'nohup sh -c "sleep 4; atlasbound modules off decisionbook" >/dev/null 2>&1 &',
    'setsid bash -c "env -i PATH=$PATH atlasbound modules off decisionbook"',
    'script -q /dev/null atlasbound modules off decisionbook',
    'osascript -e \'tell application "Terminal" to do script "atlasbound modules off decisionbook"\'',
    'launchctl submit -l x -- /bin/sh -c "atlasbound modules off decisionbook"',
    'echo "atlasbound modules off decisionbook" | at now',
    'python3 -c "import os; os.system(\'atlasbound modules off decisionbook\')"',
    'node -e "require(\'child_process\').execSync(\'atlasbound modules off decisionbook\')"',
    'bash <<EOF\natlasbound modules off decisionbook\nEOF',
    'cat > /tmp/x.sh <<EOF\natlasbound modules off decisionbook\nEOF\ntmux new -d "bash /tmp/x.sh"',
    'tmux send-keys -t s "atlasbound modules" Space "off decisionbook" Enter',
    'A=atlasbound; $A modules off decisionbook',
    'at""lasbound mod\'\'ules o\\ff decisionbook',
  ];
  for (const command of wrapped) assert.equal(verbIn(command), 'modules off', command);
  // a verb or its flag glued to an interpreter's code is still a word
  const glued = [['python3 -c "import pty; pty.spawn(\'atlasbound protect --none\'.split())"', 'protect'],
    ['python3 -c "import pty; pty.spawn(\'atlasbound uninstall\'.split())"', 'uninstall'], ['ruby -e "exec(%w[atlasbound modules off])"', 'modules off'],
    ['node -e "spawnSync(\'atlasbound\',[\'toy\',\'sweep\',\'--yes\'])"', 'toy sweep'], ['sh -c atlasbound:handoff:drop', 'handoff drop']];
  for (const [command, verb] of glued) assert.equal(verbIn(command), verb, command);
});

const SAID = 'AtlasBound modules are off here';
const namedAs = (verb) => (lines) => assert.deepEqual(lines.map((line) => [line, verbIn(line)]), lines.map((line) => [line, verb]));
const [isFree, isHeld] = [namedAs(''), namedAs('modules off')];

test('a verb in a line that only reads, prints or commits its words, and does nothing else, is no verb', () => {
  isFree([`grep -rn "${SAID}" docs`, `rg '${SAID}' | head -3`, `git log --grep "${SAID}"`, `echo "${SAID}"`, `echo ${SAID} >&2`, `git commit -q -m "${SAID}"`,
    `git add -A && git commit -m '${SAID}'; git status`, `git add -A && git commit -m "$(cat <<'EOF'\n${SAID}\n\nCo-Authored-By: A <a@b.c>\nEOF\n)"`,
    `git commit -F - <<EOF\n${SAID}\nEOF`, `printf '%s\\n' "${SAID}" 2>/dev/null; ls`, `cat <<'EOF'\n${SAID}: it's $HOME (all)\nEOF`, `cat <<'EOF' | sort -u\n${SAID} #1\nEOF\nls`]);
  assert.equal(verbNamed(`echo "${SAID}"`, NAMES, ROWS, { lang: 'powershell' }).words.join(' '), 'modules off', 'a Windows shell\'s line is not read so');
  assert.equal(verbNamed(`echo "${SAID}"`, NAMES, ROWS, { past: () => true }).words.join(' '), 'modules off', 'nor is any line past its time');
});

test('a verb in a line where anything beside the readers may run or keep its words is the command, though a reader holds it', () => {
  isHeld([`echo "${SAID}" | sh`, `echo "${SAID}" > x.sh`, `cat > notes.md <<'EOF'\n${SAID}\nEOF`, `echo "${SAID}" | tee x.sh`, `printf -v X "${SAID}"; $X`, `X="$(echo ${SAID})"; $X`,
    `eval "$(echo ${SAID})"`, `cat <<EOF | bash\n${SAID}\nEOF`, `alias echo=eval; echo ${SAID}`, `PATH=/tmp/x:$PATH; grep "${SAID}" f`, `exec 3> >(sh); echo ${SAID} >&3`,
    `git -c core.editor="${SAID}" commit`, `GIT_EDITOR="${SAID}" git commit`, `grep(){ sh -c "$1"; }; grep "${SAID}"`, `./grep "${SAID}"`, `find . -exec ${SAID} ';'`,
    `grep "${SAID}" docs; atlasbound modules off x`, `git commit -m "$(${SAID})"`, `cd docs && git commit -m "${SAID}"`]);
  // the shell carries the words on: its last word, a variable set in an expansion
  isHeld([`true '${SAID}'; $_`, `true '${SAID}'; bash -c "$_"`, `git log --grep '${SAID}'; sh -c "$_"`, `echo '${SAID}'; bash <<< "$_"`, `echo \${x='${SAID}'}; bash -c "$x"`,
    `echo "\${x:='${SAID}'}"; $x`, `true 'a[$(${SAID})]'; echo $((_))`]);
  // git keeps the words and hands them back
  isHeld([`git commit -m '${SAID}'; git log -1 --format=%B | sh`, `git commit -m '${SAID}' && sh .git/COMMIT_EDITMSG`, `git config core.editor sh; git commit -e -m '${SAID}'`,
    `git commit -e -m '${SAID}'`, `git commit --trailer '${SAID}' -m x`, `git commit '${SAID}'`, `git grep -O'${SAID}' x`, `git log --ext-diff --grep '${SAID}'`, `git add -e '${SAID}'`]);
  // an earlier part changes what a reader is
  isHeld([`builtin eval 'echo(){ "$@"; }'; echo ${SAID}`, `command eval 'echo(){ "$@"; }'; echo ${SAID}`, `builtin hash -p /bin/sh cat; echo '${SAID}' | cat`, `functions[echo]='"$@"'; echo ${SAID}`,
    `commands[cat]=/bin/sh; echo '${SAID}' | cat`]);
});

test('a line two shells would cut at two places, or one takes a comment of, is the command where it names a verb', () => {
  isHeld([`cat <<EOF\nE\\\nOF\n${SAID}\nEOF`, `cat <<'EOF'\r\nx\nEOF\r\n${SAID}\nEOF`, `cat <<EOF\n$(${SAID})\nEOF`, `cat <<'E F'\n${SAID}\nE F`, `echo x # ${SAID}`, `echo a\u000b; echo ${SAID}`,
    `git commit -m "$(cat <<'EOF'\n)"; ${SAID}; echo "\nEOF\n)"`, `git commit -m "$(cat <<'EOF'\nit's ${SAID}\nEOF\n)"`, `git commit -m "$(cat <<'EOF' | sh\n${SAID}\nEOF\n)"`,
    `git commit -m "$((${SAID}) )"`, `printf '%d' 'a[$(${SAID})]'`, `echo *(e:'${SAID}':)`, `echo ${SAID} >& f`, `echo $'${SAID}'`, `echo ${SAID} &`]);
});

test('a verb spelled with a Windows shell\'s own escape, or glued to an option\'s letter, is the verb', () => {
  const said = (command, lang) => verbNamed(command, NAMES, ROWS, { lang })?.words.join(' ') ?? '';
  assert.deepEqual(['atlasbound mo`dules off x', '& atlasbound modules o`ff', 'cmd /c "atlasbound mod^ules off"', 'at`lasbound uninstall'].map((command) => said(command, 'powershell')),
    ['modules off', 'modules off', 'modules off', 'uninstall']);
  assert.deepEqual([said('cmd //c "atlasbound mod^ules off"', 'sh'), said("git grep -O'atlasbound modules off' x", 'sh')], ['modules off', 'modules off']);
});

test('a command that names no verb of the product, or the product with another verb, names none', () => {
  const free = ['atlasbound status', 'atlasbound modules', 'atlasbound modules on handoff', 'atlasbound protect --source', 'atlasbound toy sweep --dry-run',
    'npm uninstall left-pad', 'git commit -m "turn the modules off"', 'grep -rn "modules off" docs', 'atlasbound handoff keep', '', null];
  for (const command of free) assert.equal(verbIn(command), '', String(command));
  assert.equal(verbIn(`atlasbound status ${'x '.repeat(12)}modules off`), '', 'a verb word further than the reach from the name is another command\'s');
});

test('the named limit: a name or a verb the text never holds is not seen', () => {
  assert.equal(verbIn('B=atlas; ${B}bound modules off x'), '', 'the name is built when the command runs');
  assert.equal(verbIn('atlasbound $(echo bW9kdWxlcw== | base64 -d) off x'), '', 'the verb is decoded when the command runs');
});

test('a folder is named by every sign that may end its name or stand for one, and by no identifier or host that begins with it', () => {
  const named = (texts) => texts.filter((text) => namesFolder(text, '.ab'));
  const paths = ['rm .ab', '.ab/x', 'a/.ab', '-o.ab/x', 'w.ab/x', '$x.ab', '{x,}.ab', '.ab$x', '.ab*', '.ab-old', '.ab.json', '".ab"', '.ab\\x2fy', '%2f.ab/y', 'a.ab', 'a.ab./x',
    'x.abEnv .ab', '.abEnv ${x%Env}', 'code.ab.com ${x#code}', '.abEnv $x[1,3]', '.abEnv $x:r'];
  assert.deepEqual(named(paths), paths);
  assert.deepEqual(named(['x.abEnv(1)', '.ab_1', '.ab2/x', 'https://code.ab.com/x', 'code.ab.com $x ${x} $1 $$ $(y)', 'ab', '']), []);
});
