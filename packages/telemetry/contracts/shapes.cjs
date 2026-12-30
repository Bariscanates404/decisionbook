// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Telemetry's published data: what it may do (contracts/wire.json), its store in the repository and its two files in the user's home, the
// shapes of those records, and the validator bound to them. `TraceRow` is the part of ab-trace/1 telemetry reads, on purpose: of `ref`
// only its `event` and `self`, of `err` only its `code`, never its message.
const { createValidate, paths: { OWN_STORE } } = require('@atlasbound/kit');
const { isCode } = require('./codes.cjs');
const WIRE = require('./wire.json');

const SCHEMA = { consent: 'ab-consent/2', consentOld: 'ab-consent/1', period: 'ab-period/1' };
const VENDOR = 'vendor'; // AtlasBound's own service, as a period and a deletion name the home that holds their reports
const UNSENT = ['prepared', 'attempted']; // a report waits in these; it ends received or rejected
const ENUMS = { step: Object.keys(require('./telemetry.json').steps), report: [...UNSENT, 'received', 'rejected'] };
const STORE = `${OWN_STORE}telemetry`;
// The queue and the local copy of what was made and sent are per repository (the trace is); the choice and the period are the user's.
const PATHS = { store: STORE, reports: `${STORE}/reports`, closed: `${STORE}/closed.json`, attempt: `${STORE}/attempt.json`,
  health: `${STORE}/health.json`, home: `${STORE}/home.json`, place: `${STORE}/place.json`, lock: `${STORE}/send.lock`, hinted: `${STORE}/hinted`,
  consent: `${STORE}-consent.json`, period: `${STORE}-period.json` };

const SHAPES = {
  TraceRow: { pkg: 'str', run: 'id', step: 'str', at: 'str', ok: 'bool', ms: 'num?', n: 'counts', codes: 'counts?', err: 'RowError?',
    ref: 'obj?' },
  RowError: { code: 'str' },
  Consent: { schema: 'str', at: 'str', all: 'str?', modules: 'Choice{}', noticed: 'Noticed?', told: 'Told{}?', refused: 'Refused{}?' },
  Told: { at: 'str' },
  Refused: { at: 'str', modules: 'str[]' },
  Choice: { on: 'bool', core: 'int', policy: 'int', at: 'str' },
  Noticed: { core: 'int', at: 'str', policies: 'counts?' },
  Period: { schema: 'str', id: 'msg', token: 'msg', at: 'msg', sent: 'bool', homes: 'msg[]?', past: 'PastPeriod[]', forget: 'Forget[]', expired: 'int' },
  PastPeriod: { id: 'str', token: 'str', until: 'str', sent: 'bool', homes: 'msg[]?' },
  Forget: { id: 'str', token: 'str', tries: 'int', home: 'msg?' },
  ReportState: { state: 'report', attempts: 'int', at: 'str', home: 'msg?' },
  Attempt: { at: 'str', nextAt: 'int', fails: 'int', code: 'str' },
};

const validate = createValidate({ shapes: SHAPES, enums: ENUMS, refuse: { TraceRow: 'trace-invalid' }, isCode });

module.exports = { SCHEMA, ENUMS, VENDOR, UNSENT, PATHS, WIRE, validate };
