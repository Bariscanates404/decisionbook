// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// kit's one answer to "who is acting", over a faked process: its terminal, the marks in its environment, its ancestors' command words
// (nearest first), and the prompt rows a session holds.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActor, saidAfter, asksPerson, hostCalled } = require('../../run/person.cjs');
const { personTypes } = require('../../text/typed.cjs');
const RULES = require('../../contracts/person.json');

const PERSON = [['-zsh'], ['login', '-pfl', 'dev'], ['/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal']];
const [MARK] = RULES.aiSessionEnv;

/** The actor of a faked process and what it did: `walks` the listings of the machine's processes, `said` each answer it told. `leads`:
 * the place in `above` of the terminal's session leader (as a terminal starts `login`), -1 this process itself, null none seen. */
function processOf({ tty = true, marks = [], above = PERSON, leads = above && above.findIndex((words) => words[0] === 'login'), windows = false } = {}) {
  const seen = { walks: 0, levels: null, said: [] };
  const proc = { ancestry(levels) {
    seen.walks += 1;
    seen.levels = levels;
    return above && (windows ? { chain: above, leader: null, sessions: false } : { chain: above, leader: leads });
  } };
  const env = { get: (name) => (marks.includes(name) ? '1' : null) };
  const actor = createActor({ env, proc, input: { isTTY: tty }, said: (answer) => seen.said.push(answer) });
  return { actor, seen };
}
const who = (process, prompts) => processOf(process).actor(prompts);

test('an AI host above the terminal is no person, by its program\'s or script\'s name or its install\'s folder, at any depth', () => {
  const above = (chain) => who({ above: chain });
  assert.deepEqual(above(PERSON), { who: 'terminal', why: 'own-terminal' });
  const AI = { who: 'ai', why: 'ai-host-above' };
  assert.deepEqual(above([['python3', '-c', 'import pty'], ['/bin/zsh', '-c', 'x'], ['claude', '--permission-mode', 'auto'], ...PERSON]), AI);
  assert.deepEqual(above([['script', '-q', '/dev/null'], ['node', '/usr/local/lib/node_modules/@anthropic-ai/claude-code/cli.js'], ...PERSON]), AI,
    'an npm install runs as node');
  assert.deepEqual(above([['/Users/a/.local/bin/claude'], ...PERSON]), AI);
  assert.deepEqual(above([['node', '--max-old-space-size=8192', '-r', '/x/hook.js', '/usr/local/bin/claude'], ...PERSON]), AI, 'node\'s own options before it');
  const run = [['nodejs', '--no-warnings', '/x/node_modules/@anthropic-ai/claude-code/cli.js'], ['node', '--inspect-port', '9230', '/x/claude-code/claude.js'],
    ['node', '--stack-size', '9000', '/usr/local/bin/claude'], ['node', '--no-such-option', '9000', '/usr/local/bin/claude'], ['node', '--input-type', 'commonjs', '/usr/local/bin/claude'],
    ['bun', 'run', '/usr/local/bin/claude'], ['deno', 'run', '-A', '/x/claude'], ['bash', '-e', '/usr/local/bin/claude'], ['/home/a/.local/share/claude/versions/2.1.150', '--resume'],
    ['/Applications/Claude.app/Contents/MacOS/Claude'], ['node', '/x/@anthropic-ai/claude-agent-sdk/cli.js']];
  assert.deepEqual(run.map((words) => [words, above([words, ...PERSON]).why]), run.map((words) => [words, 'ai-host-above']));
  // a person's own folder or account may bear a host's name: a part of a path makes no host
  const theirs = [['/srv/claude/bin/zsh'], ['node', '/Users/a/claude/server.js'], ['/srv/claude/Applications/Code.app/Code'], ['node', '--no-warnings', '/srv/run.js', 'claude'],
    ['nodejs', '/srv/run.js', 'claude'], ['bash', '/opt/claude/x.sh'], ['bash', '-c', 'x', 'claude']];
  assert.deepEqual(theirs.map((words) => [words, above([words, ...PERSON]).who]), theirs.map((words) => [words, 'terminal']));
  assert.deepEqual(above([['node', '/srv/run.js', 'claude'], ...PERSON]).who, 'terminal', 'an argument of another script');
  assert.deepEqual(above([['vim', 'notes-about-claude.md'], ['grep', '-r', 'x', 'claude'], ...PERSON]).who, 'terminal',
    'a word that only holds the name, or a later argument, is no host');
  assert.deepEqual(above(null), { who: 'ai', why: 'ancestry-unknown' }, 'no listing, a parent not in it or more than the bound: no person');
});

