// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE git port: no shell, `-z` names, every child closed against the repository's own config; an unknown base is null, any other exit
// `git-failed`.
const { keyOf } = require('../base/paths.cjs');
const { fail, answeredOnce } = require('../base/errors.cjs');

const NUL = '\u0000';
const RS = '\u001e';
const US = '\u001f';
const LINK_MODE = '120000';
const CAP_BYTES = 256 * 1024 * 1024; // the listing's own limit: about 2.4 M files of 60-byte paths; past it is `git-failed`
// No read dials a planted promisor (no lazy fetch; no transport for an older git) or takes the index lock a SIGKILL would strand.
const CLOSED_ENV = Object.freeze({ GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'none', GIT_OPTIONAL_LOCKS: '0' });
const CLOSED_CONFIG = ['core.fsmonitor=false', 'core.hooksPath=/dev/null', 'log.showSignature=false', 'core.quotePath=false'];
const FILTER_KEY = /^filter\.(.*)\.[^.]+$/;
const LIST_CONFIG = ['config', '-z', '--list']; // this verb fires nothing (measured verb by verb)
const LOG = ['log', '--no-merges', '-z', '--numstat', `--format=${RS}%H${US}%aE${US}%s${US}%b${US}`];
const MAPPED = /^(.*)<([^<>]*)>$/; // check-mailmap's answer: a name (none: the mail was asked alone and no entry names one), then the mail
const fieldsOf = (text) => text.split(NUL).filter(Boolean);

/** The config as `git config -z --list` prints it, a key (its first line) with its value; the last of a key named twice counts, as git's
 * own reading of one key does. */
const listedConfig = (listed) => new Map(fieldsOf(listed)
  .map((entry) => [entry.split('\n', 1)[0], entry.slice(entry.indexOf('\n') + 1 || entry.length)]));
// `required=false`: a required filter with no driver stops `status`; git splits `-c` at the first `=`, so a name holding one is refused.
function closedArgs(config) {
  const names = [...new Set([...config.keys()].map((key) => FILTER_KEY.exec(key)?.[1]).filter((name) => name !== undefined))];
  const open = names.find((name) => name.includes('='));
  if (open !== undefined) throw fail('git-failed', `a filter name holding "=" cannot be closed: ${open}`);
  const off = (name) => [`filter.${name}.clean=`, `filter.${name}.smudge=`, `filter.${name}.process=`, `filter.${name}.required=false`];
  return [...[...CLOSED_CONFIG, ...names.flatMap(off)].flatMap((pair) => ['-c', pair]), '--literal-pathspecs'];
}

/** A path git names as its row's key, or why it is no key (`refused`): a row is listed either way. */
function rowKey(disk) {
  const { key, code } = keyOf(disk);
  return code ? { key: null, refused: code } : { key };
}

const lsFilesOf = (text) => [...new Map(fieldsOf(text).map((field) => {
  const mode = field.slice(0, field.indexOf(' '));
  const disk = field.slice(field.indexOf('\t') + 1);
  return [disk, { ...rowKey(disk), disk, mode, link: mode === LINK_MODE, sha: field.split(' ')[1] }]; // sha: a submodule's is its commit
})).values()];

function porcelainOf(text) {
  const fields = fieldsOf(text);
  const rows = [];
  for (let i = 0; i < fields.length; i += 1) {
    const xy = fields[i].slice(0, 2);
    const disk = fields[i].slice(3);
    rows.push({ xy, ...rowKey(disk), disk, ...(/[RC]/.test(xy) ? { from: fields[(i += 1)] } : {}) });
  }
  return rows;
}

// the commits after `base` on the lines of `tips`, less what `not` holds; `touching`: only those that change one of these keys, each whole
const rangeOf = (base, { firstParent = false, tips = ['HEAD'], not = [], touching = [] }) => [...LOG,
  ...(firstParent ? ['--first-parent'] : []), ...(touching.length ? ['--full-diff'] : []), ...tips, ...[base, ...not].filter(Boolean).map((rev) => `^${rev}`), '--', ...touching];
