// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// uninstall over the one host writer: what each package keeps and why, said with all that goes and stays before the person types the
// phrase, then taken; and what of it `--purge` alone takes.
const { paths: { nameOf }, text: { lines: { filled } }, person: { personLine } } = require('@atlasbound/kit');
const { STORE } = require('../contracts/shapes.cjs');
const { PRODUCT } = require('../contracts/verbs.cjs');
const { shortOf, WORDS: { setup: W } } = require('../contracts/codes.cjs');
const { cloneOf, asCommitted } = require('./clone.cjs');
const { saidFailure } = require('./failure.cjs');
const { typedOrRefused } = require('./person.cjs');
const { personStore, homeHolds } = require('../core/whoami.cjs');
const { teamFilesOf, liesIn } = require('../core/host.cjs');
const { leftoversLine } = require('../core/leftovers.cjs');

/** What a package keeps when it is switched off or taken out, as its entry declares it: `kept`, its stores here, each with why it stays;
 * `home`, its keys in the person's home for this repository. */
const keepsOf = (entry, own) => ({ kept: entry.keptStores ?? {}, home: entry.homeStores?.(own) ?? [] });

/** a store's owner says whether it stays; a sibling's spareStores never takes a store another package keeps (its published records).
 * `links`: this clone's connections (a package's `linkHere`): the files only a purge takes, and the package's words for them. */
async function storesOf(io) {
  const notes = [];
  const all = await Promise.all(io.packages.names.filter((name) => io.packages.has(name))
    .map((name) => Promise.resolve().then(() => [io.packages.load(name), io.packages.ioFor(name)])
      .then(async ([entry, own]) => ({ name, ...keepsOf(entry, own), free: entry.spareStores?.(own) ?? [],
        link: await entry.linkHere?.(own) ?? null }))
      .catch((err) => {
        notes.push(saidFailure(io, 'uninstall', 'package-unread', err));
        return { name, free: [], home: [], kept: {} };
      })));
  const keptElsewhere = (name, key) => all.some((one) => one.name !== name && Object.keys(one.kept).some((path) => liesIn(key, path)));
  return { free: all.flatMap((one) => one.free.filter((key) => !keptElsewhere(one.name, key))),
    absent: io.packages.names.filter((name) => !io.packages.has(name)), notes,
    words: all.flatMap((one) => one.home), home: [...all.flatMap((one) => one.home), personStore(io.root)],
    kept: Object.assign({}, ...all.map((one) => one.kept)), links: all.flatMap((one) => one.link ?? []) };
}

/** The history a team commits (DecisionBook's), by the store each installed manifest names as `teamStore`, its module on or off: git
 * tracks some of it, the team's, never taken; none, a store like ours. */
async function bookStoreOf(io) {
  const named = io.packages.installed().manifests.map((m) => m.teamStore).filter(Boolean);
  const here = named.filter((store) => io.fs.list(store) !== null);
  const tracked = here.length ? await io.git.tracked(here) : [];
  const team = here.filter((store) => tracked.some((key) => liesIn(key, store)));
  return { team, stores: here.filter((store) => !team.includes(store)), notes: [] };
}

/** Each package names its own store and why it stays (`keptStores`); a folder of ours no installed package names is a missing package's, or
 * a stranger's. */
const whyKept = ({ kept, absent }, key) => Object.entries(kept).find(([path]) => liesIn(path, key))?.[1]
  ?? (key.startsWith(STORE) ? shortOf(absent.includes(nameOf(key)) ? 'store-absent' : 'store-foreign') : null);
function keptLine(io, asked, key) {
  const why = whyKept(asked, key);
  if (why) return filled(W.keptStore, { key, why, unignored: key.startsWith(STORE) ? W.unignored : '' });
  return key.startsWith('~/') ? filled(W.keptHome, { key, holds: W[homeHolds(io.root, key.slice(2))] }) : filled(W.keptYours, { key });
}

/** The last line under what stays: the one command that takes it, in both its forms; none where nothing it would take stays. */
const removeKeptLine = (io, kept) => (kept.length ? [personLine(io, W.removeKept, 'uninstall --purge', { under: true })] : []);

/** What an uninstall does here, said before the person types the phrase from the host's own plan (uninstallPlan), so words and act agree
 * -> { goes: what any one takes, stays: what a plain one leaves, what a purge would take (`purge`: purgeNamed) among it }. `books`: every
 * plan store, the team's too. */
function plainSaid(io, { files, lines: ours, linesHeld, folders, team }, { books, purge, clone }) {
  const beyond = [...purge.here, ...purge.strangers];
  const each = (words, keys) => (keys.length ? [filled(words, { n: keys.length, files: keys.join(', ') })] : []);
  const goes = [...each(W.goesFiles, files.removed), ...each(W.goesLines, ours), ...(folders.length ? [folders.join(', ')] : [])];
  const stays = [...books.map((key) => filled(W.keepsBook, { key })), ...each(W.keepsHeld, files.held), ...each(W.keepsLines, linesHeld),
    ...clone.shares.map((one) => filled(W.keepsShared, one)), ...each(W.keepsYours, files.kept), ...each(W.keepsTeam, team),
    ...beyond.filter((key) => !books.includes(key)),
    ...purge.home.map((key) => filled(W.keepsHome, { key, holds: W[homeHolds(io.root, key)] })), ...purge.links.map(({ stays }) => stays)];
  return { goes: filled(W.removes, { goes: goes.join('; ') || W.goesNothing }),
    stays: filled(W.keeps, { stays: stays.join('; ') || W.keepsNothing }) };
}

