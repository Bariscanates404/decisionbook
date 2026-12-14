// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE session's model as the product reads it (it calls none): the newest of the host's own word for it, kept as the session's rows
// (SessionStart's `model` where the host hands one, every PostModelSwitch's `to_model`) and the last main-thread assistant row of the
// host's transcript (kit's one reader, its last MiB under the person's home); its family (core/method's reading); the effort level the
// host hands a tool's hook. Nothing read is a family never guessed: unread. A transcript that is refused is named on the trace.
const { transcript: { mainTurns }, paths: { repoRel } } = require('@atlasbound/kit');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { reads: { transcriptBytes: TRANSCRIPT_BYTES } } = require('../contracts/bounds.json');
const { familyOf } = require('../core/method.cjs');
const { isAfter } = require('../base/time.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { sessionRows, sessionAdd } = require('./here.cjs');

/** The host's transcript at `path` (an absolute path the host hands), read only under the person's home: its last MiB (`end` tail: a
 * session's newest rows) or its first (head: the calls a subagent was told to make first); none there, or one refused (a link, the
 * disk): ''. */
function transcriptPart(io, path, end) {
  const rel = path ? repoRel(io.env?.userHome(), String(path), true) : null;
  return rel ? orRefused(() => io.home.readText(rel, { maxBytes: TRANSCRIPT_BYTES, [end]: true, noLink: true }) ?? '', (refusal) => {
    io.trace.event(io.run, 'decisionbook.model', { code: refusal.code, msg: refusal.message });
    return '';
  }) : '';
}

/** A model the host named for `session` (SessionStart's, a switch's to_model), with the transcript it named, kept as its row. */
const keepModel = (io, session, { model = null, transcript = null }) => session && sessionAdd(io, session,
  { t: ROW.model, model: typeof model === 'string' ? model : null, transcript: typeof transcript === 'string' ? transcript : null });

/** PostModelSwitch: the model the session switched to (the host's own switches too: a fallback, a resume's restore), kept. */
async function modelSwitched(event, io) {
  keepModel(io, event.session_id, { model: event.to_model, transcript: event.transcript_path });
  return { out: { code: 'model-kept' }, code: 'model-kept' };
}

/** The session's model now: the newest of its kept rows and its transcript's last main-thread assistant row; `event`, a hook's input
 * (its transcript path and effort level), else the session's kept rows alone (a verb). -> { model, family, effort } */
function sessionModel(io, session, event = {}) {
  const rows = sessionRows(io, session).filter((row) => row.t === ROW.model);
  const named = rows.findLast((row) => row.model);
  const path = event.transcript_path ?? rows.findLast((row) => row.transcript)?.transcript;
  const turn = mainTurns(transcriptPart(io, path, 'tail')).findLast((one) => one.model);
  const newest = [named && { model: named.model, at: named.at }, turn].filter(Boolean)
    .reduce((one, other) => (!one || (other.at && one.at && isAfter(other.at, one.at)) ? other : one), null);
  const model = newest?.model ?? null;
  return { model, family: familyOf(model), effort: event.effort?.level ?? null };
}

module.exports = { keepModel, modelSwitched, sessionModel, transcriptPart };
