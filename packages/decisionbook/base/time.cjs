// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reading of a record's time (`at`, an ISO time): whether one is before or after another, their order, how far apart, and its day
// (and time) where the reader is, for every line a person reads (a report's day is UTC's: kit dayOf)
const { time: { localAt } } = require('@atlasbound/kit');
const isBefore = (a, b) => Date.parse(a) < Date.parse(b);
const isAfter = (a, b) => Date.parse(a) > Date.parse(b);
const isTime = (at) => Number.isFinite(Date.parse(at));
const secondsBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 1000);
const secondsSince = (from, now) => Math.max(0, secondsBetween(from, now)); // never < 0: after a clock that ran ahead, no time is counted
const minutesBetween = (a, b) => (isTime(a) && isTime(b) ? Math.max(0, Math.round(secondsBetween(a, b) / 60)) : null); // never < 0
const daysBetween = (from, to) => secondsBetween(from, to) / 86400;
const dayHere = (at) => localAt(Date.parse(at)).day;
const momentHere = (at, { day, time } = localAt(Date.parse(at))) => `${day} ${time}`;
const byTime = (a, b) => Date.parse(a.at) - Date.parse(b.at);

module.exports = { isBefore, isAfter, isTime, secondsBetween, secondsSince, minutesBetween, daysBetween, dayHere, momentHere, byTime };