test('a person needs a terminal with no AI session mark; the ancestors are listed once, and only at an unmarked terminal', () => {
  const person = processOf();
  assert.deepEqual([person.actor().who, person.actor().who, person.seen.walks, person.seen.levels], ['terminal', 'terminal', 1, 12]);
  const marked = processOf({ marks: [MARK] });
  assert.deepEqual([marked.actor(), marked.seen.walks], [{ who: 'ai', why: 'ai-session-mark' }, 0]);
  const piped = processOf({ tty: false });
  assert.deepEqual([piped.actor(), piped.seen.walks], [{ who: 'ai', why: 'no-terminal' }, 0], 'a hook\'s piped stdin pays no process listing');
  assert.deepEqual(RULES.aiSessionEnv.map((name) => who({ marks: [name] }).why), ['ai-session-mark', 'ai-session-mark'], 'every mark alone');
});

test('a program above a person\'s terminal that can type for them is named: by its name in any case, a path and a version aside', () => {
  const seated = (chain) => {
    const { actor, seen } = processOf({ above: [...chain, ...PERSON] });
    return [actor().who, actor().wrapped ?? null, seen.said[0].above.join(' < ')];
  };
  assert.deepEqual(seated([]), ['terminal', null, '-zsh < login < terminal'], 'a plain terminal: the programs above it go to the root\'s row');
  assert.deepEqual(seated([['sh', '-c', 'x'], ['tmux', '-L', 'x', 'new-session']]), ['terminal', 'tmux', 'sh < tmux < -zsh < login < terminal']);
  const typers = [['SCREEN', '-dmS', 's'], ['/usr/bin/script', '-q', '/dev/null'], ['expect', '-c', 'spawn'], ['osascript', '-e', 'x'], ['script3.2']];
  assert.deepEqual(typers.map((words) => seated([words])[1]), ['screen', 'script', 'expect', 'osascript', 'script']);
  assert.equal(seated([['vim', 'script'], ['less', '/usr/bin/tmux']])[1], null, 'a later word of a command line is no program');
  assert.equal(seated(Array(8).fill(['sh']))[2], 'sh < sh < sh < sh < sh < sh', 'the row names the nearest six');
});

test('a terminal with no shell a person types into, from this process up to its session leader, is no person\'s', () => {
  const NONE = { who: 'ai', why: 'no-typing-shell' };
  const THEIRS = { who: 'terminal', why: 'own-terminal' };
  const seat = (above, leads) => processOf({ above, leads }).actor();
  const opener = [['/usr/bin/some-interpreter', 'pty.py']];
  assert.deepEqual(seat(opener, -1), NONE, 'a pseudo-terminal opened for this command alone: the command leads its own session');
  assert.deepEqual(seat([['sh', '-c', 'the command'], ...opener], 0), NONE, 'a shell handed a command string');
  assert.deepEqual(seat([['bash', '/tmp/run.sh'], ...opener], 0), NONE, 'a shell handed a script');
  assert.deepEqual(seat([['-zsh'], ...opener], null), NONE, 'no leader seen: could not tell is never a person');
  assert.deepEqual(seat([['make', 'off'], ['sh', '-c', 'make off'], ...PERSON], 3), THEIRS, 'a person\'s login shell further up: theirs');
  for (const shell of [['-zsh'], ['bash'], ['/bin/zsh', '-il'], ['fish', '--login']]) assert.deepEqual(seat([shell, ...opener], 0), THEIRS, shell.join(' '));
  assert.deepEqual(seat([['zsh', '-i'], ...opener], 0), THEIRS, 'the named limit: a typing shell another program opened and typed into');
});

