// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reader of contracts: a pin's file from this clone's git objects, else the person's own gh, judged by treaty against the owner's
// anchor; one made for a plan leaves a receipt in the home (nothing else is one). A file's words are data; a failed reading a code only.
const treaty = require('@atlasbound/treaty');
const { errors: { fail, isFail }, source: { FORMS, linkParts }, text: { safe: { copyable } } } = require('@atlasbound/kit');
const { bound: { jsonOrNull }, orRefused } = require('../contracts/shapes.cjs');
const { readingOf, pinReading, pinsFor, SAID: shown } = require('../contracts/reading.cjs');
const { hereValue, hereKeep, hereRows, hereRewrite } = require('./here.cjs');

const { LAYOUT, READ } = treaty;
const SWITCH = 'contracts.json';
const RECEIPTS = 'relied.jsonl';
// a call reads the newest receipts only, about 750: an older one counts as none and its plan reads again. No call pays for the file's size.
const NEWEST = { maxBytes: 256 * 1024, tail: true };
const UNREAD = { host: 'contract-host-refused', unreachable: 'contract-unreachable', moved: 'contract-source-moved' };
const AS_DATA = { noLink: 'symbolic' }; // a committed link never carries an outside file into a reading
const EXACT = '.treaty/** -text'; // in .gitattributes: git turns no line end of a treaty file on checkout (core.autocrlf, Git for Windows')

/** `file` written whole once .gitattributes holds EXACT, added once in its own line ends; no `file`: the line alone (a CRLF checkout). */
function treatyWrite(io, file, text) {
  const held = orRefused(() => io.fs.readText('.gitattributes', AS_DATA) ?? '', () => null);
  if (held === null) throw fail('contract-attributes-invalid', '.gitattributes'); // a link or a folder: refused by name, nothing written
  const end = held.includes('\r\n') ? '\r\n' : '\n';
  if (!held.split(/\r?\n/).includes(EXACT)) io.fs.writeAtomic('.gitattributes', `${held}${held && !held.endsWith('\n') ? end : ''}${EXACT}${end}`);
  if (file) io.fs.writeAtomic(file, text);
}

/** One pin file as data -> { name, pin, key }; any other entry (also a folder, a link, a pipe) is no pin and stops no verb or gate: { name,
 * pin: null, key: null, paths: the planned paths it still names, else null: it holds every plan }; an odd name is handed on quoted. */
function pinNamed(io, file) {
  const name = file.slice(0, -'.json'.length);
  const said = orRefused(() => jsonOrNull(io.fs.readText(`${LAYOUT.pins}/${file}`, AS_DATA) ?? ''), () => null);
  const named = Object(Object(said).consumer).paths;
  const paths = Array.isArray(named) && named.every((path) => typeof path === 'string') ? named : null;
  if (!FORMS.name.test(name)) return { name: copyable(name), pin: null, key: null, paths };
  return orRefused(() => ({ name, pin: treaty.pinOf(said), key: treaty.pinKey(said) }), () => ({ name, pin: null, key: null, paths }));
}
/** Every pin here, by name, from the files alone (no git, no network); a pins folder that does not list is one entry that is no pin. */
const pinsHere = (io) => (orRefused(() => io.fs.list(LAYOUT.pins) || [], () => null)?.filter((file) => file.endsWith('.json')).sort()
  .map((file) => pinNamed(io, file)) ?? [{ name: copyable(LAYOUT.pins), pin: null, key: null, paths: null }]);

/** The pins a verb was asked for: the named ones, each here (none named: every one), then those applying to `planned` where asked. */
function pinsAsked(io, names, planned = null) {
  const pins = pinsHere(io);
  const unknown = names.find((name) => !pins.some((one) => one.name === name));
  if (unknown !== undefined) throw fail('contract-pin-unknown', shown.name(unknown));
  const named = names.length ? pins.filter((one) => names.includes(one.name)) : pins;
  return planned ? pinsFor(named, planned) : named;
}

/** Where an unpinned file lies, as typed: a link, or a commit here and a path (`pathElse`: the pin's); a refusal names only the part. */
function placeAsked({ source, local, path }, pathElse) {
  const at = source ? linkParts(source) : { host: null, owner: null, repo: null, commit: String(local), path: String(path ?? pathElse) };
  const wrong = at.wrong ?? [['commit', FORMS.commit], ['path', FORMS.recordsPath]].find(([part, form]) => !form.test(at[part]))?.[0];
  if (wrong) throw fail('contract-source-invalid', wrong);
  return at;
}

/** The terms of a verified judgement as data, `relied` ones only where a pin names them. */
const termsSaid = (judged, relied = null) => judged.terms.filter((term) => !relied || relied.includes(term.id))
  .map(({ id, kind, says, text }) => ({ id, kind, says, text }));

// each relied term id: the revisions of the file's accepted line where it says what it says at the head (treaty termsMoved)
const steadyOf = ({ line, terms }, ids) => Object.fromEntries(ids.map((id) => [id, line.filter((r) => [treaty.termsMoved(r.terms, terms)]
  .every(({ added, changed }) => ![...added, ...changed].includes(id))).map((r) => r.revision)]));
/** This clone's receipts -> { rows, of }: the newest receipt rows, and (plan) => { <pin key>: its latest receipt for that plan }. */
function receiptsHere(io) {
  const rows = hereRows(io, RECEIPTS, NEWEST).filter((row) => row.t === 'relied' && row.key);
  return { rows, of: (plan) => Object.fromEntries(rows.filter((row) => row.plan === plan && !row.gone).map((row) => [row.key, row])) };
}
/** A judgement's readings for a plan leave receipts (plan, pin, key, how it ended; verified: its revision, per relied term id the revisions
 * as now and when this clone first read one; no term's words, file content or token), the LATEST per plan and key under the store's
 * lock; a `whole` reading leaves the plan's other keys as history only (`gone`). A store that refuses them fails none. -> its code */
