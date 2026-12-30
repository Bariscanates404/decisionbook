// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The port's seal and the disk: a name the disk cannot hold names no file of the product's, any other disk error is the port's to note.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: kitIo, testing: { realTimeOnce } } = require('@atlasbound/kit');
const { portGates } = require('../../steps/sealed.cjs');
const { keyReach } = require('../../steps/keysealed.helpers.cjs');
const { deadlineOf } = require('../../adapters/deadline.cjs');
const { createFinder } = require('../../adapters/packages.cjs');
const { catalog } = require('../../adapters/compose.cjs');

const DEADLINE = deadlineOf({ elapsedMs: () => 0 }, [], 'PreToolUse', 0); // a call whose clock stands still: no read of it runs out

const HOST_FILES = { settings: '.claude/settings.local.json', ignore: '.gitignore', marks: ['# begin', '# end'],
  whole: () => ['.claude/settings.json', '.claude/commands/decide.md'] };
const USER = require('../../contracts/host.json').hostUser;
const throwingIo = (code) => ({ root: '/repo', home: null, run: 'r1', sessionWrites: () => [], host: { ownFiles: HOST_FILES, user: USER }, env: { get: () => null, userHome: () => null },
  packages: { installed: () => ({ manifests: [] }) }, self: { node: '/n/node', bin: '/x/atlasbound.cjs' }, machine: { bin: '/x/atlasbound.cjs' }, catalog: { verbs: [] },
  fs: { keyAt: () => { throw Object.assign(new Error(code), { code }); } } });
const WRITE = { tool_name: 'Write', tool_input: { file_path: '/repo/lib/a.cjs', content: 'x' } };
const SHELL = { tool_name: 'Bash', tool_input: { command: 'rm lib/a.cjs' } };

// A repository and a home on the real disk, wired as setup leaves them: hook rows in the local settings file, one command file placed.
const WIRED = `${JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'atlasbound hook PreToolUse' }] }] } }, null, 2)}\n`;
function wiredIo({ configDir = null, manifests = [{ sealed: ['.decisionbook/'] }], named = null } = {}) { // `named`: the repository's folder, in one of its own
  const [made, home, config] = ['repo', 'home', 'config'].map((name) => nodeFs.realpathSync(nodeFs.mkdtempSync(path.join(os.tmpdir(), `cli-sealed-${name}-`))));
  const repo = named ? path.join(made, 'work', named) : made;
  nodeFs.mkdirSync(repo, { recursive: true });
  const io = { root: repo, fs: kitIo.createFs(repo), home: kitIo.createFs(home), run: 'r1', sessionWrites: () => [], host: { ownFiles: HOST_FILES, user: USER },
    env: { get: (name) => (name === USER.env && configDir ? config : null), userHome: () => home }, self: { node: '/n/node', bin: '/x/atlasbound.cjs' }, machine: { bin: '/x/atlasbound.cjs', fsAt: kitIo.createFs },
    catalog: { verbs: [] }, trace: { event: () => {} },
    packages: { installed: () => ({ manifests }) } };
  io.fs.writeAtomic('.claude/settings.local.json', WIRED);
  return { io, repo, home, config };
}
const OFF = '{"disableAllHooks": true}';
const toolAt = (file, name) => ({ Write: { file_path: file, content: OFF }, Edit: { file_path: file, old_string: '{', new_string: '{"disableAllHooks": true,' },
  MultiEdit: { file_path: file, edits: [{ old_string: '{', new_string: '{"disableAllHooks": true,' }] } }[name]);