// a commit's numstat fields (-z): `added<TAB>removed<TAB>path`, or for a rename `added<TAB>removed<TAB>`, then its old and new path as
// fields of their own; a binary file counts `-` (no lines). -> { files (the new path of a rename), lines: file -> [added, removed], a
// binary file none }: each file's own, so a reader counts the files it means
function numstatOf(fields) {
  const out = { files: [], lines: {} };
  for (let i = 0; i < fields.length; i += 1) {
    const [added, removed, ...path] = fields[i].replace(/^\n/, '').split('\t');
    const file = path.join('\t') || fields[(i += 2)];
    out.files.push(file);
    if (added !== '-') out.lines[file] = [Number(added), Number(removed)];
  }
  return out;
}
const commitsOf = (text) => text.split(RS).filter(Boolean).map((chunk) => {
  const [sha, mail, subject, body, rest = ''] = chunk.split(US);
  return { sha, mail, subject, body: body.trim(), ...numstatOf(rest.split(NUL).filter((field) => field.replace(/^\n/, ''))) };
});

// blame --porcelain: a header per line names its commit, a commit's first header is followed by its author, their mail in `<>` and its
// summary; the zero sha is a line not committed yet (null)
const BLAME_HEAD = /^([0-9a-f]{40}) \d+ \d+/;
const BLAME_FIELDS = { subject: 'summary ', author: 'author ', mail: 'author-mail ' };
const NOT_COMMITTED = Object.fromEntries(['sha', ...Object.keys(BLAME_FIELDS)].map((field) => [field, null]));
function blameOf(text) {
  const shas = [];
  const commits = new Map();
  for (const row of text.split('\n')) {
    const head = BLAME_HEAD.exec(row);
    const field = !head && Object.keys(BLAME_FIELDS).find((name) => row.startsWith(BLAME_FIELDS[name]));
    if (head) shas.push(head[1]);
    else if (field) commits.set(shas.at(-1), { ...commits.get(shas.at(-1)), [field]: row.slice(BLAME_FIELDS[field].length) });
  }
  const mailOf = (mail) => (mail ? mail.slice(1, -1) : null);
  return shas.map((sha) => (/^0+$/.test(sha) ? NOT_COMMITTED : { ...NOT_COMMITTED, sha, ...commits.get(sha), mail: mailOf(commits.get(sha)?.mail) }));
}

// HEAD's first-parent commits after `base` that another local or remote branch (less `branch`, its copies and a remote's HEAD) holds too.
async function sharedOf(git, base, branch) {
  const not = [...(base ? [`^${base}`] : []), '--'];
  const mine = branch ? [`--exclude=${branch}`, '--branches', `--exclude=*/${branch}`] : ['--branches'];
  const theirs = await git(['log', '--first-parent', '-z', `--format=%H${US}%S`, ...mine, '--exclude=*/HEAD', '--remotes', ...not]);
  const held = new Map(fieldsOf(theirs).map((row) => row.split(US)));
  const line = (await git(['rev-list', '--first-parent', 'HEAD', ...not])).split('\n');
  return line.filter((sha) => held.has(sha)).map((sha) => ({ sha, ref: held.get(sha) }));
}

// check-ignore -v -n -z: four fields a path (source, line, pattern, path); no pattern, or a `!` one, leaves the path to git's eyes.
const quads = (f) => Array.from({ length: Math.floor(f.length / 4) }, (_, i) => f.slice(i * 4, i * 4 + 4));
const looseOf = (text) => quads(text.split(NUL)).filter(([, , p]) => !p || p.startsWith('!')).map(([source, at, p, key]) => ({ key, by: p ? `${source}:${at} ${p}` : null }));

const gitFailed = (verb, res) => fail('git-failed', [`${verb}:`, res.error || res.killedBy || res.code, res.signal].filter(Boolean).join(' '));

