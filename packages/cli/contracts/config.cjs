// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE: the config file (config/1), THE one reading of its text and the one way a key of it is set.
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { CONFIG, CONFIG_FILE } = require('./shapes.cjs');
const validate = require('./validate.cjs');
const { WORDS: { adapters: W } } = require('./codes.cjs');

/** A hook reads only its keys of the file and those a package's hooks read (`keys`), so a typo elsewhere cannot close a gate; doctor and
 * every verb still refuse that typo. */
function forHook(read, keys) {
  const { schema = CONFIG.schema, hookTraceDays: days } = validate.shape('HookConfig', read);
  const theirs = Object.fromEntries(keys.filter((key) => Object.hasOwn(read, key)).map((key) => [key, read[key]]));
  return { ...theirs, schema, hookTraceDays: Number.isInteger(days) && days >= 1 ? days : CONFIG.hookTraceDays };
}

/** The config file's text as its value; a text that is no JSON is config-invalid by the file's name and the line where it breaks. */
function configJson(text) {
  try {
    return validate.json(text, 'config-invalid');
  } catch (err) {
    if (!err.broken) throw err;
    throw fail('config-invalid', filled(err.broken.empty ? W.configEmpty : W.configBreaks, { file: CONFIG_FILE, ...err.broken }));
  }
}

/** The config a file's `text` holds (null: no file) over the shipped one, frozen; `hookKeys`: read for a hook, with these keys of its
 * packages, else every key's shape is held. */
function configIn(text, hookKeys = null) {
  const read = text === null ? {} : configJson(text);
  const value = hookKeys ? forHook(read, hookKeys) : validate.shape('Config', read);
  if (!hookKeys && value.hookTraceDays === 0) throw fail('config-invalid', W.traceDays);
  if (value.schema && value.schema !== CONFIG.schema) throw fail('schema-major', `config ${value.schema}`);
  return Object.freeze({ ...CONFIG, ...value });
}

/** The file's text with the keys of `change` set, every other key as the person left it. */
const configWith = (text, change) => `${JSON.stringify({ schema: CONFIG.schema, ...(text === null ? {} : configJson(text)), ...change }, null, 2)}\n`;

module.exports = { configIn, configWith };