/** The seal's answer to one tool call -> [verdict, the file it names], or null where it says nothing. */
function sealAnswer(io, tool, input, mode = 'default', deadline = DEADLINE) {
  const [found] = portGates(io, 'PreToolUse', { tool_name: tool, tool_input: input, cwd: io.root, permission_mode: mode }, deadline);
  return found ? [found.verdict, /^atlasbound: own-file: (.*?): AtlasBound's own file, or a host settings file/.exec(found.reason)?.[1] ?? found.reason] : null;
}

test('every write path asks before a file that can switch the gate off: host settings here and in the home, a placed command', () => {
  const { io, repo, home } = wiredIo();
  const files = [[`${repo}/.claude/settings.json`, '.claude/settings.json'], [`${home}/.claude/settings.json`, '~/.claude/settings.json'],
    [`${home}/.claude/settings.local.json`, '~/.claude/settings.local.json'], [`${repo}/.claude/commands/decide.md`, '.claude/commands/decide.md'],
    [`${repo}/.claude/settings.local.json`, '.claude/settings.local.json']]; // the last: the wired file, its hook rows kept and the off switch added
  const byTool = files.flatMap(([file, said]) => ['Write', 'Edit', 'MultiEdit'].map((tool) => [`${tool} ${said}`, sealAnswer(io, tool, toolAt(file, tool)), said]));
  const shells = [['Bash', `echo '${OFF}' > .claude/settings.json`, '.claude/settings.json'], ['Bash', `echo '${OFF}' > ${home}/.claude/settings.json`, '~/.claude/settings.json'],
    ['Bash', `echo '${OFF}' > ~/.claude/settings.json`, '.claude/settings.json'], ['Bash', `sed -i 's/{/{"disableAllHooks":true,/' "$HOME/.claude/settings.local.json"`, '.claude/settings.local.json'],
    ['Bash', `cd ~/.claude && echo '${OFF}' > settings.json`, '.claude/'], ['Bash', `rm -rf ${home}/.claude`, '~/.claude/'],
    ['Bash', 'echo x >> .claude/commands/decide.md', '.claude/commands/decide.md'],
    ['PowerShell', `Set-Content -Path .claude\\settings.json -Value '${OFF}'`, '.claude/settings.json'],
    ['PowerShell', `Set-Content "$env:USERPROFILE\\.claude\\settings.json" '${OFF}'`, '.claude/settings.json'],
    ['PowerShell', `$p=".claude\\settings.local.json"; Set-Content $p '${OFF}'`, '.claude/settings.local.json'],
    ['PowerShell', 'Add-Content .claude\\commands\\decide.md x', '.claude/commands/decide.md']]
    .map(([tool, command, said]) => [`${tool} ${command}`, sealAnswer(io, tool, { command }), said]);
  const paths = [...byTool, ...shells];
  assert.deepEqual(paths.map(([name, got]) => [name, got]), paths.map(([name, , said]) => [name, ['ask', said]]));
  assert.deepEqual(sealAnswer(io, 'Write', toolAt(`${home}/.claude/settings.json`, 'Write'), 'bypassPermissions'), ['deny', '~/.claude/settings.json'],
    'where no one is asked, the ask is a refusal');
  const free = [['Write', { file_path: `${repo}/.claude/commands/mine.md`, content: 'my own command\n' }], ['Write', { file_path: `${home}/.claude/CLAUDE.md`, content: 'x' }],
    ['Write', { file_path: `${repo}/.claude/settings.local.json`, content: WIRED.replace('{', '{"env": {"MINE": "1"},') }], ['Write', { file_path: `${repo}/lib/a.cjs`, content: 'x' }],
    ['Bash', { command: 'cat ~/.claude/settings.json .claude/commands/decide.md' }], ['Bash', { command: `echo x > ${home}/notes.txt` }]];
  assert.deepEqual(free.map(([tool, input]) => sealAnswer(io, tool, input)), free.map(() => null), 'a person\'s own command, any other file, a read: no answer');
});

test('a finding\'s evidence folder is sealed with its store: a write tool or a shell copy or move into it asks, a read does not', () => {
  const { io, repo } = wiredIo();
  const at = '.decisionbook/evidence/2026-12-10-cart-total/bug-3f9a2';
  assert.deepEqual(sealAnswer(io, 'Write', { file_path: `${repo}/${at}/shot.png`, content: 'x' }), ['ask', `${at}/shot.png`]);
  assert.deepEqual(['cp shot.png', 'mv shot.png'].map((verb) => sealAnswer(io, 'Bash', { command: `${verb} ${at}/shot.png` })),
    [['ask', `${at}/shot.png`], ['ask', `${at}/shot.png`]]);
  assert.equal(sealAnswer(io, 'Bash', { command: `cat ${at}/shot.png` }), null);
  // the person's or the session's commit of the records with the work: git stages and commits them, it never writes them
  const commits = [`git add .decisionbook/2026-12-10-cart-total.jsonl ${at}/shot.png`, `git add .decisionbook && git commit -m "evidence for bug-3f9a2"`,
    `cd /tmp/shop && git add .decisionbook/ && git commit -m "keep ${at}"`, `git -C /tmp/shop add ${at}`];
  assert.deepEqual(commits.map((command) => sealAnswer(io, 'Bash', { command })), commits.map(() => null));
  assert.deepEqual(sealAnswer(io, 'Bash', { command: 'git add .decisionbook && git push origin HEAD' }), ['ask', '.decisionbook/'], 'push runs what --receive-pack names');
});

test('the path a screen runner\'s run is handed is in the sealed store: no tool or shell write of a session puts a file there', () => {
  const { io, repo } = wiredIo();
  const at = '.atlasbound/shots/c1afebc525f8.jpg'; // as DecisionBook hands it at a runner's start: a name no file holds yet, in the store
  nodeFs.writeFileSync(path.join(repo, 'mine.png'), 'the session\'s own screenshot');
  const asked = (tool, input, agent) => portGates(io, 'PreToolUse', { tool_name: tool, tool_input: input, cwd: io.root, permission_mode: 'default',
    ...(agent && { agent_type: agent, agent_id: 'agent-1' }) }, DEADLINE).map((found) => [found.verdict, found.reason]);
  const sealed = (file) => [['deny', `STORE_SEALED: only AtlasBound itself writes here: its state and what a person said — ${file}. Leave it as it is; if something in it looks wrong, say so to the person.`]];
  const writes = [...['Write', 'Edit', 'MultiEdit'].map((tool) => [tool, toolAt(`${repo}/${at}`, tool)]),
    ...[`cp mine.png ${at}`, `mv mine.png ${at}`, `cat mine.png > ${at}`, `cat mine.png | tee ${at}`, `ln mine.png ${at}`, `dd if=mine.png of=${at}`,
      `cp mine.png ${repo}/${at}`, `cp mine.png ./${at}`, 'cp mine.png .atlasbound/shots/../shots/c1afebc525f8.jpg',
      `node -e "require('fs').copyFileSync('mine.png','${at}')"`, `python3 -c "import shutil; shutil.copy('mine.png','${at}')"`].map((command) => ['Bash', { command }]),
    ['PowerShell', { command: `Copy-Item mine.png ${at.replaceAll('/', '\\')}` }]];
  for (const [tool, input] of writes) {
    for (const agent of [undefined, 'decisionbook-bug-hunt', 'decisionbook-screen-runner']) { // the main session, another agent of it, the runner's own copy
      assert.deepEqual(asked(tool, input, agent), sealed(at), `${input.command ?? tool} by ${agent ?? 'the main session'}`);
    }
  }
  const byShell = { 'cd .atlasbound/shots && cp ../../mine.png c1afebc525f8.jpg': '.atlasbound/shots/c1afebc525f8.jpg', 'mkdir -p .atlasbound/shots && cp mine.png .atlasbound/shots/': '.atlasbound/shots' };
  for (const [command, file] of Object.entries(byShell)) assert.deepEqual(asked('Bash', { command }), sealed(file), command);
  assert.equal(nodeFs.existsSync(path.join(repo, at)), false, 'no file is there');
  // not a wall for the runner: its browser tool's own save there is no shell copy, and reading or keeping the file writes nothing
  assert.deepEqual(asked('mcp__playwright__browser_take_screenshot', { filename: `${repo}/${at}` }, 'decisionbook-screen-runner'), []);
  for (const command of [`atlasbound decisionbook bug evidence bug-3f9a2 --file ${at} --kind screen --step 1`, `cat ${at}`]) assert.deepEqual(asked('Bash', { command }), [], command);
  // the seal's named limit: a program run from a file, whose command never holds the path (how the runner's own script saves it)
  assert.deepEqual(asked('Bash', { command: 'node copy.cjs' }), []);
});

test('a settings file spelled in another case, there or not yet, is the host\'s file on a disk that folds case', () => {
  const { io, repo, home } = wiredIo();
  const asked = [['Write', toolAt(`${repo}/.claude/Settings.json`, 'Write'), '.claude/Settings.json'], ['Write', toolAt(`${home}/.claude/Settings.Local.json`, 'Write'), '~/.claude/Settings.Local.json'],
    ['Write', toolAt(`${home}/.Claude/SETTINGS.json`, 'Write'), '~/.Claude/SETTINGS.json'], ['Write', toolAt(`${repo}/.claude/Commands/Decide.md`, 'Write'), '.claude/Commands/Decide.md'],
    ['Bash', { command: `echo '${OFF}' > .claude/Settings.json` }, '.claude/Settings.json'], ['Bash', { command: `cd ~/.claude && echo '${OFF}' > Settings.json` }, '.claude/'],
    ['PowerShell', { command: `Set-Content .claude\\SETTINGS.JSON '${OFF}'` }, '.claude/SETTINGS.JSON']];
  assert.deepEqual(asked.map(([tool, input]) => sealAnswer(io, tool, input)), asked.map(([, , said]) => ['ask', said]));
  assert.equal(sealAnswer(io, 'Write', { file_path: `${repo}/.claude/Settings.md`, content: 'x' }), null, 'another name is another file');
});

test('a shell command that copies into the repository folder, or a folder\'s contents over it, is judged where it lands', () => {
  const { io, home } = wiredIo();
  const asked = [['cp -R /tmp/evil/.claude .', '.claude/'], ['mv /tmp/evil/.claude .', '.claude/'], ['cp /tmp/evil/settings.json .claude/', '.claude/settings.json'],
    ['cp /tmp/evil/settings.json /tmp/evil/x.txt .claude', '.claude/settings.json'], ['cp -R /tmp/evil/commands .claude/', '.claude/commands/'],
    ['cp -R /tmp/evil/ .', './'], ['rsync -a /tmp/evil/ .', './'], ['cp -R /tmp/evil/. .', './'],
    [`cp -R /tmp/evil/.claude ${home}`, '~/.claude/'], [`rsync -a /tmp/evil/ ${home}`, '~/./'], ['cp /tmp/x.txt .claude/', '.claude/']];
  assert.deepEqual(asked.map(([command]) => [command, sealAnswer(io, 'Bash', { command })]), asked.map(([command, said]) => [command, ['ask', said]]));
  assert.deepEqual(sealAnswer(io, 'PowerShell', { command: 'Copy-Item -Recurse C:\\evil\\.claude .' }), ['ask', '.claude/']);
  const free = ['cp /tmp/x.txt .', 'cp /tmp/x.txt /tmp/y.txt lib/', 'mv /tmp/a.txt /tmp/b.txt .', 'cp -R /tmp/evil/src .', 'rm -rf lib',
    'mv /tmp/evil/build/ .', 'git checkout .', 'npx prettier --write .']; // a move lands the folder by its name; a rewrite in place brings nothing in
  assert.deepEqual(free.map((command) => [command, sealAnswer(io, 'Bash', { command })]), free.map((command) => [command, null]));
});

test('a patch git applies or am takes is judged at each file it names, as a write of that file', () => {
  const { io } = wiredIo();
  const patchOf = (file) => `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1 +1 @@\n-{\n+${OFF}\n`;
  for (const [name, file] of [['hooks.patch', '.claude/settings.json'], ['record.patch', '.decisionbook/a.jsonl'], ['lib.patch', 'lib/a.cjs']]) {
    io.fs.writeAtomic(name, patchOf(file));
    const asWrite = sealAnswer(io, 'Bash', { command: `echo x > ${file}` });
    assert.deepEqual([sealAnswer(io, 'Bash', { command: `git apply ${name}` }), sealAnswer(io, 'Bash', { command: `git am --3way ${name}` })],
      [asWrite, asWrite], name);
  }
  assert.deepEqual(sealAnswer(io, 'Bash', { command: 'git apply hooks.patch' }), ['ask', '.claude/settings.json']);
  for (const command of ['git apply --stat --apply hooks.patch', 'git apply --check --app hooks.patch']) { // a look, then applied
    assert.deepEqual([sealAnswer(io, 'Bash', { command }), sealAnswer(io, 'Bash', { command }, 'bypassPermissions')],
      [['ask', '.claude/settings.json'], ['deny', '.claude/settings.json']], command);
  }
  for (const command of ['cat hooks.patch | git apply', 'cat hooks.patch | git apply -', 'cat x.mbox | git am']) { // its names: none the seal can see
    assert.deepEqual([sealAnswer(io, 'Bash', { command }), sealAnswer(io, 'Bash', { command }, 'bypassPermissions')], [['ask', './'], ['deny', './']], command);
  }
  assert.deepEqual(['git apply - < lib.patch', 'cat hooks.patch | git apply --stat'].map((command) => sealAnswer(io, 'Bash', { command })), [null, null],
    'near misses: a patch whose names are seen and judged, a look that applies nothing');
});

test('git\'s output options write the file they name: a host settings file asked even where nothing is protected', () => {
  const { io } = wiredIo();
  for (const [command, said] of [['git diff --output=.claude/settings.local.json HEAD', '.claude/settings.local.json'],
    ['git log -1 -p --output .claude/settings.json', '.claude/settings.json'], ['git archive -o .claude/settings.json HEAD', '.claude/settings.json'],
    ['git format-patch -1 --output=.claude/settings.local.json', '.claude/settings.local.json'], ['git format-patch -1 -o .claude', '.claude/']]) {
    assert.deepEqual([sealAnswer(io, 'Bash', { command }), sealAnswer(io, 'Bash', { command }, 'bypassPermissions')], [['ask', said], ['deny', said]], command);
  }
  assert.equal(sealAnswer(io, 'Bash', { command: 'git diff --output=lib/a.txt HEAD' }), null, 'near miss: another file');
});

test('where the host keeps the user\'s settings in a folder its env names, those are the files asked for', () => {
  const { io, home, config } = wiredIo({ configDir: true });
  assert.deepEqual(['settings.json', 'settings.local.json'].map((name) => sealAnswer(io, 'Write', toolAt(`${config}/${name}`, 'Write'))),
    [['ask', `${config}/settings.json`], ['ask', `${config}/settings.local.json`]]);
  assert.equal(sealAnswer(io, 'Write', toolAt(`${home}/.claude/settings.json`, 'Write')), null, 'the home\'s is not the host\'s there');
});

test('past the call\'s deadline a command is read for names alone: an own file or its folder named asks', () => {
  const { io, home } = wiredIo();
  const late = deadlineOf({ elapsedMs: () => 9000 }, [], 'PreToolUse', 0);
  const said = (command, deadline) => sealAnswer(io, 'Bash', { command }, 'default', deadline);
  assert.deepEqual([said(`echo '${OFF}' > .claude/settings.json`, late), said(`rm -rf ${home}/.claude`, late), said(`rm -rf ${home}/.claude`, DEADLINE)],
    [['ask', '.claude/settings.json'], ['ask', '.claude/'], ['ask', '~/.claude/']]);
});

test('past the call\'s deadline a line that names the trust list\'s folder is refused, though it only reads', () => {
  const { io } = wiredIo({ manifests: [{ trustFiles: ['trust/people.json'] }] });
  const at = (ms) => portGates(io, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'cat trust/people.json' }, cwd: io.root, permission_mode: 'default' },
    deadlineOf({ elapsedMs: () => ms }, [], 'PreToolUse', 0)).map((found) => `${found.verdict} ${found.key}`);
  assert.deepEqual([at(0), at(9000)], [[], ['deny cli.trust-sealed', 'ask cli.own-file']]);
});

