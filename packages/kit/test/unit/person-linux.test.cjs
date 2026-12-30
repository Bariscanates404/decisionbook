// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Who acts in a Linux container, from fixtures of its process table as `ps` prints it (pid, parent, state, terminal, group, command line): the
// container's first program is pid 1, so a person's first shell is pid 1 itself, or the child of a small init that is.
const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: { proc }, testing: { trash } } = require('@atlasbound/kit');
const { createActor } = require('../../run/person.cjs');

const [SELF, PARENT] = [40, 7]; // this process, and the shell between it and the container's init
/** Who acts in the container whose processes are `rows` (none: as the system itself lists them): this process is SELF under `parent`. */
function actorIn(rows, parent, { marks = [], tty = true } = {}) {
  const real = ['pid', 'ppid'].map((name) => [name, Object.getOwnPropertyDescriptor(process, name)]);
  [SELF, parent].forEach((value, i) => Object.defineProperty(process, real[i][0], { value, configurable: true }));
  try {
    const { who, why } = createActor({ env: { get: (name) => (marks.includes(name) ? '1' : null) }, input: { isTTY: tty }, said: () => {},
      proc: { ancestry: (levels) => proc.ancestry(levels, rows?.join('\n'), 'linux') } })();
    return `${who} ${why}`;
  } finally {
    real.forEach(([name, own]) => Object.defineProperty(process, name, own));
  }
}
/** A row of the table; `group`: its process group, a command's own where a shell a person types into started it. */
const listed = (pid, parent, state, terminal, line, group = pid) => `${pid} ${parent} ${state} ${terminal} ${group} ${line}`;
const NODE = 'node /usr/local/bin/atlasbound sources none';
/** `docker run -it <image> <first>`: `first` is pid 1 and leads the container's terminal; this process is its child. */
const under = (first, seat) => actorIn([listed(1, 0, 'Ss', 'pts/0', first), listed(SELF, 1, 'Sl+', 'pts/0', NODE)], 1, seat);
/** `docker run -it --init <image> <shell>`: the init is pid 1 and leads the session; its child holds the terminal and leads none. */
const underInit = (shell, init = `/sbin/docker-init -- ${shell}`) => actorIn([listed(1, 0, 'Ss', 'pts/0', init), listed(PARENT, 1, 'S', 'pts/0', shell),
  listed(SELF, PARENT, 'Sl+', 'pts/0', NODE)], PARENT);
const PERSON = 'terminal own-terminal';
const NO_SHELL = 'ai no-typing-shell';

test('a container\'s first shell is a person\'s terminal: as pid 1, and as the child of an init that leads the session', () => {
  for (const shell of ['/bin/bash', 'bash', '/bin/sh', '-bash', '/bin/bash -l', '/usr/bin/zsh -i', '/bin/ash']) {
    assert.deepEqual([under(shell), underInit(shell)], [PERSON, PERSON], shell);
  }
  assert.equal(underInit('/bin/bash', '/usr/bin/tini -s -- /entrypoint.sh /bin/bash'), PERSON);
  assert.equal(underInit('/bin/bash', '/bin/bash /entrypoint.sh /bin/bash'), PERSON, 'an entry script that waits for the shell it started');
  const second = [listed(1, 0, 'Ss', 'pts/0', '/bin/bash'), listed(30, 0, 'Ss', 'pts/1', '/bin/bash'), listed(SELF, 30, 'Sl+', 'pts/1', NODE)];
  assert.equal(actorIn(second, 30), PERSON, 'a second shell (docker exec) has its parent outside the container');
});

test('a container started for one command is no person\'s: a command string, a script, the command alone, no shell at all', () => {
  for (const command of ['bash -c atlasbound sources none; true', '/bin/bash -lc atlasbound sources none; true', '/bin/bash /entrypoint.sh', '-bash -c x',
    '/usr/local/bin/agent', '/usr/local/bin/agent --watch', 'node /srv/agent.js']) assert.deepEqual([under(command), underInit(command)], [NO_SHELL, NO_SHELL], command);
  assert.equal(actorIn([listed(SELF, 0, 'Ssl+', 'pts/0', NODE)], 0), NO_SHELL, 'the command is the container\'s first program');
});

test('in a container an AI host at any place up to pid 1, a session mark, no terminal or an unread parent is the AI', () => {
  const HOST = 'ai ai-host-above';
  assert.equal(under('claude'), HOST);
  assert.equal(under('node /usr/local/bin/claude --continue'), HOST);
  const inHost = [listed(1, 0, 'Ss', 'pts/0', 'claude'), listed(PARENT, 1, 'Ss', 'pts/1', '/bin/bash'), listed(SELF, PARENT, 'Sl+', 'pts/1', NODE)];
  assert.equal(actorIn(inHost, PARENT), HOST, 'a typing shell on a terminal the host opened, its marks taken off');
  assert.equal(under('/bin/bash', { marks: ['CLAUDECODE'] }), 'ai ai-session-mark');
  assert.equal(under('/bin/bash', { tty: false }), 'ai no-terminal');
  assert.equal(actorIn([listed(1, 0, 'Ss', 'pts/0', '/bin/bash'), listed(SELF, PARENT, 'Sl+', 'pts/0', NODE)], PARENT), 'ai ancestry-unknown');
});