async function keepReceipts(io, plan, read, whole) {
  const fresh = read.filter(({ one }) => one.key).map(({ one: { name, key, pin }, reading: { code, why, via, revision }, judged }) => ({ t: 'relied',
    plan, pin: name, key, ok: code === READ.verified, code, why, via, session: io.session ?? null, at: io.clock.now(),
    ...(code === READ.verified && { revision, terms: steadyOf(judged, pin.terms) }) }));
  const others = (rows) => rows.filter((row) => row.t === 'relied' && row.key).map((row) => (whole && row.plan === plan ? { ...row, gone: true } : row));
  const first = (rows, id, rs) => rows.filter((o) => o.terms?.[id] && rs.includes(o.revision)).map((o) => o.terms[id].since).sort()[0];
  const dated = (rows, row) => (row.terms ? { ...row, terms: Object.fromEntries(Object.entries(row.terms)
    .map(([id, revisions]) => [id, { revisions, since: first(rows, id, revisions) ?? row.at }])) } : row);
  const kept = (fresh.length || whole) && hereRewrite(io, RECEIPTS, (rows) => [...new Map([...others(rows), ...fresh.map((row) => dated(rows, row))].map((row) => [`${row.plan} ${row.key}`, row])).values()], NEWEST);
  return Promise.resolve(kept).then(() => null, (err) => (isFail(err) ? err.code : Promise.reject(err)));
}

const isOffline = (io) => hereValue(io, SWITCH)?.offline === true;
const keepOffline = (io, offline) => hereKeep(io, SWITCH, { offline });

/** createReader(io, { offline }) -> one judgement's reader. `file(source, asked)`: the file judged for { pin } or { contract }, with `via`,
 * read once per commit; `pin(one)`: a pin's reading, what was judged, and as `shown` the reading with the terms it may show (verified). */
function createReader(io, { offline = isOffline(io) } = {}) {
  const fetched = new Map();
  const trust = orRefused(() => io.fs.readText(LAYOUT.trust, AS_DATA), () => null); // no regular file there: no anchor, as none
  async function bytesAt(source) {
    const local = await io.git.fileAt(source.commit, source.path);
    if (local.bytes) return { bytes: local.bytes, via: 'git' };
    if (local.missing === 'file') return { code: 'contract-file-missing' };
    if (offline || source.host === null) return { code: 'contract-not-local' };
    const handed = await io.tracker.file(source);
    if (handed.bytes) return { bytes: handed.bytes, via: 'host' };
    return handed.unread === 'too-large' ? { code: READ.invalid, why: handed.unread, via: 'host' } : { code: UNREAD[handed.unread] };
  }
  const once = (source, at = [source.host, source.owner, source.repo, source.commit, source.path].join(' ')) => fetched.get(at)
    ?? fetched.set(at, bytesAt(source)).get(at);
  async function file(source, asked) {
    if (trust === null) return { code: 'trust-missing' };
    const got = await once(source);
    return got.bytes ? { ...treaty.fileReading(got.bytes, jsonOrNull(trust), asked), via: got.via } : got;
  }
  const said = (one, reading, judged) => ({ one, reading, judged,
    shown: reading.code === READ.verified ? { ...reading, terms: termsSaid(judged, one?.pin.terms) } : reading });
  async function pin(one) {
    const judged = one.pin ? await file(one.pin.source, { pin: one.pin }) : { code: READ.pinInvalid };
    return said(one, pinReading(one, judged), judged);
  }
  /** A file that is not pinned, judged alone: what it holds, with the digest computed and the revision accepted in it. */
  async function loose(at, contract) {
    const judged = await file(at, { contract });
    const asked = { pin: null, consumer: null, provider: { repository: at.host ? `${at.owner}/${at.repo}` : null, module: null }, contract,
      source: { ...at, digest: judged.digest ?? null }, revision: judged.revision ?? null };
    return said(null, readingOf(asked, judged), judged);
  }
  const pins = (list) => list.reduce(async (read, one) => [...await read, await pin(one)], Promise.resolve([])); // one per pin, in turn
  return { offline, file, pin, pins, loose };
}

/** THE reading made for a plan (steps/ready planRubric): every pin named (of those the plan's fold says apply; `whole`: all of them),
 * read fresh, each leaving its receipt for the plan, verified or not; one trace row counts them. -> the verified readings, with terms. */
async function readForPlan(io, plan, names, whole = false) {
  const read = await createReader(io).pins(pinsHere(io).filter((one) => names.includes(one.name)));
  const unkept = await keepReceipts(io, plan, read, whole);
  io.trace.record({ run: io.run, step: 'ready.contracts', ok: !unkept, ...readingsCounted(read.map((made) => made.reading), unkept),
    ref: { plan, session: io.session ?? null } });
  return read.map((made) => made.shown).filter((reading) => reading.code === READ.verified);
}

/** A trace row's count of readings: how many, how many verified, each code once (a store's refusal too); never a name, path or term. */
const readingsCounted = (readings, unkept = null) => ({
  n: { pins: readings.length, verified: readings.filter((one) => one.code === READ.verified).length },
  codes: [...readings.map((r) => r.code), unkept].filter(Boolean).reduce((all, code) => ({ ...all, [code]: (all[code] ?? 0) + 1 }), {}) });

module.exports = { pinsHere, pinsAsked, placeAsked, termsSaid, createReader, readingsCounted, isOffline, keepOffline, receiptsHere,
  readForPlan, treatyWrite, AS_DATA };