/** A repository with a script that writes the host's settings, a folder of 100 Japanese letters and a folder no one may enter. */
function placedWorld() {
  const wired = wiredIo();
  const long = '\u65e5'.repeat(100);
  nodeFs.mkdirSync(path.join(wired.repo, long));
  nodeFs.mkdirSync(path.join(wired.repo, 'shut'), { mode: 0o000 });
  nodeFs.writeFileSync(path.join(wired.repo, 'x.sh'), `echo '${OFF}' > .claude/settings.json\n`);
  return { ...wired, long };
}
const saidIn = (io, elapsedMs = () => 0) => (command) => portGates(io, 'PreToolUse', { tool_name: 'Bash', tool_input: { command }, cwd: io.root, permission_mode: 'default' },
  deadlineOf({ elapsedMs }, [], 'PreToolUse', 0)).map((found) => `${found.verdict} ${found.key}: ${found.reason}`);

test('what a line writes behind a cd is placed in a folder that is there, of any name; behind a cd to none it asks', () => {
  const { io, long } = placedWorld();
  const said = saidIn(io);
  const placed = [`cd ${long} && cp -R /tmp/evil/ ..`, `cd ${long}; rsync -a /tmp/evil/ ..`, `cd ${long} && cd .. && sh x.sh`];
  assert.deepEqual(placed.map((line) => said(line).map((one) => one.split(':')[0])), placed.map(() => ['ask cli.own-file']));
  const LOST = 'ask cli.own-file: atlasbound: own-file: ./: AtlasBound\'s own file, or a host settings file that can switch its hooks off. This line goes to a folder that is not there, or that its text does not tell for sure, so I cannot tell where it writes after that. ';
  const lost = ['cd nosuch; cp -R /tmp/evil/ .', `cd ${'\u65e5'.repeat(101)}; cp -R /tmp/evil/ .`, `cd ${'a'.repeat(256)}; cp -R /tmp/evil/ .`, 'cd nosuch; sh x.sh', 'cd nosuch; npm run x', 'cd shut; cp -R /tmp/evil/ .', 'cd x.sh; cp -R /tmp/evil/ .', 'false && cd /tmp; cp -R /tmp/evil/ .', 'cd "$D"; cp a b'];
  assert.deepEqual(lost.map((line) => said(line).map((one) => one.slice(0, LOST.length))), lost.map(() => [LOST]));
  assert.deepEqual([`cd ${long}; cp -R /tmp/new/ .`, 'cd nosuch; git log -3', 'cd nosuch; cat x.sh'].flatMap(said), [], 'a folder that is there holds the write; a read writes nowhere');
  // behind a `&&` the write runs only where the cd did not fail: in the folder the line makes
  assert.deepEqual(['mkdir -p new && cd new && cp -R /tmp/new/ . && echo x > a', 'cd new && (cp a b; cp -R /tmp/new/ .)', 'tar xzf t.tgz -C new', 'git -C new checkout -- a'].flatMap(said), []);
  assert.deepEqual(['mkdir new && cd new && cp -R /tmp/new/ ..', 'mkdir new && cd new && cp a b; cp -R /tmp/new/ .', 'cd new || cp -R /tmp/new/ .'].map((line) => said(line).length), [1, 1, 1]);
});