/** what a purge deletes beyond a plain uninstall, said before the person types the phrase, so the words and the act agree: a store a
 * package declares or DecisionBook's own by its name, a folder no installed package names (missing or a stranger's) as other files.
 * -> { list: the one list of it, here and home: its named stores of this repository and in the person's home, strangers: the words for
 * the other files, links: this clone's connections (storesOf), in the list too, with their lines in git's exclude file } */
function purgeNamed(io, { stores, kept, home, free, team, links }) {
  const own = io.host.purgeList({ free, stores, home, team });
  const listed = (place) => [...own[place], ...links.flatMap((link) => link[place])];
  const declared = (key) => stores.includes(key) || Object.keys(kept).some((path) => liesIn(path, key));
  const strangers = own.here.every(declared) ? [] : [filled(W.otherFiles, { store: STORE })];
  return { list: { here: listed('here'), home: listed('home'), lines: links.flatMap((link) => link.lines) },
    here: own.here.filter(declared), home: own.home, strangers, links };
}

/** The packages npm takes off this machine to remove the program: the product's, and each add-on installed beside it. */
const programs = (io) => [...new Set([PRODUCT, ...io.machine.releases().map(({ name }) => name)])].join(' ');

/** What stands above the phrase: what goes, then what a purge takes beyond that, or what a plain uninstall leaves here; and that the
 * program stays, with what takes it off. */
function uninstallAsks(io, purging, { asked, own, purge, fromGit, clone, names }) {
  const { goes, stays } = plainSaid(io, io.host.uninstallPlan({ ...asked, fromGit, clone }),
    { books: [...own.stores, ...own.team], purge, clone });
  const named = [...purge.here, ...purge.home.map((key) => `~/${key}`), ...purge.strangers, ...purge.links.map((link) => link.named)];
  return [goes, purging ? filled(W.purge, { named: named.join(', ') || W.purgeNothing }) : stays,
    filled(W.programStays, { names })].join('\n');
}

/** Not traced around: its last act removes the trace store, so a record after it would put a file back. The one record comes first.
 * A grave act: nothing goes until the person typed its phrase (`args.ask`, the cli's one question of it); any other answer removes
 * nothing at all. */
async function uninstall(args, io) {
  if (io.configRefused) throw io.configRefused; // it takes the config away too: a refused one is named first, nothing removed
  const clone = await cloneOf(io);
  const own = await bookStoreOf(io);
  const asked = { ...await storesOf(io), team: teamFilesOf(io.packages.installed().manifests) };
  const names = programs(io);
  const beyond = purgeNamed(io, { ...asked, stores: own.stores });
  // what came with git stays as it came; git unasked, every one stays
  const fromGit = await asCommitted(io, io.host.hostFiles).catch((err) => {
    own.notes.push(saidFailure(io, 'uninstall', 'git-unasked', err));
    return io.host.hostFiles;
  });
  await typedOrRefused(args.ask, uninstallAsks(io, args.flags.purge, { asked, own, purge: beyond, fromGit, clone, names }));
  const purge = args.flags.purge ? beyond.list : null;
  io.trace.record({ run: io.run, step: 'uninstall', ok: true, ref: { purge: Boolean(purge) } });
  const { kept, team: ours, removed, tookFrom, fromGit: held, byGit } = await io.host.unwrite({ purge, free: asked.free, home: asked.home,
    stores: own.stores, team: asked.team, fromGit, clone });
  const team = [...ours, ...own.team];
  const left = (io.home && io.home.list(STORE)) || []; // what really stays, by its name, read after the removal
  const wordsIn = asked.words.map((key) => key.split('/')[1]); // the folders of the home that hold a person's words, any repository's
  const machine = left.length ? [leftoversLine('machine', { store: STORE, names: left.sort().join(', '),
    words: left.some((name) => wordsIn.includes(name)) ? leftoversLine('words') : '', part: leftoversLine(purge ? 'partGone' : 'part') })] : [];
  const text = [filled(W.uninstallHead, { root: io.root }), ...removed.map((key) => filled(W.removed, { key })),
    ...tookFrom.map((key) => filled(W.tookLines, { key })), ...kept.map((key) => keptLine(io, asked, key)),
    ...team.map((key) => filled(W.team, { key })), ...byGit.map((key) => filled(W.keptGit, { key })),
    ...held.map((key) => filled(key === io.host.noticeFile ? W.noticeKept : W.fromGit, { key })),
    ...clone.shares.map((one) => filled(W.keptShared, one)), ...asked.links.map(({ stays, gone }) => (purge ? `  ${gone}` : filled(W.keptLink, { stays }))), ...machine,
    ...(purge ? [] : removeKeptLine(io, [...beyond.list.here, ...beyond.list.home])), ...own.notes, ...asked.notes,
    filled(W.program, { names }), ''].join('\n');
  return { out: { root: io.root, kept, team, removed, tookFrom }, text };
}

module.exports = { uninstall, keepsOf, removeKeptLine };