test('a shell started with an init file or a mode is typed into; one with a command or a script behind its options is not', () => {
  const seat = (shell) => processOf({ above: [shell, ['/usr/share/code/code']], leads: 0 }).actor().why;
  const INIT = '/Applications/Visual Studio Code.app/Contents/shellIntegration-bash.sh';
  const typed = [['bash', '--init-file', INIT], ['bash', '--rcfile', '/opt/idea/jediterm-bash.in', '-i'], ['fish', '--init-command', 'source "/x/a.fish"'],
    ['fish', '--init-command=source x'], ['bash', '-o', 'vi'], ['bash', '-O', 'extglob', '-l'], ['zsh', '-o', 'vi'], ['bash', '+h'], ['zsh', '+o', 'beep'], ['bash', '-'],
    ['busybox', 'sh'], ['/bin/busybox', 'ash', '-l'], ['/bin/rbash'], ['yash'], ['oksh'], ['hush'], ['nu', '-e', 'source x'], ['elvish', '-rc', 'x.elv'],
    ['pwsh', '-noexit', '-command', 'try { . "/x/shellIntegration.ps1" } catch {}'], ['pwsh', '-l', '-NoExit', '-File', 'x.ps1'], ['pwsh', '-WorkingDirectory', '/x']];
  assert.deepEqual(typed.map((shell) => [shell, seat(shell)]), typed.map((shell) => [shell, 'own-terminal']));
  const handed = [['bash', '--init-file', INIT, '/tmp/run.sh'], ['bash', '--rcfile', 'x', '-c', 'y'], ['bash', '-c', '-x'], ['bash', '-lc', '-v'], ['bash', '-o', 'vi', 'run.sh'],
    ['fish', '-C', 'x', 'run.fish'], ['fish', '--command=x'], ['fish', '--comm=x'], ['pwsh', '-command', 'x'], ['zsh', '+x', 'run.sh'], ['bash', '-', 'run.sh'], ['busybox', 'sh', 'run.sh'], ['busybox', 'sh', '-c', 'x'], ['busybox', 'vi'], ['busybox']];
  assert.deepEqual(handed.map((shell) => [shell, seat(shell)]), handed.map((shell) => [shell, 'no-typing-shell']));
});

// Windows keeps no terminal sessions: the walk says so, and a terminal's side ends at the farthest shell; the words as io/proc hands them
const POWERSHELL = ['c:/windows/system32/windowspowershell/v1.0/powershell'];
const DESKTOP = [['c:/program files/windowsapps/microsoft.windowsterminal_1.21.3231.0_x64__8wekyb3d8bbwe/windowsterminal'], ['c:/windows/explorer']];
const seatOnWindows = (chain) => processOf({ above: chain, windows: true }).actor();

test('on Windows a person in plain PowerShell, cmd.exe or Git Bash is at their own terminal, npm\'s cmd shim between included', () => {
  const THEIRS = { who: 'terminal', why: 'own-terminal' };
  const shim = ['c:/windows/system32/cmd', '/d', '/s', '/c', '"C:/Users/ana/AppData/Roaming/npm/atlasbound.cmd" uninstall'];
  const IN_POWERSHELL = { ...THEIRS, shell: 'powershell' }; // named: a quoted program starts there only behind its call operator
  for (const [shell, seat] of [[POWERSHELL, IN_POWERSHELL], [['c:/windows/system32/cmd'], THEIRS], [['c:/program files/powershell/7/pwsh', '-NoLogo'], IN_POWERSHELL],
    [['c:/program files/git/bin/bash', '-i', '-l'], THEIRS], [['c:/windows/system32/cmd', '/d', '/q'], THEIRS]]) {
    assert.deepEqual(seatOnWindows([shell, ...DESKTOP]), seat, shell.join(' '));
  }
  assert.deepEqual(seatOnWindows([['c:/windows/system32/cmd'], POWERSHELL, ...DESKTOP]), THEIRS, 'cmd.exe opened in a PowerShell window: the nearest one is typed into');
  // started with a script or a text it stays open behind (an editor's terminal, a build prompt), or in a folder or a policy of its own
  const opened = [['-noexit', '-command', 'try { . "c:/users/ana/appdata/local/programs/code/shellIntegration.ps1" } catch {}'], ['-NoExit', '-File', 'a.ps1'], ['-ExecutionPolicy', 'Bypass'],
    ['-ep', 'Bypass'], ['-Exec', 'Bypass', '-NoLogo'], ['-WorkingDirectory', 'C:/x'], ['-wd', 'C:/x']];
  assert.deepEqual(opened.map((args) => seatOnWindows([[POWERSHELL[0], ...args], ...DESKTOP])), opened.map(() => IN_POWERSHELL));
  assert.deepEqual([['/k', 'c:/vs/VsDevCmd.bat'], ['/K', 'x'], ['/q/k', 'x'], ['/s', '/k', 'x']].map((args) => seatOnWindows([['c:/windows/system32/cmd', ...args], ...DESKTOP])), Array(4).fill(THEIRS));
  assert.deepEqual(seatOnWindows([['c:/program files/git/bin/bash', '-l'], ['d:/accounts/claude/appdata/local/programs/code/code'], ...DESKTOP]), THEIRS, 'an account that bears a host\'s name');
  assert.deepEqual(seatOnWindows([shim, POWERSHELL, ...DESKTOP]), IN_POWERSHELL, 'the .cmd shim a shell starts for the person\'s command');
});