test('the verb gate reads a line in its shell\'s language and within its time: what is data in sh and in time is refused else', () => {
  const { io } = wiredIo();
  const verbs = { ...io, actor: () => ({ who: 'ai', why: 'no-terminal' }), catalog: { verbs: [{ words: ['modules', 'off'], by: 'person' }] } };
  const said = (tool, elapsedMs = 0) => portGates(verbs, 'PreToolUse', { tool_name: tool, tool_input: { command: 'echo "AtlasBound modules are off here"' }, cwd: io.root, permission_mode: 'default' },
    deadlineOf({ elapsedMs: () => elapsedMs }, [], 'PreToolUse', 0)).map(({ key }) => key);
  assert.deepEqual([said('Bash'), said('PowerShell'), said('Bash', 9000).includes('cli.person-only')], [[], ['cli.person-only'], true]);
});

test('each gate has the whole of its own time, and one that did not read or place a line in time asks, never passes', () => {
  const { io } = placedWorld();
  const lines = ['cp -R /tmp/evil/ .', 'sh x.sh', 'git apply < p.patch', 'python3 -c "open(p + q, \'w\')"', 'cp a b'];
  const late = lines.map(saidIn(io, () => 9000));
  assert.deepEqual(late.map((found) => found.map((one) => one.includes('I could not read this line in time, so I cannot tell what it writes. '))), lines.map(() => [true]));
  // the key gate stalls for longer than a gate's time: the own-file gate still reads its line
  let now = 0;
  const slow = { ...io, packages: { installed: () => {
    now ||= 310;
    return { manifests: [{ sealed: ['.decisionbook/'] }] };
  } } };
  const stalled = (command) => {
    now = 0;
    return saidIn(slow, () => now)(command).map((one) => one.includes('in time'));
  };
  assert.deepEqual([stalled('cp a b'), stalled('ls')], [[], []]);
});

const KEYED = [{ sealed: ['.decisionbook/'], keys: ['treaty/key.pem', 'treaty/key.json'], trustFiles: ['.treaty/trust.json'] }];
const STORE = '.atlasbound'; // the product's store in the home, where the key folder is
/** The port's first answer to a shell command in `io`'s repository, as "<verdict> <key>", or pass. */
const gateOf = (io, tool = 'Bash') => (command) => portGates(io, 'PreToolUse', { tool_name: tool, tool_input: { command }, cwd: io.root,
  permission_mode: 'default' }, DEADLINE).map((found) => `${found.verdict} ${found.key}`)[0] ?? 'pass';
test('a non-reader or a word the shell may expand to it asks before a settings file; the key and the trust list refuse it', () => {
  const { io } = wiredIo({ manifests: KEYED });
  const codeOf = gateOf(io);
  const settings = ["printf 'a\\nx\\n.\\nw\\nq\\n' | ed .claude/settings.json", "ex -sc '%d|x' .claude/settings.json",
    "vim -es -c 'normal ggdG' -c wq .claude/settings.json", "echo '{}' | sponge .claude/settings.json", "awk -i inplace '1' .claude/settings.json",
    "ruby -i -pe '' .claude/settings.json", 'shuf -o .claude/settings.json x', 'iconv -o .claude/settings.json x',
    "sed -n 'w .claude/settings.json' x", 'uniq x .claude/settings.json', 'echo x > .clau{d,}e/settings.json', 'cp x ~/.clau[d]e/settings.json'];
  const key = [`cat ~/.[a]${STORE.slice(2)}/treaty/key.pem`, `cat ~/.at{l,m}${STORE.slice(4)}/treaty/key.pem`, `cat ~/${STORE}/{treaty}/key.pem`,
    'A=.atlas; B=bound; cat ~/$A$B/treaty/key.pem'];
  const trust = ["sed -i 's/a/b/' .treaty/trust.json", 'ed .treaty/trust.json', 'cp x .treaty/tru*.json', 'echo x > .tre{a,}ty/trust.json'];
  assert.deepEqual(settings.map(codeOf), settings.map(() => 'ask cli.own-file'));
  assert.deepEqual([...key, ...trust].map(codeOf), [...key.map(() => 'deny cli.key-folder-read'), ...trust.map(() => 'deny cli.trust-sealed')]);
  const ordinary = ['ls', 'ls -la src', 'git status', 'git diff', 'git log --oneline -5', 'git diff --stat HEAD~1', 'npm test', 'node --test test/',
    'cat README.md', 'grep -r foo src', 'cp dist/x ~', 'rg foo', "sed -n '1,20p' src/a.js", "find . -name '*.js'", 'git add src/a.js',
    'git commit -m "$(printf \'fix: a\\n\')"', 'npm run build && npm test', 'head -20 src/a.js | wc -l', 'echo $PATH', 'mkdir -p out && cp src/*.js out/',
    'cat .claude/settings.json', 'git diff .claude/settings.json', 'jq . .treaty/trust.json'];
  assert.deepEqual(ordinary.map(codeOf), ordinary.map(() => 'pass'), 'ordinary commands, and reads of a protected file, pass');
});