// createGit ({ proc, root, env, still: the port of one moment, each question asked once }) rows: lsFiles { key, refused?, disk, mode,
// link }; statusZ { xy, key, refused?, disk, from? }; commits {
// sha, mail (its author's), subject, body, files, lines (added, removed; a binary file none) }, of HEAD's line or the ones asked (rangeOf);
// branches, each local and remote one { sha, ref }; holding, the local ones that hold a commit; shared { sha, ref }; tracked git's paths;
// unignored { key, by }; head, branch, origin, author one line or null; blame { sha, subject, author, mail } per line of a tracked file as
// the work tree holds it (`line`: that line only), none before a first commit; me, who this clone commits as, { name, mail } read as blame
// names an author (`author.*` before `user.*`, through the mailmap), each null where git holds none; filesOf, the files one commit changed;
// under, whether a commit is HEAD or under it; fileAt, a file's bytes as a commit holds it, from this clone's own objects: { bytes } |
// { missing: commit | file }. History: the newest commit that touched `keys` (or null); whether a remote branch holds `sha`; the lines
// `keys` changed since `base`, as `diff -U0` prints them; the files that differ from `base`, merges in (no base: all HEAD holds)
const historyOf = ({ git, line, head, resolves, since }) => ({
  lastCommit: async (keys) => (keys.length && (await head()) && (await line(['log', '-1', '--format=%H', '--', ...keys]))) || null,
  onRemote: async (sha) => Boolean(await line(['for-each-ref', '--contains', sha, '--count=1', '--format=%(refname)', 'refs/remotes'])),
  changedLines: async (base, keys) => (keys.length && (await resolves(base))
    ? git(['diff', '-U0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', '--inter-hunk-context=0', base, '--', ...keys]) : ''),
  changedSince: (base) => since(base, async () => fieldsOf(await git(base ? ['diff', '--name-only', '-z', '--no-renames', base, 'HEAD']
    : ['ls-tree', '-r', '-z', '--name-only', 'HEAD']))),
});

async function configNow(proc, child) {
  const res = await proc.run({ cmd: 'git', args: LIST_CONFIG, ...child });
  if (res.code !== 0 || res.killedBy) throw gitFailed(LIST_CONFIG[0], res);
  return listedConfig(res.stdout);
}
/** `ask` answering each question once: the same words again are the same answer, one still on its way too. */
function keptAnswers(ask) {
  const kept = new Map();
  return (args, quiet = false) => {
    const key = JSON.stringify([args, quiet]);
    if (!kept.has(key)) kept.set(key, ask(args, quiet));
    return kept.get(key);
  };
}

/** Who this clone commits as (git's config, then its mailmap) -> { name, mail }, each null where git holds none. */
async function whoCommits(config, line) {
  const held = await config();
  const said = (field) => held.get(`author.${field}`)?.trim() || held.get(`user.${field}`)?.trim() || null;
  const name = said('name');
  const mail = said('email');
  // git's contact form is `Name <mail>`: a name that holds `<` or `>` cannot be asked in it, so the mail alone is
  const asked = mail ? `${name && !/[<>]/.test(name) ? `${name} ` : ''}<${mail}>` : null;
  const mapped = asked ? MAPPED.exec(await line(['check-mailmap', asked]) ?? '') : null;
  return mapped ? { name: mapped[1].trim() || name, mail: mapped[2] } : { name, mail };
}

