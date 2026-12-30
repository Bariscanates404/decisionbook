// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The published trace contract, ab-trace/1: where a run's records live and the shape of one record.
// A record's `v` is the major of this schema. `step` is an enum the package names through trace.forPackage.
const { dayOf } = require('../base/text.cjs');
const { OWN_STORE } = require('../base/paths.cjs');
const SCHEMA = 'ab-trace/1';
const SHAPES = {
  TraceRecord: { v: 'int', pkg: 'str', run: 'id', seq: 'int', step: 'step', at: 'str', ms: 'num?', ok: 'bool', in: 'digest?', out: 'digest?',
    n: 'counts', codes: 'codeCounts', ref: 'obj?', err: 'TraceError?' },
  TraceError: { code: 'code', msg: 'msg' },
  StepResult: { out: 'any', n: 'counts', codes: 'codeCounts', ref: 'obj?', err: 'StepError?' }, // a handled failure: its record is not ok
  StepError: { code: 'code', msg: 'any' }, // whole: the writer scrubs it, then cuts it to `msg`
};
const REFUSE = { TraceRecord: 'trace-invalid' };
const VERDICTS = ['allow', 'ask', 'deny']; // the host's: a step whose out states one decided it, and its record counts `decision_<verdict>`
const TRACE_DIR = `${OWN_STORE}trace`;
/** The one place a run's records live. The caller's run id is checked (shape `id`) before anything is written. */
const tracePath = (run) => `${TRACE_DIR}/${run}.ndjson`;
/** Hook runs share one file per UTC day (`run` still separates them), so one file per hook call never piles up. */
const dayFile = (day) => `hooks-${day}.ndjson`;
const dailyPath = (at) => `${TRACE_DIR}/${dayFile(dayOf(at))}`;

/** The UTC day a trace file's name begins with after its kind (hooks-2026-11-18, cli-20261118…); null: none, it may hold any day. */
function fileDayOf(name) {
  const digits = name.split('-').slice(1).join('').slice(0, 8);
  const day = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)].join('-');
  return digits.length === 8 && !Number.isNaN(Date.parse(`${day}T00:00:00.000Z`)) ? day : null;
}

/** Whether a trace file is a day's of hook runs. */
const isDayFile = (name) => fileDayOf(name) !== null && name === dayFile(fileDayOf(name));

const decisionKey = (verdict) => `decision_${verdict}`; // the count a deciding step leaves (run/traced writes it, a fold reads it)
module.exports = { SCHEMA, SHAPES, REFUSE, VERDICTS, decisionKey, TRACE_DIR, tracePath, dailyPath, fileDayOf, isDayFile };