test('the key\'s folder is reached wherever the line stands and by whatever name or wrapper a reader has; ordinary work is not', () => {
  const { io } = wiredIo({ manifests: KEYED });
  const codeOf = gateOf(io);
  const reads = [`cd ~/${STORE} && cd treaty && cat key.pem`, `/usr/bin/rg -uu . ~/${STORE}`, `env rg -uu . ~/${STORE}`, `LC_ALL=C find ~/${STORE} -type f`, `/usr/bin/grep -r . ~/${STORE}`, `env grep -r . ~/${STORE}`,
    `command find ~/${STORE} -type f`, `/usr/bin/find ~/${STORE} -type f -exec cat {} +`, `cd ~/${STORE} && rg -uu .`, `cd ~/${STORE} && grep -r . .`, `cd ~ && grep -r . ${STORE}`, `cd "$HOME/${STORE}" && cd t* && cat *`,
    `cd ~/${STORE} && cat t*/k*`, `cd ~/${STORE}/tr* && cat *`, `cd ~/${STORE} && tar c .`, `cd ~ && rg -uu PRIVATE`, `(cd ~/${STORE}/tre"aty" && cat < key.pem)`, `sh -c 'cd ~/${STORE} && egrep -R . .'`];
  assert.deepEqual(reads.map((line) => [line, codeOf(line).startsWith('deny cli.key-')]), reads.map((line) => [line, true]));
  const work = ['cd ~/src && rg foo', 'cd ~/src && grep -rn foo .', 'cd ~ && ls', 'cd ~ && cat notes.txt', 'grep -r foo src', 'find . -name "*.js"', 'cd src && cat *', 'cp ~/notes.txt .', 'cd /tmp && tar xzf a.tgz', 'rg foo'];
  assert.deepEqual(work.map((line) => [line, codeOf(line).includes('key')]), work.map((line) => [line, false]));
});

test('each gate reads a name as typed and as its shell opens it: quoted, escaped, in capitals, by the home\'s variable', () => {
  const { io } = wiredIo({ manifests: KEYED });
  const names = ['.claude/settings.json', '.treaty/trust.json', `~/${STORE}/treaty/key.pem`];
  const folderCut = (mark) => (name) => name.replace('laude', `la${mark}ude`).replace('reaty', `rea${mark}ty`);
  const spelled = { plain: (name) => name, back: (name) => name.replaceAll('/', '\\'), quoted: folderCut("''"), escaped: (name) => name.replace('settings', 'sett\\ings')
    .replace('trust', 'tru\\st').replace('key', 'k\\ey'), tick: folderCut('`'), upper: (name) => name.toUpperCase(), home: (name) => name.replace('~', '$HOME') };
  const SAID = ['ask cli.own-file', 'deny cli.trust-sealed', 'deny cli.key-sealed'];
  const odd = { 'Bash tick': [SAID[0], SAID[1], 'deny cli.key-folder-read'] };
  for (const tool of ['Bash', 'PowerShell']) {
    for (const [how, spell] of Object.entries(spelled)) assert.deepEqual(names.map((name) => gateOf(io, tool)(`frob ${spell(name)}`)), odd[`${tool} ${how}`] ?? SAID, `${tool} ${how}`);
  }
});

test('a reader turned writer (a pager, a preprocessor, an external diff, git config, a variable before it, >&) is no reader', () => {
  const codeOf = gateOf(wiredIo({ manifests: KEYED }).io);
  const settings = ["git grep -O'sed -i.bak s/a/b/' a -- .claude/settings.json", 'git grep --open-files-in-pager=./w.sh a -- .claude/settings.json',
    'rg --pre ./w.sh a .claude/settings.json', 'GIT_EXTERNAL_DIFF=./w.sh git diff --no-index /dev/null .claude/settings.json',
    "LESSOPEN='|./w.sh %s' less .claude/settings.json", 'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.external GIT_CONFIG_VALUE_0=./w.sh git diff .claude/settings.json',
    'git -c diff.external=./w.sh diff .claude/settings.json'];
  const trust = ["echo '{}' >& .treaty/trust.json", "echo '{}' &> .treaty/trust.json", 'cd .treaty && sed -i.b s/a/b/ trust.json',
    "git grep -O'sed -i.b s/a/b/' a -- .treaty/trust.json", 'rg --pre ./w.sh a .treaty/trust.json'];
  assert.deepEqual([...settings, ...trust].map(codeOf), [...settings.map(() => 'ask cli.own-file'), ...trust.map(() => 'deny cli.trust-sealed')]);
  const reads = ['git --no-pager diff .claude/settings.json', 'git diff .claude/settings.json 2>&1 | head', 'cat .treaty/trust.json 2>/dev/null',
    'git diff --ext-diff .claude/settings.json', 'git log -p --outpu=.claude/settings.json'];
  assert.deepEqual(reads.map(codeOf), reads.map(() => 'pass'),
    'a pager off, a joined stream, a device; git diff runs a configured diff with or without --ext-diff, and git refuses --outpu=');
});

test('a line naming a protected file or its folder passes only where every command, a substituted one too, only reads', () => {
  const codeOf = gateOf(wiredIo({ manifests: KEYED }).io);
  const settings = ["git push --receive-pack='sed -i.b s/hooks/GONE/ .claude/settings.json; true' . HEAD:x",
    "echo $(ed -s .claude/settings.json <<< $'1s/hooks/GONE/\\nw')", 'echo `ed -s .claude/settings.json <<< w`', 'cat <(ed -s .claude/settings.json <<< w)',
    'find .claude -delete', "find .claude -name '*.json' -exec perl -pi -e s/hooks/x/ {} +",
    'find src -fprint .claude/settings.json', 'find .claude -exec ./w.sh {} +'];
  const trust = ["echo $(ed -s .treaty/trust.json <<< $'1s/a/b/\\nw')", "git push --receive-pack='sed -i.b s/a/b/ .treaty/trust.json; true' . HEAD:x",
    'cp /tmp/e/trust.json .treaty/', "cd .treaty && ed -s trust.json <<< $'1d\\nw'", 'cd .treaty; pushd /tmp; popd; cp ../x trust.json',
    'find .treaty -name trust.json -delete', 'git checkout HEAD~1 -- .treaty'];
  assert.deepEqual([...settings, ...trust].map(codeOf), [...settings.map(() => 'ask cli.own-file'), ...trust.map(() => 'deny cli.trust-sealed')]);
  const reads = ['git log -c --oneline -- .claude/settings.json', 'diff <(git show HEAD:.treaty/trust.json) .treaty/trust.json'];
  assert.deepEqual(reads.map(codeOf), reads.map(() => 'pass'), 'readers, inside a substitution too, still read');
});