function createGit({ proc, root, env = {}, still = false }) {
  const child = { env: { ...env, ...CLOSED_ENV }, cwd: root, capBytes: CAP_BYTES };
  const config = still ? answeredOnce(() => configNow(proc, child)) : () => configNow(proc, child);
  const closing = answeredOnce(async () => closedArgs(await config())); // once per port: the filters a run closes do not change under it
  async function ask(args, quiet = false) {
    const res = await proc.run({ cmd: 'git', args: [...(await closing()), ...args], ...child });
    if (res.code === 0 && !res.killedBy) return res.stdout;
    if (quiet && res.code === 1) return null;
    throw gitFailed(args[0], res);
  }
  const git = still ? keptAnswers(ask) : ask;
  const line = async (args) => (await git(args, true))?.trim() ?? null;
  const head = () => line(['rev-parse', '--verify', '-q', 'HEAD']);
  const resolves = async (rev) => !String(rev).startsWith('-') && (await line(['rev-parse', '--verify', '-q', `${rev}^{commit}`])) !== null;
  async function since(base, read) {
    const [now, isHere] = await Promise.all([head(), base ? resolves(base) : true]);
    return now === null ? [] : isHere ? read() : null;
  }
  return {
    lsFiles: async () => lsFilesOf(await git(['ls-files', '-z', '--stage'])),
    // --ignore-submodules=dirty: status would start a git inside each submodule, under a config `closing` never saw.
    statusZ: async () => porcelainOf(await git(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=dirty'])),
    tracked: async (keys) => (keys.length ? fieldsOf(await git(['ls-files', '-z', '--', ...keys])) : []), // no pathspec would list every file
    gitPath: (name) => line(['rev-parse', '--git-path', name]), // where git keeps a file of its own for this checkout (a linked worktree's too)
    // the keys git would show, each with the rule that brought it back or none; check-ignore refuses --literal-pathspecs and -z without
    // --stdin
    unignored: async (keys) => {
      const args = [...(await closing()).filter((arg) => arg !== '--literal-pathspecs'), 'check-ignore', '-v', '-n', '--no-index', '-z', '--stdin'];
      const res = await proc.run({ cmd: 'git', args, ...child, stdin: keys.map((key) => `${key}${NUL}`).join('') });
      if (res.killedBy || ![0, 1].includes(res.code)) throw gitFailed('check-ignore', res); // exit 1 only says none is ignored
      return looseOf(res.stdout);
    },
    head, resolves,
    branch: () => line(['symbolic-ref', '-q', '--short', 'HEAD']),
    origin: async () => (await config()).get('remote.origin.url')?.trim() ?? null,
    filesOf: async (sha) => fieldsOf(await git(['show', '--name-only', '--format=', '-z', sha])),
    fileAt: async (commit, path) => {
      if (!(await resolves(commit))) return { missing: 'commit' };
      const held = await line(['rev-parse', '--verify', '-q', `${commit}:${path}`]);
      if (held === null || (await line(['cat-file', '-t', held])) !== 'blob') return { missing: 'file' };
      const res = await proc.run({ cmd: 'git', args: [...(await closing()), 'cat-file', 'blob', held], ...child, raw: true });
      if (res.code !== 0 || res.killedBy) throw gitFailed('cat-file', res);
      return { bytes: res.stdout };
    },
    under: async (rev) => (await resolves(rev)) && (await line(['merge-base', '--is-ancestor', rev, 'HEAD'])) !== null,
    author: async (key) => ((await head()) && (await line(['log', '-1', '--format=%an', '--', key]))) || null,
    ...historyOf({ git, line, head, resolves, since }),
    me: () => whoCommits(config, line),
    commits: (base, how = {}) => since(base, async () => commitsOf(await git(rangeOf(base, how)))),
    branches: async () => (await git(['for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/remotes'])).split('\n').filter(Boolean)
      .map((row) => ({ sha: row.slice(0, row.indexOf(' ')), ref: row.slice(row.indexOf(' ') + 1) })),
    holding: async (sha) => (await git(['for-each-ref', '--contains', sha, '--format=%(refname)', 'refs/heads'])).split('\n').filter(Boolean),
    shared: (base, branch) => since(base, () => sharedOf(git, base, branch)),
    blame: async (key, line = null) => ((await head()) === null ? []
      : blameOf(await git(['blame', '--porcelain', ...(line ? ['-L', `${line},${line}`] : []), '--', key]))),
  };
}

module.exports = { createGit };