test('on Windows an AI host above, a shell handed a command, or no shell at all is no person; an unread walk stays no person', () => {
  const NONE = { who: 'ai', why: 'no-typing-shell' };
  const AI = { who: 'ai', why: 'ai-host-above' };
  assert.deepEqual(seatOnWindows([['c:/program files/git/usr/bin/bash', '-c', 'x'], ['c:/users/ana/.local/bin/claude'], POWERSHELL, ...DESKTOP]), AI);
  assert.deepEqual(seatOnWindows([['c:/program files/nodejs/node', 'c:/users/ana/appdata/roaming/npm/node_modules/@anthropic-ai/claude-code/cli.js'],
    POWERSHELL, ...DESKTOP]), AI, 'an npm install runs as node');
  assert.deepEqual(seatOnWindows(DESKTOP), NONE, 'the terminal program and the desktop are no shell a person types into');
  assert.deepEqual(seatOnWindows([]), NONE, 'a parent gone: nothing seen');
  const handed = [['-Command', 'x'], ['-c', 'x'], ['-Command', 'x', '-NoExit'], ['-EncodedCommand', 'eA=='], ['-enc', 'eA=='], ['-ec', 'eA=='],
    ['-File', 'a.ps1'], ['-f', 'a.ps1'], ['/Command', 'x'], ['--command', 'x'], ['-co', 'x'], ['-Command:x'], ['-'], ['-ExecutionPolicy', 'Bypass', 'a.ps1'], ['-ExecutionPolicy', 'Bypass', '-File', 'a.ps1'], ['a.ps1'],
    ['(unread)']];
  for (const args of handed) assert.deepEqual(seatOnWindows([[POWERSHELL[0], ...args], ...DESKTOP]), NONE, `powershell ${args.join(' ')}`);
  for (const args of [['/c', 'x'], ['/C', 'x'], ['/r', 'x'], ['/cdir'], ['/d', '/s', '/c', 'x'], ['x'], ['/d/s/r'], ['/c', 'cmd', '/k', 'x']]) {
    assert.deepEqual(seatOnWindows([['c:/windows/system32/cmd', ...args], ...DESKTOP]), NONE, `cmd ${args.join(' ')}`);
  }
  assert.deepEqual(seatOnWindows([['c:/program files/powershell/7/pwsh', '-c', 'x'], ...DESKTOP]), NONE);
  assert.deepEqual(seatOnWindows([[POWERSHELL[0], '-noexit', '-command', 'x'], ['c:/users/ana/.local/bin/claude'], ...DESKTOP]), AI, 'an open shell under an AI host is the AI\'s');
  assert.deepEqual(processOf({ above: null, windows: true }).actor(), { who: 'ai', why: 'ancestry-unknown' }, 'could not tell is never a person');
});

test('in an AI session the last prompt row stands behind the AI with its time and words; with no row it is the AI alone', () => {
  const rows = [{ at: '2026-11-02T06:00:00.000Z', text: 'rename fmt' }, { at: '2026-11-02T06:05:00.000Z', text: 'yes, go' }];
  assert.deepEqual(who({ marks: [MARK] }, rows),
    { who: 'prompt', why: 'prompt-row', seat: 'ai-session-mark', at: '2026-11-02T06:05:00.000Z', text: 'yes, go' });
  assert.equal(who({ marks: [MARK] }, [{ at: rows[0].at }]).text, null, 'a row that keeps no words');
  assert.deepEqual(who({ marks: [MARK] }, []), { who: 'ai', why: 'no-prompt-row', seat: 'ai-session-mark' }, 'could not tell is the AI');
  assert.deepEqual(who({ tty: false }, null), { who: 'ai', why: 'no-terminal' }, 'no session at all');
  assert.deepEqual(who({}, rows), { who: 'terminal', why: 'own-terminal' }, 'a person at their terminal needs no row');
});

