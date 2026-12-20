// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE reading of a release version, in semver's own form: x.y.z, each a whole number with no leading zero, and an optional prerelease
// after a dash (0.31.0-rc.1): identifiers of letters, digits and dashes, a numeric one with no leading zero. A build suffix (+...) or any
// other shape is no release. Bounded, since a version arrives from outside (a header, a registry): a number of at most NUMBER_DIGITS
// digits, the whole at most VERSION_LENGTH characters.
const { isDigits } = require('./text.cjs');

const NUMBER_DIGITS = 6;
const VERSION_LENGTH = 64;

const isNumber = (part) => isDigits(part) && part.length <= NUMBER_DIGITS && (part === '0' || !part.startsWith('0'));
const isIdentifierChar = (char) => (char >= '0' && char <= '9') || (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z') || char === '-';
const isPrereleasePart = (part) => (isDigits(part) ? isNumber(part) : part !== '' && [...part].every(isIdentifierChar));

/** A release version read -> { numbers: [major, minor, patch], prerelease: [identifier...] } (none: []), or null where the text is none. */
function versionRead(version) {
  const text = String(version);
  if (text.length > VERSION_LENGTH) return null;
  const dash = text.indexOf('-');
  const parts = (dash === -1 ? text : text.slice(0, dash)).split('.');
  const prerelease = dash === -1 ? [] : text.slice(dash + 1).split('.');
  if (parts.length !== 3 || !parts.every(isNumber) || !prerelease.every(isPrereleasePart)) return null;
  return { numbers: parts.map(Number), prerelease };
}

/** One prerelease identifier against another: numbers by value, below any word; words by their characters. */
function identifierOrder(one, other) {
  if (isDigits(one) && isDigits(other)) return Math.sign(Number(one) - Number(other));
  if (isDigits(one) !== isDigits(other)) return isDigits(one) ? -1 : 1;
  if (one === other) return 0;
  return one < other ? -1 : 1;
}

/** Two prereleases of one x.y.z: none is above any; else identifier by identifier, and a shorter one that the other starts with below. */
function prereleaseOrder(one, other) {
  if (!one.length || !other.length) return Math.sign(other.length - one.length);
  const differs = one.map((identifier, i) => (i < other.length ? identifierOrder(identifier, other[i]) : 0)).find((order) => order !== 0);
  return differs ?? Math.sign(one.length - other.length);
}

/** PURE. 1, 0 or -1 as `version` is newer than, the same as or older than `other`; null where either is no release version. */
function versionOrder(version, other) {
  const left = versionRead(version);
  const right = versionRead(other);
  if (!left || !right) return null;
  const differs = left.numbers.map((number, i) => number - right.numbers[i]).find((difference) => difference !== 0);
  return differs === undefined ? prereleaseOrder(left.prerelease, right.prerelease) : Math.sign(differs);
}

/** A version's release line, its first two numbers (0.30 of 0.30.2-rc.1), or null where it is no release version. */
const releaseLine = (version) => versionRead(version)?.numbers.slice(0, 2).join('.') ?? null;

module.exports = { versionRead, versionOrder, releaseLine };