test('a session\'s leader counts on this process\'s own terminal alone: never the init or service manager it was left to', () => {
  const left = (first, terminal) => actorIn([listed(1, 0, 'Ss', first === '/bin/bash' ? 'pts/0' : '?', first), listed(SELF, 1, 'S', terminal, NODE)], 1);
  assert.deepEqual([left('/sbin/init', 'pts/3'), left('-bash', '?')], [NO_SHELL, NO_SHELL], 'a machine\'s init holds no terminal');
  assert.equal(left('/bin/bash', 'pts/1'), NO_SHELL, 'another shell\'s process, left to the container\'s first shell');
  const kept = [listed(1, 0, 'Ss', '?', '/sbin/init'), listed(PARENT, 1, 'Ss', '?', '-sh'), listed(SELF, PARENT, 'S', '?', NODE)];
  assert.equal(actorIn(kept, PARENT), NO_SHELL, 'a session that has no terminal has nobody typing in it');
});

test('an image with no ps reads the same from /proc: the first shell as pid 1 or under an init is a person\'s, a command is not', (t) => {
  const disk = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'kit-proc-'));
  t.after(() => trash(disk));
  const open = nodeFs.openSync;
  t.mock.method(childProcess, 'spawnSync', () => ({ status: null, error: new Error('no ps') }));
  t.mock.method(nodeFs, 'openSync', (file, ...how) => open(file.startsWith('/proc/') ? path.join(disk, file.replaceAll('/', '-')) : file, ...how));
  // /proc's own lines: `pid (name) state parent group session terminal front ...`, and the command words each ended by a NUL
  const at = (pid, name) => path.join(disk, `-proc-${pid}-${name}`);
  const holds = (pid, [parent, session, terminal], words) => ['stat', 'cmdline'].forEach((name, i) => nodeFs.writeFileSync(at(pid, name),
    [`${pid} (a) b) S ${parent} ${pid} ${session} ${terminal} ${SELF} 0 0\n`, words.map((word) => `${word}\0`).join('')][i]));
  holds(SELF, [1, 1, 34816], ['node', 'atlasbound']);
  const first = (terminal, ...words) => {
    holds(1, [0, 1, terminal], words);
    return actorIn(undefined, 1);
  };
  assert.deepEqual([first(34816, '/bin/bash'), first(34816, 'bash', '-c', 'atlasbound sources none'), first(0, '/sbin/init'), first(34816, 'claude')],
    [PERSON, NO_SHELL, NO_SHELL, 'ai ai-host-above']);
  holds(1, [0, 1, 34816], ['/sbin/docker-init', '--', '/bin/bash']);
  holds(PARENT, [1, 1, 34816], ['/bin/bash']);
  holds(SELF, [PARENT, 1, 34816], ['node', 'atlasbound']);
  assert.equal(actorIn(undefined, PARENT), PERSON);
  holds(PARENT, [1, 1, 34816], ['fish', '--init-command', 'source "/x/shell integration.fish"']);
  assert.equal(actorIn(undefined, PARENT), PERSON, 'a word with spaces in it is one word');
  [1, PARENT, SELF].forEach((pid) => holds(pid, [pid === 1 ? 0 : pid === SELF ? PARENT : 1, pid === SELF ? PARENT : pid, 0], ['/bin/bash']));
  assert.equal(actorIn(undefined, PARENT), NO_SHELL, 'terminal 0 is none');
  // an AI host above a shell whose command string holds a line that reads as a row of its own
  holds(1, [0, 1, 0], ['/sbin/init']);
  holds(20, [1, 20, 34816], ['claude']);
  holds(PARENT, [20, 20, 34816], ['bash', '-c', `atlasbound sources none #\n${listed(PARENT, 1, 'Ss', 34816, 'bash')}`]);
  holds(SELF, [PARENT, 20, 34816], ['node', 'atlasbound']);
  assert.equal(actorIn(undefined, PARENT), 'ai ai-host-above', 'a line end in a command string makes no row');
  holds(PARENT, [1, PARENT, 34816], ['bash']);
  holds(SELF, [PARENT, PARENT, 34816], ['node', 'atlasbound']);
  assert.equal(actorIn(undefined, PARENT), PERSON);
  nodeFs.renameSync(at(1, 'stat'), at(1, 'gone'));
  assert.equal(actorIn(undefined, PARENT), 'ai ancestry-unknown', 'a first process that does not read may be an AI host');
});

test('what an ended parent left to a container\'s first shell is no command of it; a job, a wrapper or a shell under it is', () => {
  const SHELL = listed(1, 0, 'Ss', 'pts/0', '/bin/bash');
  const HOST = listed(20, 1, 'Sl+', 'pts/0', 'claude');
  const left = (state, group) => actorIn([SHELL, HOST, listed(SELF, 1, state, 'pts/0', NODE, group)], 1);
  assert.deepEqual([left('Sl+', 20), left('Sl', 20), left('S', SELF)], [NO_SHELL, NO_SHELL, NO_SHELL], 'in the host\'s group, or in no front of its own');
  const between = (line, group, own) => actorIn([SHELL, listed(PARENT, 1, 'S+', 'pts/0', line, group), listed(SELF, PARENT, 'Sl+', 'pts/0', NODE, own)], PARENT);
  assert.deepEqual([between('make off', PARENT, PARENT), between('bash', PARENT, SELF), between('sh -c x', 20, 20)], [PERSON, PERSON, NO_SHELL]);
});

test('the walk is null where a process stands above itself or the root is hidden, and it ends at pid 0', () => {
  const [SHELL, OWN] = [listed(PARENT, 1, 'Ss', 'pts/0', '/bin/bash'), listed(SELF, PARENT, 'Sl+', 'pts/0', NODE)];
  const root = (...rows) => actorIn([OWN, SHELL, ...rows], PARENT);
  assert.deepEqual([root(listed(1, 0, 'ILs', '-', '/sbin/init'), listed(0, 0, 'DLs', '-', '[kernel]')), root(), root(listed(1, 1, 'Ss', '?', '/sbin/init')),
    root(listed(1, PARENT, 'Ss', '?', '/sbin/init'))], [PERSON, ...Array(3).fill('ai ancestry-unknown')]);
});