test('a person said so after a moment at their terminal or by a later prompt; the AI alone is unknown, never a yes', () => {
  const at = '2026-11-02T06:03:00.000Z';
  assert.equal(saidAfter({ who: 'terminal', why: 'own-terminal' }, at), 'yes');
  assert.equal(saidAfter({ who: 'prompt', at: '2026-11-02T06:05:00.000Z' }, at), 'yes');
  assert.equal(saidAfter({ who: 'prompt', at: '2026-11-02T06:01:00.000Z' }, at), 'no');
  assert.equal(saidAfter({ who: 'prompt', at }, at), 'no', 'the same instant is not after');
  assert.equal(saidAfter({ who: 'ai', why: 'no-prompt-row' }, at), 'unknown');
});

test('the actor tells its caller every answer, who and why, so the root writes one row format everywhere', () => {
  const { actor, seen } = processOf({ marks: [MARK] });
  actor(null);
  actor([{ at: '2026-11-02T06:05:00.000Z', text: 'yes' }]);
  assert.deepEqual(seen.said.map((answer) => [answer.who, answer.why]), [['ai', 'ai-session-mark'], ['prompt', 'prompt-row']]);
});

test('a hook ask reaches a person only in a permission mode that shows it; no mode named is the default one', () => {
  assert.deepEqual(['default', 'acceptEdits', 'plan', undefined].map(asksPerson), [true, true, true, true]);
  assert.deepEqual(['bypassPermissions', 'dontAsk', 'auto'].map(asksPerson), [false, false, false]);
});

test('a command\'s full form runs in the shell it is typed in: behind the call operator in PowerShell, as it is in any other', () => {
  const self = { node: 'C:\\n\\node.exe', bin: 'C:\\a b\\atlasbound.cjs' };
  const typed = (platform, actor) => personTypes({ self: { ...self, platform }, actor: () => actor }, 'pin off');
  const plain = 'atlasbound pin off (if it is not found there: "C:\\n\\node.exe" "C:\\a b\\atlasbound.cjs" pin off)';
  assert.equal(typed('win32', { who: 'terminal', shell: 'powershell' }), plain.replace(': "', ': & "'));
  assert.deepEqual([typed('win32', { who: 'terminal' }), typed('win32', { who: 'ai' })], [plain, plain], 'another shell, or no person here: not known');
  assert.equal(personTypes({ self: { ...self, platform: 'darwin' } }, 'pin off'), plain, 'elsewhere who acts is not asked: no process listing is paid for');
});

test('a hook call is the host\'s own by who holds its output on macOS, by its parent and an output that is no file on Linux', () => {
  const mac = { platform: 'darwin', read: true, parent: 7, peer: 7, pair: true, words: ['claude', '--resume'] };
  const linux = { platform: 'linux', read: true, parent: 7, stream: true, words: ['node', '/usr/lib/node_modules/@anthropic-ai/claude-code/cli.js'] };
  const said = (caller) => Object.values(hostCalled(caller)).join(' ');
  assert.deepEqual([mac, { ...mac, peer: 9 }, { ...mac, pair: false }, { ...mac, words: ['zsh'] }, { ...mac, read: false }].map(said),
    ['true host-socket', 'false peer-not-parent', 'false peer-not-parent', 'false parent-not-host', 'false caller-unread']);
  assert.deepEqual([linux, { ...linux, words: ['/bin/bash', '-c', 'cat p.json | run'] }, { ...linux, words: ['sh', 'x.sh'] }, { ...linux, stream: false },
    { ...linux, read: false }].map(said), ['true host-parent', 'false parent-not-host', 'false parent-not-host', 'false output-a-file', 'false caller-unread']);
  assert.equal(said({ platform: 'win32', read: false }), 'true unjudged');
});

test('where the kernel\'s words of an ancestor could not be had the row of who acts says of how many', () => {
  const said = [];
  const proc = { ancestry: () => ({ chain: PERSON, leader: 0, listed: 2 }) };
  createActor({ env: { get: () => null }, proc, input: { isTTY: true }, said: (row) => said.push(row) })();
  assert.deepEqual([said[0].who, said[0].listed], ['terminal', 2]);
});