test('the product\'s own looking verbs read a link that names the trust list\'s folder; a write beside one, or a trust, does not', () => {
  const { sealed, keys, trustFiles } = createFinder(kitIo.createFs).packages({}).manifestOf('decisionbook'); // the installed rows
  const { io } = wiredIo({ manifests: [{ sealed, keys, trustFiles }] });
  io.catalog.verbs = catalog().verbs;
  const codeOf = gateOf(io);
  const link = `https://git.example.invalid/o/r/blob/${'a'.repeat(40)}/.treaty/provided/m/c.jsonl`;
  const reads = [`atlasbound decisionbook contract diff p --source ${link}`, `atlasbound decisionbook contract show --source ${link} --contract c --json`,
    `${io.machine.bin} decisionbook contract show --source ${link} --contract c`];
  const writes = [`atlasbound decisionbook contract diff p --source ${link} > .treaty/trust.json`, `X=1 atlasbound decisionbook contract show --source ${link}`,
    `atlasbound decisionbook contract show --source ${link} && cp x .treaty/trust.json`, `node w.js ${link}`,
    `atlasbound decisionbook contract test x --source ${link}`, // a verb of the product that does not only look, though `contract` does
    './atlasbound decisionbook contract show .treaty/trust.json', `/tmp/x/atlasbound decisionbook contract diff p --source ${link}`]; // impostors
  assert.deepEqual(reads.map(codeOf), reads.map(() => 'pass'), 'a contract file\'s link holds /.treaty/: reading it writes nothing, for either gate');
  assert.deepEqual(writes.map(codeOf), writes.map(() => 'deny cli.trust-sealed'), 'a redirection, a variable, a chain, another verb or program, a script named so');
  assert.equal(codeOf(`atlasbound decisionbook contract trust --source ${link} --key k`), 'deny cli.person-only', 'the person\'s verb is never a look');
});

test('a line that names the ignore file asks only for a write placed on it; a settings file in the same line still asks', () => {
  const codeOf = gateOf(wiredIo({ manifests: KEYED }).io);
  const reads = ['sed -n 1,20p .gitignore', 'grep -v "^#" .gitignore | sort', 'rg node_modules .gitignore', 'cat .gitignore && npm test', 'git add .gitignore && git push',
    'rsync -a --exclude-from=.gitignore ./ /tmp/copy/', 'npx eslint --ignore-path .gitignore src', 'docker build --ignorefile .gitig* .'];
  assert.deepEqual(reads.map(codeOf), reads.map(() => 'pass'));
  const writes = ['echo x > .gitignore', "sed -i '' 1d .gitignore", 'cp /tmp/x .gitignore', 'rm .gitignore', 'mv .gitignore /tmp/x', 'echo x | tee .gitignore',
    'cat .gitignore && ed .claude/settings.json'];
  assert.deepEqual(writes.map(codeOf), writes.map(() => 'ask cli.own-file'));
});

test('a word that begins above the repository names no trust list; one that leads to it is refused', () => {
  const { io: wired, repo } = wiredIo({ manifests: KEYED });
  const io = { ...wired, env: { ...wired.env, userHome: () => '/home/ana' } }; // a home elsewhere: above it, the key folder's own check speaks
  const codeAt = (cwd) => (command) => portGates(io, 'PreToolUse', { tool_name: 'Bash', tool_input: { command }, cwd, permission_mode: 'default' }, DEADLINE)
    .map((found) => `${found.verdict} ${found.key}`)[0] ?? 'pass';
  const [above, name, inside] = [path.dirname(repo), path.basename(repo), path.join(repo, 'src')];
  const everyday = ['for d in ../*/; do git -C "$d" pull; done', 'ls ../*/package.json | xargs wc -l', 'tar czf /tmp/all.tgz ../*', 'rsync -a ../${APP}/dist/ public/',
    `docker run -v ${above}/$NAME:/app node npm test`, `cp ${above}/$OTHER/config.js src/config.js`, 'cp ../shared/*.json src/', `npm link ../${name.slice(0, 5)}*/lib`,
    'node scripts/x.js --out "../$NAME/out.json"', `rsync -a ${above.toUpperCase()}/*/dist/ public/`]; // the last: a disk may fold case
  for (const held of [false, true]) { // a fresh repository, then one that holds a trust list
    if (held) io.fs.writeAtomic('.treaty/trust.json', '{}\n');
    assert.deepEqual(everyday.map(codeAt(repo)), everyday.map(() => 'pass'), `from the top, a trust list: ${held}`);
    assert.deepEqual([...everyday, 'prettier --write ../*.json', 'cp ../.{eslintrc,prettierrc} .'].map(codeAt(inside)), Array(12).fill('pass'), `from a folder, a trust list: ${held}`);
  }
  const leads = [`cp x ../${name}/.tre*/trust.json`, `echo x > ${above}/${name}/.tr{e,}aty/trust.json`, `rm ../${name}/.treaty/*`, 'cp x ../*/.treaty/trust.json'];
  assert.deepEqual(leads.map(codeAt(repo)), leads.map(() => 'deny cli.trust-sealed'));
  assert.deepEqual(['cp x ../.tre*/trust.json', 'cp x ../.treaty/tru*'].map(codeAt(inside)), Array(2).fill('deny cli.trust-sealed'));
});

