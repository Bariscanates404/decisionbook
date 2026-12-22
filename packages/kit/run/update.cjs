// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE update notice: after a verb a person ran at a terminal, the registry is asked which release is the latest, once a day at most, and
// the answer is kept in the product's store in their home; while it is newer than this install, one line says so. Quiet where nobody reads
// it as a person: no terminal, an AI session (a hook runs in one, or with no terminal), CI, an opt-out (contracts/update.json `quiet`).
// Nothing here stops or changes a verb: a registry that does not answer is kept as that, with its code, and asked again a day later. The
// ask goes through the caller's own network port (`latestRelease`): this file says where it goes and reads the answer.
const RULES = require('../contracts/update.json');
const { jsonOrNull } = require('../contracts/validate.cjs');
const { fail, isFail } = require('../base/errors.cjs');
const { filled } = require('../base/text.cjs');
const { OWN_STORE } = require('../base/paths.cjs');
const { versionOrder, versionRead } = require('../base/version.cjs');
const { aiSessionMarks } = require('./person.cjs');

/** Whether a person reads a notice written to a stream: `tty`, it is a terminal; `env`, kit's env. */
const noticeShown = ({ tty, env }) => tty === true && !aiSessionMarks(env).length && RULES.quiet.every((name) => env.get(name) === null);

/** Where the latest release of the package `name` is asked, and within what bound: { url, timeoutMs }, for a network port. The registry
 * is npm's own setting where the environment names one (`env`: kit's env; a company's mirror, which each port asks by https only), else
 * the public one; a setting that is no URL is config-invalid. A scoped name's slash is escaped as npm escapes it (@scope%2fname). */
function registryAsk(name, env) {
  const named = RULES.registryEnv.map((variable) => env.get(variable)).find((value) => value !== null) ?? RULES.registry;
  if (!URL.canParse(named)) throw fail('config-invalid', `the npm registry ${named} is no URL`);
  return { url: `${named.endsWith('/') ? named.slice(0, -1) : named}/${name.replace('/', '%2f')}/latest`, timeoutMs: RULES.timeoutMs };
}

/** PURE. The release the registry's answer names (its status and its JSON value), or registry-unanswered with why. */
function releaseAnswered(status, value) {
  if (status !== 200) throw fail('registry-unanswered', `http ${status}`);
  if (!versionRead(value?.version)) throw fail('registry-unanswered', 'no version in the answer');
  return value.version;
}

/** PURE. The command that installs `packages` (npm names) at `release`, each named at it: npm's `latest` may be another release. */
const installLine = (packages, release) => `npm install -g ${packages.map((name) => `${name}@${release}`).join(' ')}`;
/** PURE. The line that tells the person a newer release is out and what to install, or null where `latest` is no newer than `installed`
 * (or either is no version). `latest` is whichever release the caller holds as the one to have. */
const updateNoticeLine = ({ installed, packages }, latest) => (versionOrder(latest, installed) === 1
  ? filled(RULES.line, { latest, installed, install: installLine(packages, latest) }) : null);

/** PURE. Whether the registry is asked at `now`: no record kept, or the kept answer is a day old (or from a later time than now). */
function askDue(record, now) {
  const since = record === null ? Number.NaN : Date.parse(now) - Date.parse(record.askedAt);
  return !(since >= 0 && since < RULES.everyMs);
}

/** The record kept at `key` -> { record, code }: null where none is kept; one that does not read as this schema is no record, its code
 * said, and the registry is asked again over it. */
function noticeRecordRead(home, key) {
  const text = home.readText(key, { noLink: true });
  if (text === null) return { record: null, code: null };
  const record = jsonOrNull(text);
  if (record?.schema === RULES.schema) return { record, code: null };
  return { record: null, code: record === null ? 'json-invalid' : 'shape-invalid' };
}

/** The registry asked for `name` and its answer kept at `key`; one it did not give (no network, another status, no version) keeps the
 * latest known before, with the port's code. */
async function askedNow({ home, latestRelease }, { name, key, was, now }) {
  const answer = await latestRelease(name).then((latest) => ({ latest, unanswered: null }), (err) => {
    if (!isFail(err)) throw err;
    return { latest: was?.latest ?? null, unanswered: err.code };
  });
  const record = { schema: RULES.schema, name, askedAt: now, ...answer };
  home.writeAtomic(key, `${JSON.stringify(record)}\n`);
  return record;
}

const NONE = Object.freeze({ line: null, code: null });

/** The notice for the package `name` at `installed`, from the record in the person's home: { line, code }. */
async function noticeIn(ports, { name, installed, packages }) {
  const home = ports.home();
  if (home === null) return NONE;
  const key = `${OWN_STORE}${RULES.folder}/${name.split('/').at(-1)}.json`;
  const { record: was, code: unread } = noticeRecordRead(home, key);
  const now = ports.clock.now();
  const record = askDue(was, now) ? await askedNow({ home, latestRelease: ports.latestRelease }, { name, key, was, now }) : was;
  return { line: updateNoticeLine({ installed, packages }, record.latest), code: unread ?? (record === was ? null : record.unanswered) };
}

/** updateNoticeOf({ tty, env, home, clock, latestRelease, dataHome }, { name, installed, packages, held }) -> { line, code }: the notice
 * for `name` at `installed`, naming how to install `packages` at the latest (installLine), or null; `code`, for the caller's trace: what
 * kept the record from reading, the registry from answering or the home from being read or written, none of which fails the verb.
 * `home()`: the person's home as kit's private files, null where they have none, asked only where a person reads the notice;
 * `latestRelease(name)`: the caller's network port asked where registryAsk says, its answer read by releaseAnswered. `held`: a release
 * held for the install ({ by: team | repository, mode: stable | least, version, outside, install, said: the holder's words }; null: none)
 * is said in place of the latest while the install is `outside` it, and one release held (stable) never asks the registry. `dataHome`: a
 * company's Team server is the data home (kit home): the registry is asked only where npm's own setting names the company's mirror. */
async function updateNoticeOf(ports, { held = null, ...request }) {
  if (!noticeShown(ports)) return NONE;
  if (ports.dataHome && !RULES.registryEnv.some((variable) => ports.env.get(variable) !== null)) return NONE; // a company's: no npm outside
  const heldLine = held?.outside ? filled(RULES.held[held.by][held.mode], { ...held, installed: request.installed }) : null;
  if (held?.mode === 'stable' || heldLine) return { line: heldLine, code: null };
  return noticeIn(ports, request).catch((err) => {
    if (!isFail(err)) throw err;
    return { line: null, code: err.code };
  });
}

module.exports = { updateNoticeOf, registryAsk, releaseAnswered, installLine };