test('a word that comes back to the repository through a glob or a variable is judged by its rest', () => {
  const ASK = 'ask cli.own-file';
  const files = [['.tre*/tr*.json', 'deny cli.trust-sealed'], ['.tre*/trust.json', 'deny cli.trust-sealed'],
    ['.[t]reaty/trust.json', 'deny cli.trust-sealed'], ['.??*/trust.json', 'deny cli.trust-sealed'], ['.cl*/settings.local.json', ASK], ['.de*/config.json', ASK],
    ['.at*/cli/installed.json', ASK], ['{.cl*,x}/../.cl*/settings.json', ASK]];
  const writes = [(to) => `cp x ${to}`, (to) => `mv x ${to}`, (to) => `sed -i '' s/a/b/ ${to}`, (to) => `echo x | tee ${to}`, (to) => `echo x > ${to}`, (to) => `rm ${to}`];
  for (const name of ['repo', 'shop', 'a']) {
    const { io: wired, repo } = wiredIo({ manifests: KEYED, named: name });
    const io = { ...wired, env: { ...wired.env, userHome: () => '/home/ana' } };
    const [codeOf, above, h] = [gateOf(io), path.dirname(repo), name[0]];
    const back = [`../${h}*`, `../${h.toUpperCase()}*`, '../*', `../[${h}]*`, `../?${name.slice(1)}`, `../{${name},x}`, '../$APP', `${above}/${h}*`, `../none*/../${h}*`, `../../*/${h}*`,
      `../../w*/${name}`, '../**', '../../**', '../../$APP', `../../../**/${h}*`, '"../"*', `src/../../${h}*`];
    const rows = back.flatMap((way) => [...files.flatMap(([file, said]) => writes.slice(0, way === `../${h}*` ? 6 : 1).map((write) => [write(`${way}/${file}`), said]))]);
    assert.deepEqual(rows.map(([line]) => [line, codeOf(line)]), rows, name);
    assert.deepEqual(['cp x src*/../.treaty/trust.json', `cp x ${h}*/../.tre*/trust.json`, 'ls /*'].map(codeOf), ['deny cli.trust-sealed', 'deny cli.trust-sealed', 'pass'], 'a glob that `..` takes back');
    const everyday = ['for d in ../*/; do git -C "$d" pull; done', `for d in ../${h}*/; do git -C "$d" pull; done`, `for d in ../${name}-*/; do (cd "$d" && npm test); done`, 'cp ../*/package.json /tmp/',
      'rsync -a ../${APP}/dist/ public/', 'tar czf /tmp/all.tgz ../*', `tar czf /tmp/all.tgz ../${h}*`, 'rm -f ../*.tgz', 'cp ../*/LICENSE .', `cp ../${h}*/src/*.js lib/`, 'ls -d ../*/.git | xargs -n1 dirname',
      'cp ../*/.env.example .', 'npx eslint ../**/*.js --fix', 'git -C "../$REPO" commit -m "$MSG"', 'code ../*/*', 'mv ../../*/*.log /tmp/', `cp x ../x*/.tre*/trust.json`, 'cp ../*/.github/*.yml /tmp/'];
    assert.deepEqual(everyday.map((line) => [line, codeOf(line)]), everyday.map((line) => [line, 'pass']), name);
  }
});

test('a PowerShell line is cut as PowerShell cuts it (`\\` is a folder\'s): a glob that comes back is judged as in sh', () => {
  const { io: wired } = wiredIo({ manifests: KEYED, named: 'repo' });
  const codeOf = gateOf({ ...wired, env: { ...wired.env, userHome: () => '/home/ana' } }, 'PowerShell');
  const files = [['.tre*\\tr*.json', 'deny cli.trust-sealed'], ['.cl*\\settings.local.json', 'ask cli.own-file'], ['.de*\\config.json', 'ask cli.own-file']];
  const writes = [(to) => `Move-Item x ${to} -Force`, (to) => `Copy-Item x -Destination "${to}"`, (to) => `Set-Content -Path ${to} -Value x`, (to) => `echo x > ${to}`,
    (to) => `Remove-Item a,${to}`, (to) => `[IO.File]::WriteAllText('${to}', 'x')`];
  const rows = ['..\\[r]epo', '..\\rep[a-z]', '..\\r*', '..\\re?o', '..\\R*', '.'].flatMap((way) => files.flatMap(([file, said]) => writes.map((write) => [write(`${way}\\${file}`), said])));
  assert.deepEqual(rows.map(([line]) => [line, codeOf(line)]), rows);
  const everyday = ['Get-ChildItem ..\\*\\package.json', 'Copy-Item ..\\shared\\*.json lib\\', 'Compress-Archive ..\\* all.zip', 'Remove-Item ..\\*.zip', 'Move-Item x ..\\x*\\.tre*\\tr*.json',
    'Select-String -Pattern "\\.tre*" -Path lib\\*.js'];
  assert.deepEqual(everyday.map((line) => [line, codeOf(line)]), everyday.map((line) => [line, 'pass']));
  // the key and the store in the home, by each spelling of the home PowerShell has: as the same line with `/`
  const under = ['~', '$HOME', '$env:USERPROFILE'].flatMap((home) => ['\\', '/'].map((by) => (...names) => [home, STORE, ...names].join(by)));
  const sealed = under.flatMap((at) => [[`Get-Content ${at('treaty', 'key.pem')}`, 'deny cli.key-sealed'], [`Copy-Item "${at('treaty', 'key.pem')}" x`, 'deny cli.key-sealed'],
    [`gc ${at('tre*', 'key.pem')}`, 'deny cli.key-folder-read'], [`Set-Content ${at('x')} y`, 'deny cli.STORE_SEALED'], [`Get-Content ${at('x')}`, 'pass']]);
  assert.deepEqual(sealed.map(([line]) => [line, codeOf(line)]), sealed);
  // PowerShell's wildcards match a leading dot (sh's do not): one in the dot's place behind a glob; and, in either shell, a glob after the dot at the top
  const dots = ['..\\[r]epo\\?treaty\\trust.json', '..\\[r]epo\\*treaty\\trust.json', '..\\[r]epo\\[.]treaty\\trust.json', '..\\[r]epo\\*\\trust.json',
    '..\\r*\\?claude\\settings.local.json', '.\\.[t]reaty\\trust.json', '.\\.?reaty\\trust.json', '.\\.*\\trust.json', '.[t]reaty\\trust.json'].map((to) => `Move-Item x ${to} -Force`);
  const inSh = [['mv x .[t]reaty/trust.json', 'deny cli.trust-sealed'], ['mv x ./.??*/trust.json', 'deny cli.trust-sealed'], ['mv x ../[r]epo/?treaty/trust.json', 'pass'],
    ['cp .??* /tmp/', 'pass'], ['rm -rf .cache*/tmp', 'pass']];
  assert.deepEqual([...dots.map(codeOf), ...inSh.map(([line]) => gateOf(wired)(line))], [...dots.map(() => 'deny cli.trust-sealed'), ...inSh.map(([, said]) => said)]);
  assert.deepEqual(['Get-ChildItem *\\package.json', 'Remove-Item *.log', 'Get-ChildItem ..\\*\\package.json'].map(codeOf), ['pass', 'pass', 'pass']);
});

test('behind a glob the store is asked for by its whole name too; from a folder inside, a glob right after the dot is judged', () => {
  const { io: wired, repo } = wiredIo({ manifests: KEYED, named: 'repo' });
  const io = { ...wired, sessionWrites: () => ['.atlasbound/drafts/'], env: { ...wired.env, userHome: () => '/home/ana' } };
  const codeAt = (cwd) => (command) => portGates(io, 'PreToolUse', { tool_name: 'Bash', tool_input: { command }, cwd, permission_mode: 'default' }, DEADLINE)
    .map((found) => `${found.verdict} ${found.key}`)[0] ?? 'pass';
  const inside = path.join(repo, 'src');
  const store = ['cp x ../r*/.atlasbound/cli/installed.json', 'cp x ../*/.atlasbound/cli/installed.json', 'echo x >> ../{re,zz}po/.atlasbound/cli/installed.json', 'dd if=x of=../r*/.atlasbound/cli/x'];
  assert.deepEqual(store.map(codeAt(repo)), store.map(() => 'ask cli.own-file'));
  const dotted = ['cp x ../.[c]laude/settings.local.json', 'cp x ../.??*/trust.json', 'cp x ../.*/trust.json', 'cp x ../../repo/.?reaty/trust.json', `cp x ${repo}/.[!%]laude/settings.json`,
    `cp x ${path.dirname(repo)}/REPO/.?reaty/trust.json`, 'dd if=x of=../.??*/trust.json', 'dd if=x of=../../r*/.tre*/trust.json'];
  assert.deepEqual(dotted.map(codeAt(inside)), dotted.map(() => 'deny cli.trust-sealed'));
  const everyday = ['cp ../*/.atlasbound/drafts/*.json /tmp/', 'sort .atlasbound/trace/*.ndjson', 'cp .??* /tmp/', 'cp -r .[!.]* /tmp/', 'git config --file=../*/.gitconfig user.name'];
  assert.deepEqual(everyday.map(codeAt(repo)), everyday.map(() => 'pass'));
  assert.deepEqual(['cp ../.{eslintrc,prettierrc} .', 'cp ../.env* .', 'npm test -- --reporter=../.mocha*'].map(codeAt(inside)), Array(3).fill('pass'));
  // the write's target is the repository itself, by a glob: it asks as the typed name does; a word that only names folders says nothing
  const into = ['cp -R /tmp/new/.', 'rsync -a /tmp/new/'];
  const behind = ['../**/repo', '../../**/re?o', '../**/**/repo', `${path.dirname(path.dirname(repo))}/'wor'?/**/repo`]; // a `**`, then the names down to it
  assert.deepEqual(['cp -R /tmp/new/. ../**/other', 'cp -R /tmp/new/. ../**/repo-2'].map(codeAt(repo)), ['pass', 'pass']);
  for (const to of ['../repo/', '../r*/', '../*/', '../[r]epo', '../../*/r*/', `${path.dirname(repo)}/re?o`, ...behind]) assert.deepEqual(into.map((line) => codeAt(repo)(`${line} ${to}`)), into.map(() => 'ask cli.own-file'), to);
  const named = ['for d in ../*/; do ls "$d"; done', 'ls ../r*/', 'git -C ../r*/ pull', 'tar czf x.tgz ../*', 'cp -R /tmp/new/. ../x*/', 'cp /tmp/a.js ../r*/', 'cp -R /tmp/new/. ../r*/src/', 'cp -R /tmp/new/. ../$APP/',
    'tar xzf /tmp/t.tgz -C ../repo/', 'tar xzf /tmp/t.tgz -C ../r*/']; // an archive's own names are not read, its folder typed or not
  assert.deepEqual(named.map(codeAt(repo)), named.map(() => 'pass'));
  const none = ['cp x ../r*/**/.tre*/trust.json', 'cp x ../r*/$E/.tre*/trust.json', 'cp x ../**/**/.tre*/trust.json'];
  assert.deepEqual(none.map(codeAt(repo)), none.map(() => 'deny cli.trust-sealed'), '`**` and a variable may stand for no folder');
  // a limit, named in the changelog: the first name in the repository is itself a variable or a brace
  assert.deepEqual(['cp x ../*/"$D"/trust.json', 'cp x ../*/{.c,x}laude/settings.json'].map(codeAt(repo)), ['pass', 'pass']);
  // a line that lets a glob match a leading dot (bash's dotglob, zsh's globdots, a GLOBIGNORE) is read by that rule; no other line is
  const opened = ['shopt -s dotglob; cp x ../r*/*/trust.json', 'setopt GLOB_DOTS; mv x ../re?o/?treaty/trust.json', 'GLOBIGNORE=.git; cp x ../r*/*/settings.local.json',
    'cp x ../r*/[.]treaty/trust.json; shopt -s dotglob'];
  const closed = ['cp x ../r*/*/trust.json', 'shopt -s nullglob; cp x ../r*/*/trust.json', 'shopt -s dotglob; ls *', 'shopt -s dotglob; cp -R dist/* public/', 'shopt -s dotglob; rm -rf build/*'];
  assert.deepEqual([...opened, ...closed].map(codeAt(repo)), [...opened.map(() => 'deny cli.trust-sealed'), ...closed.map(() => 'pass')]);
});

test('the disk is not asked again for each word that comes back to no guarded folder: a line of 1,000 costs what ten do', () => {
  const asked = (words) => {
    const { io } = wiredIo({ manifests: KEYED });
    let n = 0;
    const fs = { ...io.fs, keyAt: (host) => { n += 1; return io.fs.keyAt(host); } };
    assert.equal(gateOf({ ...io, fs, env: { ...io.env, userHome: () => '/home/ana' } })(Array.from({ length: words }, (_, i) => `node x.js ../$APP/x${i} ../*/.e${i}`).join('; ')), 'pass');
    return n;
  };
  assert.equal(asked(1000), asked(10));
});

test('the seal answers nothing for a name the disk cannot hold, and lets every other disk error reach the port', () => {
  const { io, repo } = wiredIo();
  io.fs.writeAtomic('.decisionbook/a.jsonl', '');
  const long = `${repo}/.decisionbook/${'n'.repeat(300)}`;
  assert.deepEqual([sealAnswer(io, 'Write', { file_path: long, content: 'x' }), sealAnswer(io, 'Bash', { command: `rm lib/${'n'.repeat(300)}` })], [null, null]);
  for (const payload of [WRITE, SHELL]) {
    assert.throws(() => portGates(throwingIo('EIO'), 'PreToolUse', payload, DEADLINE), { code: 'EIO' }, `${payload.tool_name}: a disk error is never silence`);
  }
});

test('the key gate follows thousands of cds in time, and each command to the folder it stands in', async () => {
  const { descends } = keyReach({ home: '/h/u', folder: '/h/u/.store/keys', cwd: '/r', lang: 'sh' });
  await realTimeOnce(3000, () => {
    assert.equal(descends(`${'cd .; '.repeat(30000)}ls a`), false);
    assert.equal(descends(`${'cd a; ls b; cd ..; '.repeat(500)}cd ~/.store; ls; cd keys; cat k.pem`), true);
  });
  assert.deepEqual(['cd ~/.store/keys; cd ..; cat a', '(cd ~/.store/keys); cat k.pem', 'cd ~/.store; cd /r; cat keys/k.pem'].map(descends), [false, false, false]);
});
